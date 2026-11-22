# Anatomy of a CLI adapter

Five small parts, each with one job. Two are written per vendor; three are shared by every CLI adapter. {.sub}

<div class="pipeline">
<div class="stage"><b>Environment</b><span class="io">server env → child env</span><p>Removes the variables that would bill an API account, so the CLI uses the subscription login.</p><span class="scope vendor">list per vendor</span></div>
<div class="stage"><b>Transport</b><span class="io">argv → lines</span><p>Runs a command somewhere and yields stdout one line at a time. Knows nothing about JSON.</p><span class="scope shared">shared</span></div>
<div class="stage"><b>Codec</b><span class="io">line → stream parts</span><p>Translates the vendor's format into a standard one: the AI SDK's stream parts.</p><span class="scope vendor">per vendor</span></div>
<div class="stage"><b>Collector</b><span class="io">stream parts → result</span><p>Combines the parts of a whole turn into one <code>TurnResult</code>.</p><span class="scope shared">shared</span></div>
<div class="stage out"><b>Runtime</b><span class="io">implements the port</span><p>Builds argv from the request and wires the other four together.</p><span class="scope vendor">per vendor</span></div>
</div>

Adding Codex means writing its variable list, its codec and its runtime class. The transport and the collector are reused unchanged.

## Environment: keep the subscription

The CLI makes the actual requests to the vendor's servers, and it needs credentials for each one. If it finds an API key in its environment, it uses that key and bills the API account. If not, it falls back to the login you did in the terminal: your subscription.

A child process inherits the server's environment, so the adapter passes a cleaned copy: everything from the server, minus the variables that would switch billing away from the subscription. It keeps the rest on purpose: `PATH` so the CLI can find tools like `git`, and `HOME` so it can find its saved login.

<div class="file"><span class="dot driven"></span>adapters/shared/env.ts</div>

```ts
export function scrubbedEnv(remove: readonly string[]) {
  const env = { ...process.env };   // copy, so the server's own env is untouched
  for (const name of remove) delete env[name];
  return env;
}

// adapters/claude-cli: anything that would bill something other than the subscription
export const CLAUDE_NON_SUBSCRIPTION_VARS = [
  "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL",
  "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX",
] as const;

// adapters/codex-cli
export const CODEX_NON_SUBSCRIPTION_VARS = ["OPENAI_API_KEY"] as const;
```

The helper is shared; each vendor's list lives in its own adapter, because only the Claude adapter should know which variables matter to Claude. If you deliberately use one of them, such as a company proxy in `ANTHROPIC_BASE_URL`, remove it from the list.

## Transport: `localProcess`

Runs the CLI with the argv, working directory and cleaned environment it's given, and yields each line of stdout. It also stops the process when the turn is cancelled, and reports typed errors (not installed, exited, cancelled).

<div class="file"><span class="dot driven"></span>adapters/transport/local-process.ts</div>

```ts
export interface LineTransport {
  run(argv: string[], cwd: string, env: Record<string, string | undefined>, signal: AbortSignal): AsyncIterable<string>;
}

export class TransportError extends Error {
  constructor(readonly kind: "not_installed" | "exited" | "aborted" | "spawn_failed",
              message: string, readonly exitCode: number | null = null, readonly stderrTail = "") { super(message); }
}

export const localProcess: LineTransport = {
  async *run(argv, cwd, env, signal) {
    const [bin, ...args] = argv;              // bin: the program, found via PATH
    if (signal.aborted) throw new TransportError("aborted", "aborted before start");
    const child = spawn(bin, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });

    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (d: string) => { stderr = (stderr + d).slice(-8_000); });

    // listen before reading: ENOENT can fire before the first line
    const exited = new Promise<{ code: number | null; err?: NodeJS.ErrnoException }>((resolve) => {
      child.once("error", (err: NodeJS.ErrnoException) => resolve({ code: null, err }));
      child.once("close", (code) => resolve({ code }));
    });
    const onAbort = () => child.kill("SIGTERM");
    signal.addEventListener("abort", onAbort, { once: true });

    try {
      for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
        if (line.trim()) yield line;
      }
      const { code, err } = await exited;
      if (signal.aborted) throw new TransportError("aborted", `${bin} was cancelled`);
      if (err?.code === "ENOENT") throw new TransportError("not_installed", `${bin} not found on PATH`);
      if (err) throw new TransportError("spawn_failed", err.message);
      if (code !== 0) throw new TransportError("exited", `${bin} exited with code ${code}`, code, stderr.trim());
    } finally {
      signal.removeEventListener("abort", onAbort);
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM"); // consumer stopped early
    }
  },
};
```

