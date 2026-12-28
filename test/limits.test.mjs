import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deppLimits } from '../src/limits.js';
import { decide, stopTexts, stopLabels, parseStop } from '../src/autopilot.js';
import { lineText, logLine } from '../src/pilotLog.js';

const live = (name) => JSON.parse(readFileSync(new URL(`./fixtures/live/152454-${name}.json`, import.meta.url), 'utf8'));
const snapshot = (name) => JSON.parse(readFileSync(new URL(`./fixtures/snapshots/${name}.json`, import.meta.url), 'utf8'));
const ME = 3348;
const entry = (x, y, xv, yv) => ({ x, y, xv, yv });
const game = (comment, plan) => ({ ...live('16-stand'), comment, notes: '#depp-fuer-5-zuege', 'planned-moves': plan });
const none = { none: false, noPilot: false, noPlans: false };

test('the creator\'s tags in the comment', () => {
  assert.equal(snapshot('152508-a').comment, 'für den Depp'); // a plain comment
  assert.deepEqual(deppLimits(snapshot('152508-a')), none);
  assert.deepEqual(deppLimits({}), none);
  assert.deepEqual(deppLimits({ comment: 'Bitte fair: #keine-deppen' }), { none: true, noPilot: true, noPlans: true });
  assert.deepEqual(deppLimits({ comment: '#KEINE-DEPP-PILOTEN' }), { none: false, noPilot: true, noPlans: false });
  assert.deepEqual(deppLimits({ comment: 'x #keine-depp-plaene\n' }), { none: false, noPilot: false, noPlans: true });
  assert.deepEqual(deppLimits({ comment: '#keine-depp-plaene-bitte #keine-deppenx' }), none);
  // The random map creator's JSON in the comment holds no tag.
  assert.deepEqual(deppLimits({ comment: '{"generator":"zickzack","night":1}' }), none);
});

test('#keine-deppen and #keine-depp-piloten: the pilot stops with a stop tag', () => {
  const plan = [entry(13, 1, 0, 0), entry(12, 2, -1, 1)];
  for (const comment of ['#keine-deppen', '#keine-depp-piloten']) {
    const d = decide(game(comment, plan), ME, 'Ben Mor');
    assert.deepEqual(d, { action: 'stop', reason: stopTexts.forbidden, note: `#depp-gestoppt-verboten: ${stopTexts.forbidden}` });
    assert.equal(stopLabels[parseStop(d.note).kind], 'Hier darf der D.E.P.P. nicht ans Steuer');
  }
  assert.deepEqual(lineText(...logLine.stop(stopTexts.forbidden)), { text: `Beendet: ${stopTexts.forbidden}`, error: true });
});

test('#keine-depp-plaene: the pilot drives the app\'s plan blindly', () => {
  // The check fails at the jump to 30,30, so normally the move before it is the
  // last one, with the lousy-plan Bordfunk. Blind, it is just the next move.
  const plan = [entry(13, 1, 0, 0), entry(12, 2, -1, 1), entry(30, 30, 5, 5)];
  const checked = decide(game('', plan), ME, 'Ben Mor');
  assert.equal(checked.action, 'move');
  assert.equal(checked.lousy, true);
  const blind = decide(game('#keine-depp-plaene', plan), ME, 'Ben Mor');
  assert.equal(blind.action, 'move');
  assert.deepEqual([blind.entry.x, blind.entry.y], [12, 2]);
  assert.equal(blind.lousy, false);
  assert.equal(blind.last, false);
  // The server doesn't offer the next move: it ends there.
  const refused = game('#keine-depp-plaene', plan);
  refused.players = refused.players.map((p) => (p.id === ME ? { ...p, possibles: p.possibles.filter((q) => !(q.x === 12 && q.y === 2)) } : p));
  assert.equal(decide(refused, ME, 'Ben Mor').reason, stopTexts.lousy);
});
