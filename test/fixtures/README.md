# Test fixtures

Frozen copies of real Karopapier data, taken on 2026-12-06. File names use the
real game and map IDs. Tests and manifests refer to these files, so the real
games do not have to stay open. Everything is in git; the only thing that must
never be stored here is an API key.

Games fetched with Ben's key also contain `planned-moves`, `notes` and
`possibles` (the latter only for the player whose turn it is).

## Games (`games/<id>.json`)

Format: `GET /api/games/{id}?mapcode=1&players=1&moves=1`.

| ID | With key | What it is | Used for |
|---|---|---|---|
| 44773 | | Karo-F, ZZZ 2, finished | first crash checks |
| 145114 | | map 12138, checkpoints in straight lines | checkpoint colours |
| 151045 | yes | CCC 7, ZZZ 17, Ben | crash chain (Ben, move 112 → 103,85), `possibles` |
| 151457 | yes | CCC 7 (map 13912), ZZZ 0, Ben, 84 moves | ZZZ 0 crash entries in the history that the plan leaves out (autopilot position, `dropPlayed`) |
| 151452 | yes | CCC 7 4.4.3 (Geradeaus), ZZZ 0, Ben, 49 moves | ZZZ 0 crash the app stores without a restart entry (autopilot), a stop tag written by hand (game-list marks) |
| 151104 | | map 13733, full of `T` walls, `night: 0` | "looks dark but is not a night map" |
| 150844 | yes | night map 13629, ZZZ 14 | night lighting, dark squares, plans 150844-a/b/c/d (game file updated 2026-12-06 evening) |
| 151317 | yes | night map 13828 | night lighting, crash light before 2026-11-12 |
| 151410 | yes | night map 13881 | night lighting (explained exactly) |
| 151385 | yes | ZZZ 0, Ben | plan 151385-a with restarts that leave the crash point directly |
| 151446 | yes | ZZZ 0, Ben | plan 151446-a, second ZZZ 0 case |
| 151706 | yes | ZZZ 30, Ben, map 14088 | plan 151706-a: crash in front of a gap of `P` fields |
| 151603 | yes | ZZZ 25, Ben | plans 151603-a/b: same plan, a saved before the last 7 moves |
| 151724 | yes | ZZZ 10, Ben | plans 151724-a/b: same plan, a saved before the last 10 moves |
| 151806 | yes | ZZZ 12, Ben, 3 moves played | plan 151806-a: four planned crashes |
| 151588 | yes | ZZZ 29, Ben | plans 151588-a/b: crash at step 30 back to the start field; b as first saved, a re-saved (restart entry dropped) |
| 152362 | yes | "Crashtest", map 1 (Die Erste), ZZZ 2 | two planned crashes, plan 152362-a |
| 151388 | yes | ZZZ 2, Ben | plan 151388-a starts at the reset point of a crash not recorded yet |
| 152393 | yes | test game, map 2, ZZZ 2, Ben | app bug "respawn point eaten", plans 152393-a/b/c with snapshots (planned repair: manifest in the stash "plan-repair manifests") |
| 152533 | yes | CCC 7, ZZZ 27, Ben, new game, never planned; snapshot 152533-a | a game without a plan: neither `planned-moves` nor `notes` in the game data (not even empty) |
| 151672 | yes | ZZZ 7, 5 players with crashes; snapshot and plan 151672-a | move numbers of past moves: the app says Ben 53 (57 entries, 4 crashes), Foley 54 (60, 6) = `moveCount` |
| 56294 | | CCC, ZZZ 0 | KingT blocked by mAvErICk (2011-08) and by HANSA, admin relocation (2011-12) |
| 56261 | | CCC, ZZZ 0 | admin relocation ("von Didi versetzt") |
| 56270 | | CCC, ZZZ 0 | many crashes, admin relocation |
| 56202, 56254, 56528, 56410, 67429, 56470, 56555, 56439, 56333, 56177, 56138, 56461, 56482 | | CCC, one per ZZZ 1, 2, 3, 4, 5, 6, 7, 8, 14, 15, 17, 57, 123 | crash prediction for every ZZZ |

Expected over all games: 908 crash entries predicted correctly, 0
mismatches; 4 admin relocations (`msg` contains `versetzt`) are skipped.

## Maps (`maps/`)

| File | What it is |
|---|---|
| `1.json` | Die Erste (`/api/maps/1?mapcode=true`) |
| `13629.json`, `13828.json`, `13881.json` | night maps as stored (all `.` except start, finish, checkpoints) |
| `13733.json` | map of 151104 |
| `12138.png` | server image of map 12138 (5 px per cell), source of the checkpoint colours |

