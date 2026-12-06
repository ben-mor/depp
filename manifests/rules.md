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

## Functions

- `nextVectors(vector) -> vector[]`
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
- `crashallowed: "forbidden"` changes nothing. A planned crash in such a game is not D.E.P.P.'s problem (yet).
- `startdirection` (`classic` / `free`) is not checked. Plans start mid-game; at game start only "step 1 on a start field" is checked ([plan-check](plan-check.md)).
