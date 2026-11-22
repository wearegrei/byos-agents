# The core's building blocks

Decide what your app needs from an agent, and define only that. {.sub}

The core describes agents in its own words. Each piece below exists because the core needs to make a decision or hold a piece of information, never because a CLI happens to produce it. All of them live in `core/agent.ts`.

## The agent port `AgentRuntime` {#p-runtime}

The one interface every agent implementation provides. The core hands it a request and gets an answer back. {.what}

This is the port in "ports and adapters". The Claude CLI, the Codex CLI, an AI SDK model and a test fake are all adapters that implement it. The core holds an `AgentRuntime` and never knows which one it has.

It has a single method, `ask()`, that returns a promise. Most callers want one question in and one answer out, so that's the shape. Streaming output is how CLI adapters happen to work internally, and it stays inside them. Callers that want live updates pass an optional `onProgress` callback.

<div class="compare">

<div>

<div class="tag bad">Without it</div>

```ts
// the server knows every vendor
for await (const ev of runAgent("claude", prompt, cwd, sid)) {
  res.write(JSON.stringify(ev) + "\n");
}
```

</div>

<div>

<div class="tag good">With it</div>

```ts
// the core holds "some runtime"
const result = await runtime.ask(request);
if (result.ok) reply(result.text);
```

</div>

</div>

<div class="incode">In code</div>

```ts
export interface AgentRuntime {
  readonly id: string;                          // "claude-cli", "codex-cli", …
  capabilities(): Capabilities;
  ask(req: TurnRequest, opts?: { onProgress?: (p: Progress) => void }): Promise<TurnResult>;
}
```

## One turn's input `TurnRequest` {#p-request}

Everything an agent needs to answer one message. {.what}

