# crash

`src/crash.js` – where the server puts you after a crash. Copies the server
code, bug included. Source: KaroWiki "ZZZ bei Crash" (copy in `docs/zzz_bei_crash.html`), original code by Didi.

## Data

Moves from `GET /api/games/{id}?players=1&moves=1`, per player, oldest first.
A crash is stored as its own move entry:

```json
{ "x": 103, "y": 85, "xv": 0, "yv": 0, "crash": 1, "msg": "-:KIch werde 17 Züge zurückgesetztK:-" }
```

Its position is the reset point, its vector `(0, 0)`.

## Algorithm

Input: the move history before the crash (crash entries included), `zzz` of the game.

```
rows       = history, newest first
maxMoves   = rows.length
skip       = min(zzz, maxMoves - 1)
i          = skip
walker     = 0
while i >= 0:
    row = rows[walker]
    if row is a crash:
        if skip + walker + i >= maxMoves:
            i = maxMoves - walker - 1
        else:
            i = i + skip
    i = i - 1
    walker = walker + 1
reset point = position of the last row read
```

Every earlier crash the walk meets adds `skip` again. That is the bug.

## Double crash / endless crash

Walls alone can never cause a double crash:

- The reset point is always a position the player actually drove to.
- The last cell the line crossed before reaching it is a direct neighbour
  (edge or corner) and passable. Stepping back there with a 1-cell vector is
  always allowed from `(0, 0)`.
- The walk itself always ends: every pass reads one more row, and the cap
  `maxMoves - walker - 1` stops it at the first row at the latest.

Checked on 16,406 reset points in 503 games: every one has an exit when only
walls count. The 24 real double crashes were all caused by another player
standing on the exit (e.g. game 56294, KingT, 2011). Plans ignore other
players, so D.E.P.P. needs no double-crash or endless-crash handling.

Safety net only: if a reset point has no exit anyway (broken data, admin
relocation into a closed spot), `applyCrash` throws an error instead of looping.

## Functions

- `resetPoint(history, zzz) -> { x, y, fromMoveIndex }`
- `applyCrash(map, history, zzz) -> history` (adds the crash entry)

## Admin relocations

Entries with `msg` `Ich werde von Didi versetzt` (also "lustig versetzt") are
stored as crash entries but placed by hand. They are not predicted, but they
**do** count as crashes in the walk for later crashes (verified: the crashes
after them match).

## Verified

On 2026-12-06 against every crash in 503 games (44773, 145114, 151045 and 500
CCC games, ZZZ from 0 to 123): 16,391 crash entries, all predicted reset points
match except the 13 admin relocations.

Example, game 151045, Ben, crash at move 112, ZZZ 17: the walk meets crashes at
moves 110, 97, 93, 83 and ends at move 26, position (103, 85).
