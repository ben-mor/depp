// Shared checks for check-samples and check-live: crash prediction and move
// rules against the real history of a game.

import { parseMap } from '../../src/map.js';
import { resetPoint, isCrashEntry, isAdminRelocation } from '../../src/crash.js';
import { isReachable, testMove } from '../../src/rules.js';

// Entries the rules do not cover: finished or removed players, quitting.
function isSpecialMove(map, entry) {
  const parked = map.rows[entry.y]?.[entry.x] === 'P';
  const removed = entry.x <= 0 && entry.xv === 0 && entry.yv === 0;
  const quit = typeof entry.msg === 'string' && entry.msg.includes('ausgestiegen');
  return parked || removed || quit;
}

function checkMove(map, previous, entry) {
  const vector = { x: entry.xv, y: entry.yv };
  const fits = entry.x - previous.x === vector.x && entry.y - previous.y === vector.y;
  const reachable = isReachable({ x: previous.xv, y: previous.yv }, vector);
  return fits && reachable && testMove(map, previous, entry) === 'clear';
}

export function checkGame(game) {
  const map = parseMap(game.map.code);
  const count = { crashes: 0, crashErrors: [], relocations: 0, moves: 0, special: 0, moveErrors: [] };
  for (const player of game.players) {
    const moves = player.moves || [];
    moves.forEach((entry, index) => {
      if (index === 0) return;
      if (isAdminRelocation(entry)) count.relocations++;
      else if (isCrashEntry(entry)) {
        count.crashes++;
        const point = resetPoint(moves.slice(0, index), game.zzz);
        if (point.x !== entry.x || point.y !== entry.y) count.crashErrors.push(`${player.name} #${index}`);
      } else if (isSpecialMove(map, entry)) count.special++;
      else {
        count.moves++;
        if (!checkMove(map, moves[index - 1], entry)) count.moveErrors.push(`${player.name} #${index}`);
      }
    });
  }
  return count;
}

export function summaryLine(id, count) {
  const errors = [...count.crashErrors.map((e) => `Crash ${e}`), ...count.moveErrors.map((e) => `Zug ${e}`)];
  return `${id}: ${count.crashes} Crashs, ${count.moves} Züge${errors.length ? ` – ABWEICHUNG: ${errors.join(', ')}` : ''}`;
}
