import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toRows, sortRows, dranText } from '../src/ui/sortGames.js';
import { readJson, BEN } from './helpers.mjs';

test('Dran: highest days first, then lowest, then "not my turn"', () => {
  const rows = toRows(
    [
      { id: 1, name: 'a', next: { id: 7 }, blocked: 9 },
      { id: 2, name: 'b', next: { id: BEN }, blocked: 0 },
      { id: 3, name: 'c', next: { id: BEN }, blocked: 12 },
      { id: 4, name: 'd', next: null, blocked: 0 },
      { id: 5, name: 'e', next: { id: BEN }, blocked: 3 },
    ],
    BEN,
  );
  assert.deepEqual(sortRows(rows, 'dran').map((r) => r.id), [3, 5, 2, 1, 4]);
  assert.deepEqual(sortRows(rows, 'dran').map(dranText), ['12', '3', '0', '–', '–']);
});

test('number and name sort, both directions', () => {
  const rows = toRows([{ id: 9, name: 'Zebra' }, { id: 2, name: 'Äpfel' }, { id: 5, name: 'Mitte' }], BEN);
  assert.deepEqual(sortRows(rows, 'id').map((r) => r.id), [2, 5, 9]);
  assert.deepEqual(sortRows(rows, 'id', true).map((r) => r.id), [9, 5, 2]);
  assert.deepEqual(sortRows(rows, 'name').map((r) => r.name), ['Äpfel', 'Mitte', 'Zebra']);
});

test('Ben\'s real game list: 81 games, his turn first', () => {
  const rows = sortRows(toRows(readJson('user/games_mine_1_limit_200.json'), BEN), 'dran');
  assert.equal(rows.length, 81);
  const mine = rows.filter((r) => r.dran !== null).length;
  assert.ok(mine > 0);
  assert.ok(rows.slice(0, mine).every((r) => r.dran !== null));
  assert.ok(rows.slice(mine).every((r) => r.dran === null));
});
