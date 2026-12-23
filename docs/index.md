---
layout: home
title: Building BYOS agents with a hexagonal core architecture

hero:
  name: BYOS agents
  text: with a hexagonal core architecture
  tagline: Run Claude Code and Codex on your own subscription, inside your own app, with the vendors kept at the edge.
  image:
    light: /brand/grei-tile-light.svg
    dark: /brand/grei-tile-dark.svg
    alt: GREI
  actions:
    - theme: brand
      text: Start reading
      link: /what-is-byos
    - theme: alt
      text: Jump to custom tools
      link: /custom-tools
---

<div class="home-body">

<p class="byline">By Francisco Garofalo Jerez</p>

How to put Claude Code and Codex, running on your own subscription logins, behind an interface your application owns, so the vendors stay replaceable details at the edge. Claude Code is the worked example throughout; Codex follows the same pattern. [Section 05](./custom-tools) covers the hard part: giving a subscription agent your own tools. {.lede}

## Abstract

Agents become useful inside an application when they can work with its data and actions. Running them on API keys means paying for every token, and agents use a lot of tokens. A Claude or ChatGPT subscription costs a flat monthly fee, but it only works through the vendor's own agent, such as the `claude` CLI.

This guide shows how to use that agent from your own application. The app runs the official CLI in headless mode on the subscription login, and puts it behind a **hexagonal core**: the core defines one port, `AgentRuntime`, and its own types for requests, results, sessions and permissions. Each CLI is an adapter built from small parts: an environment list, a transport, a codec that translates the CLI's output into the Vercel AI SDK's standard stream format, and a shared collector that turns it into one result. Because the CLI runs its own tool loop, your app's tools reach it through a per-turn MCP server, secured with a one-time token.

The result is an agent that costs a flat fee, runs in the harness its model was built alongside, and stays replaceable: switching to an API-key runtime, adding Codex, or testing with a fake are all changes at the edge, not in the core.

## Contents

1. [What a BYOS agent is](./what-is-byos)
2. [Why use a BYOS agent](./why-byos)
3. [The shape](./the-shape)
4. [The core's building blocks](./core-building-blocks)
5. [Adding your own tools](./custom-tools)
6. [Use cases](./use-cases)
7. [Anatomy of a CLI adapter](./cli-adapter)
8. [Callers: UI and jobs](./callers)
9. [Vercel AI SDK](./vercel-ai-sdk)
10. [Wiring and tests](./wiring-and-tests)
11. [Conclusion](./conclusion)

</div>
