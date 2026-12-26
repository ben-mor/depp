# targets

`src/targets.js` – checkpoints (`1`–`9`) and finish (`F`) of a map. Phase 1 game view.

## What counts as reached

Moves are walked in order (real moves first, then the plan).

- A move touches a target when its line touches one of the target's cells,
  with the same line test as for walls ([rules](rules.md)).
- If one move touches several targets, only the **last one along the line**
  counts.
- The **finish** counts only when all checkpoints were reached before it (in
  earlier moves). Touched too early, it counts for nothing.
- Crash entries and `(0, 0)` entries are relocations, not moves, and touch
  nothing. A move's line includes its start cell, so after a crash reset onto
  a target, the next move reaches it, wherever it goes. Evidence: 20 crash
  resets onto the finish with all checkpoints done in the saved games; none
  finished by the reset, every one finished with the next move, 6 of them
  with a move off the finish.

**Games with checkpoints off** (`cps: false`, issue #2, Ben 2026-12-26): the
map keeps its checkpoint fields, but they don't count and the app draws them as
plain floor. `data.loadGame` turns them into floor (`map.withoutCheckpoints`)
before anything looks at the map, so the target list and the border show only
the finish, and the finish counts as soon as it is touched. Seen on 152506
(map 49 "Vermondy", `classic`): start 69,16, then 70,16, then onto the finish
71,15: finished, rank 1, no checkpoint, even in the direction `classic` calls
wrong (right after the start towards the finish). Map 1 can't show it: no lap
avoids its checkpoint fields. `scripts/find-finish-map.mjs` finds such maps.
(The server still reports `checkedCps` in such a game: 152504-c, all seven.)

Checked against all saved games (Ben's rules, 2026-12-07): checkpoints match
the server's `checkedCps` for every player (before the "last one counts" rule,
2 players from 2010 differed); the finish is reached exactly by the players
with status `ok` and a rank (2,943 finished, 49 not).

## Status per target

| Field | Meaning |
|---|---|
| `passed` | reached by the player's real moves |
| `planned` | reached by the plan, counting on from the real moves (after dropping the moves played since saving, see [plan-check](plan-check.md)) |
| `hidden` | drawn dull. Default: `passed`. A choice made in the list is saved per game ([storage](storage.md)) and wins. |

## Game view

- **List** above the map, one entry per target in order 1 … 9, Ziel: checkbox
  (bright / dull), colour swatch, name, state: `erreicht` (passed), `geplant`
  (green, touched by the plan), `nicht geplant` (red).
- **Dull colours**: floor colour with 10 % of each of the target's two
  checkerboard colours. Used on the map, in the border and in the swatch.
- **Border** around the map ([render](render.md)): one row / column per target
  on each side, target i at distance i + 1 from the map (1 innermost, Ziel
  outermost). In the top and bottom rows a cell is filled where the target has
  a cell in that column; in the left and right columns where it has one in
  that row. So each target has a horizontal and a vertical aim. The corners
  carry the label (`1` … `9`, `Z`).
