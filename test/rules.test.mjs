import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { nextVectors, testMove, legalMoves, crashState } from '../src/rules.js';
import { loadGame, BEN } from './helpers.mjs';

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
