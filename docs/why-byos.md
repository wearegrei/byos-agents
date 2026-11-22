# Why use a BYOS agent

Two reasons: you pay a flat fee instead of per token, and you get the agent the model knows best. {.sub}

<div class="act">Reason 1</div>

## A flat monthly fee instead of a per-token bill

Agents use a lot of tokens. Every step of the loop sends the conversation, the files the agent has read and the tool results back to the model. A single coding turn can easily process hundreds of thousands of tokens. On an API key you pay for every one of them. On a subscription you pay a fixed monthly price, within usage limits.

Prices as reported in November 2026:

| Plan | Price | Usage | Pays for itself above |
|---|---|---|---|
| Pro | $20 / month | Base limits | ≈ $0.67 / day of API-equivalent use |
| Max | $100 / month | 5× Pro | ≈ $3.33 / day |
| Ultra (formerly Max 20x) | $200 / month | More than Max | ≈ $6.67 / day |

For comparison, the API is priced per million tokens (input / output): Sonnet 5.5 at $2 / $10, Opus 5.5 at $4 / $20. So the Max plan's $3.33 a day is roughly what you'd spend on one million input tokens and 130,000 output tokens of Sonnet 5.5, or half that with Opus 5.5. An agent that works through a few real tasks a day goes past that quickly.

::: info What heavy users report
one developer who tracked about 10 billion tokens of Claude Code use over eight months estimated $15,000 at API rates, against roughly $800 paid for Max. That's about 95% less. It's a single, self-reported case, but it shows the scale of the difference for agent-heavy work.
:::

The saving depends on how much you use it:

- **Daily, agent-heavy use** (coding, reviews, background jobs): the subscription is usually far cheaper.
- **Occasional use** (a few hours a week): API-equivalent use may only be $20–40 a month, and paying per token can be cheaper than Max.
- **Bursty or unlimited workloads**: subscriptions have 5-hour and weekly limits; the API doesn't. A BYOS app should handle `rate_limited` and fall back to an API-key runtime (section 06, `selectRuntime`).

To decide for your own workload, price one month of real usage logs at API rates and compare that with the plan price. Tools that read Claude Code's local logs can do this for you.

<div class="act">Reason 2</div>

## The agent the model knows best

A model on its own only produces text. What makes it an agent is the *harness* around it: the loop, the tools, how files are read and edited, how context is managed when it gets long, how permissions work. Building a good harness is a lot of work, and small details matter: how a tool is described, how an edit is applied, what gets kept when the context fills up.

Claude Code is made by the same company as the model. The people tuning the model and the people building the harness work on them together, run them together in their evaluations, and improve them release after release. The model is used to its own harness: its tools, its prompts, its way of working. When you use the CLI, you get that pairing exactly as it was designed.

Benchmarks that test the same model in different harnesses suggest this fit matters:

| Benchmark | Model | In Claude Code | In another harness |
|---|---|---|---|
| CORE-Bench | Opus 4.5 | 78% | 42% (Smolagents) |
| Terminal Bench 2.0 | Opus 4.6 | 74.7% | 59.6% (an early LangChain harness) |

The same model scored far higher in the harness it was built alongside. Treat the exact numbers with care: they come from secondary reports, other reports on Terminal Bench point the other way, and these results mix two effects (how good the harness is, and how well the model fits it). Anthropic hasn't published how much of the model's training happens inside Claude Code. The direction is still clear enough to matter.

You could spend months building your own agent loop and still be behind. With a BYOS agent you start with a harness that thousands of engineers already use every day, built by the same people who made the model, and you spend your time on your own product instead. {.keyline}

Section 05 covers how to give that harness your own tools, which is what turns it from a coding assistant into part of your app.

## Sources

Checked in November 2026. Most are third-party, so confirm prices and policies with Anthropic. {.sub}

- Plan prices: [gravity.fast](https://gravity.fast/blog/claude-pricing-explained/), [suprmind.ai](https://suprmind.ai/hub/claude/pricing/claude-max-pricing/), [theaicareerlab.com](https://theaicareerlab.com/blog/claude-pricing-plans-explained)
- API prices: [aipricing.guru](https://www.aipricing.guru/anthropic-pricing/), [pecollective.com](https://pecollective.com/tools/anthropic-api-pricing/)
- Subscription vs API, break-even and the 10-billion-token case: [buildthisnow.com](https://www.buildthisnow.com/blog/guide/development/claude-code-max-plan-vs-api), [ksred.com](https://www.ksred.com/claude-code-pricing-guide-which-plan-actually-saves-you-money/), [DEV Community](https://dev.to/neverpaytwice/claude-code-subscription-or-api-work-it-out-from-your-own-logs-2883)
- Model–harness fit: [ML6 (CORE-Bench)](https://www.ml6.eu/en/blog/inside-the-claude-agents-sdk-lessons-from-the-ai-engineer-summit), [Addy Osmani](https://addyosmani.com/blog/agent-harness-engineering/), ["Model-Harness-Fit"](https://x.com/nicbstme/status/2051131906327212298), [Anthropic on harness design](https://claude.com/it/resources/articles/harnessing-claudes-intelligence)
