# render

`src/render.js` – draws one game on a `<canvas>`. No logic, only drawing.
Phase 1 only (in phase 2 the game is not drawn; the drawing is for debugging).

## Layers (bottom to top)

1. **Map**: one square per cell, colours from [map](map.md). Wall `#00FF00`, floor `#BBBBBB`, dark (night maps) `#5E5E5E` by default.
2. **Grid**: 1 px lines between cells, `#999999` by default.
3. **Player lines**: one layer per player, order from the game settings.
   - Past moves: solid line in the player's colour, a dot on every position.
   - Crash entries: the line is broken there, no line from the crash spot to the reset point.
4. **Plan**: dashed line in the own colour, from the anchor along the plan.
   The first invalid step is drawn in red with its number. (Red is the one fixed signal colour.)
   After a wrong crash restart, a red ring marks the correct reentry point.
5. **Current positions**: a filled circle per player in their colour.

## Defaults for visible lines

| Player | Shown |
|---|---|
| me | full history |
| opponents | only their last move |

Changeable per game in the game settings (see [ui](ui.md)).

## Size

The map is scaled to fill the space below the header (largest whole-pixel cell
size that fits width and height). No zoom buttons; the user zooms with the
device (pinch / browser zoom). Redrawn on window resize.

## Functions

- `drawGame(canvas, { map, players, plan, planResult, settings, gameSettings })`

Called again after every change. No animation.
