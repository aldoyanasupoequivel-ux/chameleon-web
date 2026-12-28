# Chameleon Web

Browser-native, domain-agnostic **Generative UI** layer for the **Open Agentic Web (WWAW)**.

Starting from a minimalist canvas with a reactive vector chameleon, a text input, and optional voice capture, Chameleon Web runs a multi-agent runtime directly inside the browser. Instead of returning long walls of text or forcing users through dozens of static screens, it classifies intent and urgency, queries open live data sources or consenting peer agent sites, and streams a strictly **Zod-validated** UI schema (`ChameleonUISchema`) to assemble a bespoke, interactive web application in real time—with zero backend infrastructure.

---

## Core Capabilities

- **Minimalist Multimodal Entry:** Clean landing page with an interactive SVG chameleon (`idle`, `listening`, `thinking`, `ready`, `emergency`, `fallback`), centered text prompt, and browser-native voice dictation (*Web Speech API*).
- **Client-Side Multi-Agent Runtime:** Runs a declarative agent graph (`front_man` orchestrator + specialist agents) entirely in the browser with an instant zero-key Demo mode and optional Bring-Your-Own-Key (BYOK) adapters (`WebLLM`, `OpenAI`, `Gemini`, `OpenRouter`).
- **Safe Generative UI Composition:** Assembles typed, accessible React blocks (`place_grid`, `interactive_map`, `emergency_banner`, `action_checklist`, `cost_calculator`, `countdown_timer`, `download_card`, `summary_card`) validated strictly with **Zod**. Arbitrary LLM-generated HTML or scripts are never injected into the DOM.
- **Adaptive Intent & Urgency Skins:** Morphs color hierarchy, contrast, and layout density automatically across `neutral`, `explore`, `procedure`, and high-contrast `emergency` skins in both Light and Dark themes (WCAG AA contrast, minimum `44x44px` touch targets, vector icons only).
- **Dual Serverless Live Data:** Uses free, zero-key open data providers by default (**OpenStreetMap Nominatim/Overpass** and **Wikimedia Commons**) with an optional visitor BYOK adapter for **Google Maps / Places JS SDK**—always preserving transparent source attribution.
- **WWAW Peer Discovery with Consent:** Discovers and calls external Open Agentic Web peer sites over HTTPS + CORS only after explicit user approval, enforcing local `peer_policy` rules without forwarding visitor credentials.
- **Local-First & Offline PWA:** Persists sessions, interactive component state, peer consent choices, and TTL-cached entities in `IndexedDB` (`chameleon_web_db`), with Service Worker caching for offline resilience.

---

## Open Agentic Web (WWAW) Compliance

Chameleon Web is designed around the [Worldwide Agentic Web MVP specification](https://github.com/cognizant-ai-labs/agentic-web):

- `GET /agent-manifest.json` — Public machine-readable site index with `front_man`, capabilities, `peer_policy`, and `actions.agentTools` served over HTTPS with CORS.
- `GET /networks/chameleon.network.json` — Declarative multi-agent network definition executed in the visitor's browser.
- **WebMCP Local Bridge** — Exposes typed UI state updates (`read_ui_state`, `compose_ui`, `update_ui_patch`) so the runtime can refine the live canvas without losing user progress.
- **Built-in WWAW Inspector (`/inspector`)** — Inspect live manifests, network graph, sanitized WebMCP/peer call traces, and test `ChameleonUISchema` payloads in a Zod sandbox.

---

## Planned Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | Vite, React, TypeScript (strict mode) |
| Styling & Adaptive Themes | Tailwind CSS + CSS Custom Properties (`data-skin`, `data-theme`) |
| Schema Validation | Zod |
| Maps & Media | Leaflet + OpenStreetMap + Wikimedia Commons (optional Google Maps/Places JS SDK BYOK) |
| Icons & Mascot | Lucide React + custom vector SVG |
| Local Persistence & PWA | IndexedDB (`idb`), `vite-plugin-pwa` (Workbox) |
| Testing | Vitest, React Testing Library, `fake-indexeddb`, Playwright |
| Hosting & CI/CD | Cloudflare Pages (or GitHub Pages) + GitHub Actions (HTTPS + CORS) |

---

## Security & Privacy Principles

- **Zero Backend Lock-In:** Static hosting only (`USD 0/month` free tier). No central database storing user prompts or history.
- **BYOK Isolation:** Visitor API keys live strictly in the browser (`sessionStorage` by default, or `IndexedDB` if explicitly enabled). Keys are never logged, exported by default, or sent to peer sites.
- **Strict Rendering Boundary:** All dynamic UI payloads pass through `ChameleonUISchema.safeParse(...)`; `dangerouslySetInnerHTML`, `eval`, and unsafe URL protocols are prohibited.
- **Explicit Peer Consent:** Cross-origin calls to external agent sites require user approval and respect per-origin revocation inside `/settings`.

---

## Roadmap

Built for the **Cognizant Open Agentic Web Challenge** (submission deadline: January 11, 2027, 08:00 AM PT):

- [ ] **Sprint 1 — WWAW Core & Landing:** Vite + React + TS scaffold, `agent-manifest.json`, declarative network, CORS headers, browser runtime (Demo + BYOK), and minimalist text/voice landing page.
- [ ] **Sprint 2 — Generative UI Engine & Peers:** Zod-validated progressive composer, adaptive skins (`neutral`, `explore`, `procedure`, `emergency`), and cross-origin peer consent flow.
- [ ] **Sprint 3 — Live Data, WebMCP & PWA:** Dual place/media connectors, Leaflet map, interactive operational blocks, `IndexedDB` history, and offline PWA support.
- [ ] **Sprint 4 — Polish, Inspector & Submission:** Live conversational canvas refinement, BYOK/privacy controls, WWAW Inspector & Sandbox, QA suite, and demo video.

---

## License

This project is released under the [MIT License](LICENSE).
