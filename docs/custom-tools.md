# Adding your own tools to a subscription agent

The part that makes BYOS agents useful inside a real app. {.sub}

Calling an agent is the easy part. An agent becomes useful in your app when it can use your data and your actions: look up a customer, open a ticket, query your database. With an API key, adding tools is a standard feature. With a subscription, the obvious way doesn't work. This section walks through why, and how to get around it.

<div class="act">Part 1</div>

## How tools normally work

Here is a tool in the Vercel AI SDK, using an API key:

<div class="file"><span class="dot driving"></span>with an API key</div>

```ts
const result = await generateText({
  model: anthropic("claude-sonnet-5-5"),          // API key, billed per token
  tools: {
    lookupCustomer: tool({
      description: "Fetch a customer by email",
      inputSchema: z.object({ email: z.string().email() }),
      execute: async ({ email }) => customers.findByEmail(email),   // runs in YOUR process
    }),
  },
  stopWhen: stepCountIs(5),
  prompt: "Is jane@acme.com on the paid plan?",
});
```

What happens when you run it:

<ol class="seq">
<li><span class="who user">User</span><div>Asks: "Is jane@acme.com on the paid plan?" Your app passes the question to <code>generateText</code> as the <code>prompt</code>.</div></li>
<li><span class="who sdk">AI SDK</span><div>Sends the prompt and the tool <em>descriptions</em> to the model: name, description, input schema. The <code>execute</code> function never leaves your process.</div></li>
<li><span class="who agent">Model</span><div>Decides it needs the tool and <strong>stops</strong>, replying with a request: "call <code>lookupCustomer({ email: "jane@acme.com" })</code>".</div></li>
<li class="key"><span class="who sdk">AI SDK</span><div>Runs your <code>execute</code> function in your process, with access to your database.</div></li>
<li><span class="who sdk">AI SDK</span><div>Sends the result back to the model.</div></li>
<li><span class="who agent">Model</span><div>Writes the final answer, which your app shows to the user: "Yes, Jane is on the Pro plan."</div></li>
</ol>

This works because the agent loop runs in your process. The model only proposes tool calls; your code carries them out. {.keyline}

<div class="act">Part 2</div>

## Where it breaks with a subscription

A subscription can't be used by calling the API directly. It only works through the vendor's own client, here the `claude` CLI. So a BYOS agent always runs inside that client. Put that model in the same code:

<div class="file"><span class="dot driven"></span>with your subscription</div>

```ts
const result = await generateText({
  model: claudeSubscription(...),                 // runs `claude -p` underneath
  tools: { lookupCustomer },                      // ← silently ignored
  prompt: "Is jane@acme.com on the paid plan?",
});
```

::: info What is `claudeSubscription`?
A custom AI SDK model that runs the `claude` CLI underneath, so `generateText` uses your subscription instead of an API key. Here, all you need to know is that the `claude` CLI does the work. [Section 09, Vercel AI SDK](./vercel-ai-sdk), explains how it's built.
:::

<ol class="seq">
<li><span class="who user">User</span><div>Asks the same question: "Is jane@acme.com on the paid plan?"</div></li>
<li><span class="who sdk">AI SDK</span><div>Calls the provider, which starts <code>claude -p "Is jane@acme.com on the paid plan?"</code>. A command line can carry text, but not a JavaScript function, so <code>lookupCustomer</code> is left behind.</div></li>
<li><span class="who agent">claude CLI</span><div>Starts its own agent loop with its own built-in tools: Read, Edit, Bash, WebFetch and others.</div></li>
<li class="fail"><span class="who agent">claude CLI</span><div>Looks for a way to answer. There is no <code>lookupCustomer</code>. It might search the workspace with grep, or reply "I don't have access to your customer data."</div></li>
<li class="fail"><span class="who agent">claude CLI</span><div>Even if it knew the tool existed, it would try to run it <em>itself</em>. It never pauses to hand a tool call back to your code.</div></li>
<li><span class="who sdk">AI SDK</span><div>Receives only the final text. Your <code>execute</code> function was never called.</div></li>
</ol>

The reason is that you're not using a bare model any more. You're using an **established harness**: Claude Code or Codex, a complete agent with its own loop, tools, permissions and memory. The subscription comes with that harness. You get its tools, and you can only add your own through the extension points it provides.

|  | API model | Subscription harness |
|---|---|---|
| Who runs the agent loop | Your process (the AI SDK) | The `claude` / `codex` process |
| Does the model pause for tool calls? | Yes, and returns them to you | No, the harness runs them itself |
| Where tools run | In your process | Inside the harness |
| How you add a tool | Pass it in `tools` | Only through the harness's extension points |

::: warning Don't work around it by taking the login token.
The subscription's credentials are stored on disk or in the Keychain, and it's tempting to call the API with them directly. That isn't a supported use of a subscription, and it can break at any time or get the account flagged.
:::

