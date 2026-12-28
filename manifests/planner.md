# planner

`src/planner.js` (logic, no DOM) and the game view (`src/ui/gameView.js`):
the D.E.P.P. map is an editor for the plan, in the bookmarklet view and the
local UI (0.4.0, Ben 2026-12-28). Not with `#keine-deppen` or
`#keine-depp-plaene` ([limits](limits.md)); without a key or when I don't play
in the game, the map stays read only.

## Start

- The plan as the check shows it: the played part dropped
  ([plan-check](plan-check.md)), moves the app ate put back in memory
  ([plan-repair](plan-repair.md); saving then writes them too).
- No plan: the next fields start at the car; the first planned move puts the
  car's field with `(0, 0)` in front, as the app stores it.
- Before the first move of the game: the start fields.
- A broken plan (Ben): planning goes on after its last entry, from that entry
  with its stored vector; the error stays shown.

## Next fields

The fields one move away from the end of the plan (`nextFields`), each with
its vector:

| Kind | Drawn | When |
|---|---|---|
| `free` | white square, black edge (all squares 20 % transparent, Ben: what lies under them stays visible) | possible, and the car can go on from there without a crash |
| `doomed` | red square | possible, but every way on from there ends in a crash |
| `dark` | gray square | the line touches a dark field, or whether a crash follows depends on one |
| `hidden` | not drawn | a wall in the way or off the map; or, for the next real move only, another car stands there now (Ben: both) |

Every kind can be planned with one click on the field (Ben). Only where the
plan already has a point on that field and the plan has no unsaved changes
(so the pilot's entries can be clicked), the click opens the map menu, with
`Hierhin planen` first and the pilot's entries after it. A hidden field gives a
plan the check marks as wrong.

**Stop point** (`stopPoint`, Ben): where the car would stand still enough if
it braked from the plan's end on: every move takes 1 off each part of the
vector until both are 0 or ±1. An off-red diamond (`#e04848`), 50 %
transparent, above the next fields. Walls are not looked at; after a planned
crash it is the reset point. Not before the first move.

**Crash unavoidable** (`fate`, Ben: "truly unavoidable"): a search over (field,
vector), depth first, slowest moves first. A state is safe when the car can go
on for ever: the search comes back to a state on its own path (a circle; the
car can't stop, `(0, 0)` is never a move). Doomed when every way on is
blocked. Unknown when it depends on a dark field. Once all checkpoints are
passed, a move into the finish is safe (the race ends there). Results are kept
per map. Other cars are ignored here, as in the check.

## An illegal move

A move through a wall, out of the map or with a vector the car can't reach
(a hidden field, or a broken plan) never ends in a crash (Ben): the walls on
its way count as not there. No restart is added after it, and the next fields
start at its end with its vector. From inside a wall every move is illegal
again (the line test includes the start field), so all next fields are hidden
but can still be planned; once a move lands on a field from which legal moves
exist, they show again, and a dead end after a legal move crashes as usual.
The check still reports the first illegal move, in red; the plan after it is
drawn on ([render](render.md)).

## A move into a dead end

When the planned move leaves no move after it, the server will crash the car
there. The planner adds the restart right away, in the same undo step, so the
plan shows where it goes on: the reset point computed like the server
([crash](crash.md); earlier crashes, real and planned, count), stored as
`(x, y, 0, 0)`. With the reset point on the car's own field (always with ZZZ 0)
nothing is stored (the app can't store that field twice), but the crash still
sets the speed to `(0, 0)` (Ben): the next fields start there from standstill.
A plan from the app that ends in a dead end without the restart gets it in
front of the next planned move. Only after a legal move (see above).

## Buttons

Above the map: `Rückgängig` (Ctrl+Z), `Wiederholen` (Ctrl+Y, Ctrl+Shift+Z),
`Planung löschen`, `Planung speichern`. No legend (Ben). One
history for every change; `Planung löschen` can be undone too. A new change
after an undo drops the redo steps. With no change left to take back,
`Rückgängig` takes the last step off the plan, also off the saved plan (Ben):
the last move, with the restart entries after it (they belong to the move into
the dead end); when only the car's field is left, the plan is empty.
`Wiederholen` puts it back. The keys work while the view is shown and
no input field has the focus.

While the plan has unsaved changes:

- the status line, the checkpoints, the numbers and the error on the map are
  those of the plan as edited;
- the repair box is hidden (it belongs to the saved plan), and so are the
  orange ring and the pilot's menu entries: in their place `Erst die Planung
  speichern, dann darf der D.E.P.P. ans Steuer.`;
- leaving the page shows the browser's warning; `Aktualisieren`, the take-back
  button, and in the local UI `Spieleliste`, `Einstellungen` and `Abmelden`
  ask first: `Deine Planung ist noch nicht gespeichert. Änderungen verwerfen?`
- In the bookmarklet the changes survive a rebuild of the view (e.g. the page
  changed its colours) until the game is loaded again. A change of the game
  inside the page (another game opened in the same tab) can't be stopped.

## Saving

Only on `Planung speichern` (Ben). `savePlanning`:

1. Loads the game again. If plan or note changed on the server since the view
   was loaded: nothing is written, `Planung oder Notiz haben sich auf dem
   Server inzwischen geändert. Der D.E.P.P. hat nichts gespeichert. Speicherst
   du nochmal, ersetzt deine Planung die neue.` The changes stay; the next
   click compares with the new state.
2. `PUT /api/planned-moves/{id}` with the plan as edited. A cleared plan is
   the same as no plan (Ben): `[]`. A game never planned has no
   `planned-moves` at all (152533-a); how the server answers `[]` is checked by
   hand at the first live save.
3. The note tags of the plan repair that the new plan needs (at risk of the
   app bug, stale tags removed), `PUT /api/notes/{id}`, only if they change.
4. The game is loaded again, with `Der D.E.P.P. hat deine Planung gespeichert
   [und die Notiz angepasst].` (Ben: no word about the app.) A failed request
   shows the usual save error.

## Move numbers

As in the app ([plan-check](plan-check.md), `moveNumbers`): the start entry
and restarts count no move.

## Functions

- `planContext(game, myId)` → `{ map, zzz, history, cars }`.
- `walkPlan(map, zzz, history, entries)` → `{ walked, real }`: history up to
  the plan's first entry, then the plan with every crash as a crash entry.
- `nextFields(context, entries)` → `[{ x, y, xv, yv, kind }]`.
- `stopPoint(context, entries)` → `{ x, y }` or null.
- `addMove(context, entries, field)` → the new plan.
- `fate(map, state, finishOk)` → `'safe' | 'doomed' | 'unknown'`.
- `createEditor(entries)`, `change`, `undo`, `canUndo`, `redo`, `isDirty`, `withoutLastStep(entries)`.
- `savePlanning({ client, game, myId, entries, checked })`.
- `plannerTexts`.

Tests: `test/planner.test.mjs` (a small track for free, doomed, hidden, the
restart with ZZZ 2 and ZZZ 0; 152533-a start fields; 152454 the plan to the
wall and its restart; the stop point; undo, also taking steps off the saved plan; saving).
