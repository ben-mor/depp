# tests

`test/` – Node's built-in test runner (`node --test`). No test framework.
**No test calls the server.** All tests run against saved files.

## Data

| Folder | Content | In git |
|---|---|---|
| `test/fixtures/games/` | 34 games (16 CCC games, one per ZZZ value; Ben's games incl. `planned-moves` and `possibles`) | yes |
| `test/fixtures/maps/` | 5 maps, the map image of 12138 | yes |
| `test/fixtures/plans/` | versions of Ben's plans, named `<game>-<version>` | yes |
| `test/fixtures/snapshots/` | the game as it was when plan `<game>-<version>` was downloaded (since 2026-12-10) | yes |
| `test/fixtures/user/` | user check, game list, dran list | yes |
| `samples/` | Everything fetched so far, incl. 500 CCC games (25 MB). Raw material for picking fixtures. | no |

Every fixture and its expected result is listed in
[`test/fixtures/README.md`](../test/fixtures/README.md). Plans are not
private; the only thing that must never land in a fixture is an API key.

## New fixtures

Ben can build a game for a specific case (map, moves, plan) and send its ID.
`DEPP_KEY=… npm run fetch-fixture -- <gameId>` (manual) stores the game, the
current plan as the next version and, for night maps, the stored map directly
in `test/fixtures/`. Frozen games and maps are never overwritten; a repeated
download adds a snapshot next to the new plan instead, so downloads do not
break tests. Then the expected result goes into the fixture README and
into `planCheck.test.mjs`.

## Unit tests (`npm test`)

| File | Checks |
|---|---|
| `map.test.mjs` | field types, outside = wall, map size |
| `rules.test.mjs` | 9 vectors, no `(0,0)`, corner case `f w / w f`, wall hits; `legalMoves` = `possibles` in 151045; checkpoints off: no finish after a start field along the line, and `legalMoves` = `possibles` in 152454-a, 152503-a/b, 152504-a/b, 152506-a, 152508-a (issue #3) |
| `crash.test.mjs` | all 908 crashes in the fixture games, incl. Ben 151045 move 112 → (103, 85); 4 admin relocations skipped |
| `planCheck.test.mjs` | the fixture plans ([fixtures](../test/fixtures/README.md)); a plan starting at the reset point of a crash not yet recorded; ZZZ 0 restart without a `(0, 0)` step; restart on a start field dropped by re-saving with their expected results; checkpoints off: from the start onto the finish is a vector error (152503-a); plus small hand-made maps for each message; a game never planned (152533-a: no `planned-moves` key) |
| `targets.test.mjs` | targets in order with rows / columns; touched by the line, not by relocations; only the last target of a move counts; finish only after all checkpoints; passed = `checkedCps` and finish = ranked players in all fixture games; dull by default when passed, saved choice wins; without checkpoints their fields are floor and only the finish counts (152503, 152506) |
| `planRepair.test.mjs` | eaten / at-risk detection and repair on `152393-a/b/c`, `151588-a/b`, `151226-a/b`, `152508-a–d` (also without a crash, across laps, unclear with two routes, route fields in the tag), the app's save model (`scripts/lib/appSave.mjs`) against 152453 a–f, 151226, 152508, no repair for `151045-b`, hand-made two-lane maps, crash number N, note tags added / removed, writes only on click and only when nothing changed meanwhile (mock transport) |
| `night.test.mjs` | beam model on 151410, 151317, 150844: every lit cell explained, none wrongly lit (for the later night-map project) |
| `autopilot.test.mjs` | autopilot logic on the 152454 fixtures: order and stop tags, stop kinds, menu entries, Bordfunk check, decision move / crash / stop; 151457 and 151452 (ZZZ 0) (manifest: autopilot) |
| `pilot.test.mjs` | whole autopilot orders on a simulated 152454 (`scripts/lib/simGame.mjs`), note writes, Bordfunk texts; the move into the finish on 151045-c (quiet, the parked entry); the load after a move without the map, no `moved`; the monthly check of left-behind pilot entries |
| `pilotLog.test.mjs` | the pilot log: every code reads back as the text it stands for, day keys and names, pruning to 7 calendar days, UTC days in any time zone, the daily space check (✖ from 50 %, all game settings and then days dropped from 75 %), moving the 0.3.3 log |
| `orderMarks.test.mjs` | the marks in the game lists: which notes give which mark (orders, unclear orders, stop tags; 151452-b) |
| `push.test.mjs` | turted push (fake WebSocket and timers): `yourTurn`, or `otherMoved` with me as next; the frames of `152503-probe.jsonl` replayed: IDENT with the login, a turn for every "my turn"; reconnect with growing delay, not after `close()`; garbage frames ignored |
| `planner.test.mjs` | next fields (free, doomed, hidden), the crash search, the restart after a dead end with ZZZ 2 and ZZZ 0, start fields (152533-a), the plan to the wall (152454), undo/redo, saving (`[]`, changed on the server) |
| `limits.test.mjs` | the creator's tags in the comment (152508's plain comment, case, longer tags, the map creator's JSON); the pilot stops where it's forbidden (stop tag `verboten`, log code 22); `#keine-depp-plaene`: the pilot drives a plan the check rejects, and stops when the server refuses |
| `apiClient.test.mjs` | mock transport: key header, limit parameter, 401 handling, every game load with its map (no cache), `tidy` (old map cache, game settings after 30 days, `seen`); settings defaults (game limit, simplified map, move-number size 3 px, kept between 1 and 40) |
| `gameList.test.mjs` | sorting of the `Dran` column |
| `bookmarklet.test.mjs` | page colours (`rgb(…)` → API format), game id from the path, player colours from the `Farben` cells, Karopapier's map colours per letter and cell edge, normal and pinned bookmark |

## Manual scripts (never run automatically)

- `DEPP_KEY=… node scripts/move-test.mjs <gameId>`: in a test game where Ben is alone, chooses a start field, moves (first move with a Bordfunk), drives into a wall and lets the server crash (`showmap.php` or Ben in the browser); `f` sends a refused move. Waits for Enter before every write. Game states to `test/fixtures/live/<id>-NN-*.json`, HTML replies to `samples/move-test/`. Results: [autopilot](autopilot.md).
- `node scripts/turted-probe.mjs "<login>" [minutes] [--livelog] [--eio=4]`: listens to Karopapier's push service (no key, no writes besides the handshake, IDENT and JOIN) and prints the events, while Ben moves by hand. Frames to `samples/turted/`. Results: [autopilot](autopilot.md), "Push (turted)".
- `DEPP_KEY=… node scripts/find-finish-map.mjs [max]`: loads the map list and up to `max` day maps with checkpoints (codes cached in `samples/maps/`, 300 ms apart), and lists maps where the finish can be reached without touching a checkpoint field. For the open question in [targets](targets.md) (checkpoints off).
- `DEPP_KEY=… node scripts/save-test.mjs <gameId>`: what the app's save does with plans that repeat driven moves (issue #1). Needs a new game on map 1 with a history driven by hand (listed in the script). Per scenario a–d it writes a plan through the API, waits while Ben saves it in the app, loads it again and compares with `scripts/lib/appSave.mjs`. Files `test/fixtures/live/<id>-before.json`, `<id>-<x>-sent.json`, `<id>-<x>-saved.json`.
- `npm run fetch-fixture -- <gameId>`: with `DEPP_KEY`, stores one game as a new fixture (see above).
- `npm run check-samples`: runs crash and move checks over everything in `samples/` and `test/fixtures/games/` and prints a summary. Offline. Last run: 508 games, 16,453 crashes, 310,027 moves, 0 mismatches.
- `node scripts/mock-server.mjs`: serves `dist/depp.html` on port 8053 and answers `/api/*` from the fixtures. Any key except `falsch` logs in. For trying the UI without the real server. Also serves the saved game page at `/spiele/{id}` and `dist/pages/` at `/pages/` for trying the bookmarklet (see [bookmarklet](bookmarklet.md)). For the [autopilot](autopilot.md): the saved list pages at `/spiele/` and `/dran/`, `/move.php` and `/showmap.php` on the in-memory game (`scripts/lib/simGame.mjs`), `/api/notes`, and `GET /mock/live/{name}?plan=…` to load a live fixture with a plan.
- `npm run check-live`: with `DEPP_KEY`, loads all own games from the server (one request at a time) and runs the same checks plus plan-check. Started by hand only.

## Results so far (prototype, 2026-12-06, 503 games)

| Check | Count | Mismatch |
|---|---|---|
| Crash reset points | 16,391 | 13, all `Ich werde von Didi versetzt` (admin relocation, not the algorithm) |
| Real moves through rules / wall test | 310,975 | 0 wall-test errors. 3,239 special entries: finish / drop-out moves to `P` and "ausgestiegen" |
| `possibles` (151045, own turn) | 9 | 0 |

So the checks must skip:
- crash entries whose `msg` contains `versetzt` (when comparing the prediction; they still count as crashes in the history),
- moves to a `P` field or to column 0 with vector `(0,0)` (finished or removed),
- entries with message `Ich bin ausgestiegen`.