Other transports implement the same interface: `dockerExec`, `sshExec`, a remote sandbox, or `replay` for tests (section 10).

## Codec: translate into a standard, don't invent one

Every CLI prints its own JSON format. The codec's job is to translate it into one common format, so everything after it works the same for every vendor.

::: info Recommendation
make every codec output the Vercel AI SDK's stream parts (`LanguageModelV2StreamPart` from `@ai-sdk/provider`) instead of a home-made event type. The format already covers what agents produce (text, tool calls, tool results, finish, errors, usage), it's documented and widely used, and you don't have to design or maintain your own. It also means a codec's output can feed the AI SDK directly (section 09).
:::

This doesn't break the hexagonal rule. The stream parts only exist inside the adapter layer: the collector turns them into a `TurnResult` before anything reaches the core. The core still never imports the AI SDK.

Claude's `stream-json` output looks like this, one object per line:

```json
{"type":"system","subtype":"init","session_id":"abc"}
{"type":"assistant","message":{"content":[{"type":"text","text":"Let me look that up."},{"type":"tool_use","id":"t1","name":"mcp__app__lookupCustomer","input":{...}}]}}
{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t1","content":"..."}]}}
{"type":"assistant","message":{"content":[{"type":"text","text":"Yes, Jane is on the Pro plan."}]}}
{"type":"result","is_error":false,"result":"Yes, Jane is on the Pro plan.","usage":{...}}
```

| Claude line | AI SDK stream parts |
|---|---|
| `system` / `init` | `stream-start`, then `response-metadata` carrying the runtime's session id |
| `assistant` → `text` block | `text-start`, `text-delta`, `text-end` |
| `assistant` → `tool_use` block | `tool-call` with `providerExecuted: true` |
| `user` → `tool_result` block | `tool-result` with `providerExecuted: true` |
| `result`, success | `finish` with `finishReason: "stop"` and usage |
| `result`, error | `error` with a failure reason, then `finish` with `finishReason: "error"` |

<div class="file"><span class="dot driven"></span>adapters/claude-cli/codec.ts</div>

```ts
import type { LanguageModelV2StreamPart as Part } from "@ai-sdk/provider";

export async function* decodeClaude(lines: AsyncIterable<string>): AsyncGenerator<Part> {
  const toolNames = new Map<string, string>();   // tool_use id → name (tool_result only carries the id)

  for await (const line of lines) {
    let e: any;
    try { e = JSON.parse(line); } catch { continue; }   // skip non-JSON noise

    if (e.type === "system" && e.subtype === "init") {
      yield { type: "stream-start", warnings: [] };
      yield { type: "response-metadata", id: e.session_id };   // the runtime's session id

    } else if (e.type === "assistant") {
      for (const b of e.message?.content ?? []) {
        if (b.type === "text") {
          const id = crypto.randomUUID();
          yield { type: "text-start", id };
          yield { type: "text-delta", id, delta: b.text };
          yield { type: "text-end", id };
        } else if (b.type === "tool_use") {
          toolNames.set(b.id, b.name);
          yield { type: "tool-call", toolCallId: b.id, toolName: b.name,
                  input: JSON.stringify(b.input), providerExecuted: true };
        }
      }

    } else if (e.type === "user") {
      for (const b of e.message?.content ?? []) {
        if (b.type === "tool_result") {
          yield { type: "tool-result", toolCallId: b.tool_use_id, toolName: toolNames.get(b.tool_use_id) ?? "unknown",
                  result: b.content, isError: !!b.is_error, providerExecuted: true };
        }
      }

    } else if (e.type === "result") {
      if (e.is_error) yield { type: "error", error: { reason: classifyFailure(String(e.result)), detail: String(e.result) } };
      yield { type: "finish", finishReason: e.is_error ? "error" : "stop",
              usage: { inputTokens: e.usage?.input_tokens, outputTokens: e.usage?.output_tokens, totalTokens: undefined } };
    }
  }
}

// turn the vendor's error text into a FailureReason; adjust to the messages you actually see
const classifyFailure = (msg: string): FailureReason =>
  /rate limit|usage limit/i.test(msg) ? "rate_limited" : /401|auth|log ?in/i.test(msg) ? "unauthenticated" : "crashed";
```

