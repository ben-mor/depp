import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { beam, litCells } from '../src/night.js';
import { loadGame, loadMap } from './helpers.mjs';

function darkInStoredMap(storedCode) {
  const map = parseMap(storedCode);
  const dark = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) if (map.rows[y][x] === '.') dark.push(`${x},${y}`);
  }
  return dark;
}

for (const [gameId, mapId, expected] of [[151410, 13881, 1185], [151317, 13828, 816], [150844, 13629, 4209]]) {
  test(`night game ${gameId}: every lit cell explained, none wrongly lit`, () => {
    const game = loadGame(gameId);
    const current = parseMap(game.map.code);
    const lit = litCells(game.players);
    let explained = 0;
    let litTotal = 0;
    for (const key of darkInStoredMap(loadMap(mapId).code)) {
      const [x, y] = key.split(',').map(Number);
      const isLitNow = current.rows[y][x] !== '.';
      if (isLitNow) litTotal++;
      if (lit.has(key)) {
        assert.ok(isLitNow, `model lights ${key}, but it is dark`);
        explained++;
      }
    }
    assert.equal(litTotal, expected);
    assert.equal(explained, expected);
  });
}

test('beam of a straight move: 3 wide, from the car to 6 ahead', () => {
  const cells = new Set(beam({ x: 0, y: 1 }, { x: 0, y: 1 }).map((c) => `${c.x},${c.y}`));
  assert.equal(cells.size, 3 * 8);
  assert.ok(cells.has('0,0') && cells.has('1,7') && !cells.has('0,8'));
});
