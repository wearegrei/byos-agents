# Vercel AI SDK

It can sit on either side of the core. Keep your own types in the middle. {.sub}

| Placement | What it is | Verdict |
|---|---|---|
| Behind the port | `AiSdkRuntime implements AgentRuntime`, calling `generateText` with a model you choose | Recommended |
| In front of the core | HTTP adapter emits the AI SDK UI message stream, the frontend uses `useChat` | Recommended |
| As the whole interface | Core depends on AI SDK types directly | Fine for experiments; the vendor becomes your schema |

## AI SDK on your subscription

The AI SDK's Anthropic provider calls the API directly, which only accepts API keys. A subscription works only through Anthropic's own clients. To combine them, give `AiSdkRuntime` a custom model whose `doGenerate` runs your CLI adapter:

```text
generateText({ model: claudeSubscription(...) })
  └─ doGenerate()  →  ClaudeCliRuntime.ask()  →  localProcess  →  claude -p  →  subscription login
```

<div class="file"><span class="dot driven"></span>adapters/ai-sdk-subscription/provider.ts</div>

```ts
export function claudeSubscription(runtime: AgentRuntime, workspace: Workspace, policy: Policy): LanguageModelV2 {
  return {
    specificationVersion: "v2", provider: "claude-subscription", modelId: "claude-code-cli", supportedUrls: {},
    async doGenerate(options) {
      const r = await runtime.ask({
        prompt: lastUserText(options.prompt),        // the CLI keeps history; send only the new message
        sessionId: readSessionId(options.providerOptions), workspace, policy,
        signal: options.abortSignal ?? new AbortController().signal,
      });
      if (!r.ok) throw new Error(`${r.reason}: ${r.detail}`);
      return {
        content: [{ type: "text", text: r.text }], finishReason: "stop", warnings: [],
        usage: { inputTokens: r.usage?.inputTokens, outputTokens: r.usage?.outputTokens, totalTokens: undefined },
        providerMetadata: { claudeSubscription: { sessionId: r.sessionId ?? null } },
      };
    },
    async doStream() { throw new Error("TODO"); },
  };
}
```

## What changes when the model is a CLI agent

- **AI SDK `tools` are ignored.** The AI SDK runs tools only when the model stops and asks. The CLI never stops; it runs its own loop. Pass tools through `TurnRequest.tools` so the adapter exposes them over MCP (section 05).
- **History stays in the CLI.** Send the newest message and the runtime's `sessionId`, not the whole message array.
- **The codecs already speak the AI SDK's format.** Section 07 has every codec emit AI SDK stream parts, with tool parts marked `providerExecuted: true` so the AI SDK doesn't try to run `Read` or `Bash` itself.

## Two ways to stream

The core never reads a stream directly. There are two separate streaming paths, and both start from the same codec output:

```text
                         ┌──▶ collector ──▶ onProgress + TurnResult   (your core, path 1)
transport ──▶ codec ──parts
                         └──▶ doStream ──▶ streamText / useChat       (direct AI SDK use, path 2)
```

### Path 1 · Your app streams to a user, through the core

The core streams through the `onProgress` callback, and gets the `TurnResult` when the turn ends. While the turn runs, the user sees messages and tool calls appear through `onProgress`. When it ends, `askAgent` resolves with the complete result: the final answer, `ok`, `sessionId` and `usage`. This is the main way the guide streams (section 08).

```ts
const result = await askAgent({
  prompt, session, workspace, policy,
  onProgress: (p) => res.write(JSON.stringify(p) + "\n"),   // streamed to the browser live
});
res.end(JSON.stringify(result));                              // the final answer
```

### Path 2 · Code that calls the AI SDK directly

`doStream` belongs to the `claudeSubscription` model. It only matters when some code calls the AI SDK itself instead of going through the core:

```ts
const { textStream } = streamText({ model: claudeSubscription(...), prompt });
for await (const chunk of textStream) { ... }
```

`streamText` calls the model's `doStream`, which must return a stream of AI SDK parts. The codecs in section 07 already produce exactly that, so `doStream` is just the transport plus the codec, with no extra mapping:

```ts
async doStream(options) {
  const lines = localProcess.run(argv, cwd, env, options.abortSignal);
  return { stream: ReadableStream.from(decodeClaude(lines)) };   // codec output = what doStream must return
}
```

There's no collector on this path, because the AI SDK does its own collecting.
