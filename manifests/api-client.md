# api-client

`src/api/` – the only place that talks to the server.

## Transports

| File | Phase | Base URL | Identification | Auth |
|---|---|---|---|---|
| `transportProxy.js` | 1 | same origin as the page (the proxy) | proxy sets `User-Agent: D.E.P.P.` | header `X-Auth-Key` |
| `transportSameOrigin.js` | 2 | `https://www.karopapier.de` (page runs there) | header `X-Client: D.E.P.P.` | the user's login cookie; key not needed |

The build picks the transport. Everything above this layer is the same.
Browsers do not allow setting `User-Agent` from page code, hence the header in phase 2.

## Calls used

| Function | Request | Used for |
|---|---|---|
| `checkUser()` | `GET /api/user/check` | validate key, get own `id`, `login`, `color` |
| `listGames(limit)` | `GET /api/games?mine=1&limit={limit}` | game list; `limit` from settings, default 25 |
| `getGame(id, withMap)` | `GET /api/games/{id}?players=1&moves=1` (`&mapcode=1` when `withMap`: every load for the view and the pilot's decision; not the pilot's load after an action) | moves, players, colours, `zzz`, `planned-moves`, `possibles`, map code |
| `getMap(mapId)` | `GET /api/maps/{mapId}?mapcode=true` | map code |
| `deleteKey()` | `DELETE /api/key` | only on logout, if the user agrees |
| `savePlan(id, entries)` | `PUT /api/planned-moves/{id}`, body `[{x, y, xv, yv}, …]` (values as strings, as in the docs) | [plan-repair](plan-repair.md), only on the user's click |
| `saveNote(id, text)` | `PUT /api/notes/{id}`, body `{ "text": "…" }` | [plan-repair](plan-repair.md) note tags, only on the user's click |

For the [autopilot](autopilot.md), both transports (phase 1 through the proxy with the key; replies are HTML; only the status counts, not 2xx → `ApiError`):

| Function | Request | Used for |
|---|---|---|
| `move(id, {x, y, xv, yv}, msg)` | `GET /move.php?GID=…&xpos=…&ypos=…&xvec=…&yvec=…[&movemessage=…]` | hand in one move |
| `chooseStart(id, {x, y}, msg)` | `GET /move.php?GID=…&startx=…&starty=…[&movemessage=…]` | hand in the start field |
| `crash(id)` | `GET /showmap.php?GID=…` | let the server do a planned crash |
| `listNotes()` | `GET /api/notes` | all my notes `[{ id, text }]` (shape as in KaroAPI4J), to find games with an order |
| `saveNote(id, text)` | as above | give an order, count down, stop |

No other endpoints. No writes except `deleteKey`, the two plan-repair writes and the autopilot's.
Writes send `Content-Type: application/json`.

Phase 2 (bookmarklet) uses only `getGame` (like phase 1) and `checkUser()`. `checkUser` is needed there to know which player is
"me" (`id`); it works with the login cookie.

## Tests

Unit tests use a mock transport that answers from files in `test/fixtures/`.
No test calls the server. See [tests](tests.md).

## Response facts (from samples, 2026-12-06)

- `user/check`: `{ id, login, color, dran, activeGames, ... }`
- `games?mine=1`: list of `{ id, name, map: {id, name, cps}, zzz, next: {id, name}, blocked, finished, ... }`. `blocked` = days the `next` player has been on turn.
- `games/{id}`: `{ id, name, map, zzz, crashallowed, startdirection, players: [{ id, name, color, status, moves, motion, possibles?, checkedCps, missingCps }], planned-moves?, notes? }`.
  `color` is hex without `#`.

## Errors

- `401`: key invalid → clear key, back to login, message `Der Key ist ungültig.`
- Network error / other status: message `Server nicht erreichbar (Status N).`, nothing cached.

## Functions

`createClient({ transport, getKey }) -> { checkUser, listGames, getGame, getMap, deleteKey, savePlan, saveNote }`
Transports take `(path, { method, key, body })`; `body` is a JSON string or absent.
Each returns parsed JSON or throws `ApiError { status, message }`.
