import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { checkPlan, dropPlayed } from '../src/planCheck.js';
import { checkGame } from '../src/game.js';
import { loadGameForPlan, loadPlan, BEN } from './helpers.mjs';

function checkFixture(name) {
  const game = loadGameForPlan(name);
  return checkGame({ ...game, 'planned-moves': loadPlan(name) }, BEN);
}

const step = (x, y, xv, yv) => ({ x, y, xv, yv });

test('a dropped restart is a crash error for the plain check (plan-repair handles it)', () => {
  const map = parseMap('XXXXXX\nXSOOOX\nXOOOOX\nXXXXXX');
  const history = [step(1, 1, 0, 0), step(2, 1, 1, 0), step(4, 1, 2, 0)];
  // At (4, 1) with vector (2, 0): crash, ZZZ 5 takes us back to the start (1, 1).
  const dropped = [step(4, 1, 2, 0), step(2, 2, 0, 0), step(3, 2, 1, 0)];
  const result = checkPlan({ map, zzz: 5, history, plan: dropped });
  assert.equal(result.kind, 'crash');
  assert.deepEqual(result.crashes, [{ number: 1, step: 2, point: { x: 1, y: 1 }, explicit: false }]);
  const restart = [step(4, 1, 2, 0), step(1, 1, 0, 0), step(2, 2, 1, 1)];
  assert.deepEqual(checkPlan({ map, zzz: 5, history, plan: restart }).crashes, [
    { number: 1, step: 2, point: { x: 1, y: 1 }, explicit: true },
  ]);
});

test('fixture plans give the expected results', () => {
  assert.equal(checkFixture('151045-a').kind, 'valid');
  assert.equal(checkFixture('150844-a').kind, 'valid');
  assert.equal(checkFixture('152362-a').kind, 'valid');
  assert.equal(checkFixture('151385-a').kind, 'valid');
  assert.equal(checkFixture('151446-a').kind, 'valid');

  // Step numbers are the app's move numbers: the start entry and crash
  // restarts are no moves (151806-a). result.index is the plan entry.
  const brokenCrash = checkFixture('151045-b');
  assert.equal(brokenCrash.kind, 'crash');
  assert.equal(brokenCrash.step, 1);
  assert.equal(brokenCrash.index, 3);
  assert.deepEqual(brokenCrash.resetPoint, { x: 53, y: 47 });
  assert.equal(
    brokenCrash.message,
    'Sogar ein D.E.P.P. sieht, dass nach Zug 1 ein Crash kommt und der Plan am Wiedereinstiegspunkt weitergehen muss.',
  );

  const jump = checkFixture('150844-b');
  assert.equal(jump.kind, 'jump');
  assert.equal(jump.message, 'Sogar ein D.E.P.P. sieht, dass du den Sprung in Zug 3 nicht schaffen kannst.');

  // P fields are walls: step 73 has no move left, so step 74 is the right restart.
  assert.equal(checkFixture('151706-a').kind, 'valid');

  // a was saved 7 moves earlier than b; the played moves are dropped, so both count alike.
  for (const name of ['151603-a', '151603-b']) {
    const result = checkFixture(name);
    assert.equal(result.kind, 'crash');
    assert.equal(result.step, 86);
    assert.deepEqual(result.resetPoint, { x: 39, y: 124 });
  }

  // a was saved 10 moves earlier than b.
  for (const name of ['151724-a', '151724-b']) {
    const result = checkFixture(name);
    assert.equal(result.kind, 'crash');
    assert.equal(result.step, 26);
    assert.deepEqual(result.resetPoint, { x: 45, y: 15 });
  }

  // App bug "respawn point eaten": 151588-b and 152393-a before the save,
  // 151588-a and 152393-b/c after it. The game check sees them repaired
  // (plan-repair); the plain check reports the crash.
  for (const name of ['151588-a', '151588-b', '152393-a', '152393-b', '152393-c']) {
    assert.equal(checkFixture(name).kind, 'valid', name);
  }
  for (const name of ['152393-b', '152393-c']) {
    const game = loadGameForPlan(name);
    const me = game.players.find((player) => player.id === BEN);
    const result = checkPlan({ map: parseMap(game.map.code), zzz: game.zzz, history: me.moves, plan: loadPlan(name) });
    assert.equal(result.kind, 'crash');
    assert.equal(result.step, 17);
    assert.deepEqual(result.resetPoint, { x: 20, y: 3 });
  }

  // Not the app's bug: the history has 3 moves, nothing to re-drive. The restart
  // after crash 4 is one entry too late on the plan's own route (45,45 instead
  // of 42,48); no ZZZ reaches 45,45, because crash 3 lies in the counted stretch.
  const late = checkFixture('151806-a');
  assert.equal(late.kind, 'crash');
  assert.equal(late.step, 90);
  assert.equal(late.index, 95);
  assert.deepEqual(late.resetPoint, { x: 42, y: 48 });

  // No legal move left at 41,19: the crash is certain but not recorded yet.
  // The plan starts at its reset point 33,18 from vector (0, 0).
  assert.equal(checkFixture('151388-a').kind, 'valid');

  const secondCrash = checkFixture('150844-d');
  assert.equal(secondCrash.kind, 'crash');
  assert.equal(secondCrash.step, 28);
  assert.deepEqual(secondCrash.resetPoint, { x: 128, y: 79 });

  const vector = checkFixture('150844-c');
  assert.equal(vector.kind, 'vector');
  assert.equal(vector.message, 'Sogar ein D.E.P.P. sieht, dass in Zug 27 der Vektor 2,-3 nicht möglich ist.');
});

