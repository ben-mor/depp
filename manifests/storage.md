# storage

`src/storage.js` – everything the browser keeps. `localStorage`, all keys
prefixed with `depp.`. Phase 1 on its own origin (localhost), the bookmarklet on karopapier.de.

## Keys

| Key | Content | Lifetime |
|---|---|---|
| `depp.key` | API key (phase 1 only) | until logout |
| `depp.active` | the `D.E.P.P.` switch on the game page is on (bookmarklet) | until `Vergiss den D.E.P.P.` |
| `depp.user` | `{ id, login }` from `user/check` | until logout |
| `depp.settings` | number of games in the list (default 25), `simpleMap` (default off) and `numberSize` (font size of the move numbers in CSS pixels, 1–40, default 3), see [ui](ui.md) | until logout |
| `depp.game.{id}` | game view settings: visible lines, layer order, dull / bright checkpoints ([targets](targets.md)) | until logout |
| `depp.pilot.{gameId}` | [autopilot](autopilot.md): `{ since, moved, plan, reached, moves }`: time of the last move in the game at the menu click (Bordfunk check), whether the order made a move (first Bordfunk text), and after each action the saved plan, the entry reached and my move count | until the order stops |
| `depp.pilot.log.{YYYY-MM-DD}` | the log of the run, one key per (local) day: `{ n: { gameId: name }, e: [[secondsSinceMidnight, gameId, code, data], …] }`, oldest entry first; codes and texts in `src/pilotLog.js` ([autopilot](autopilot.md), "The log"). About 30 characters an entry with the names (measured: 1 000 entries in 50 games, 30 K); a round rewrites only today's key. Kept: today and the 7 calendar days before (the oldest entry is at most 7 days 23:59 old; Ben, 2026-12-28), pruned at the first write of a day; from 75 % of the site's space on (counted with the page's own data) also the oldest days before today, until below. If a write still fails: the oldest other days go first, then the older half of today | 7 days, or until `Vergiss den D.E.P.P.` |
| `depp.pilot.log` | the log of 0.3.3 and before (one key, texts); moved into the day keys as code `-1` and removed on the first read or write | — |
| `depp.pilot.logView` | the log view of the pilot button: `short` (default), `all` or `status` ([autopilot](autopilot.md)) | until `Vergiss den D.E.P.P.` |
| `depp.push` | `off`: the [autopilot](autopilot.md) opens no push connection (turted) and only polls; set by hand, e.g. for the mock run | until `Vergiss den D.E.P.P.` |
| `depp.cache.map.{gameId}` | `{ savedAt, data: { night, code } }` map code of a day map | 24 h |

Username and password are never stored. In phase 1 the user enters only the key.

## What is cached and what is not

- Cached 24 h: the map code of day maps.
- Always fresh: game list, moves, plan, `possibles`, player names and colours.
  Names and colours come with the moves in the same call, so caching them saves nothing.
- Night maps are never cached: their map code changes with every move.

## Functions

- `getKey() / setKey(key)`
- `getSettings() / saveSettings(settings)`
- `getGameSettings(gameId) / saveGameSettings(gameId, settings)`
- `cacheGet(name) / cacheSet(name, data)` – returns `null` when older than 24 h
- `isActive() / setActive(on)` – the bookmarklet's switch
- `clearCache()` – the "Cache leeren" button in the standalone settings
- `clearAll()` – logout, and `Vergiss den D.E.P.P.` in the bookmarklet: removes every `depp.*` key, nothing else

Every access is wrapped in try/catch. If storage is blocked (private window),
the app still works for the session, it only forgets on reload.
