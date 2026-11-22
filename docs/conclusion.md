# Conclusion

What to take away, and what this guide leaves open. {.sub}

A BYOS agent gives your app two things that are hard to get otherwise: a flat cost for heavy agent use, and a harness its model already knows well. The price is that you don't control the agent's loop, its tools or its output format. The hexagonal core is how you keep control anyway.

## The ideas that matter most

- **Your core owns the vocabulary.** `AgentRuntime`, `TurnRequest`, `TurnResult`, `Session` and `Policy` describe what your app needs. No vendor name, CLI flag or library type appears in the core.
- **Adapters are small and mostly shared.** Each vendor needs an environment list, a codec and a runtime class. The transport and the collector are written once, because every codec speaks the same standard format.
- **Don't invent formats.** The codecs output the AI SDK's stream parts, so the collector, streaming and AI SDK integration all come from one translation per vendor.
- **Your tools go in through MCP.** The harness never hands tool calls back to you, so your app serves its tools to the CLI for each turn, behind a one-time password, with each tool pre-approved by name.
- **Everything is testable without an agent.** Replayed CLI output tests the adapters; a `FakeRuntime` tests the core.

## What to keep an eye on

- **Terms and billing can change.** Subscriptions are priced for people, and vendors decide how headless and third-party use is treated. Because the agent sits behind a port, moving to an API-key runtime is a change in `main.ts`, not a rewrite.
- **The code here is illustrative.** CLI flags, the MCP SDK and the AI SDK's types change between versions. Check them against what you install before relying on any snippet.
- **Some topics are out of scope.** Logging the CLI in on a server, isolating workspaces in containers, and a full Codex adapter follow the same patterns but aren't covered in detail.

Let the vendors do what they're best at, the model and its harness, and keep what makes your product yours in a core they can't reach. {.keyline}