- **`providerExecuted: true`** marks tool calls the CLI already ran. Without it, anything that consumes these parts with the AI SDK would try to run `Read` or `Bash` itself.
- **The session id** travels in `response-metadata`'s `id` field. It arrives first, so the collector has it even when the turn fails later.
- **Text arrives in whole blocks.** Claude sends each block complete, so each gets one `text-delta`. For token-by-token streaming, Claude Code has `--include-partial-messages`, which the codec would also decode.
- **Vendor quirks stay here.** Claude reports tool results inside `user` messages; Codex's top-level `error` events are retries, not failures. Nothing after the codec needs to know.

## Collector: one for every adapter

The collector reads all the stream parts of a turn and builds the single `TurnResult` the core asked for. It keeps the text messages in order, pairs each tool call with its result, remembers the runtime's session id and the usage, and forwards updates to `onProgress`. On success, the answer is the **last** message, because earlier ones are usually narration ("Let me look that up."). On failure, it returns what it collected as `partialText`.

**The collector is not tied to any adapter.** Every codec writes the same format, so one collector works for all of them. It lives in `adapters/shared/`, and you write it once. That's the payoff of standardizing the codec output: each new vendor only needs a translator, and everything from the collector onwards is already done and tested.

```text
claude lines ──▶ decodeClaude ──┐
                                ├──▶ AI SDK stream parts ──▶ collect() ──▶ TurnResult
codex lines  ──▶ decodeCodex  ──┘
               (per vendor)                                  (shared)
```

<div class="file"><span class="dot driven"></span>adapters/shared/collect.ts</div>

```ts
export async function collect(parts: AsyncIterable<Part>, onProgress?: (p: Progress) => void): Promise<TurnResult> {
  const messages: string[] = [];
  const openText = new Map<string, string>();          // text id → text so far
  const calls = new Map<string, ToolCallRecord>();
  let sessionId: string | undefined;
  let failure: { reason: FailureReason; detail: string } | undefined;

  for await (const p of parts) {
    switch (p.type) {
      case "response-metadata":
        sessionId = p.id ?? sessionId;
        break;
      case "text-start":
        openText.set(p.id, "");
        break;
      case "text-delta":
        openText.set(p.id, (openText.get(p.id) ?? "") + p.delta);
        break;
      case "text-end": {
        const text = openText.get(p.id) ?? "";
        openText.delete(p.id);
        messages.push(text);
        onProgress?.({ kind: "message", text });
        break;
      }
      case "tool-call":
        calls.set(p.toolCallId, { callId: p.toolCallId, tool: p.toolName, summary: p.input });
        onProgress?.({ kind: "tool", tool: p.toolName, summary: p.input });
        break;
      case "tool-result": {
        const c = calls.get(p.toolCallId);
        if (c) { c.ok = !p.isError; c.result = typeof p.result === "string" ? p.result : JSON.stringify(p.result); }
        break;
      }
      case "error":
        failure = (p.error as any)?.reason ? (p.error as any) : { reason: "crashed", detail: String(p.error) };
        break;
      case "finish":
        if (failure || p.finishReason === "error") {
          const f = failure ?? { reason: "crashed" as const, detail: "turn finished with an error" };
          return { ok: false, ...f, partialText: messages.join("\n\n"), sessionId };
        }
        return { ok: true, text: messages.at(-1) ?? "", toolCalls: [...calls.values()], sessionId,
                 usage: { inputTokens: p.usage.inputTokens ?? 0, outputTokens: p.usage.outputTokens ?? 0 } };
    }
  }
  return { ok: false, reason: "crashed", detail: "stream ended without a finish part",
           partialText: messages.join("\n\n"), sessionId };
}
```

## Codec vs collector, on one real turn

The two are easy to mix up, so here is the same turn as it comes out of each part. The user asked "Is jane@acme.com on the paid plan?".

### Transport output: 5 raw lines

```ts
L1  {"type":"system","subtype":"init","session_id":"abc"}
L2  {"type":"assistant","message":{"content":[{"type":"text","text":"Let me look that up."},{"type":"tool_use","id":"t1","name":"mcp__app__lookupCustomer","input":{"email":"jane@acme.com"}}]}}
L3  {"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t1","content":"{\"name\":\"Jane\",\"plan\":\"pro\"}"}]}}
L4  {"type":"assistant","message":{"content":[{"type":"text","text":"Yes, Jane is on the Pro plan."}]}}
L5  {"type":"result","is_error":false,"result":"Yes, Jane is on the Pro plan.","usage":{"input_tokens":812,"output_tokens":64}}
```

The transport doesn't read these. It only passes each string along.

### Codec output: stream parts, line by line

