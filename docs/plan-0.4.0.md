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
  and `Schriftgröße der Zugnummern` in the local UI's settings. It sets the font size of the move numbers on the map,
  for the plan and for past moves.
- Kept in the settings (`localStorage`), the same for all games: 1–40 px,
  default 3 (as before).

## 3. Turning the D.E.P.P. off per game ☐

The creator writes tags into the game's `comment` (the "Bemerkung" when the
game is created; `GET /api/games/{id}` returns it as `comment`).

| Tag | Effect |
|---|---|
| `#keine-deppen` | No D.E.P.P. at all: no checkbox on the game page, no list mark, no pilot. |
| `#keine-depp-piloten` | Checker and planner as usual, but no orders: no order menu on the map; the pilot doesn't drive this game. An order already in the note is ignored, and it shows as a stop mark. |
| `#keine-depp-plaene` | No checker and no planner. Instead of the **D.E.P.P.** checkbox next to *NA:WIEDAD?*: "D.E.P.P. Züge", a number picker and a save button. Saving writes `#depp-fuer-N-zuege` into the note; 0 removes the order. The pilot drives "blindly": it sends the next move of the app's plan until the server refuses one, and then stops. |

- Tactical crashes and the start direction stay social rules. The D.E.P.P.
  doesn't enforce them, and neither do the existing UIs (Ben).
- Open points:
  - The texts of the pilot stop and the list mark for a game with
    `#keine-depp-piloten`.
  - The text of the blind pilot's stop when the server refuses a move (a normal
    end, or a stop with a note?).

## 4. The planner ☐

The game view becomes an editor for the plan.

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
  can be undone too.
- **Saving:** only with an explicit **Planung speichern**. Leaving the page with
  unsaved changes shows the browser's warning that they will be lost.
- **Move numbers** are counted exactly as in the app.

## Later (GitHub issues)

- #4 Remove points or stretches, plan anew from a point.
- #5 Alternative plans.
- #6 Count moves between two points.
- #7 Save a plan to a file and load it.

The finish rule without checkpoints (#3, already on `main`) ships with 0.4.0.
