import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderMarks, markTexts } from '../src/ui/orderMarks.js';

test('marks: games with an order, with the moves left; others none', () => {
  const marks = orderMarks({
    151223: 'Plan fertig D',
    151457: 'Plan A\n#depp-fuer-3-zuege',
    152454: '#depp-fuer-1-zuege',
    152503: '',
  });
  assert.deepEqual([...marks], [
    ['151457', markTexts.order(3)],
    ['152454', 'D.E.P.P. fährt noch 1 Zug'],
  ]);
});

test('marks: an order the pilot skips (two tags) is marked as unclear', () => {
  assert.deepEqual([...orderMarks({ 1: '#depp-fuer-2-zuege #depp-fuer-3-zuege' })], [['1', markTexts.error]]);
});

test('marks: no notes, no marks', () => {
  assert.equal(orderMarks(null).size, 0);
});
