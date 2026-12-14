# map

`src/map.js` – turns the map code from the server into a grid of fields.

## Input

`game.map.code` from `GET /api/games/{id}?mapcode=1` (or `/api/maps/{mapId}?mapcode=true`).
Rows separated by `\n`. `x` = column, `y` = row, both from 0, origin top left.
Checked against the move positions of game 44773, 145114, 151045.

## Field types

| Char | Type | Passable | Drawn as |
|---|---|---|---|
| `O` | floor | yes | `#808080` |
| `P` | parc fermé (finished players are parked here) | no | `#C8C8C8` |
| `S` | start | yes | checkerboard `#646464` / `#C8C8C8` |
| `F` | finish | yes | checkerboard black / white |
| `1`–`9` | checkpoint | yes | checkerboard checkpoint colour / black-white |
| `X` | wall | no | `#00C800` |
| `Y` | wall | no | `#E6E673` |
| `Z` | wall | no | `#644600` |
| `T` | wall | no | `#000000` |
| `L` | wall | no | `#F00000` |
| `N` | wall | no | `#FFFFFF` |
| `V` | wall | no | `#646464` |
| `W` | wall | no | `#003CC8` |
| `G` | wall | no | `#FFC90E` |
| anything unknown | wall | no | like `X` |
| `.` | dark (night map) | unknown | `#404040` (floor at 50 % over black) |

`P` was first treated as floor. Game 151706 showed it is not: no real move in
477 saved games with `P` crosses or lands on one (finish and drop-out
relocations excluded), and a gap of `P` fields is a wall on Karopapier.

All letters are drawn in Karopapier's colours (since 2026-12-14; before, every
wall was one colour). Karopapier's map colours are not in its CSS: the map is
a server image. Measured from `/map/{id}.png` of maps 12138, 13695, 102 and
13733 against their map codes (`references/maps/`), in `src/colors.js`.

**Grid** (server image with border, `references/maps/13852-size15-border1.png`):
every cell has a 1 px edge on its right and bottom. `X` `#00B400`, `Y`
`#C8C864`, everything else `#646464`.
Coordinates outside the map are walls.

## Checkpoint colours

Read from the server's own map image (`/map/12138.png`, map of game 145114).
The server alternates the checkpoint colour with black or white per pixel;
D.E.P.P. does the same per cell quarter.

| CP | Colour |
|---|---|
| 1 | `#0066FF` |
| 2 | `#0064C8` |
| 3 | `#00FF66` |
| 4 | `#00C800` |
| 5 | `#FFFF00` |
| 6 | `#C8C800` |
| 7 | `#FF0000` |
| 8 | `#C80000` |
| 9 | `#FF00FF` |

All map colours are fixed; there are no colour settings.

## Functions

- `parseMap(code) -> { width, height, cells }`
- `fieldAt(map, x, y) -> 'floor' | 'start' | 'finish' | 'checkpoint' | 'wall'`
- `isPassable(map, x, y) -> boolean`
- `checkpointOf(map, x, y) -> '1'..'9' | null`

## Notes

- Map 13695 (game 151045) has no `O` at all: the floor is one huge checkpoint. That is fine, it is still passable.
- `T` is a wall type the server draws almost black. Maps full of `T` (e.g. game 151104, map 13733) look dark but are normal maps (`night: 0`, map code never changes).

## Night maps (`night: 1`)

Seen in games 150844, 151317, 151410 (fixtures in `test/fixtures/`, maps 13629, 13828, 13881):

- The static map (`/api/maps/{id}`) contains only `.` (dark), `S`, `F` and checkpoints.
- The game map (`/api/games/{id}?mapcode=1`, same as `/api/gamemap/{id}`) has the lit cells filled in with their real letters, the rest stays `.`. Same for everyone, key or not.
- Only the current state is available, not which turn lit which cell.
- Lit for all players: start, finish, checkpoints always; 5 × 5 around each start position; after every move a headlight beam of fixed size in the direction of travel (KaroWiki "Nachtkarte", Ben's observations).
- **Beam model** (2026-12-06, from Ben's block description):
  1. N = new position, `E = N + round(5 · v/|v|)` (round half away from zero;
     Euclidean unit vector, so the length does not depend on speed).
  2. Take every cell the straight line N → E passes through, using the same
     line test as the wall check ([rules](rules.md)): a corner touch does not count.
  3. Light the 3 × 3 block around each of those cells. Walls do not block it.

  Examples (car before the move at 0,0): (0,1) one 3 × 8 block; (2,2) five 3 × 3
  blocks stepping (1,1); (2,3) four 3 × 4 blocks stepping (1,1); (3,1) blocks
  4 × 3, 6 × 3, 4 × 3.
  - Games 151410, 151317, 150844 (767 moves, 55 different vectors):
    6,195 of 6,203 lit cells explained, **0 cells lit by the model that are dark**.
    151410 is exact.
  - All of Ben's previews match exactly: (−1,−2), (−1,−1), (1,0), (0,2), (1,3), (3,1).
- **Crash light changed over time:**
  - Crashes until at least 2026-11-11 07:25: 5 × 5 around the reset point lit (like the start).
  - Crashes from 2026-11-21 06:00 on: nothing lit.
  - The switch lies in between. The KaroWiki replay draws every crash with the
    new rule, so it never shows the old 5 × 5 light (Ben saw this in 151317).
- With beam + start 5 × 5 + crash 5 × 5 (old crashes only): games 151410,
  151317, 150844 explained completely, all lit cells, 0 wrong (fixtures: 1,185 + 816 + 4,209).
- First crash proven without light: game 150844, ultimate, entry 73,
  2026-11-21 06:00. He got stuck at (190,139) above checkpoint 4 with
  vector (0,−3); respawn at (202,158) next to checkpoint 1 and the finish. A 5 × 5
  there would light (199,156), (200,156), (200,157), which are still dark.
- State 2026-12-06. Ben asked in the Karopapier chat whether the crash rule
  was changed on purpose; no answer yet.
- Not needed by D.E.P.P.; kept for a later night-map project.

D.E.P.P. treats `.` as **unknown**: not a wall, not floor. How plan-check handles it is open (see README).
