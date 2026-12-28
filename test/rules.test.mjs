import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { nextVectors, testMove, legalMoves, crashState } from '../src/rules.js';
import { loadGame, readJson, BEN } from './helpers.mjs';

const pos = (x, y) => ({ x, y });

test('nine options, never 0,0', () => {
  assert.equal(nextVectors(pos(0, 3)).length, 9);
  const fromStand = nextVectors(pos(0, 0));
  assert.equal(fromStand.length, 8);
  assert.ok(!fromStand.some((v) => v.x === 0 && v.y === 0));
  assert.ok(!nextVectors(pos(1, 0)).some((v) => v.x === 0 && v.y === 0));
});

test('passing between two walls at a corner is allowed', () => {
  const map = parseMap('OX\nXO');
  assert.equal(testMove(map, pos(0, 0), pos(1, 1)), 'clear');
});

test('touching a wall cell is blocked', () => {
  const map = parseMap('OOO\nOXO\nOOO');
  assert.equal(testMove(map, pos(0, 0), pos(2, 2)), 'blocked');
  assert.equal(testMove(map, pos(0, 1), pos(2, 1)), 'blocked');
  assert.equal(testMove(map, pos(0, 0), pos(2, 0)), 'clear');
});

test('a long line clips a wall cell', () => {
  const map = parseMap('OOOO\nOOXO');
  assert.equal(testMove(map, pos(0, 0), pos(3, 1)), 'blocked');
});

test('leaving the map is blocked', () => {
  assert.equal(testMove(parseMap('OO'), pos(0, 0), pos(2, 0)), 'blocked');
});

test('dark cells are unknown, a corner touch is not', () => {
  const map = parseMap('O.\n.O');
  assert.equal(testMove(map, pos(0, 0), pos(1, 1)), 'clear');
  assert.equal(testMove(parseMap('O.O'), pos(0, 0), pos(2, 0)), 'unknown');
  assert.equal(testMove(parseMap('O.X'), pos(0, 0), pos(2, 0)), 'blocked');
});

test('crash state', () => {
  assert.equal(crashState(parseMap('XXX\nXOX\nXXX'), pos(1, 1), pos(0, 0)), 'crash');
  assert.equal(crashState(parseMap('XXX\nXO.\nXXX'), pos(1, 1), pos(0, 0)), 'unknown');
  assert.equal(crashState(parseMap('XXX\nXOO\nXXX'), pos(1, 1), pos(0, 0)), 'no-crash');
});

test('legal moves match the server in game 151045', () => {
  const game = loadGame(151045);
  const ben = game.players.find((p) => p.id === BEN);
  const last = ben.moves[ben.moves.length - 1];
  const mine = legalMoves(parseMap(game.map.code), last, pos(last.xv, last.yv))
    .map((m) => `${m.x},${m.y}`)
    .sort();
  const server = ben.possibles.map((m) => `${m.x},${m.y}`).sort();
  assert.deepEqual(mine, server);
});

// Issue #3: with checkpoints off, a move may not touch a finish field after a
// start field (the starting cell counts). The order along the line matters.
test('checkpoints off: no finish after a start field in the same move', () => {
  const off = { ...parseMap('FSO\nFSO'), noCheckpoints: true };
  const on = parseMap('FSO\nFSO');
  assert.equal(testMove(off, pos(1, 0), pos(0, 1)), 'blocked'); // from S onto F
  assert.equal(testMove(off, pos(2, 0), pos(0, 0)), 'blocked'); // over S onto F
  assert.equal(testMove(off, pos(0, 0), pos(2, 0)), 'clear'); // F before S: allowed
  assert.equal(testMove(off, pos(1, 0), pos(2, 1)), 'clear'); // no F on the line
  assert.equal(testMove(on, pos(1, 0), pos(0, 1)), 'clear'); // checkpoints on
  const crossing = { ...parseMap('OFSO'), noCheckpoints: true };
  assert.equal(testMove(crossing, pos(3, 0), pos(0, 0)), 'blocked'); // over S, over F
});

test('legal moves match the server around the finish (152454 … 152508)', async () => {
  const { gameMap } = await import('../src/game.js');
  const { ownMap } = await import('../src/data.js');
  for (const name of ['152454-a', '152503-a', '152503-b', '152504-a', '152504-b', '152506-a', '152508-a']) {
    const game = ownMap(readJson(`snapshots/${name}.json`));
    const ben = game.players.find((p) => p.id === BEN);
    const last = ben.moves[ben.moves.length - 1];
    const others = game.players.filter((p) => p.id !== BEN && p.moves.length).map((p) => p.moves[p.moves.length - 1]);
    const mine = legalMoves(gameMap(game), last, pos(last.xv, last.yv), others).map((m) => `${m.x},${m.y}`).sort();
    const server = ben.possibles.map((m) => `${m.x},${m.y}`).sort();
    assert.deepEqual(mine, server, name);
  }
});
