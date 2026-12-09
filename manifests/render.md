# render

`src/render.js` – draws one game on a `<canvas>`. No logic, only drawing.
Phase 1 only (in phase 2 the game is not drawn; the drawing is for debugging).

## Layers (bottom to top)

0. **Border**: one row / column per checkpoint and finish on each side, see [targets](targets.md).
1. **Map**: one square per cell, colours from [map](map.md). Dull checkpoints / finish: see [targets](targets.md). Wall `#00FF00`, floor `#BBBBBB`, dark (night maps) `#5E5E5E` by default.
2. **Grid**: 1 px lines between cells, `#999999` by default.
3. **Player lines**: one layer per player, order from the game settings.
   - Past moves: solid line in the player's colour, a dot on every position.
   - Crash entries: the line is broken there, no line from the crash spot to the reset point.
4. **Plan**: dashed line in the own colour, from the anchor along the plan.
   The first invalid step is drawn in red with its number. (Red is the one fixed signal colour.)
   After a wrong crash restart, a red ring marks the correct reentry point.
5. **Current positions**: a filled circle per player in their colour.
6. **Numbers**: tiny numbers (0.3 tile high, white outline) next to every drawn
   node, only readable when zoomed in. Moves above right, in the player's
   colour: the index in the move list (start = 0; crash entries count, a crash
   uses up a turn). Plan steps below right, in the own colour: the plan step
   as in the messages (1 = anchor). Ben's wish, 2026-12-09.

## Defaults for visible lines

| Player | Shown |
|---|---|
| me | full history |
| opponents | only their last move |

Changeable per game in the game settings (see [ui](ui.md)).

## Size

Every tile has a fixed size: as wide and high as `_` in 12pt Arial (rounded to
whole CSS pixels, about 9). The map does not adapt to the screen; a big map
overflows and the page scrolls. No zoom buttons; browser zoom / pinch makes the
map bigger or smaller. The canvas is drawn at `devicePixelRatio`, so it stays
sharp at any zoom. Redrawn on window resize (browser zoom triggers it too).

## Functions

- `drawGame(canvas, { map, players, plan, planResult, settings, gameSettings })`

Called again after every change. No animation.
