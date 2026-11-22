# Contributing

Thanks for helping improve the guide. Typo fixes, clearer explanations, corrections and new examples are all welcome.

## Where things live

| Path | What it is |
|---|---|
| `docs/*.md` | One page per section of the guide |
| `docs/index.md` | Home page: hero, abstract, contents |
| `docs/.vitepress/config.mts` | Site title, sidebar order, search, link previews |
| `docs/.vitepress/theme/custom.css` | Colors and the custom blocks described below |

## Writing conventions

- **Code** goes in fenced blocks with a language: ` ```ts `, ` ```bash `, ` ```json `, or ` ```text ` for ASCII diagrams.
- **Callouts:** `::: info Title` for rules and recommendations, `::: warning Title` for things that can go wrong. Close with `:::`.
- **Paragraph styles:** add `{.sub}` (subtitle), `{.keyline}` (key takeaway) or `{.what}` (one-line definition) at the end of a paragraph.
- **Labels above code:** `<div class="incode">In code</div>`, or `<div class="file"><span class="dot driven"></span>adapters/claude-cli/codec.ts</div>`. Dot colors match the layers: `core` (teal), `driven` (amber, adapters the core calls), `driving` (violet, callers).
- **Before / after:** wrap two `<div>`s in `<div class="compare">`, each starting with `<div class="tag bad">Without it</div>` or `<div class="tag good">With it</div>`. Leave blank lines around Markdown inside HTML.
- **Sequences** (`<ol class="seq">`), the adapter pipeline and the hexagon diagram are plain HTML. Edit them as HTML.
- Link to other pages with `./page-name` or `./page-name#anchor`.

## Facts that go stale

Prices, plan names, CLI flags and billing rules change. If you update one, add or update the source link and the "checked in" date next to it.

## Before opening a pull request

Run `pnpm docs:build`. CI runs the same build on every pull request and only deploys from `main`.
