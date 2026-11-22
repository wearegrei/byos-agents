# Use cases

## Choosing a runtime

The composition root decides which runtimes exist. A core rule decides which one a session uses. The caller only states a preference.

<ol class="steps">
<li><div><strong>Pinned sessions stay pinned.</strong> A Claude session id means nothing to Codex, so an existing session always uses the runtime that started it.</div></li>
<li><div><strong>Preference picks.</strong> For a new session, the user's choice, a workspace default or an org setting decides; otherwise the first registered runtime is used.</div></li>
<li><div><strong>Optional fallback.</strong> For a new conversation only, try the next candidate on <code>not_installed</code>, <code>unauthenticated</code> or <code>rate_limited</code>.</div></li>
</ol>

The core finds runtimes through a `RuntimeRegistry`. It's an interface, like `SessionStore`: the core says what it needs (look a runtime up by id, list them all), and the composition root decides how that's provided (section 10).

<div class="file"><span class="dot core"></span>core/runtime-registry.ts</div>

```ts
export interface RuntimeRegistry {
  get(id: string): AgentRuntime | undefined;
  all(): AgentRuntime[];
}
```

<div class="file"><span class="dot core"></span>core/select-runtime.ts</div>

```ts
export function selectRuntime(reg: RuntimeRegistry, req: { pinned?: string; preferred?: string }): AgentRuntime {
  if (req.pinned) {                                     // existing session: same runtime as before
    const rt = reg.get(req.pinned);
    if (!rt) throw new Error("runtime for this session is no longer available");
    return rt;
  }
  const all = reg.all();                                // new session: preferred, else the first one
  const chosen = all.find((rt) => rt.id === req.preferred) ?? all[0];
  if (!chosen) throw new Error("no runtimes are registered");
  return chosen;
}
```

## Asking

The use case is ordinary async code. No streams, no event switches.

<div class="file"><span class="dot core"></span>core/ask-agent.ts</div>

```ts
export function makeAskAgent(deps: { registry: RuntimeRegistry; sessions: SessionStore }) {
  return async function askAgent(input: {
    prompt: string; workspace: Workspace; policy: Policy;
    session: string;   // your app's session id (Session.id)
    runtime?: string; tools?: Record<string, AppTool>;
    signal?: AbortSignal; timeoutMs?: number; onProgress?: (p: Progress) => void;
  }): Promise<TurnResult> {
    const current = await deps.sessions.get(input.session);
    const runtime = selectRuntime(deps.registry, { pinned: current?.runtime, preferred: input.runtime });

    const signal = input.signal ?? AbortSignal.timeout(input.timeoutMs ?? 5 * 60_000);
    const result = await runtime.ask(
      { prompt: input.prompt, workspace: input.workspace, policy: input.policy,
        sessionId: current?.sessionId, tools: input.tools, signal },
      { onProgress: input.onProgress },
    );

    // pin the runtime; keep the runtime's newest session id, or the previous one if none came back
    await deps.sessions.save({ id: input.session, runtime: runtime.id, sessionId: result.sessionId ?? current?.sessionId });
    return result;
  };
}
```

Switching runtime inside an existing session needs your own copy of the history (a `TranscriptStore` port) to replay or summarise into the new runtime. Without it, a new runtime means a new session.
