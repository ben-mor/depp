// Which next moves are allowed (manifest: rules).

import { fieldAt } from './map.js';
import { cellsAlongLine } from './geometry.js';

export function nextVectors(vector) {
  const result = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const next = { x: vector.x + dx, y: vector.y + dy };
      if (next.x !== 0 || next.y !== 0) result.push(next);
    }
  }
  return result;
}

export function isReachable(vector, next) {
  const isZero = next.x === 0 && next.y === 0;
  return !isZero && Math.abs(next.x - vector.x) <= 1 && Math.abs(next.y - vector.y) <= 1;
}

// 'clear', 'blocked' (touches a wall or leaves the map, or, with checkpoints
// off, a finish field after a start field) or 'unknown' (touches a dark cell).
// `map.noCheckpoints`: the game has checkpoints off (issue #3).
export function testMove(map, from, to) {
  let result = 'clear';
  let start = false;
  for (const cell of cellsAlongLine(from, to)) {
    const field = fieldAt(map, cell.x, cell.y);
    if (field === 'wall') return 'blocked';
    if (field === 'dark') result = 'unknown';
    if (field === 'start') start = true;
    if (field === 'finish' && start && map.noCheckpoints) return 'blocked';
  }
  return result;
}

// The fields one move away, each with its vector (the vector (0, 0) is never one).
export function targets(position, vector) {
  return nextVectors(vector).map((next) => ({
    x: position.x + next.x,
    y: position.y + next.y,
    xv: next.x,
    yv: next.y,
  }));
}

// Legal moves ignoring other players, optionally blocking cells (other players who already moved).
export function legalMoves(map, position, vector, blocked = []) {
  const isBlocked = (move) => blocked.some((cell) => cell.x === move.x && cell.y === move.y);
  return targets(position, vector).filter(
    (move) => testMove(map, position, move) === 'clear' && !isBlocked(move),
  );
}

// 'crash', 'no-crash' or 'unknown'.
export function crashState(map, position, vector) {
  const results = targets(position, vector).map((move) => testMove(map, position, move));
  if (results.includes('clear')) return 'no-crash';
  if (results.includes('unknown')) return 'unknown';
  return 'crash';
}
