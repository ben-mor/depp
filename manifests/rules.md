# rules

`src/rules.js` – which next moves are allowed.

## Terms

- Position `(x, y)`: a cell. The car sits in the cell centre.
- Vector `(xv, yv)`: the last move. The next position is `position + next vector`.

## Next vectors

From vector `(xv, yv)` the next vector is `(xv + dx, yv + dy)` with
`dx, dy ∈ {-1, 0, 1}`. Up to 9 options. `(0, 0)` is never allowed.
After a crash (vector `(0, 0)`) that leaves the 8 neighbours.

## Wall test

A move from A to B is blocked if the straight line between the two cell
centres passes through the **inside** of a wall cell, or B is a wall, or the
line leaves the map.

Passing exactly through a corner where two wall cells meet is allowed.
Example (from Ben): grid `f w / w f`, move `(1, 1)` from top left to bottom right is fine.

Implementation: for every cell in the bounding box of the move, test whether
the segment intersects the open square `(cx-0.5, cx+0.5) × (cy-0.5, cy+0.5)`.
Touching only an edge or a corner does not count. Integer math only, no floats.

## Dark cells (night maps)

A dark cell (`.`) is unknown. A move test therefore has three results:
`clear`, `blocked` (touches a wall), `unknown` (touches no wall but at least one dark cell).

## Crash

A position is a crash when none of the next vectors is `clear`, and none is
`unknown`. If none is `clear` but some are `unknown`, the crash question is
`unknown` too.
What happens then is in [crash](crash.md).

## Finish after a start field (checkpoints off)

In a game with checkpoints off (`cps: false`), a move is `blocked` if its line
touches a finish field **after** a start field. The cells count in the order
the line enters them (`cellsAlongLine`), and the starting cell counts. A move
that touches the finish first and a start field afterwards is allowed, and so
is a move onto the finish with no start field on the line. The start direction
doesn't matter. With checkpoints on, the rule doesn't apply (issue #3, Ben's
games, 2026-12-26):

| Game | Move | Server |
|---|---|---|
| 152503 (`classic`) | 13,4 (S) → 12,3 (F) | refused |
| 152504-a/-b (`formula1`) | from S, or over S, onto/over F | refused, at any speed |
| 152504-c (`formula1`) | 11,4 → 12,4 (F) → 13,4 (S) | allowed, finished |
| 152506 (`classic`) | 70,16 → 71,15 (F), no S on the line | allowed, finished |
| 152454 (`classic`, checkpoints on) | 13,1 (S) → 12,2 (F) | allowed |

This is close to the KaroWiki "Ziel" sentence (no finish if the move touches a
start field), with "after" added.

Implementation: `gameMap(game)` in `src/game.js` parses the map and sets
`noCheckpoints: true` when `game.cps === false`; `testMove` checks the order
only then. So the plan check reports such a move as a vector error at that
move, and the autopilot stops with that plan error instead of sending it.
`legalMoves` matches the server's `possibles` in the snapshots 152454-a,
152503-a/b, 152504-a/b, 152506-a and 152508-a.

Background from the Karopapier chat (a long-time player, 2026-12-26, asked by
Ben): without checkpoints a race on a map like 1 would be over after the first
move, because the finish lies next to the start. To prevent that, Didi made the
server refuse a move from the start field straight into the finish when
checkpoints are off. That was long ago; on many newer maps it no longer has an
effect (152506: the finish is reachable without a start field on the line). The
start direction doesn't change the map, only which way round one is meant to
drive. With checkpoints off it does nothing on map 1: "cross the finish, one
lap, cross it again" would be logical for Formula 1, but the server isn't
programmed that way.

## Functions

- `nextVectors(vector) -> vector[]`
- `targets(position, vector) -> move[]` (the fields one move away, walls not tested; used by the [planner](planner.md))
- `testMove(map, from, to) -> 'clear' | 'blocked' | 'unknown'`
- `legalMoves(map, position, vector) -> move[]` (only `clear` ones)
- `crashState(map, position, vector) -> 'crash' | 'no-crash' | 'unknown'`

## Other players

- **Plan check:** other players are ignored.
- **Next real move** (`legalMoves(map, position, vector, blocked)`): a cell that
  another player has already moved to in this round is blocked. `blocked` =
  current positions of the players with `moved: true`. Only used to compare
  with the server's `possibles`.

## Checked against

- `possibles` of game 151045 (own turn): 9 of 9 identical.
- 310,975 real moves in 503 games (CCC + 3 others): no move the server allowed
  fails the wall test. Details in [tests](tests.md).

## Decided

- Wall test as defined above (Ben, 2026-12-06).
- `crashallowed: "forbidden"` changes nothing (a social rule, like the start direction; Ben). A planned crash in such a game is not D.E.P.P.'s problem (yet).
- `startdirection` (`classic` / `formula1` / `free`) is not checked; the server doesn't enforce it either (152507). Plans start mid-game; at game start only "step 1 on a start field" is checked ([plan-check](plan-check.md)).

## Seen on the server, not modelled yet

- **The start direction is not enforced at all** (152507, map 1, `formula1`,
  checkpoints on, Ben 2026-12-26): driven the `classic` way round, all seven
  checkpoints, finished with rank 1. Like `crashallowed`, it is a social rule
  the players keep, not a technical one (Ben).
- **Over the finish backwards, too fast:** in 152503 (map 1, checkpoints off,
  `startdirection: classic`), turning around and driving back over the finish
  line too fast ends in a crash (Ben, 2026-12-26). Probably the rule
  "Finish after a start field": driving back, the line touches the start
  column before the finish column, and when every move left does that, a
  crash is due. Since the next release the D.E.P.P. blocks those moves, so its crash
  test should agree; not checked against a saved game.