const corridor = parseMap('XXXXXXXX\nSOOOOOOX\nXXXXXXXX');
const history = [step(0, 1, 0, 0)];

test('valid plan on a small map', () => {
  const plan = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(3, 1, 2, 0)];
  assert.equal(checkPlan({ map: corridor, zzz: 2, history, plan }).valid, true);
});

test('vector too far', () => {
  const plan = [step(0, 1, 0, 0), step(2, 1, 2, 0)];
  const result = checkPlan({ map: corridor, zzz: 2, history, plan });
  assert.equal(result.message, 'Sogar ein D.E.P.P. sieht, dass in Zug 2 der Vektor 2,0 nicht möglich ist.');
});

test('position does not fit the vector', () => {
  const plan = [step(0, 1, 0, 0), step(2, 1, 1, 0)];
  assert.equal(checkPlan({ map: corridor, zzz: 2, history, plan }).kind, 'vector');
});

test('through a wall', () => {
  const plan = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(1, 2, 0, 1)];
  const result = checkPlan({ map: corridor, zzz: 2, history, plan });
  assert.equal(result.step, 3);
  assert.equal(result.kind, 'vector');
});

test('step 1 must be in the history', () => {
  const plan = [step(4, 1, 0, 0), step(5, 1, 1, 0)];
  const result = checkPlan({ map: corridor, zzz: 2, history, plan });
  assert.equal(result.message, 'Sogar ein D.E.P.P. sieht, dass in Zug 1 der Vektor 0,0 nicht möglich ist.');
});

test('before the first move, step 1 must be on a start field', () => {
  const onStart = [step(0, 1, 0, 0), step(1, 1, 1, 0)];
  assert.equal(checkPlan({ map: corridor, zzz: 2, history: [], plan: onStart }).valid, true);
  const offStart = [step(2, 1, 0, 0), step(3, 1, 1, 0)];
  assert.equal(checkPlan({ map: corridor, zzz: 2, history: [], plan: offStart }).step, 1);
});

test('crash with the right and the wrong restart', () => {
  const real = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(3, 1, 2, 0)];
  const toCrash = [step(3, 1, 0, 0), step(6, 1, 3, 0)];
  const good = checkPlan({ map: corridor, zzz: 2, history: real, plan: [...toCrash, step(1, 1, 0, 0)] });
  assert.equal(good.valid, true);
  const bad = checkPlan({ map: corridor, zzz: 2, history: real, plan: [...toCrash, step(3, 1, 0, 0)] });
  assert.equal(bad.kind, 'crash');
  assert.equal(bad.step, 3);
  assert.deepEqual(bad.resetPoint, { x: 1, y: 1 });
});

test('pending crash: a plan may start at the reset point of a crash not yet recorded', () => {
  const real = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(3, 1, 2, 0), step(6, 1, 3, 0)];
  const fromReset = checkPlan({ map: corridor, zzz: 2, history: real, plan: [step(1, 1, 0, 0), step(2, 1, 1, 0)] });
  assert.equal(fromReset.valid, true);
  const notPending = real.slice(0, 3);
  const withRealVector = checkPlan({ map: corridor, zzz: 2, history: notPending, plan: [step(1, 1, 0, 0), step(1, 1, 0, 0)] });
  assert.equal(withRealVector.kind, 'jump');
});

