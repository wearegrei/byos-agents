# Callers: UI and jobs

Driving adapters translate their world into a call to `askAgent`. {.sub}

## Chat UI with live progress

```ts
const ac = new AbortController();
req.on("close", () => ac.abort());                 // browser left: stop the CLI
res.writeHead(200, { "content-type": "application/x-ndjson" });

const result = await askAgent({
  prompt: body.prompt, session: body.session, runtime: body.runtime,
  workspace, policy: defaultPolicy, signal: ac.signal,
  onProgress: (p) => res.write(JSON.stringify(p) + "\n"),
});
res.end(JSON.stringify({ type: "result", ...result }) + "\n");
```

## Background job

```ts
const result = await askAgent({
  prompt: "List risky changes in this diff as JSON: [{file, line, risk}]",
  session: crypto.randomUUID(),                      // a one-off session
  workspace: { path: checkoutPath },
  policy: { write: "deny", shell: "deny" },
  timeoutMs: 10 * 60_000,                            // no browser to cancel it
});
if (!result.ok) {
  if (result.reason === "unauthenticated") alertOps("agent login expired");
  return;
}
const risks = RiskList.parse(JSON.parse(result.text)); // validate free text
```

| Concern | Decision |
|---|---|
| Timeouts | Required for jobs. A stuck CLI otherwise runs forever and uses quota. |
| Structured output | Ask for JSON in the prompt, validate, retry once with the parse error. |
| Concurrency | Each turn is a process, and subscriptions have rate limits. Put a small semaphore per runtime in front. |