```ts
from L1 →  { type: "stream-start" }
from L1 →  { type: "response-metadata", id: "abc" }
from L2 →  { type: "text-start", id: "m1" }
from L2 →  { type: "text-delta", id: "m1", delta: "Let me look that up." }
from L2 →  { type: "text-end",   id: "m1" }
from L2 →  { type: "tool-call",  toolCallId: "t1", toolName: "mcp__app__lookupCustomer",
             input: '{"email":"jane@acme.com"}', providerExecuted: true }
from L3 →  { type: "tool-result", toolCallId: "t1", toolName: "mcp__app__lookupCustomer",
             result: '{"name":"Jane","plan":"pro"}', isError: false, providerExecuted: true }
from L4 →  { type: "text-start", id: "m2" }
from L4 →  { type: "text-delta", id: "m2", delta: "Yes, Jane is on the Pro plan." }
from L4 →  { type: "text-end",   id: "m2" }
from L5 →  { type: "finish", finishReason: "stop", usage: { inputTokens: 812, outputTokens: 64 } }
```

The format is now the standard one, with nothing Claude-specific left. But it's still a list of separate pieces, and one line can produce several of them: L2 holds both text and a tool call.

### Collector output: one result

```ts
{
  ok: true,
  text: "Yes, Jane is on the Pro plan.",           // the LAST message is the answer
  toolCalls: [
    { callId: "t1", tool: "mcp__app__lookupCustomer",
      summary: '{"email":"jane@acme.com"}',        // from the tool-call part
      ok: true, result: '{"name":"Jane","plan":"pro"}' }   // matched in from the tool-result part
  ],
  usage: { inputTokens: 812, outputTokens: 64 },
  sessionId: "abc"
}
```

Along the way it also called `onProgress` three times, for anyone watching live: the first message, the tool call, and the final message.

|  | Transport | Codec | Collector |
|---|---|---|---|
| Output | 5 strings | 11 stream parts | 1 `TurnResult` |
| Format | The vendor's JSON, as text | AI SDK stream parts | Your core's result type |
| Looks at | Nothing | One line at a time | The whole turn |
| Remembers | Nothing | Only what translation needs (tool names by id) | Messages, tool calls, session id, usage |
| Written | Once, shared | Once per vendor | Once, shared |
| Key job | Get the lines out of the process | Translate the vendor's format into the standard | Combine everything into one answer |

**If the turn fails**, say L5 is `{"type":"result","is_error":true,"result":"Rate limit reached"}`: the codec emits `{ type: "error", error: { reason: "rate_limited", detail: "Rate limit reached" } }` and a `finish` with `finishReason: "error"`. The collector returns `{ ok: false, reason: "rate_limited", detail: "Rate limit reached", partialText: "Let me look that up.\n\nYes, Jane is on the Pro plan.", sessionId: "abc" }`.

## Runtime: putting it together

The runtime class is what the core sees. It builds the argv from the request and connects the other parts in order.

<div class="file"><span class="dot driven"></span>adapters/claude-cli/index.ts</div>

```ts
export class ClaudeCliRuntime implements AgentRuntime {
  readonly id = "claude-cli";
  constructor(private transport: LineTransport) {}
  capabilities() { return { resume: true, usageReporting: true }; }

  async ask(req: TurnRequest, opts?: { onProgress?: (p: Progress) => void }): Promise<TurnResult> {
    const bridge = req.tools ? await serveToolsForTurn(req.tools) : undefined;   // your tools, section 05
    try {
      const argv = [
        "claude", "-p", req.prompt, "--output-format", "stream-json", "--verbose",
        ...policyToClaudeFlags(req.policy),
        ...(req.sessionId ? ["--resume", req.sessionId] : []),
        ...(bridge ? ["--mcp-config", bridge.config, "--strict-mcp-config", "--allowedTools", bridge.allowed.join(",")] : []),
      ];
      const env = scrubbedEnv(CLAUDE_NON_SUBSCRIPTION_VARS);                       // environment
      const lines = this.transport.run(argv, req.workspace.path, env, req.signal);   // transport
      const parts = decodeClaude(lines);                                             // codec
      return await collect(parts, opts?.onProgress);                                 // collector
    } catch (e) {
      if (!(e instanceof TransportError)) throw e;
      const reason = e.kind === "not_installed" ? "not_installed" : e.kind === "aborted" ? "cancelled" : "crashed";
      return { ok: false, reason, detail: e.stderrTail || e.message, partialText: "" };
    } finally {
      bridge?.close();
    }
  }
}
```

Only `policyToClaudeFlags` knows that "allow writes" means `--permission-mode acceptEdits`. The Codex runtime has its own mapping to `--sandbox` options, its own codec, and its own variable list, and reuses `localProcess`, `scrubbedEnv` and `collect`.
