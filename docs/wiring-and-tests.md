# Wiring and tests

## Composition root

The only file that knows the concrete classes.

<div class="file"><span class="dot core"></span>main.ts</div>

```ts
const registry = new MapRegistry([
  new ClaudeCliRuntime(localProcess),
  new CodexCliRuntime(localProcess),
  new AiSdkRuntime(anthropic("claude-sonnet-5-5")),   // API-billed fallback
]);
const askAgent = makeAskAgent({ registry, sessions: new SqliteSessionStore("sessions.db") });
startHttp({ askAgent, workspace: { path: resolve(process.env.WORKDIR ?? process.cwd()) },
            defaultPolicy: { write: "deny", shell: "deny" } });
```

`makeAskAgent` is a **factory**: a function that builds and returns another function instead of doing the work itself. It receives the dependencies once, here (the runtime registry and the session store), and returns an `askAgent` that already has them. Callers then pass only what changes per turn: the prompt, the session and the policy. In tests, the same factory takes fakes instead, such as a `FakeRuntime` and an in-memory session store.

### The registry implementation

`MapRegistry` is the simplest `RuntimeRegistry`: a JavaScript `Map` filled once at startup. Because the core only depends on the interface, you can replace it later without touching the core, for example with a registry that hides runtimes whose CLI isn't installed, or one that reads which runtimes each organization has enabled.

```ts
export class MapRegistry implements RuntimeRegistry {
  private byId: Map<string, AgentRuntime>;
  constructor(runtimes: AgentRuntime[]) { this.byId = new Map(runtimes.map((r) => [r.id, r])); }
  get(id: string) { return this.byId.get(id); }
  all() { return [...this.byId.values()]; }
}
```

## Replay transport and fixtures

Record real CLI output once, then test codecs and collectors without a CLI, a login or a network.

<div class="file"><span class="dot driven"></span>adapters/transport/replay.ts</div>

```ts
export const replay = (fixturePath: string): LineTransport => ({
  async *run() {
    for (const line of (await readFile(fixturePath, "utf8")).split("\n")) if (line.trim()) yield line;
  },
});

// test
const rt = new ClaudeCliRuntime(replay("fixtures/claude/simple-turn.ndjson"));
expect(await rt.ask(req)).toMatchObject({ ok: true, text: "The file defines two agents." });
```

When a vendor changes its output, a fixture test fails and nothing else needs to change.

## Testing the core with a `FakeRuntime`

A `FakeRuntime` is a pretend agent. It implements the same `AgentRuntime` interface as `ClaudeCliRuntime`, but it doesn't start a CLI or call any model: it returns answers you scripted in advance, and records what the core sent it.

The core has real logic worth testing: `askAgent` saves the session, pins the runtime and keeps the old `sessionId` when a turn returns none; `selectRuntime` keeps existing sessions on their runtime and picks the preferred one for new sessions. Testing that with the real CLI would be slow (seconds per turn), unpredictable (the model answers differently each time), costly (it uses your subscription limits) and fragile (it fails without a login or network). With a fake, the test decides exactly what the agent says and checks what the core does with it.

<div class="file"><span class="dot core"></span>test/fakes.ts</div>

```ts
export class FakeRuntime implements AgentRuntime {
  readonly id = "fake";
  calls: TurnRequest[] = [];                         // everything the core sent it

  constructor(private answers: TurnResult[], private caps: Partial<Capabilities> = {}) {}

  capabilities() {
    return { resume: true, usageReporting: false, ...this.caps };
  }

  async ask(req: TurnRequest): Promise<TurnResult> {
    this.calls.push(req);
    return this.answers.shift()                      // the next scripted answer
      ?? { ok: false, reason: "crashed", detail: "no scripted answer left", partialText: "" };
  }
}

export class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, Session>();
  async get(id: string) { return this.sessions.get(id); }
  async save(s: Session) { this.sessions.set(s.id, s); }
}
```

A test then wires the real core to the fakes through the same factory `main.ts` uses:

```ts
test("keeps the runtime's session id between turns", async () => {
  const fake = new FakeRuntime([
    { ok: true, text: "hi",    toolCalls: [], sessionId: "abc" },
    { ok: true, text: "again", toolCalls: [] },          // turn 2 returns no sessionId
  ]);
  const sessions = new InMemorySessionStore();
  const askAgent = makeAskAgent({ registry: new MapRegistry([fake]), sessions });

  const base = { session: "s1", workspace: { path: "/tmp/ws" },
                 policy: { write: "deny", shell: "deny" } } as const;
  await askAgent({ ...base, prompt: "first" });
  await askAgent({ ...base, prompt: "second" });

  expect(fake.calls[1].sessionId).toBe("abc");                 // turn 2 was sent turn 1's id
  expect((await sessions.get("s1"))?.sessionId).toBe("abc");  // and it wasn't lost
});
```

It runs in milliseconds, gives the same result every time and needs no login. The guide has two test tools, and they test different layers:

| Tool | Replaces | Tests |
|---|---|---|
| `replay` transport | The CLI process, by feeding it recorded output lines | The adapter: codec, collector, `ClaudeCliRuntime` |
| `FakeRuntime` | The whole agent | The core: `askAgent`, `selectRuntime`, sessions, and the callers above them |
