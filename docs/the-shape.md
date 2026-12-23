# The shape

The application owns the interface. Vendors plug into it. {.sub}

<figure>
<div aria-label="Hexagonal diagram: driving adapters on the left call the core; the core calls the AgentRuntime port on the right, implemented by Claude CLI, Codex CLI, AI SDK and fake runtimes; the SessionStore port below." class="diagram" role="img">
<svg viewBox="0 0 760 360" xmlns="http://www.w3.org/2000/svg">
<defs><marker id="ah" markerHeight="7" markerWidth="7" orient="auto-start-reverse" refX="9" refY="5" viewBox="0 0 10 10"><path class="arrowhead" d="M0 0L10 5L0 10z"></path></marker></defs>
<!-- driving -->
<text class="t-driving" font-size="12" font-weight="600" letter-spacing="1.2" x="20" y="40">DRIVING</text>
<rect class="s-driving" height="44" rx="8" stroke-width="1.5" width="140" x="20" y="56"></rect>
<text class="t-fg" font-size="14" text-anchor="middle" x="90" y="83">HTTP / chat UI</text>
<rect class="s-driving" height="44" rx="8" stroke-width="1.5" width="140" x="20" y="116"></rect>
<text class="t-fg" font-size="14" text-anchor="middle" x="90" y="143">Background job</text>
<!-- core hexagon -->
<polygon class="s-core" points="300,60 440,60 500,170 440,280 300,280 240,170" stroke-width="2"></polygon>
<text class="t-core" font-size="12" font-weight="600" letter-spacing="1.2" text-anchor="middle" x="370" y="128">CORE</text>
<text class="t-fg" font-size="15" font-weight="600" text-anchor="middle" x="370" y="156">askAgent()</text>
<text class="t-fg" font-size="14" text-anchor="middle" x="370" y="178">selectRuntime()</text>
<text class="t-muted" font-size="12.5" text-anchor="middle" x="370" y="204">TurnRequest · TurnResult</text>
<text class="t-muted" font-size="12.5" text-anchor="middle" x="370" y="222">Policy · Capabilities</text>
<!-- arrows driving -> core -->
<path class="arrow" d="M160 78 L262 130" marker-end="url(#ah)"></path>
<path class="arrow" d="M160 138 L250 160" marker-end="url(#ah)"></path>
<!-- port label -->
<text class="t-driven" font-size="12" font-weight="600" letter-spacing="1.2" x="540" y="40">AgentRuntime PORT</text>
<rect class="s-driven" height="40" rx="8" stroke-width="1.5" width="160" x="580" y="56"></rect>
<text class="t-fg" font-size="14" text-anchor="middle" x="660" y="81">ClaudeCliRuntime</text>
<rect class="s-driven" height="40" rx="8" stroke-width="1.5" width="160" x="580" y="106"></rect>
<text class="t-fg" font-size="14" text-anchor="middle" x="660" y="131">CodexCliRuntime</text>
<rect class="s-driven" height="40" rx="8" stroke-width="1.5" width="160" x="580" y="156"></rect>
<text class="t-fg" font-size="14" text-anchor="middle" x="660" y="181">AiSdkRuntime</text>
<rect class="s-driven" height="40" rx="8" stroke-dasharray="4 3" stroke-width="1.5" width="160" x="580" y="206"></rect>
<text class="t-fg" font-size="14" text-anchor="middle" x="660" y="231">FakeRuntime (tests)</text>
<path class="arrow" d="M478 135 L576 80" marker-end="url(#ah)"></path>
<path class="arrow" d="M490 155 L576 128" marker-end="url(#ah)"></path>
<path class="arrow" d="M495 175 L576 176" marker-end="url(#ah)"></path>
<path class="arrow" d="M488 195 L576 224" marker-end="url(#ah)"></path>
<!-- bottom ports -->
<rect class="s-driven" height="36" rx="8" stroke-width="1.5" width="110" x="315" y="306"></rect>
<text class="t-fg" font-size="13" text-anchor="middle" x="370" y="329">SessionStore</text>
<path class="arrow" d="M370 280 L370 302" marker-end="url(#ah)"></path>
</svg>
</div>
<figcaption>Arrows show who calls whom. Imports point the other way: every adapter imports the core's types, and the core imports nothing from an adapter.</figcaption>
</figure>

::: info The rule
the core never mentions `claude`, `codex`, argv, NDJSON, MCP or the AI SDK. If a vendor word appears in a core file, something has leaked.
:::
