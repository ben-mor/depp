# storage

`src/storage.js` – everything the browser keeps. `localStorage`, all keys
prefixed with `depp.`. Phase 1 only; the phase 2 userscript stores nothing.

## Keys

| Key | Content | Lifetime |
|---|---|---|
| `depp.key` | API key (phase 1 only) | until logout |
| `depp.user` | `{ id, login }` from `user/check` | until logout |
| `depp.settings` | UI colours and number of games in the list (default 25), see [ui](ui.md) | until logout or reset |
| `depp.game.{id}` | game view settings: visible lines, layer order, dull / bright checkpoints ([targets](targets.md)) | until logout |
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
- `clearCache()` – the "Cache leeren" button in settings
- `clearAll()` – logout, removes every `depp.*` key

Every access is wrapped in try/catch. If storage is blocked (private window),
the app still works for the session, it only forgets on reload.