test('ZZZ 0: the restart may be the first move away from the crash point', () => {
  const real = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(3, 1, 2, 0)];
  const toCrash = [step(3, 1, 0, 0), step(6, 1, 3, 0)];
  const implicit = checkPlan({ map: corridor, zzz: 0, history: real, plan: [...toCrash, step(5, 1, -1, 0)] });
  assert.equal(implicit.valid, true);
  const explicit = checkPlan({ map: corridor, zzz: 0, history: real, plan: [...toCrash, step(6, 1, 0, 0), step(5, 1, -1, 0)] });
  assert.equal(explicit.valid, true);
  const tooFast = checkPlan({ map: corridor, zzz: 0, history: real, plan: [...toCrash, step(4, 1, -2, 0)] });
  assert.equal(tooFast.kind, 'crash');
  assert.equal(tooFast.step, 3);
  assert.deepEqual(tooFast.resetPoint, { x: 6, y: 1 });
});

test('moves played since saving are dropped from the plan', () => {
  const played = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(3, 1, 2, 0)];
  const saved = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(3, 1, 2, 0), step(6, 1, 3, 0)];
  assert.deepEqual(dropPlayed(played, saved), saved.slice(2));
  const result = checkPlan({ map: corridor, zzz: 2, history: played, plan: [...saved.slice(0, 3), step(7, 1, 4, 0)] });
  assert.equal(result.kind, 'vector');
  assert.equal(result.step, 2);
});

test('jump: 0,0 without a crash', () => {
  const plan = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(4, 1, 0, 0), step(5, 1, 1, 0)];
  const result = checkPlan({ map: corridor, zzz: 2, history, plan });
  assert.equal(result.kind, 'jump');
  assert.equal(result.step, 3);
});

test('dark cell on the way', () => {
  const map = parseMap('XXXXXX\nSOO..X\nXXXXXX');
  const plan = [step(0, 1, 0, 0), step(1, 1, 1, 0), step(3, 1, 2, 0)];
  const result = checkPlan({ map, zzz: 2, history, plan });
  assert.equal(result.kind, 'dark');
  assert.equal(result.valid, null);
  assert.equal(result.message, 'Der D.E.P.P. sieht nichts im Dunkeln.');
});

test('an error before the dark wins', () => {
  const map = parseMap('XXXXXX\nSOO..X\nXXXXXX');
  const plan = [step(0, 1, 0, 0), step(2, 1, 2, 0), step(3, 1, 1, 0)];
  assert.equal(checkPlan({ map, zzz: 2, history, plan }).kind, 'vector');
});

test('no plan', () => {
  const result = checkPlan({ map: corridor, zzz: 2, history, plan: [] });
  assert.equal(result.message, 'Der D.E.P.P. kann den Plan nicht finden.');
});

test('151457 (ZZZ 0): moves played after crashes the plan leaves out are dropped too', () => {
  const game = loadGameForPlan('151457-a');
  const plan = loadPlan('151457-a').map((e) => ({ x: +e.x, y: +e.y, xv: +e.xv, yv: +e.yv }));
  const stored = dropPlayed(game.players.find((p) => p.id === BEN).moves, plan);
  assert.deepEqual(stored[0], { x: 375, y: 3, xv: 2, yv: 0 });
});

test('checkpoints off: from the start onto the finish is a vector error (152503-a, issue #3)', async () => {
  const { ownMap } = await import('../src/data.js');
  const game = ownMap(loadGameForPlan('152503-a'));
  const result = checkGame(game, BEN);
  assert.equal(result.kind, 'vector');
  assert.equal(result.step, 1);
  assert.deepEqual(result.vector, { x: -1, y: -1 });
  // The same plan with checkpoints on passes.
  assert.equal(checkGame(ownMap({ ...game, cps: true }), BEN).kind, 'valid');
});

// 152533-a: a new game where Ben never planned: the game data has neither
// `planned-moves` nor `notes` (not even empty). That is "no plan".
test('a game never planned: no planned-moves key, the check finds no plan', () => {
  const game = loadGameForPlan('152533-a');
  assert.equal('planned-moves' in game, false);
  assert.equal('notes' in game, false);
  assert.equal(checkGame(game, BEN).kind, 'none');
});
