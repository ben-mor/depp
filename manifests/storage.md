# storage

`src/storage.js` – everything the browser keeps. `localStorage`, all keys
prefixed with `depp.`. Phase 1 on its own origin (localhost), the bookmarklet on karopapier.de.

## Keys

| Key | Content | Lifetime |
|---|---|---|
| `depp.key` | API key (phase 1 only) | until logout |
| `depp.active` | the `D.E.P.P.` switch on the game page is on (bookmarklet) | until `Vergiss den D.E.P.P.` |
| `depp.user` | `{ id, login }` from `user/check` | until logout |
| `depp.settings` | number of games in the list (default 25) and `simpleMap` (default off), see [ui](ui.md) | until logout |
| `depp.game.{id}` | game view settings: visible lines, layer order, dull / bright checkpoints ([targets](targets.md)) | until logout |
| `depp.pilot.{gameId}` | [autopilot](autopilot.md): `{ since, moved, plan, reached, moves }`: time of the last move in the game at the menu click (Bordfunk check), whether the order made a move (first Bordfunk text), and after each action the saved plan, the entry reached and my move count | until the order stops |
| `depp.pilot.log` | the last 10 log entries of the run `{ t, gameId, name, text }` | until `Vergiss den D.E.P.P.` |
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
