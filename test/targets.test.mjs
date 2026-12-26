import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { parseMap } from '../src/map.js';
import { targetsOf, reachedBy, targetStatus } from '../src/targets.js';
import { dropPlayed } from '../src/planCheck.js';
import { loadGame, loadPlan, BEN } from './helpers.mjs';

const step = (x, y, xv, yv) => ({ x, y, xv, yv });

test('targets in order with their rows and columns', () => {
  const map = parseMap('XXXXXX\nS2O1FX\nXO1OFX');
  const targets = targetsOf(map);
  assert.deepEqual(targets.map((t) => t.id), ['1', '2', 'F']);
  assert.deepEqual([...targets[0].columns].sort(), [2, 3]);
  assert.deepEqual([...targets[0].rows].sort(), [1, 2]);
  assert.deepEqual([...targets[2].columns], [4]);
});

test('a target counts when the move line touches it, relocations do not', () => {
  const map = parseMap('SO1OOFX');
  const moves = [step(0, 0, 0, 0), step(1, 0, 1, 0), step(3, 0, 2, 0)];
  assert.deepEqual([...reachedBy(map, moves)], ['1']);
  const crash = [step(3, 0, 0, 0), { ...step(5, 0, 0, 0), crash: 1 }];
  assert.equal(reachedBy(map, crash).size, 0);
});

test('only the last target along one move counts', () => {
  const map = parseMap('SO1O2OOX');
  const moves = [step(0, 0, 0, 0), step(4, 0, 4, 0)];
  assert.deepEqual([...reachedBy(map, moves)], ['2']);
  const back = [step(5, 0, 0, 0), step(1, 0, -4, 0)];
  assert.deepEqual([...reachedBy(map, back)], ['1']);
});

test('the finish counts only after all checkpoints', () => {
  const map = parseMap('SO1OOFX');
  const skip = [step(0, 0, 0, 0), step(1, 0, 1, 0), step(5, 0, 4, 0)];
  assert.deepEqual([...reachedBy(map, skip)], []);
  const both = [step(0, 0, 0, 0), step(5, 0, 5, 0)];
  assert.deepEqual([...reachedBy(map, both)], [], 'CP 1 and finish in one move: only the finish, too early');
  const fair = [step(0, 0, 0, 0), step(2, 0, 2, 0), step(5, 0, 3, 0)];
  assert.deepEqual([...reachedBy(map, fair)], ['1', 'F']);
  assert.deepEqual([...reachedBy(map, [step(2, 0, 0, 0), step(5, 0, 3, 0)], new Set(['1']))], ['F']);
});

test('a crash reset onto the finish counts only with the next move, even one leaving it', () => {
  const map = parseMap('SO1OOFO');
  const moves = [step(0, 0, 0, 0), step(2, 0, 2, 0), { ...step(5, 0, 0, 0), crash: 1 }];
  assert.deepEqual([...reachedBy(map, moves)], ['1']);
  assert.deepEqual([...reachedBy(map, [...moves, step(6, 0, 1, 0)])], ['1', 'F']);
});

test('passed checkpoints match checkedCps of the server in all fixture games', () => {
  let players = 0;
  for (const file of readdirSync(new URL('./fixtures/games/', import.meta.url))) {
    const game = loadGame(file.replace('.json', ''));
    if (!game.map.cps || game.map.cps.length === 0) continue;
    const map = parseMap(game.map.code);
    for (const player of game.players || []) {
      if (!Array.isArray(player.checkedCps)) continue;
      const passed = [...reachedBy(map, player.moves || [])].filter((id) => id !== 'F').sort();
      assert.deepEqual(passed, player.checkedCps.map(String).sort(), `${file} ${player.name}`);
      players++;
    }
  }
  assert.ok(players > 50);
});

test('the finish is reached exactly by the ranked players still in the game', () => {
  let players = 0;
  for (const file of readdirSync(new URL('./fixtures/games/', import.meta.url))) {
    const game = loadGame(file.replace('.json', ''));
    const map = parseMap(game.map.code);
    for (const player of game.players || []) {
      if (player.status !== 'ok') continue;
      assert.equal(reachedBy(map, player.moves || []).has('F'), player.rank > 0, `${file} ${player.name}`);
      players++;
    }
  }
  assert.ok(players > 50);
});

test('passed targets are dull by default, a saved choice wins', () => {
  const game = loadGame(151045);
  const map = parseMap(game.map.code);
  const me = game.players.find((p) => p.id === BEN);
  const plan = dropPlayed(me.moves, loadPlan('151045-a'));
  const byId = (list) => Object.fromEntries(list.map((t) => [t.id, t]));
  const status = byId(targetStatus(map, me.moves, plan));
  assert.equal(status['9'].passed, true);
  assert.equal(status['9'].hidden, true);
  assert.equal(status['1'].hidden, false);
  const chosen = byId(targetStatus(map, me.moves, plan, { 9: false, 1: true }));
  assert.equal(chosen['9'].hidden, false);
  assert.equal(chosen['1'].hidden, true);
});

test('checkpoints off (152503, 152504): only the finish is a target, its fields are floor', async () => {
  const { ownMap } = await import('../src/data.js');
  const { parseMap, fieldAt } = await import('../src/map.js');
  const { targetStatus } = await import('../src/targets.js');
  const { readFileSync } = await import('node:fs');
  const raw = JSON.parse(readFileSync(new URL('./fixtures/snapshots/152503-a.json', import.meta.url), 'utf8'));
  assert.equal(raw.cps, false);
  const game = ownMap(raw);
  assert.doesNotMatch(game.map.code, /[1-9]/);
  const map = parseMap(game.map.code);
  const status = targetStatus(map, [], []);
  assert.deepEqual(status.map((t) => t.id), ['F']);
  // With checkpoints on, nothing changes.
  const on = ownMap({ ...raw, cps: true });
  assert.equal(on.map.code, raw.map.code);
  assert.equal(fieldAt(parseMap(raw.map.code), ...firstDigit(raw.map.code)), 'checkpoint');
});

function firstDigit(code) {
  const rows = code.split('\n');
  for (let y = 0; y < rows.length; y++) {
    const x = rows[y].search(/[1-9]/);
    if (x >= 0) return [x, y];
  }
  return [0, 0];
}

test('checkpoints off (152506, map 49): touching the finish ends the race at once', async () => {
  // classic, start 69,16, then 70,16 and onto the finish 71,15: finished, rank 1, no checkpoint.
  const { ownMap } = await import('../src/data.js');
  const { readFileSync } = await import('node:fs');
  const game = ownMap(JSON.parse(readFileSync(new URL('./fixtures/snapshots/152506-b.json', import.meta.url), 'utf8')));
  const me = game.players[0];
  assert.equal(me.rank, 1);
  assert.deepEqual(targetStatus(parseMap(game.map.code), me.moves, []).map((t) => [t.id, t.passed]), [['F', true]]);
});