Night lighting expected (beam + start 5 × 5 + crash 5 × 5 before 2026-11-15):
151410 1,185/1,185, 151317 816/816, 150844 4,209/4,209, 0 wrongly lit.

## Plans (`plans/<game>-<version>.json`)

Ben's saved plans as they were during the review. All for user 3348 (Ben Mor),
checked against `games/<game>.json`.

| File | Content | Expected result |
|---|---|---|
| `151045-a.json` | from reset point 103,85 along the real moves and on | valid |
| `151045-b.json` | two broken crashes | step 3: crash at step 2, reset point is 53,47 (plan has 105,91) |
| `151045-c.json` | the pilot's last order, with snapshot: the move 49,18 → 48,17 into the finish, then the server's parked entry 0,1 `(0,0)` (rank 2); the pilot stopped with `konfus` (fixed) | the pilot test rewinds it by the two entries |
| `150844-a.json` | 5 steps, step 4 touches a dark cell only at a corner | valid |
| `150844-b.json` | two separate parts, second starts at step 4 | jump at step 4 |
| `150844-c.json` | 28 steps through the narrow part | step 28: vector 2,-3 not possible (from 0,-1) |
| `150844-d.json` | like c up to step 26, then two crashes: the first restart (114,88, step 28) is right, the second is not | step 31: crash at step 30, reset point is 128,79 (plan has 116,83) |
| `151385-a.json` | 79 steps, ZZZ 0, 17 crashes; each restart is the first move away from the crash point, without a `(0, 0)` step | valid |
| `151446-a.json` | 55 steps, ZZZ 0, 4 restarts straight off the crash point | valid |
| `151706-a.json` | 70,73 with 6,-3 at step 73: the only way on is through `P` fields (walls), so a crash; restart at 15,75 | valid |
| `151603-a.json` | 172 entries, starts at 48,271: its first 7 moves were played since (two crashes) | step 89: crash at step 88, reset point 39,124 (plan has 40,127) |
| `151603-b.json` | the same plan saved again, starts at 8,194, end shortened | step 89, same as a |
| `151724-a.json` | 43 entries, starts at 22,4: its first 10 moves were played since | step 30: crash at step 29, reset point 45,15 (plan has 43,13) |
| `151724-b.json` | the same plan saved again, starts at 86,4, end shortened | step 30, same as a |
| `151806-a.json` | 98 entries, four planned crashes | step 95: crash at step 94, reset point 42,48 (plan has 45,45, one entry earlier on its own route) |
| `151588-a.json` | saved twice: the restart on start field 140,53 is gone, step 31 is 139,54 with vector `(0, 0)` | valid |
| `151588-b.json` | the same plan, first save, end shortened: step 31 is the restart 140,53 `(0, 0)`, step 32 is 139,54 with -1,1 | valid |
| `152362-a.json` | two crashes, both restart correctly (17,4 and 21,3) | valid |
| `151388-a.json` | at 41,19 with 4,0 no move is left; the plan starts at the reset point 33,18 with -1,1 | valid |
| `152393-a.json` | crash at step 16, restart 20,3, then 21,3 … 25,3 `(1,0)` exactly like history 8–12, then 26,4 28,5 31,5 | valid (at risk: the next save eats the restart) |
| `152393-b.json` | a after the next save: restart and stretch gone, step 17 is 25,3 `(0,0)`, then 26,4 28,5 | step 17: crash at step 16, reset point 20,3 (repaired later: valid) |
| `152393-c.json` | like b, ends at 26,4 | same as b |
| `151226-a.json` | 259 entries, as saved in the app: the restart at crash 15 (96,5, second of three visits) and the moves after 95,14 (96,16 · 96,17) are gone | valid only as repaired (both places put back) |
| `151226-b.json` | 263 entries, the plan as meant, recreated by Ben (after entry 145 one move of his own differs) | valid (at risk at both places) |
| `151457-a.json` | 32 entries from 326,7; history and plan agree, but the history has two ZZZ 0 crash entries (372,3 and 372,2 `(0,0)`) the plan leaves out; the car is at plan entry 14 (375,3) | valid, from 375,3 |
| `151452-a.json` | 79 entries from 170,20; 217,20 (5,0) → 216,19 (-1,-1) is a crash at 217,20 without a `(0,0)` entry; the history ends with that crash (217,20 `(0,0)`, crash) | valid; the pilot moves to 216,19 (and without the crash entry, crashes) |
| `151452-b.json` | the same plan; the snapshot's note has `#depp-gestoppt: D.E.P.P. Plan lausig`, written by hand | the mark shows `D.E.P.P. Plan lausig` |
| `152508-a.json` | 37 entries, map 3: `12,4 (1,1)` (another vector than driven), then 15 moves as driven after the first visit of 12,4 | valid (at risk: moves after 12,4) |
| `152508-b.json` | a saved in the app, plus 45,5 added: the 14 entries after 12,4 gone, 37,5 `(0,0)` | valid only as repaired |
| `152508-c.json` | 34 entries: `10,4 (2,1)`, then as driven in the second lap up to 28,3 `(3,0)` (the end of the history), then as in the first lap to 37,5 | valid (at risk: moves after 10,4) |
| `152508-d.json` | c saved in the app, plus 45,5 added: all 14 entries after 10,4 gone, 37,5 `(0,0)` | step 17: jump; not repairable (row 3 and row 4 both lead from 10,4 to 37,5) |

