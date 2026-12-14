# D.E.P.P. – Dein Ergebener Planungs Prüfer

Checks Karopapier move plans against the move rules and the real (buggy) crash
behaviour of the server. UI in German, code in English.

## Phases

| Phase | How the page reaches the API | Who can use it |
|---|---|---|
| 1 | Through a small local Node proxy (`server/proxy.mjs`). The page is served by that proxy, so there is no CORS. | Ben only (practically) |
| 2 | As a userscript on the game page `www.karopapier.de/spiele/{id}`. Same origin, so no CORS and no proxy. Shows one line: plan OK or the first error. | Everyone with Tampermonkey/Violentmonkey |
| 2 (planned) | Replaces the userscript: a bookmarklet loads the D.E.P.P. from GitHub Pages into the game page, with a `D.E.P.P.` switch that shows the full game view there. See [bookmarklet](bookmarklet.md). Phase 1 stays for testing and debugging. | Everyone, with one bookmark |

The logic (map, rules, crash, plan check) is the same in both phases. Phase 1
adds the full UI and drawing for debugging; phase 2 only prints the result.

D.E.P.P. only reads. It never edits plans and never makes moves.

## Why the proxy / userscript

Measured with `probe/cors-probe.mjs` on 2026-12-06: the API sends no
`Access-Control-Allow-Origin` for any origin and only allows the headers
`content-type, authorization`. A page on any other domain cannot read the API.

## Components

| Manifest | Source | Purpose |
|---|---|---|
| [api-client](api-client.md) | `src/api/` | All server calls, one place |
| [storage](storage.md) | `src/storage.js` | Key, settings, 24 h cache in `localStorage` |
| [map](map.md) | `src/map.js` | Parse map code, field types, colours |
| [rules](rules.md) | `src/rules.js` | Allowed vectors, wall test |
| [crash](crash.md) | `src/crash.js` | Reset point, exactly like the server |
| [plan-check](plan-check.md) | `src/planCheck.js` | Validate a plan, first error |
| [targets](targets.md) | `src/targets.js` | Checkpoints and finish: passed, planned, dull |
| [render](render.md) | `src/render.js` | Draw map, grid, lines on a canvas |
| [ui](ui.md) | `src/ui/` | Header, login, game list, game view, settings |
| [proxy](proxy.md) | `server/proxy.mjs` | Phase 1 only |
| [build](build.md) | `scripts/build.mjs` | One HTML file, one userscript |
| [bookmarklet](bookmarklet.md) | `src/bookmarklet.js` | Planned: the D.E.P.P. for everyone, loaded from GitHub Pages into karopapier.de |
| [tests](tests.md) | `test/` | Unit tests on saved data and a mock; live checks only by hand |

## Ground rules

- Plain JavaScript (ES modules), no framework. Node 22 for build, proxy and tests.
- Only dependency: `esbuild` (dev only, for bundling).
- The page talks to nothing but the Karopapier API (phase 1: via the proxy, which forwards only `/api/*`).
- Every request is identifiable: phase 1 `User-Agent: D.E.P.P.`, phase 2 header `X-Client: D.E.P.P.`.
- Colours: only the colours listed in [map](map.md) and [ui](ui.md) are set. Everything else is left to the browser (`color-scheme: light dark`).
- Pure logic (map, rules, crash, plan-check) has no DOM and no network, so Node tests can run it directly.
- **Game and map IDs in the manifests refer to the frozen copies in
  [`test/fixtures/`](../test/fixtures/README.md)**, not to the live games. Plans
  are named `<game>-<version>`, e.g. `150844-c`.

## Open questions

None.