<div class="act">Part 3</div>

## The way around it: MCP

Both Claude Code and Codex support **MCP** (Model Context Protocol) servers. MCP is a standard way for a program to say "here are my tools, call them like this". It's the extension point both harnesses provide for adding tools.

So instead of handing your function to the model, you put it behind an MCP server *inside your app*, and tell the harness where to find it. The loop stays in the CLI, but when the CLI calls your tool, the call comes back to your process.

<ol class="seq">
<li><span class="who user">User</span><div>Asks the same question: "Is jane@acme.com on the paid plan?" Your app calls the agent with that prompt and <code>lookupCustomer</code> in <code>tools</code>.</div></li>
<li><span class="who app">Your app</span><div>Starts a small MCP endpoint for this turn on <code>http://127.0.0.1:&lt;random port&gt;/mcp</code>, exposing <code>lookupCustomer</code>.</div></li>
<li><span class="who app">Your app</span><div>Starts <code>claude -p ...</code> with <code>--mcp-config</code> pointing at that endpoint, and <code>--allowedTools mcp__app__lookupCustomer</code>.</div></li>
<li><span class="who agent">claude CLI</span><div>Connects to the endpoint and asks which tools it offers. It now has <code>mcp__app__lookupCustomer</code> next to its built-in tools.</div></li>
<li><span class="who agent">claude CLI</span><div>The model decides to call it, and the CLI sends the call to your endpoint.</div></li>
<li class="key"><span class="who app">Your app</span><div>Receives the call and runs your <code>execute</code> function, in your process, with access to your database.</div></li>
<li><span class="who app">Your app</span><div>Returns the result to the CLI as text.</div></li>
<li><span class="who agent">claude CLI</span><div>Continues its loop and writes the final answer, which your adapter reads from stdout as usual.</div></li>
<li><span class="who app">Your app</span><div>Closes the endpoint when the turn ends.</div></li>
</ol>

The harness keeps its loop. MCP lets it call back into your app, and that's how your tools get in. {.keyline}

<div class="act">Part 4</div>

## Build the bridge

The bridge is one function, `serveToolsForTurn`. It sets up a tiny server inside your app so the `claude` CLI can call your tools. The CLI can't call your JavaScript functions directly, but it can talk to an MCP server over HTTP. So for each turn, your app briefly becomes an MCP server:

```text
claude CLI  ──HTTP──▶  little server inside your app  ──▶  your lookupCustomer() function
```

Here is what the function does, one step at a time. The complete code follows the steps.

### Step 1 · Put your tools on an MCP server

```ts
const mcp = new McpServer({ name: "app", version: "1.0.0" });

mcp.registerTool("lookupCustomer",
  { description: "Fetch a customer by email", inputSchema: { email: z.string() } },
  async (args) => {
    const customer = await customers.findByEmail(args.email);   // your real code
    return { content: [{ type: "text", text: JSON.stringify(customer) }] };
  });
```

Think of it as a menu: "I have a tool called `lookupCustomer`, it takes an email, here's what it does." When the CLI orders from the menu, your function runs. MCP sends results back as **text**, which is why the customer object goes through `JSON.stringify`.

In the real bridge you don't write one `registerTool` call per tool. It loops over the `AppTool`s it receives and registers each one, using the tool's `description`, `input` schema and `execute` function.

### Step 2 · Create a password for this turn

```ts
const token = randomBytes(24).toString("hex");   // e.g. "9f2c71ab…"
```

This needs some explaining, because it's the part people usually skip.

**The problem.** While a turn runs, your app has a server open at, say, `http://127.0.0.1:54321/mcp`. Anything that sends a request there runs your tools, and `lookupCustomer` reads your customer database. `127.0.0.1` keeps out other *computers*, but not other *programs on the same computer*: a script from a dodgy npm package, another user's process, or a web page in a browser probing local ports. Your app needs a way to tell "the CLI I just started" apart from "anything else".

**The fix: a one-time password.**

<ol class="seq">
<li><span class="who app">Your app</span><div>Creates a random password: <code>9f2c71ab…</code></div></li>
<li><span class="who app">Your app</span><div>Gives it <em>only</em> to the CLI it starts for this turn, inside <code>--mcp-config</code>.</div></li>
<li><span class="who agent">claude CLI</span><div>Includes it in every request to your server: <code>Authorization: Bearer 9f2c71ab…</code></div></li>
<li class="key"><span class="who app">Your app</span><div>Checks it on every request. Match: run the tool. No match: refuse with <code>401</code>.</div></li>
</ol>

It works like a hotel key card. Reception (your app) makes a new card for one guest (the CLI) and tells the door (the server) to open only for that card. Anyone else who tries the door is refused. When the guest checks out (the turn ends), the card stops working.

