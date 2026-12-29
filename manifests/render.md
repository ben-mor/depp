# render

`src/render.js` – draws one game on a `<canvas>`. No logic, only drawing.
Used by the standalone UI and the bookmarklet's game view.

## Layers (bottom to top)

0. **Border**: one row / column per checkpoint and finish on each side, see [targets](targets.md).
1. **Map**: one square per cell, Karopapier's colour of its letter, see [map](map.md). Dull checkpoints / finish: see [targets](targets.md) (floor `#808080` with 10 % of their colours). `simpleMap` ("Vereinfachte Kartendarstellung"): every wall cell (all letters that are walls, see [map](map.md)) in the colours of `X`, fill and edge.
2. **Grid**: a 1 px edge right and bottom of every cell in the cell's edge colour (see [map](map.md)), as in the server image.
3. **Player lines**: one layer per player, order from the game settings.
   - Past moves: solid line in the player's colour, a dot on every position.
   - Crash entries: the line is broken there, no line from the crash spot to the reset point.
4. **Plan**: dashed line in the own colour, from the anchor along the plan.
   The first invalid step is drawn in red with its number. (Red is the one fixed signal colour.)
   The plan after it is drawn as before it (since 0.4.0: the [planner](planner.md) goes on there, Ben).
   After a wrong crash restart, a red ring marks the correct reentry point.
   Entries put back by [plan-repair](plan-repair.md): dotted line, no numbers.
   [Autopilot](autopilot.md): an orange ring (`#ff6601`, Ben) around
   the field of the last move the D.E.P.P. may drive (`#depp-fuer-N-zuege`:
   plan move N). Same size as the red ring; drawn after it. `drawGame` returns
   `{ margin, cellSize }`; `fieldAtPoint(geometry, x, y)` turns a click into a field.
5. **Current positions**: a filled circle per player in their colour.
6. **Numbers**: small numbers (white outline) next to every drawn node; their
   font size is a setting (`numberSize`, CSS pixels, default 3: about a third
   of a tile, only readable when zoomed in). Moves above right, in the player's
   colour: the move number as the app and the server count it
   (`historyNumbers` in [plan-repair](plan-repair.md); Ben, 2026-12-29,
   fixture `151672`): placing the car on the start is move 1, crash entries
   get none (the server's `moveCount` = entries − crash entries). Plan steps below right, in the own colour: the app's move
   number as in the messages; the start entry, restarts and put-back moves
   get none. Ben's wish, 2026-12-09; app numbers since 2026-12-14. The big red
   number at an error is that entry's move number (none for a wrong restart:
   the red ring marks the right one).

## Defaults for visible lines

| Player | Shown |
|---|---|
| me | full history |
| opponents | only their last move |

Changeable per game in the player list above the map (see [ui](ui.md)).

## Size

Every tile has a fixed size: as wide and high as `_` in 12pt Arial (rounded to
whole CSS pixels, about 9). The map does not adapt to the screen; a big map
overflows and the page scrolls. No zoom buttons; browser zoom / pinch makes the
map bigger or smaller. The canvas is drawn at `devicePixelRatio`, so it stays
sharp at any zoom. Redrawn on window resize (browser zoom triggers it too).

## Functions

- `drawGame(canvas, { map, layers, plan, planResult, myColor, cellSize, pixelRatio, targets, simpleMap, orderTarget, numberSize, nextFields })`; `nextFields`: the planner's next fields, drawn as squares in `NEXT_COLORS` (white, red, gray; hidden ones not), 20 % transparent, above the cars; `stopPoint`: an off-red diamond, 50 % transparent, above them ([planner](planner.md))

Called again after every change. No animation.
