# What a BYOS agent is

A **bring-your-own-subscription** agent app doesn't call a model API itself. It starts an official agent CLI in headless mode (`claude -p` or `codex exec`) and reads the events it prints. The CLI is a complete *agent harness*: it runs its own loop, its own tools, and talks to the vendor's servers.

The events come out as **NDJSON**, newline-delimited JSON: text where each line is one complete JSON object.

```json
{"type":"system","session_id":"abc"}
{"type":"assistant","text":"Let me look that up."}
{"type":"result","is_error":false}
```

A normal JSON array can't be parsed until its closing `]` arrives, which would mean waiting for the whole turn. With NDJSON, each line can be parsed as soon as it arrives, so your app can react to every event while the agent is still working. The same format is used again later to stream updates from your server to the browser.

The CLI needs credentials for every request it sends. If `ANTHROPIC_API_KEY` is in its environment, it uses that key and bills the API account. If the key is absent, it falls back to the login you did in the terminal, which is your subscription. Removing the key from the child process's environment is the whole trick.

| Term | Meaning |
|---|---|
| BYOS | Users bring a consumer subscription (Claude Pro/Max, ChatGPT plans). Informal name, not an established category. |
| BYOK | Users bring an API key. Established term, and the opposite of BYOS. |
| Headless mode | The vendors' term for running the CLI non-interactively. |
| Agent harness | The loop around the model: tools, permissions, context, sessions. |
| NDJSON | Newline-delimited JSON: one JSON object per line, so a stream can be read line by line as it arrives. |

::: warning Check the terms before shipping.
Running the CLI on your own machine with your own login is what headless mode is for. Offering subscription login inside a product for other people is a different matter: Anthropic's Agent SDK docs have said third parties may not do this without approval, and OpenAI has its own terms. Read the current versions. The architecture below makes it easy to switch to API billing if you need to.
:::
