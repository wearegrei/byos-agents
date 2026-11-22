# Building BYOS agents with a hexagonal core architecture

A field guide to running agent CLIs like Claude Code and Codex **headlessly, on your own subscription**, inside your own app, without letting any vendor leak into your core.

Written by **Francisco Garofalo Jerez**.

**Read it:** on the GitHub Pages site for this repo, or in [`docs/`](docs).

## What it covers

1. What a BYOS (bring your own subscription) agent is
2. Why use one: a flat fee instead of per-token billing, and the harness the model knows best
3. The shape: a hexagonal core with ports and adapters
4. The core's building blocks: `AgentRuntime`, `TurnResult`, `Session`, `Policy`, `Capabilities`, …
5. **Adding your own tools to a subscription agent** through a per-turn MCP bridge
6. Use cases: runtime registry and selection
7. Anatomy of a CLI adapter: environment, transport, codec, collector
8. Callers: chat UI and background jobs
9. Vercel AI SDK integration
10. Wiring and tests, without a subscription in CI
11. Conclusion

## Before you ship

Running an agent CLI with your own login is fine for your own use. Before you offer subscription login to *other* people in a product, read the vendor's terms of service and usage policies. Prices, plan names and how headless use is billed change; check the vendor's current pages.

## Contributing

Corrections and improvements are welcome. Every page has a "Suggest a change to this page" link at the bottom. See [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
pnpm install
pnpm docs:dev     # live preview at http://localhost:5173
pnpm docs:build   # what CI runs on every pull request
```

## License

[MIT](LICENSE) © 2026 Francisco Garofalo Jerez
