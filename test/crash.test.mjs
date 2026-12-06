import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resetPoint, isCrashEntry, isAdminRelocation } from '../src/crash.js';
import { loadGame, GAME_IDS, BEN } from './helpers.mjs';

function crashes(game) {
  const found = [];
  for (const player of game.players) {
    const moves = player.moves || [];
    moves.forEach((entry, index) => {
      if (index > 0 && isCrashEntry(entry)) found.push({ player, moves, entry, index });
    });
  }
  return found;
}

test('every recorded crash in the fixtures is predicted', () => {
  let checked = 0;
  let relocations = 0;
  for (const id of GAME_IDS) {
    const game = loadGame(id);
    for (const { player, moves, entry, index } of crashes(game)) {
      if (isAdminRelocation(entry)) {
        relocations++;
        continue;
      }
      const point = resetPoint(moves.slice(0, index), game.zzz);
      assert.deepEqual([point.x, point.y], [entry.x, entry.y], `game ${id}, ${player.name}, entry ${index}`);
      checked++;
    }
  }
  assert.equal(checked, 908);
  assert.equal(relocations, 4);
});

test('Ben in 151045, move 112: the crash chain ends at 103,85', () => {
  const game = loadGame(151045);
  const moves = game.players.find((p) => p.id === BEN).moves;
  const point = resetPoint(moves.slice(0, 112), game.zzz);
  assert.deepEqual([point.x, point.y, point.index], [103, 85, 26]);
});