**Why a new password every turn.** Each turn gets a new password and a new port, and both disappear when the turn ends. Even if a password leaked, it would only work for a few minutes, on a server that no longer exists afterwards.

### Step 3 · Listen only on this machine, on any free port

```ts
http.listen(0, "127.0.0.1");
```

- **`127.0.0.1`** means only programs on this computer can connect. Nothing on the network can reach it.
- **Port `0`** means "operating system, give me any free port". Two turns running at the same time each get their own port and never clash.

### Step 4 · Check the password on every request

```ts
if (req.headers.authorization !== `Bearer ${token}`) {
  return res.writeHead(401).end();   // wrong or missing password: refuse
}
transport.handleRequest(req, res);   // correct: let MCP handle it
```

No password, no tools.

### Step 5 · Give back what the CLI needs

```ts
return {
  config:  '{"mcpServers":{"app":{"type":"http","url":"http://127.0.0.1:54321/mcp",
             "headers":{"Authorization":"Bearer 9f2c71ab…"}}}}',
  allowed: ["mcp__app__lookupCustomer"],
  close:   () => { /* stop the server */ },
};
```

- **`config`**: the server's address and password, in the format `--mcp-config` expects.
- **`allowed`**: the tool names for `--allowedTools`, so headless mode doesn't refuse them. Part 5 explains this in detail.
- **`close`**: shuts the server down when the turn ends.

### How does the CLI know to send the password?

It doesn't know anything about the password. It just follows the config you give it. It helps to split the CLI into two parts:

```text
claude CLI
├── the model (Claude, on Anthropic's servers)  → decides "call lookupCustomer"
└── the MCP client (code in the CLI program)    → actually sends the HTTP request
```

The **model** never sees the token. It only knows a tool called `mcp__app__lookupCustomer` exists and decides to call it. The **MCP client**, ordinary code inside the CLI, makes the HTTP request, and that's where the token is added.

The MCP config has a `headers` field for each server, meaning "attach these HTTP headers to every request you send to this server". It's a generic feature, like setting headers in `curl` or `fetch`:

```ts
"app": {
  "type": "http",
  "url": "http://127.0.0.1:54321/mcp",
  "headers": { "Authorization": "Bearer 9f2c71ab…" }
}
```

So the CLI reads the config when it starts, sees "server `app`: this URL, with these headers", and adds those headers to every request it sends there. It doesn't know the value is a password. It copies it into each request, and your server does the checking.

Other runtimes follow the same idea with their own config syntax. Codex configures MCP servers in its `config.toml`, with its own options for headers or bearer tokens; check its docs for the exact names. That difference stays inside each adapter. The token check on your server is the same for all of them.

### The complete function

<div class="file"><span class="dot driven"></span>adapters/claude-cli/mcp-bridge.ts</div>

