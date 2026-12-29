# Plan for 0.4.0

Work on branch `dev-0.4.0`. Decided with Ben on 2026-12-28. Later features are
GitHub issues (see the end). Once a step is done, its behaviour goes into the
manifests, and this file is deleted before the release.

Status: ☐ open · ◐ in progress · ☑ done

## 1. Cleanup ☑

A cleaner base before the new features. No change in behaviour, and the tests
stay green after every step. Ben leaves the details to Claude. Done:

- `src/entries.js`: the entry helpers that plan check, plan repair, autopilot
  and render each had (same place, same move, restart, to numbers, plan key /
  `samePlan`).
- `src/notes.js`: adding a tag line and cutting tags out, for the order and
  stop tags and plan repair's tags (three hand-written variants before).
- One set of order texts for both UIs (`orderWithText` in `src/pilot.js`); the
  local UI had its own. `movesText`, `skipTexts` and `saveFailed` replace
  texts written out in several files.
- `loadMarks` for the list marks in both UIs; `resultKind` for the status line
  in both.
- Colours as constants in `src/colors.js` instead of literals in four files.
- Smaller: a copied loop in `planRepair.js`, the repeated stop-and-log steps in
  `pilot.js`, the key listing in `storage.js`, the log entry in `pilotLog.js`,
  the unused `isPassable`, `isDark` and `analyzeGame`'s map-code parameter.

## 2. Font size of the move numbers ☑

- A number picker `Zugnummern` next to the **D.E.P.P.** checkbox (bookmarklet),
  and above the map in the local UI's game view (the settings screen is gone:
  its options moved to where they are used). It sets the font size of the move numbers on the map,
  for the plan and for past moves.
- Kept in the settings (`localStorage`), the same for all games: 1–40 px,
  default 3 (as before).

## 3. Turning the D.E.P.P. off per game ☑

The creator's tags in the game's `comment`: `#keine-deppen`,
`#keine-depp-piloten`, `#keine-depp-plaene`. Described in
[manifests/limits.md](../manifests/limits.md). Decided by Claude while building
it (Ben may change them):

- A pilot order in a game that forbids the pilot stops as an error, with the
  stop tag `verboten` and the list mark `Hier darf der D.E.P.P. nicht ans
  Steuer`, so the player sees why it doesn't run.
- The blind pilot (`#keine-depp-plaene`) ends with the lousy-plan stop when the
  server refuses a planned move.
- The game lists can't see the comment, so they mark these games from the note
  like any other.

## 4. The planner ☑

The game view becomes an editor for the plan, in both UIs (bookmarklet view
and local UI).

- **Next fields** from the last planned point (or the car):
  - **white:** possible;
  - **red:** possible, but a crash is unavoidable after it;
  - **dark gray:** unknown (night; it can't be told whether it will be white
    or red);
  - **hidden:** not possible from here, but still clickable. A click plans the
    move anyway, as the existing UI and the app allow.
- **Restart entries:** after a planned crash, the planner sets the restart
  entry itself, at the reset point computed like the server (ZZZ 0 included),
  so it's clear where the plan goes on. The plan is stored the way the server
  expects, so the app has nothing to eat.
- **Undo:** one history for every change. "Planung löschen" clears the plan and
  can be undone too. With no change left, `Rückgängig` takes the last step off the
  plan, saved or not (Ben).
- **Saving:** only with an explicit **Planung speichern**. Leaving the page with
  unsaved changes shows the browser's warning that they will be lost.
- **Move numbers** are counted exactly as in the app.

### Design (built; described in [manifests/planner.md](../manifests/planner.md))

- **Module:** `src/planner.js`, pure logic, no DOM: `nextFields(map, zzz,
  history, plan)` → the 8 fields after the last point with their kind, and
  `addMove(…, field)` → the new plan (with the restart entry when the move ends
  in a dead end). The view keeps `{ saved, entries, undo[], redo[] }`.
- **Start point:** the checked plan as now (played part dropped). No plan:
  the car's position as entry 1, vector (0, 0), as the app stores it. Game not
  started: the next fields are the free start fields.
- **Restart format:** an explicit entry (reset point, vector (0, 0)), except
  when the reset point is where the car stands (ZZZ 0): then nothing is
  stored, but the crash still sets the speed to (0, 0), so the next move goes
  on from there with (0, 0) (Ben; the form the check already accepts).
  On a start field also the explicit entry (151588-b, the app's first save).
- **Hidden** (Ben): both kinds, the line hits a wall or leaves the map, and a
  car stands there now. A click plans it anyway; an illegal move then shows as
  the check's error.
- **Red** (Ben): truly unavoidable, every way on from there crashes (search
  over position and vector until the car can stop).
- **Broken plan** (Ben): planning goes on at its end, from the last entry with
  its stored vector; the error stays shown.
- **The click** (Ben): a click on a next field plans at once. Where the plan
  already has a point and nothing is unsaved, one menu: `Hierhin planen`
  first, the pilot's entries last. After a dead end the restart follows in the same undo step.
- **Stop point** (Ben): an off-red diamond, 50 % transparent, where braking
  from the plan's end on would stop (both parts of the vector 0 or ±1). The
  next fields 20 % transparent. No legend.
- **Buttons** above the map: `Rückgängig`, `Wiederholen`, `Planung löschen`,
  `Planung speichern` (only active with changes). Keys Ctrl+Z / Ctrl+Y.
- **Save:** reload the game first; if the plan on the server changed since it
  was loaded, don't write and say so (like the repair). Then `PUT
  /api/planned-moves/{id}` and reload. If the new plan is at risk of the app
  bug, the note tags of the repair are written in the same click.
- **Unsaved changes:** `beforeunload` warning; `Aktualisieren`, another game
  or turning the D.E.P.P. off ask first (`confirm`).
- **Night:** a dark next field is clickable; after it all next fields are
  dark gray (unknown).
- **Cleared plan** (Ben): the same as no plan, so `Planung speichern` after
  `Planung löschen` stores an empty plan (`PUT /api/planned-moves/{id}` with
  `[]`). The app is a mobile app, so there is no sample of its request. A
  game never planned (152533-a) has no `planned-moves` key at all (and no
  `notes`), which the check already reads as no plan. Whether the server
  answers `[]` with the key missing or with an empty list is checked by hand on
  the live server at the first save; both read as no plan.

## Also in 0.4.0

- ☑ The pilot's move into the finish ended with `konfus` (151045-c: the server
  parks the car after the finish). Now it ends quietly, no Bordfunk, log
  `Beendet: Der D.E.P.P. ist dann mal ins Ziel gefahren.`

## Later (GitHub issues)

- #4 Remove points or stretches, plan anew from a point.
- #5 Alternative plans.
- #6 Count moves between two points.
- #7 Save a plan to a file and load it.

The finish rule without checkpoints (#3, already on `main`) ships with 0.4.0.
