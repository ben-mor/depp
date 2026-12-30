# D.E.P.P. – Dein Ergebener Planungs Prüfer

Checks Karopapier move plans against the move rules and the real (buggy) crash
behaviour of the server. UI in German, code in English.

## Phases

| Phase | How the page reaches the API | Who can use it |
|---|---|---|
| 1 | Through a small local Node proxy (`server/proxy.mjs`). The page is served by that proxy, so there is no CORS. | Ben only (practically) |
| 2 | A bookmarklet loads the D.E.P.P. from GitHub Pages into the game page `www.karopapier.de/spiele/{id}`. Same origin, so no CORS, no proxy, no key. A `D.E.P.P.` switch shows the game view in place of the page's map. See [bookmarklet](bookmarklet.md). Replaced the userscript (2026-12-14). Phase 1 stays for testing and debugging. | Everyone, with one bookmark |

The logic (map, rules, crash, plan check) and the game view are the same in
both phases. Phase 1 adds login and game list around it; phase 2
puts the game view into the game page.

D.E.P.P. planned nothing up to 0.3.4. Its only writes then: repairing a plan broken by the app's
bug and the matching note tags ([plan-repair](plan-repair.md)), only when the
user clicks its button; and the [autopilot](autopilot.md): it hands
in planned moves up to the move the user chose, only while its button on a
list page is pressed, and keeps its `#depp-…` note tags (0.3.0); a stop for
an error leaves its reason in the note (0.3.2), and the game lists mark the
games with an order (0.3.3) and, in red, those where it stopped for an error
(`#depp-gestoppt-…`, 0.3.4). 0.4.0: the move rules know the server's finish rule for games
without checkpoints (no finish after a start field, [rules](rules.md)), and the
creator's tags in the game's comment switch it off in parts ([limits](limits.md)),
and the map is a plan editor that writes the plan on `Planung speichern`
([planner](planner.md)). 0.4.1: nothing is cached any more, and old storage is tidied
([storage](storage.md)). 0.4.2: the D.E.P.P. sends no Bordfunk any more
([autopilot](autopilot.md), "No Bordfunk"). The wiki page (updated by Ben with 0.4.0,
2026-12-29; the draft `docs/wiki/D.E.P.P..wiki` adds "räumt Altes selbst weg"
of 0.4.1 and drops the Bordfunk of 0.4.2, the live page not yet) introduces the autopilot as "der andere D.E.P.P."
and says how to put him at the wheel: only with an order on the map and the
list page button, at most the ordered moves; an impossible move, used-up moves
or a Bordfunk of someone else give the wheel back. Its "Was er nie tut" keeps:
"Er plant nicht. (Abgesehen von einem Bug in der App, der Planungen kaputt
macht. Dann repariert der D.E.P.P. den Plan, so gut er eben kann.)"

## Why the proxy / bookmarklet

Measured with `probe/cors-probe.mjs` on 2026-12-06: the API sends no
`Access-Control-Allow-Origin` for any origin and only allows the headers
`content-type, authorization`. A page on any other domain cannot read the API.

## Components

| Manifest | Source | Purpose |
|---|---|---|
| [api-client](api-client.md) | `src/api/` | All server calls, one place |
| [storage](storage.md) | `src/storage.js` | Key, settings, pilot state and log in `localStorage`; tidying |
| [map](map.md) | `src/map.js`, `src/colors.js` | Parse map code, field types, Karopapier's colours |
| [rules](rules.md) | `src/rules.js` | Allowed vectors, wall test |
| [crash](crash.md) | `src/crash.js` | Reset point, exactly like the server |
| [plan-check](plan-check.md) | `src/planCheck.js` | Validate a plan, first error |
| [plan-repair](plan-repair.md) | `src/planRepair.js` | Detect / repair plan moves the app eats (respawn points and driven stretches), `#app-plan-…` note tags, on click |
| [planner](planner.md) | `src/planner.js`, `src/ui/gameView.js` | Plan on the D.E.P.P. map: next fields, restarts, undo, save |
| [limits](limits.md) | `src/limits.js`, `src/ui/orderForm.js` | What the game's creator allows: `#keine-deppen`, `#keine-depp-piloten`, `#keine-depp-plaene` in the comment |
| [autopilot](autopilot.md) | `src/autopilot.js`, `src/pilot.js`, `src/pilotLog.js`, `src/push.js`, `src/ui/pilotButton.js`, `src/ui/orderMarks.js` | Hand in planned moves up to a chosen move |
| [targets](targets.md) | `src/targets.js` | Checkpoints and finish: passed, planned, dull |
| [render](render.md) | `src/render.js` | Draw map, grid, lines on a canvas |
| [ui](ui.md) | `src/ui/` | Header, login, game list, game view, settings |
| [proxy](proxy.md) | `server/proxy.mjs` | Phase 1 only |
| [build](build.md) | `scripts/build.mjs` | One HTML file, the bookmarklet script and its install page |
| [bookmarklet](bookmarklet.md) | `src/bookmarklet.js`, `src/pageData.js` | The D.E.P.P. for everyone, loaded from GitHub Pages into karopapier.de |
| [tests](tests.md) | `test/` | Unit tests on saved data and a mock; live checks only by hand |

Shared helpers without a manifest of their own: `src/entries.js` (comparing
and converting move and plan entries: same place, same move, restart, plan
key) and `src/notes.js` (a tag on a new line at the end of the note, cutting
tags out with the line they leave empty), used by plan check, plan repair and
the autopilot.

Before a release: [docs/release-checklist.md](../docs/release-checklist.md).

## Ground rules

- Plain JavaScript (ES modules), no framework. Node 22 for build, proxy and tests.
- Only dependency: `esbuild` (dev only, for bundling).
- The page talks to nothing but the Karopapier API (phase 1: via the proxy, which forwards only `/api/*`).
  The one exception: the [autopilot](autopilot.md) hands in moves with `GET /move.php` and triggers planned crashes with `GET /showmap.php` (bookmarklet; phase 1 through the proxy).
  It also listens to Karopapier's push service (`wss://papa.karopapier.de/socket.io/`, no key, read only) to hear when it is my turn.
- Every request is identifiable: phase 1 `User-Agent: D.E.P.P.`, phase 2 header `X-Client: D.E.P.P.`.
- Colours: only the colours listed in [map](map.md) and [ui](ui.md) are set. Everything else is left to the browser (`color-scheme: light dark`).
- Pure logic (map, rules, crash, plan-check) has no DOM and no network, so Node tests can run it directly.
- **Game and map IDs in the manifests refer to the frozen copies in
  [`test/fixtures/`](../test/fixtures/README.md)**, not to the live games. Plans
  are named `<game>-<version>`, e.g. `150844-c`.

## Open questions

None.