| Field | What it is |
|---|---|
| `prompt` | The user's message for this turn. |
| `workspace` | The folder (or container, or remote machine) the agent works in. |
| `policy` | What the agent is allowed to do. See [Policy](./core-building-blocks#p-policy). |
| `sessionId` | Optional. The runtime's own session id, used to continue earlier turns. Taken from the [Session](./core-building-blocks#p-session). |
| `tools` | Optional. Your own functions the agent may call. See [AppTool](./core-building-blocks#p-tool). |
| `signal` | Cancels the turn: the user clicked Stop, the browser disconnected, or a timeout fired. |

<div class="incode">In code</div>

```ts
export type TurnRequest = {
  prompt: string;
  workspace: Workspace;
  policy: Policy;
  sessionId?: string;                 // the runtime's session id, from Session.sessionId
  tools?: Record<string, AppTool>;
  signal: AbortSignal;
};

export type Workspace = { path: string };
```

## One turn's output `TurnResult` {#p-result}

The complete answer to one turn, or a clear failure. {.what}

A result is either `ok: true` or `ok: false`, and TypeScript makes callers check which before reading the text. A failure still carries any text the agent produced before it stopped, in `partialText`.

On success, `text` is the agent's final message. Agents often write a few messages in one turn ("Let me check the files…", then the real answer). The adapter keeps the last one as the answer and records the tool calls it made along the way in `toolCalls`.

`sessionId` is optional in both cases. A runtime that can't continue conversations never returns one, and a turn can fail before the runtime assigns one. See [Session](./core-building-blocks#p-session).

<div class="incode">In code</div>

```ts
export type TurnResult =
  | { ok: true;  text: string; toolCalls: ToolCallRecord[]; usage?: Usage; sessionId?: string }
  | { ok: false; reason: FailureReason; detail: string; partialText: string; sessionId?: string };

export type ToolCallRecord = { callId: string; tool: string; summary: string; ok?: boolean; result?: string };
export type Usage = { inputTokens: number; outputTokens: number };
```

## Why a turn failed `FailureReason` {#p-failure}

A fixed list of failure kinds, so callers can react without reading error text. {.what}

Each kind calls for a different response. `unauthenticated` means "show a login prompt" or "alert ops". `rate_limited` means "try later or use another runtime". `cancelled` means nothing went wrong. The human-readable wording belongs to whoever shows the error, not to the adapter.

<div class="compare">

<div>

<div class="tag bad">Without it</div>

```ts
// adapter writes UI text, caller parses it
yield { type: "error", message:
  `${msg}\n→ Not logged in? Run \`codex login\`.` };

if (err.message.includes("codex login")) …
```

</div>

<div>

<div class="tag good">With it</div>

```ts
// adapter reports a kind, caller decides
return { ok: false, reason: "unauthenticated", … };

if (r.reason === "unauthenticated") showLogin();
```

</div>

</div>

<div class="incode">In code</div>

```ts
export type FailureReason =
  | "not_installed"     // the CLI isn't on PATH
  | "unauthenticated"   // no valid login
  | "rate_limited"      // subscription or API limit hit
  | "cancelled"         // the signal fired
  | "crashed";          // anything else
```

## What the agent may do `Policy` {#p-policy}

Permissions decided by your app, translated into CLI flags by each adapter. {.what}

Agents can edit files and run commands. Whether they may is a business decision: a code-review job should be read-only, a "fix this bug" job may write. The core states the decision once, in its own terms. Each adapter knows how to express it for its CLI.

<div class="compare">

<div>

<div class="tag bad">Without it</div>

```ts
// security policy lives in a comment
// To let it edit files, add:
// "--permission-mode", "acceptEdits"
const args = ["-p", prompt, ...];
```

</div>

<div>

<div class="tag good">With it</div>

```ts
// core decides, adapter translates
const policy = { write: "deny", shell: "deny" };
// inside the Claude adapter only:
...policyToClaudeFlags(policy)
```

</div>

</div>

<div class="incode">In code</div>

```ts
export interface Policy {
  write: "allow" | "deny";   // edit files in the workspace
  shell: "allow" | "deny";   // run commands
}
```

## What a runtime can do `Capabilities` {#p-capabilities}

Each runtime declares which features it supports, so the core checks for a feature instead of a vendor name. {.what}

<div class="compare">

<div>

<div class="tag bad">Without it</div>

```ts
// the core now knows a vendor name
if (runtime.id === "claude-cli") {
  showContinueChatButton();
}
```

Every new runtime means finding and editing these checks.

</div>

<div>

<div class="tag good">With it</div>

```ts
// the core asks about the feature
if (runtime.capabilities().resume) {
  showContinueChatButton();
}
```

A new runtime declares its flags and the core already handles it.

</div>

</div>

The adapter only reports facts ("I can't continue a conversation"). The core decides what to do about them: pick another runtime, start each turn fresh, or return an error.

| Flag | Question it answers | What the core does |
|---|---|---|
| `resume` | Can it continue an earlier conversation? | Before a turn: prefer it for multi-turn chats and offer "continue" in the UI. After a turn, a returned `sessionId` already says it worked. |
| `usageReporting` | Does it report token counts? | Show usage or enforce budgets only when it does. |

Only add a flag when the core makes a decision based on it.

<div class="incode">In code</div>

```ts
export interface Capabilities {
  resume: boolean;
  usageReporting: boolean;
}

// declared by each adapter, e.g. ClaudeCliRuntime:
capabilities() { return { resume: true, usageReporting: true }; }
```

## Conversation memory `Session` {#p-session}

One ongoing conversation in your app: your id for it, the runtime it's pinned to, and that runtime's own session id. {.what}

Turn 1: "Read `billing.ts`." Turn 2: "Add a comment to the function you just read." Turn 2 only works if the agent remembers turn 1.

A session has two ids. `id` is yours: your server issues it and your callers use it. `sessionId` is the runtime's: the Claude and Codex CLIs create their own session on the first turn and return its id, which you pass back as `--resume <sessionId>` to continue. Your session wraps the runtime's session. The core stores the runtime's `sessionId` and hands it back on the next turn, without ever looking inside it.

`sessionId` is optional. It's empty before the first turn, and stays empty for runtimes that can't continue conversations, whose turns each start fresh. A runtime's session id only works with that runtime, which is why a session stays pinned to one runtime (section 06).

<div class="compare">

<div>

<div class="tag bad">Without it</div>

```ts
// the browser holds the CLI's own id
let sessionId = null;
body: JSON.stringify({ agent, prompt, sessionId })
```

</div>

<div>

<div class="tag good">With it</div>

```ts
// your session wraps the runtime's session
const s = await sessions.get(id);
const r = await runtime.ask({ ...req, sessionId: s?.sessionId });
await sessions.save({ id, runtime: runtime.id,
                      sessionId: r.sessionId ?? s?.sessionId });
```

</div>

</div>

<div class="incode">In code</div>

```ts
export type Session = {
  id: string;            // your app's id, issued by your server
  runtime: string;       // pinned on the first turn
  sessionId?: string;    // the runtime's own session id; absent until it returns one
};

export interface SessionStore {
  get(id: string): Promise<Session | undefined>;
  save(session: Session): Promise<void>;
}
```

## Live updates `Progress` {#p-progress}

Optional updates while a turn runs, for callers that show activity to a person. {.what}

A chat UI wants to show "reading `billing.ts`…" while the agent works. A background job doesn't care. So progress is an optional callback, and the core passes it along without reading it. It's deliberately small: enough for a status display, not a full event log. If you need an audit trail, use `TurnResult.toolCalls`.

<div class="incode">In code</div>

```ts
export type Progress =
  | { kind: "message"; text: string }
  | { kind: "tool"; tool: string; summary: string };
```

## Your own functions `AppTool` {#p-tool}

A function from your app that the agent may call during a turn, such as looking up a customer. The core defines what the tool is; each adapter decides how it reaches the agent. {.what}

An `AppTool` has a description (the model reads it to decide when to call the tool), an input schema, and the function itself. That's all the core knows.

Getting the tool to the agent depends on the runtime. A subscription-powered CLI agent runs its own tool loop in a separate process. It can't see a JavaScript function in your app, and it never pauses to hand a tool call back to you. The only way in is MCP: the adapter exposes your tools as an MCP server for the turn, and the CLI calls back into your app (section 05). An API-key runtime has no such limit: the AI SDK takes tools directly and runs them in your process.

| Runtime | Who runs the agent loop | How `AppTool` reaches it |
|---|---|---|
| `ClaudeCliRuntime` (subscription) | The `claude` process | Per-turn MCP endpoint + `--mcp-config` |
| `CodexCliRuntime` (subscription) | The `codex` process | MCP, configured the way Codex expects |
| `AiSdkRuntime` with `claudeSubscription` | The `claude` process, underneath | MCP, through `ClaudeCliRuntime` |
| `AiSdkRuntime` with an API key | The AI SDK, in your process | Converted to AI SDK `tool()` objects |

<div class="compare">

<div>

<div class="tag bad">Without it</div>

```ts
// the core builds MCP config: now tied to CLIs
const mcp = await startMcpServer({ lookupCustomer });
await runtime.ask({ ...req,
  mcpConfig: mcp.config, allowedTools: mcp.allowed });
```

An API-key runtime would have to accept an MCP config it doesn't need.

</div>

<div>

<div class="tag good">With it</div>

```ts
// the core passes plain tools; the adapter delivers them
await runtime.ask({ ...req, tools: { lookupCustomer } });
```

The CLI adapter turns them into MCP. The AI SDK adapter passes them directly.

</div>

</div>

<div class="incode">In code</div>

```ts
export type AppTool = {
  description: string;
  input: z.ZodObject<any>;
  execute: (args: any) => Promise<unknown>;
};

// defined once, in your app
const lookupCustomer: AppTool = {
  description: "Fetch a customer by email",
  input: z.object({ email: z.string().email() }),
  execute: ({ email }) => customers.findByEmail(email),
};
```
