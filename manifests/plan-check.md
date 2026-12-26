# plan-check

`src/planCheck.js` – checks a saved plan and reports the first error. Read only.
The one case where the D.E.P.P. changes a plan (on the user's click) is
[plan-repair](plan-repair.md); the check then runs on the repaired plan.

## Input

- Map ([map](map.md)), `zzz`, the player's real move history ([crash](crash.md)).
- The plan: `planned-moves` from `GET /api/games/{id}` (when logged in). Format:
  ```json
  [{ "x": 108, "y": 95, "xv": 0, "yv": 0 }, { "x": 109, "y": 100, "xv": 1, "yv": 5 }, ...]
  ```

## Numbering

Inside the check, a step is a plan entry. The messages use the **app's move
numbers** (Ben, 2026-12-14, fixture `151806-a`: the app said 91 moves for 96
entries): only real moves count. The start entry (where the player stands)
and crash restarts (vector `(0, 0)`) are no moves – the wiki: placing the car
on a start field is a move, a crash is not. Before the first move of the game
the start entry is that move (move 1). Karopapier shows no numbers on the map.
The numbering is done in [plan-repair](plan-repair.md) (`moveNumbers`); the
result keeps the plan entry as `index` for the map.

Karopapier keeps moves that were played after the plan was saved at the start
of the plan, until it is saved again. So first the played part is dropped: from
the latest history entry at the plan's first position, every following plan
entry that equals the next history entry (position and vector, crash entries
included) is removed, keeping the last one as the new first entry. A crash
entry in the history that the plan leaves out is skipped: with ZZZ 0 the plan
goes on from the crash point without a `(0, 0)` entry (`151457-a`: 372,3, crash,
372,2, crash, 373,3; `playedAlong`). Then step 1
is the first remaining entry, step N the Nth (move numbers: see above). The map draws the same trimmed
plan. Seen in fixture `151603-a`: saved 7 moves ago, counts like `151603-b`.

## Step 1 (the anchor)

The Karopapier planner always stores the first entry with vector `(0, 0)`.

- Game without moves yet: step 1 must be on a start field (`S`).
- Otherwise: the position of step 1 must appear in the real history. The check
  starts from the latest history entry at that position and uses the real
  vector there, not the stored `(0, 0)`.
  Seen in practice: fixture plans `151045-a` (starts at the last reset point,
  5 moves back) and `151045-b` (starts at the current position).

All fixture plans and their expected results: [`test/fixtures/README.md`](../test/fixtures/README.md).
- Pending crash: if no legal move is left at the current position, the next
  turn is a crash the server has not recorded yet. A plan whose step 1 is that
  crash's reset point starts there with vector `(0, 0)`; this wins over the
  history lookup. Seen in `151388-a` (at 41,19 with 4,0, plan starts at 33,18).
- Neither: error for step 1, vector `0,0`.

Anchor rule confirmed by Ben.

## Steps 2 … N

For each step, from the state after the previous step:

1. **Crash:** if after the previous step no move is possible ([rules](rules.md)),
   that step is a crash. The step must then be the predicted reset point with
   vector `(0, 0)`, which is how the server stores a crash. If the reset point
   is where the player already stands (always with ZZZ 0), the planner cannot
   store that spot twice: the step may instead be the first move away from it,
   reachable from vector `(0, 0)`. If the reset point is a start field (`S`),
   Karopapier's planner drops the restart entry when the plan is saved again
   and stores the first move away from it with vector `(0, 0)` (`151588-b`
   is the first save with the restart entry, `151588-a` the same plan saved
   again without it). This is one case of the app bug in
   [plan-repair](plan-repair.md), which replaces this rule. Such a step counts as that first move when it is reachable from
   the reset point with vector `(0, 0)`; its real vector is taken from the
   positions. A crash cannot be
   declared while valid moves exist; a player can only steer into a position
   from which no valid move remains (on purpose or not).
2. **Disjunct plan:** a step with vector `(0, 0)` that does not follow a crash
   starts a second, separate part of the plan. The check stops there
   (`kind: 'jump'`), no matter how many parts follow.
3. Otherwise the step must be one of the legal moves (vector reachable, position
   = previous position + vector, no wall).

The crash prediction uses the real history up to the anchor plus all planned
steps so far, including planned crashes. So earlier crashes, real or planned,
push later reset points back exactly like on the server.

Other players are ignored.

## Dark squares (night maps)

A dark cell (`.` in the game map) is unknown: neither wall nor floor.
The check stops with result `dark` at the first step where the answer depends
on a dark cell:

- the line of the step touches a dark cell (same line test as the wall check), or
- deciding whether the previous position is a crash needs a dark cell: there is
  no option that is clearly free, but at least one option touches a dark cell.

An error found before that step still wins.

## Messages

Same text in phase 1 and phase 2. The first error wins, nothing after it is checked.

| Case | Message |
|---|---|
| valid | `Der D.E.P.P. hat deine Planung für gut befunden.` |
| illegal vector (not reachable, wall, wrong position, bad anchor), N = that move | `Sogar ein D.E.P.P. sieht, dass in Zug N der Vektor X,Y nicht möglich ist.` |
| crash, wrong restart, N = the move after which the crash comes | `Sogar ein D.E.P.P. sieht, dass nach Zug N ein Crash kommt und der Plan am Wiedereinstiegspunkt weitergehen muss.` |
| disjunct plan, N = first move of the second part | `Sogar ein D.E.P.P. sieht, dass du den Sprung in Zug N nicht schaffen kannst.` |
| dark square reached (night map) | `Der D.E.P.P. sieht nichts im Dunkeln.` |
| no plan | `Der D.E.P.P. kann den Plan nicht finden.` |

Colours of the message: valid = checkmark colour, error and jump = red, dark = normal
text colour (black in light mode; set as "black" it would vanish in dark mode).

## Result

```js
{ valid: true }
{ valid: false, step: 3, kind: 'crash', resetPoint: { x: 53, y: 47 }, message: '…' }
{ valid: null, step: 5, kind: 'dark', message: 'Der D.E.P.P. sieht nichts im Dunkeln.' }
```

