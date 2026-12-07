// Checkpoints and finish of a map: where they are, which ones the player has
// passed and which ones the plan touches (manifest: targets).
// A target counts when a move line touches one of its cells, the same line
// test as for walls. If one move touches several targets, only the last one
// along the line counts. The finish counts only when all checkpoints were
// reached before it.

import { fieldAt, checkpointOf } from './map.js';
import { cellsAlongLine } from './geometry.js';
import { isCrashEntry } from './crash.js';

export const FINISH = 'F';

// 'F' or '1'–'9' for a cell, otherwise null.
export function targetAt(map, x, y) {
  if (fieldAt(map, x, y) === 'finish') return FINISH;
  return checkpointOf(map, x, y);
}

// Targets on the map in order 1 … 9, F, each with the rows and columns it covers.
export function targetsOf(map) {
  const found = new Map();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const id = targetAt(map, x, y);
      if (!id) continue;
      if (!found.has(id)) found.set(id, { id, rows: new Set(), columns: new Set() });
      found.get(id).rows.add(y);
      found.get(id).columns.add(x);
    }
  }
  const order = (id) => (id === FINISH ? 10 : Number(id));
  return [...found.values()].sort((a, b) => order(a.id) - order(b.id));
}

// The last target along the line of one move, or null.
function lastTargetOn(map, from, to) {
  let last = null;
  for (const cell of cellsAlongLine(from, to)) last = targetAt(map, cell.x, cell.y) || last;
  return last;
}

// Targets reached by the moves between consecutive entries, in order. Crash
// entries and (0, 0) entries are relocations, not moves. before: targets
// reached earlier (they count for the finish rule, but are not returned).
export function reachedBy(map, entries, before = new Set()) {
  const checkpoints = targetsOf(map).map((t) => t.id).filter((id) => id !== FINISH);
  const reached = new Set(before);
  const found = new Set();
  for (let i = 1; i < entries.length; i++) {
    const to = entries[i];
    if (isCrashEntry(to) || (to.xv === 0 && to.yv === 0)) continue;
    const id = lastTargetOn(map, entries[i - 1], to);
    if (!id || reached.has(id)) continue;
    if (id === FINISH && !checkpoints.every((cp) => reached.has(cp))) continue;
    reached.add(id);
    found.add(id);
  }
  return found;
}

// One entry per target: passed in the real game, touched by the plan, shown.
// hidden: saved per game, { [id]: true | false }; default hides passed targets.
export function targetStatus(map, history, plan, hidden = {}) {
  const passed = reachedBy(map, history);
  const planned = reachedBy(map, plan, passed);
  return targetsOf(map).map((target) => {
    const isPassed = passed.has(target.id);
    const isHidden = target.id in hidden ? hidden[target.id] : isPassed;
    return { ...target, passed: isPassed, planned: planned.has(target.id), hidden: isHidden };
  });
}