## Finish rule without checkpoints (issue #3)

Snapshots of Ben's test games on map 1 and 49, Ben 2026-12-26.
`rules.test.mjs` compares `legalMoves` with their `possibles`.

| Snapshot | Game | Ben's car | What it shows |
|---|---|---|---|
| `152454-a` | map 1, checkpoints on, `classic` | 26,3 `(-2,0)` | checkpoints on: the rule doesn't apply |
| `152503-a` | map 1, checkpoints off, `classic` | start 13,4 `(0,0)` | the finish column (x 12) is not offered; the plan's 12,3 is a vector error |
| `152503-b` | the same game later | 28,3 `(0,0)` | all eight neighbours offered |
| `152504-a` | map 1, checkpoints off, `formula1` | start 13,1 `(0,0)` | the finish column is not offered with `formula1` either |
| `152504-b` | the same game | 14,2 `(-2,0)` | over the start onto or over the finish: only x 13 offered |
| `152504-c` | the same game, finished | rank 1 | crossed 11,4 → 13,4: finish first, then start, allowed |
| `152506-a` | map 49, checkpoints off, `classic` | 70,16 `(1,0)` | the finish fields 71,15 and 71,17 offered (no start on the line) |
| `152506-b` | the same game, finished | rank 1 | the move onto 71,15 finished the race |

## User data (`user/`)

`user_check.json` (no key inside), `games_mine_1_limit_200.json` (81 games),
`users_3348_dran.json` (12 games).

## Adding a fixture

1. Ben sets up a game (map, moves, plan) that shows the case and sends the game ID.
2. `DEPP_KEY=… npm run fetch-fixture -- <gameId>` writes:
   - `games/<gameId>.json` and, for a night map, `maps/<mapId>.json` (the
     stored, dark version), **only if they do not exist yet**. These are the
     frozen copies the game-wide tests count on; a new download never changes them.
   - `snapshots/<gameId>-<letter>.json` (and `<gameId>-<letter>.map.json` for a
     night map): the game as it is right now.
   - `plans/<gameId>-<letter>.json`: the current plan, same letter as the snapshot.
   The letter is the next one free in `plans/` and `snapshots/`.
   The key is only read from the environment and never written.

   A plan test uses the snapshot of the same name if there is one, otherwise
   `games/<gameId>.json` (`loadGameForPlan` in `test/helpers.mjs`). Plans from
   before 2026-12-10 have no snapshot and use the frozen game.
3. Add a row to the tables above with the expected result, and a test case.

## live/

Test game 152453 (map 1, ZZZ 10, Ben alone; dropped after the test), used to
find out what the Karopapier app does when it saves a plan (manifest:
plan-repair). `152453-before.json`: the game before (with map). Per scenario
`a`–`f`: `152453-<x>-sent.json` (the plan written through the API) and
`152453-<x>-saved.json` (the game after Ben opened and saved it in the app).
Never refreshed.

Test game 152454 (map 1, ZZZ 10, Ben alone), used to find out how `move.php`
and a crash behave (manifest: autopilot). `152454-NN-<what>.json`: the game
after each step of `scripts/move-test.mjs` (start field, moves, a refused
move, the crash through `showmap.php`). Never refreshed.

## turted/

`152503-probe.jsonl`: the frames of `scripts/turted-probe.mjs` (Ben, 2026-12-26,
game 152503 with three bots): handshake, IDENT, JOIN, OK, ping/pong,
`otherMoved`, `yourTurn`, `youMoved`. One JSON object per line:
`{ t, dir: "in" | "out", frame }`. The Engine.IO session id is replaced by
`entfernt`.
