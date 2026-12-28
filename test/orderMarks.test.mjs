import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orderMarks, markTexts } from '../src/ui/orderMarks.js';
import { stopTexts, stopLabels } from '../src/autopilot.js';

test('marks: games with an order, with the moves left; others none', () => {
  const marks = orderMarks({
    151223: 'Plan fertig D',
    151457: 'Plan A\n#depp-fuer-3-zuege',
    152454: '#depp-fuer-1-zuege',
    152503: '',
  });
  assert.deepEqual([...marks], [
    ['151457', { text: markTexts.order(3), error: false }],
    ['152454', { text: 'D.E.P.P. fährt noch 1 Zug', error: false }],
  ]);
});

test('marks: an order the pilot skips (two tags, 0 moves) is unclear, in red', () => {
  for (const note of ['#depp-fuer-2-zuege #depp-fuer-3-zuege', '#depp-fuer-0-zuege']) {
    const mark = orderMarks({ 1: note }).get('1');
    assert.equal(mark.text, 'Was soll der D.E.P.P. machen?');
    assert.equal(mark.error, true);
  }
});

test('marks: a stop for an error, in red, the long reason as tooltip', () => {
  const mark = orderMarks({ 1: `Plan A\n${stopTexts.note(stopTexts.lousy)}` }).get('1');
  assert.deepEqual(mark, { text: stopLabels.lausig, error: true, title: stopTexts.lousy });
  // A new order wins over an old stop tag left in the note.
  assert.equal(orderMarks({ 1: `${stopTexts.note(stopTexts.lousy)} #depp-fuer-2-zuege` }).get('1').error, false);
});

test('marks: 151452-b, a stop tag written by hand, shows its own text', () => {
  const game = JSON.parse(readFileSync(new URL('./fixtures/snapshots/151452-b.json', import.meta.url), 'utf8'));
  assert.deepEqual(orderMarks({ 151452: game.notes }).get('151452'), { text: 'D.E.P.P. Plan lausig', error: true, title: 'D.E.P.P. Plan lausig' });
});

test('marks: no notes, no marks', () => {
  assert.equal(orderMarks(null).size, 0);
});
