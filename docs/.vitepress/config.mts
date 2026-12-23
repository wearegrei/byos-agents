import { defineConfig } from "vitepress";

// Set by the GitHub Pages workflow, e.g. "/byos-agents/". Defaults to "/" locally.
const base = (process.env.DOCS_BASE ?? "/") as `/${string}/` | "/";
// "owner/repo", set automatically inside GitHub Actions.
const repo = process.env.GITHUB_REPOSITORY;

const title = "Building BYOS agents with a hexagonal core architecture";
const description =
  "How to run Claude Code and Codex headlessly on a subscription inside your own app, with a hexagonal core, custom tools over MCP, and the Vercel AI SDK.";

export default defineConfig({
  base,
  title: "BYOS Agents",
  titleTemplate: ":title · BYOS Agents",
  description,
  lang: "en",
  cleanUrls: true,
  lastUpdated: true,
  head: [
    ["link", { rel: "preconnect", href: "https://fonts.googleapis.com" }],
    ["link", { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" }],
    [
      "link",
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap",
      },
    ],
    // GREI brand: dark tile below 32 px, night-surface as the theme colour.
    ["link", { rel: "icon", type: "image/svg+xml", href: `${base}brand/grei-tile-dark.svg` }],
    ["meta", { name: "theme-color", content: "#141019" }],
    ["meta", { name: "author", content: "Francisco Garofalo Jerez" }],
    ["meta", { property: "article:author", content: "Francisco Garofalo Jerez" }],
    ["meta", { property: "og:type", content: "article" }],
    ["meta", { property: "og:title", content: title }],
    ["meta", { property: "og:description", content: description }],
    ["meta", { name: "twitter:card", content: "summary_large_image" }],
  ],
  markdown: {
    theme: { light: "github-light", dark: "github-dark" },
  },
  themeConfig: {
    // Wordmark in headers, per the GREI logo guidelines.
    logo: { light: "/brand/grei-wordmark-ink.svg", dark: "/brand/grei-wordmark-white.svg", alt: "GREI" },
    nav: [
      { text: "Guide", link: "/what-is-byos" },
      { text: "Custom tools", link: "/custom-tools" },
    ],
    sidebar: [
      {
        text: "Why",
        items: [
          { text: "01 · What a BYOS agent is", link: "/what-is-byos" },
          { text: "02 · Why use a BYOS agent", link: "/why-byos" },
        ],
      },
      {
        text: "The architecture",
        items: [
          { text: "03 · The shape", link: "/the-shape" },
          { text: "04 · The core's building blocks", link: "/core-building-blocks" },
          { text: "05 · Adding your own tools", link: "/custom-tools" },
          { text: "06 · Use cases", link: "/use-cases" },
          { text: "07 · Anatomy of a CLI adapter", link: "/cli-adapter" },
          { text: "08 · Callers: UI and jobs", link: "/callers" },
        ],
      },
      {
        text: "Putting it together",
        items: [
          { text: "09 · Vercel AI SDK", link: "/vercel-ai-sdk" },
          { text: "10 · Wiring and tests", link: "/wiring-and-tests" },
          { text: "11 · Conclusion", link: "/conclusion" },
        ],
      },
    ],
    outline: { level: [2, 3], label: "On this page" },
    search: { provider: "local" },
    ...(repo && {
      editLink: {
        pattern: `https://github.com/${repo}/edit/main/docs/:path`,
        text: "Suggest a change to this page",
      },
      socialLinks: [{ icon: "github", link: `https://github.com/${repo}` }],
    }),
    // Horizontal lockup in footers, per the GREI logo guidelines.
    footer: {
      message: `<span class="grei-lockup"><img class="light-only" src="${base}brand/grei-lockup-horizontal-light.svg" alt="GREI"><img class="dark-only" src="${base}brand/grei-lockup-horizontal-dark.svg" alt="GREI"></span>Released under the MIT License.`,
      copyright: "Written by Francisco Garofalo Jerez",
    },
  },
});
