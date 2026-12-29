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
| `depp.game.{id}` | game view settings: visible lines, layer order, dull / bright checkpoints ([targets](targets.md)), and `seen`: the last UTC day the D.E.P.P. read or wrote them (written at most once a day) | 30 days after `seen` (`tidy`), all at once from 75 % of the site's space on (the pilot's daily check), or until logout |
| `depp.pilot.{gameId}` | [autopilot](autopilot.md): `{ since, plan, reached, moves }`: time of the last move in the game at the menu click (Bordfunk check), and after each action the saved plan, the entry reached and my move count (a plan that repeats driven moves). Up to 0.4.0 also `moved`, never read; dropped at the next action | until the order stops; left-behind ones (order deleted in the app, game finished or deleted) go at the monthly check |
| `depp.pilot.checked` | `YYYY-MM`: the UTC month of the last monthly check of the `depp.pilot.{gameId}` entries ([autopilot](autopilot.md)) | until `Vergiss den D.E.P.P.` |
| `depp.pilot.log.{YYYY-MM-DD}` | the log of the run, one key per UTC day (since 0.4.1, Ben 2026-12-29: a change of time zone neither splits nor repeats a day; times are shown in local time; keys of 0.4.0 and before were local days, their times show shifted by the zone's offset until they are pruned): `{ n: { gameId: name }, e: [[secondsSinceMidnight, gameId, code, data], …] }`, oldest entry first; codes and texts in `src/pilotLog.js` ([autopilot](autopilot.md), "The log"). About 30 characters an entry with the names (measured: 1 000 entries in 50 games, 30 K); a round rewrites only today's key. Kept: today and the 7 calendar days before (the oldest entry is at most 7 days 23:59 old; Ben, 2026-12-28), pruned at the first write of a day; from 75 % of the site's space on (counted with the page's own data) also the oldest days before today, until below. If a write still fails: the oldest other days go first, then the older half of today | 7 days, or until `Vergiss den D.E.P.P.` |
| `depp.pilot.log` | the log of 0.3.3 and before (one key, texts); moved into the day keys as code `-1` and removed on the first read or write | — |
| `depp.pilot.logView` | the log view of the pilot button: `short` (default), `all` or `status` ([autopilot](autopilot.md)) | until `Vergiss den D.E.P.P.` |
| `depp.push` | `off`: the [autopilot](autopilot.md) opens no push connection (turted) and only polls; set by hand, e.g. for the mock run | until `Vergiss den D.E.P.P.` |
| `depp.cache.map.{gameId}` | up to 0.4.0: the map code of a day map, 24 h. Removed at every start since 0.4.1 (`tidy`) | — |

Username and password are never stored. In phase 1 the user enters only the key.

## Nothing is cached

Every game is loaded fresh with its map (Ben, 2026-12-29). Up to 0.4.0 the
map code of day maps was kept 24 h, one copy per game and never removed when
old: 1.3 MB after a few weeks. A human loads a few games an hour, and the
pilot's load after an action leaves the map out ([autopilot](autopilot.md)),
so the cache was not worth the space.

## Functions

- `getKey() / setKey(key)`
- `getSettings() / saveSettings(settings)`
- `getGameSettings(gameId) / saveGameSettings(gameId, settings)` – both set `seen` to today
- `tidy(now)` – at every start (local UI, bookmarklet) and in the pilot's daily
  check: removes the old map cache (`depp.cache.*`) and game settings not seen
  for 30 days (`GAME_DAYS`); settings without `seen` count as seen today.
- `clearGameSettings()` – all `depp.game.{id}`, at the daily check from 75 % on
- `pilotGames()` – the ids with a `depp.pilot.{gameId}` entry
- `utcDay(ms)` – `YYYY-MM-DD` in UTC
- `isActive() / setActive(on)` – the bookmarklet's switch
- `clearAll()` – logout, and `Vergiss den D.E.P.P.` in the bookmarklet: removes every `depp.*` key, nothing else

Every access is wrapped in try/catch. If storage is blocked (private window),
the app still works for the session, it only forgets on reload.
