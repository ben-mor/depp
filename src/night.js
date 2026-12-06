// Night-map lighting model (manifest: map, night maps). Not used by the plan
// check; kept for a later night-map project and tested against real games.

import { cellsOnLine } from './geometry.js';
import { isCrashEntry } from './crash.js';

const BEAM_LENGTH = 5;
const CRASH_LIGHT_UNTIL = '2026-11-15';

function roundAway(value) {
  return Math.sign(value) * Math.floor(Math.abs(value) + 0.5);
}

function block(centre, radius) {
  const cells = [];
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -radius; dy <= radius; dy++) cells.push({ x: centre.x + dx, y: centre.y + dy });
  }
  return cells;
}

// Cells lit by one move that ended at `position` with vector `vector`.
export function beam(position, vector) {
  const length = Math.hypot(vector.x, vector.y);
  const end = {
    x: position.x + roundAway((BEAM_LENGTH * vector.x) / length),
    y: position.y + roundAway((BEAM_LENGTH * vector.y) / length),
  };
  return cellsOnLine(position, end).flatMap((cell) => block(cell, 1));
}

// All cells lit by the moves of all players. Returns a Set of "x,y" strings.
export function litCells(players) {
  const lit = new Set();
  const add = (cells) => cells.forEach((cell) => lit.add(`${cell.x},${cell.y}`));
  for (const player of players) {
    const moves = player.moves || [];
    if (moves.length > 0) add(block(moves[0], 2));
    for (const entry of moves.slice(1)) {
      if (!isCrashEntry(entry)) add(beam(entry, { x: entry.xv, y: entry.yv }));
      else if (entry.t < CRASH_LIGHT_UNTIL) add(block(entry, 2));
    }
  }
  return lit;
}
