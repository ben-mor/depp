import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMap, fieldAt, isPassable, checkpointOf } from '../src/map.js';
import { loadGame } from './helpers.mjs';

test('field types', () => {
  const map = parseMap('XOPS\nF19.\nYTZN');
  assert.equal(fieldAt(map, 0, 0), 'wall');
  assert.equal(fieldAt(map, 1, 0), 'floor');
  assert.equal(fieldAt(map, 2, 0), 'floor');
  assert.equal(fieldAt(map, 3, 0), 'start');
  assert.equal(fieldAt(map, 0, 1), 'finish');
  assert.equal(fieldAt(map, 1, 1), 'checkpoint');
  assert.equal(checkpointOf(map, 2, 1), '9');
  assert.equal(fieldAt(map, 3, 1), 'dark');
  for (let x = 0; x < 4; x++) assert.equal(fieldAt(map, x, 2), 'wall');
});

test('outside the map is a wall', () => {
  const map = parseMap('OO\nOO');
  for (const [x, y] of [[-1, 0], [0, -1], [2, 0], [0, 2]]) {
    assert.equal(fieldAt(map, x, y), 'wall');
    assert.equal(isPassable(map, x, y), false);
  }
});

test('map size of a real game', () => {
  const map = parseMap(loadGame(151045).map.code);
  assert.equal(map.width, 200);
  assert.equal(map.height, 200);
});