```ts
export async function serveToolsForTurn(tools: Record<string, AppTool>) {
  // Step 1: put the tools on an MCP server
  const mcp = new McpServer({ name: "app", version: "1.0.0" });
  for (const [name, t] of Object.entries(tools)) {
    mcp.registerTool(name, { description: t.description, inputSchema: t.input.shape }, async (args) => ({
      content: [{ type: "text", text: JSON.stringify(await t.execute(args)) }],
    }));
  }

  // Step 2: a password for this turn
  const token = randomBytes(24).toString("hex");

  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await mcp.connect(transport);

  // Step 4: check the password on every request
  const http = createServer((req, res) => {
    if (req.headers.authorization !== `Bearer ${token}`) return res.writeHead(401).end();
    transport.handleRequest(req, res);
  });

  // Step 3: this machine only, any free port
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  const port = (http.address() as AddressInfo).port;

  // Step 5: what the CLI needs
  return {
    config: JSON.stringify({ mcpServers: { app: { type: "http", url: `http://127.0.0.1:${port}/mcp`,
                                                   headers: { Authorization: `Bearer ${token}` } } } }),
    allowed: Object.keys(tools).map((n) => `mcp__app__${n}`),
    close: () => { http.close(); mcp.close(); },
  };
}
```

### Safer on shared machines: pass a file, not text

The function above returns the config, password included, as text that ends up as a command-line argument. On a shared server, other users can see a process's command-line arguments with `ps`. To avoid that, write the config to a temporary file only your user can read, pass the file's path to `--mcp-config`, and delete the file when the turn ends:

```ts
const file = join(tmpdir(), `mcp-${randomUUID()}.json`);
await writeFile(file, config, { mode: 0o600 });   // readable by your user only
// argv: "--mcp-config", file
// in close(): await unlink(file)
```

On your own laptop this matters less. Check that your CLI version accepts a file path for `--mcp-config`.

<div class="act">Part 5</div>

## Wire it into the adapter

The adapter opens the bridge before starting the CLI, adds three flags, and always closes the bridge afterwards. These are the tool-related lines of `ClaudeCliRuntime.ask()`; section 07 shows the whole adapter:

```ts
const bridge = req.tools ? await serveToolsForTurn(req.tools) : undefined;   // open
try {
  const argv = [
    "claude", "-p", req.prompt, "--output-format", "stream-json", "--verbose",
    ...(bridge ? [
      "--mcp-config", bridge.config,               // where your tools are
      "--strict-mcp-config",                       // ignore other MCP servers on this machine
      "--allowedTools", bridge.allowed.join(","),  // pre-approve them for headless mode
    ] : []),
  ];
  return await collect(decodeClaude(this.transport.run(argv, ...)), opts?.onProgress);
} finally {
  bridge?.close();                                 // close, even if the turn failed
}
```

| Flag | Why it's needed |
|---|---|
| `--mcp-config` | Tells this one CLI process where your MCP endpoint is. Nothing is saved, so other `claude` runs never see it. |
| `--strict-mcp-config` | Without it, the CLI also loads MCP servers from the user's settings and the project's `.mcp.json`, so turns would depend on whatever is configured on the machine. |
| `--allowedTools` | Pre-approves your tools, because headless mode can't ask anyone. Explained below. |

### Finding a tool vs being allowed to use it

`allowed: ["mcp__app__lookupCustomer"]` is about **permission**, not about finding the tool. In Claude Code, those are two separate steps:

| Flag | What it does | Without it |
|---|---|---|
| `--mcp-config` | The CLI **finds** your server and sees its tools | The tool doesn't exist for the agent |
| `--allowedTools` | The CLI is **allowed** to call them without asking | The agent sees the tool, tries to call it, and gets refused |

### Why permission is needed

Claude Code asks before running anything that could have side effects: editing files, running commands, and calling MCP tools. In the terminal you'd see a prompt like "Allow `lookupCustomer`? (y/n)".

In headless mode (`claude -p`) there's nobody at the keyboard to answer, so any tool that needs approval is **refused automatically**. In the stream output, the refusal shows up as a `tool_result` with `is_error: true`. `--allowedTools` answers the question in advance: "these tools are approved, don't ask."

### Where the name comes from

Claude Code names MCP tools `mcp__<server>__<tool>`:

```text
mcp__   app   __   lookupCustomer
        │          │
        │          └─ the tool name you registered: mcp.registerTool("lookupCustomer", …)
        └─ the server's key in the config: { "mcpServers": { "app": … } }
```

The bridge builds the list from your tools, so you never type the names by hand:

```ts
allowed: Object.keys(tools).map((name) => `mcp__app__${name}`)
// { lookupCustomer, createTicket } → ["mcp__app__lookupCustomer", "mcp__app__createTicket"]
```

And the adapter passes it as one flag:

```ts
--allowedTools mcp__app__lookupCustomer,mcp__app__createTicket
```

### Why list each tool instead of allowing everything

- **It approves only your tools.** The CLI's built-in tools (Edit, Bash…) stay governed by your `Policy`, so approving your tools doesn't also let the agent run shell commands.
- **The approval is exact.** If a name is wrong, the tool gets refused instead of something unexpected being allowed.

Claude Code may also accept `mcp__app` to approve every tool from that server; check the docs for your version. Listing names is clearer either way.

Codex supports MCP servers too, but configures them, and their approvals, through its own config file rather than per-run flags. A `CodexCliRuntime` does the same job with different wiring, and that difference stays inside its adapter.

<div class="act">Part 6</div>

## Try it by hand first

Before wiring it into your app, check that the CLI picks up your tool. Start the bridge from a small script, print its config, then run:

```bash
claude -p "Is jane@acme.com on the paid plan?" \
  --mcp-config '<printed config>' --strict-mcp-config \
  --allowedTools mcp__app__lookupCustomer \
  --output-format stream-json --verbose
```

In the output, look for an `assistant` line with a `tool_use` block named `mcp__app__lookupCustomer`, followed by a `tool_result` containing your data.

## When it doesn't work

| What you see | Likely cause |
|---|---|
| The tool call shows up as refused or failed | The tool isn't in `--allowedTools`, or the name doesn't match `mcp__app__<name>` exactly. |
| The agent never mentions the tool | The CLI couldn't connect: wrong URL or port, missing token header, or the bridge closed too early. |
| The agent has tools you didn't give it | `--strict-mcp-config` is missing, so the machine's own MCP servers were loaded. |
| The agent calls the tool at the wrong times | The description is vague. It's the only thing the model reads to decide when to use the tool. |
| Ports stay open after turns | `close()` isn't in a `finally` block, so failures skip it. |

::: warning Treat the endpoint as an entry point into your app.
Any local process with the token can call these tools while the turn runs. Validate inputs inside `execute`, and don't expose destructive actions without checks of their own.
:::
