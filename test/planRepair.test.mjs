import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { dropPlayed } from '../src/planCheck.js';
import { analyzePlan, moveNumbers, historyNumbers, addTag, removeTag, parseTags, applyRepair, samePlan, repairTexts } from '../src/planRepair.js';
import { createClient } from '../src/api/client.js';
import { loadGameForPlan, loadPlan, loadGame, BEN } from './helpers.mjs';
import { appSave } from '../scripts/lib/appSave.mjs';

function analyzeFixture(name, note = '') {
  const game = loadGameForPlan(name);
  const me = game.players.find((player) => player.id === BEN);
  return { game, me, analysis: analyzePlan({ map: parseMap(game.map.code), zzz: game.zzz, history: me.moves, plan: loadPlan(name), note }) };
}

const step = (x, y, xv, yv) => ({ x, y, xv, yv });
const plain = (list) => list.map(({ x, y, xv, yv }) => ({ x, y, xv, yv }));

test('at risk: the plan stays, the note gets the tag', () => {
  for (const [name, tag] of [
    ['152393-a', '#app-plan-respawn-point-eaten-3-20-3'],
    ['151588-b', '#app-plan-respawn-point-eaten-3-140-53'],
  ]) {
    const { analysis } = analyzeFixture(name);
    assert.equal(analysis.result.kind, 'valid', name);
    assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['risk'], name);
    assert.equal(analysis.write.plan, null, name);
    assert.equal(analysis.write.note, tag, name);
    assert.equal(analysis.label, 'Notiz ergänzen', name);
  }
  const { analysis } = analyzeFixture('152393-a');
  assert.equal(
    analysis.hints[0].text,
    'Achtung: Die App wird beim nächsten Speichern den Wiedereinstieg bei Crash 3 (20,3) verschlucken.',
  );
});

test('eaten: repaired as the plan before the save, with the tag', () => {
  const before = analyzeFixture('152393-a').analysis.plan;
  for (const name of ['152393-b', '152393-c']) {
    const { analysis, me } = analyzeFixture(name);
    assert.equal(analysis.result.kind, 'valid', name);
    assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['eaten'], name);
    assert.equal(analysis.label, 'Plan reparieren', name);
    assert.equal(analysis.write.note, '#app-plan-respawn-point-eaten-3-20-3', name);
    // The repaired plan follows the plan as it was before the save.
    const repaired = dropPlayed(me.moves, analysis.write.plan);
    assert.deepEqual(plain(repaired), plain(before).slice(0, repaired.length), name);
    assert.deepEqual(analysis.changes, [
      'Wiedereinstieg bei Crash 3 (20,3) wieder einsetzen',
      'Notiz: #app-plan-respawn-point-eaten-3-20-3 ergänzen',
    ]);
  }
  // 20,3 (0,0) and 21,3 … 25,3 are put back without numbers (the app shows
  // none of them: 25,3 (0,0) is a restart there); the moves after keep theirs.
  const { analysis } = analyzeFixture('152393-b');
  const back = analysis.plan.filter((entry) => entry.putBack);
  assert.deepEqual(back.map((entry) => [entry.x, entry.y, entry.number]), [
    [20, 3, null], [21, 3, null], [22, 3, null], [23, 3, null], [24, 3, null], [25, 3, null],
  ]);
  assert.deepEqual(analysis.plan.slice(-2).map((entry) => entry.number), [16, 17]);
  assert.equal(
    analysis.hints[0].text,
    'Die App hat den Wiedereinstieg bei Crash 3 (20,3) verschluckt. Der D.E.P.P. prüft den Plan so, wie du ihn gemeint hast.',
  );

  const start = analyzeFixture('151588-a').analysis;
  assert.equal(start.result.kind, 'valid');
  assert.equal(start.write.note, '#app-plan-respawn-point-eaten-3-140-53');
});

test('a plain broken crash is no repair (151045-b)', () => {
  const { analysis } = analyzeFixture('151045-b');
  assert.equal(analysis.result.kind, 'crash');
  assert.equal(analysis.result.step, 1);
  assert.equal(analysis.result.index, 3);
  assert.deepEqual(analysis.hints, []);
  assert.equal(analysis.label, null);
});

// Hand-made: two lanes, both dead ends (4,1 and 3,2 have no move left).
// Played: start 1,1, then 2,1 and 3,1 with vector (1, 0). ZZZ 9 resets to 1,1.
const lanes = parseMap('XXXXXX\nXSOOOX\nXOOOXX\nXXXXXX');
const played = [step(1, 1, 0, 0), step(2, 1, 1, 0), step(3, 1, 1, 0)];

test('hand-made: eaten with E as the last entry gives the error, no tag, no repair', () => {
  const corridor = parseMap('XXXXXX\nXSOOOX\nXXXXXX');
  const played = [step(1, 1, 0, 0), step(2, 1, 1, 0), step(3, 1, 1, 0)];
  // At 3,1 (1,0): 4,1 is the last field, then crash. ZZZ 9 puts it back to 1,1.
  const plan = [step(3, 1, 1, 0), step(4, 1, 1, 0), step(2, 1, 0, 0)];
  const analysis = analyzePlan({ map: corridor, zzz: 9, history: played, plan, note: '' });
  assert.equal(analysis.result.kind, 'crash');
  assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['eatenLast']);
  assert.equal(analysis.hints[0].text, 'Die App hat vermutlich den Wiedereinstieg bei Crash 1 (1,1) verschluckt.');
  assert.equal(analysis.write.plan, null);
  assert.equal(analysis.write.note, null);
  assert.equal(analysis.label, null);
  // With a move after it (one the app would not have eaten), it is repaired.
  const longer = analyzePlan({ map: lanes, zzz: 9, history: played, plan: [...plan, step(3, 2, 1, 1)], note: '' });
  assert.equal(longer.result.kind, 'valid');
  assert.deepEqual(plain(longer.write.plan), [step(3, 1, 1, 0), step(4, 1, 1, 0), step(1, 1, 0, 0), step(2, 1, 1, 0), step(3, 2, 1, 1)]);
  assert.equal(longer.write.note, '#app-plan-respawn-point-eaten-1-1-1');
});

test('hand-made: a restart that leaves the old route at once is nothing', () => {
  const plan = [step(3, 1, 1, 0), step(4, 1, 1, 0), step(1, 1, 0, 0), step(2, 2, 1, 1)];
  const analysis = analyzePlan({ map: lanes, zzz: 9, history: played, plan, note: '' });
  assert.equal(analysis.result.kind, 'valid');
  assert.deepEqual(analysis.hints, []);
  assert.equal(analysis.label, null);
});

test('hand-made: a stale tag is removed, a tag beyond the end of the check is kept', () => {
  const corridor = parseMap('XXXXXX\nXSOOOX\nXXXXXX');
  const played = [step(1, 1, 0, 0), step(2, 1, 1, 0), step(3, 1, 1, 0)];
  const plan = [step(3, 1, 1, 0), step(4, 1, 1, 0), step(1, 1, 0, 0), step(2, 1, 1, 0)];
  // Crash 1 at 1,1 is at risk (2,1 (1,0) was played from there).
  const note = 'Plan B\n#app-plan-respawn-point-eaten-1-9-9\nCP 3 zuerst #app-plan-respawn-point-eaten-1-1-1';
  const analysis = analyzePlan({ map: corridor, zzz: 9, history: played, plan, note });
  assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['risk', 'stale']);
  assert.equal(analysis.hints[1].text, 'In der Notiz steht #app-plan-respawn-point-eaten-1-9-9, aber dazu gibt es keinen Crash mehr.');
  assert.equal(analysis.write.note, 'Plan B\nCP 3 zuerst #app-plan-respawn-point-eaten-1-1-1');
  assert.equal(analysis.label, 'Notiz aufräumen');

  // The check stops at step 2 (vector error): crash 5 is not reached, its tag stays.
  const broken = [step(3, 1, 1, 0), step(5, 1, 2, 0)];
  const kept = analyzePlan({ map: corridor, zzz: 9, history: played, plan: broken, note: '#app-plan-respawn-point-eaten-5-1-1' });
  assert.equal(kept.result.kind, 'vector');
  assert.equal(kept.write.note, null);
  // A played crash (number 1 of 1 played) is stale.
  const crashed = [...played, step(4, 1, 1, 0), { ...step(1, 1, 0, 0), crash: 1 }];
  const gone = analyzePlan({ map: corridor, zzz: 9, history: crashed, plan: [step(1, 1, 0, 0)], note: '#app-plan-respawn-point-eaten-1-1-1' });
  assert.equal(gone.write.note, '');
});

test('hand-made: two eaten crashes in one plan give two tags', () => {
  const plan = [
    step(3, 1, 1, 0), step(4, 1, 1, 0), step(2, 1, 0, 0), step(3, 2, 1, 1), step(2, 1, 0, 0), step(3, 2, 1, 1),
  ];
  const analysis = analyzePlan({ map: lanes, zzz: 9, history: played, plan, note: '' });
  assert.equal(analysis.result.kind, 'valid');
  assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['eaten', 'eaten']);
  assert.equal(analysis.write.note, '#app-plan-respawn-point-eaten-1-1-1\n#app-plan-respawn-point-eaten-2-1-1');
  assert.equal(analysis.write.plan.length, 8);
  assert.deepEqual(analysis.plan.map((entry) => entry.number), [null, 1, null, null, 2, null, null, 3]);
});

test('move numbers: the start entry and restarts are no moves', () => {
  assert.deepEqual(moveNumbers([step(1, 1, 0, 0), step(2, 1, 1, 0), step(1, 1, 0, 0), step(2, 2, 1, 1)]), [null, 1, null, 2]);
  // Before the first move of the game, placing the car is move 1.
  assert.deepEqual(moveNumbers([step(1, 1, 0, 0), step(2, 1, 1, 0)], false), [1, 2]);
  // 151806-a: 96 entries after the played ones, 4 restarts, the app shows 91 moves.
  const { analysis } = analyzeFixture('151806-a');
  assert.equal(Math.max(...analysis.plan.map((entry) => entry.number ?? 0)), 91);
});

test('note tags: added at the end, removed with and without their line', () => {
  assert.equal(addTag('', '#t'), '#t');
  assert.equal(addTag('a', '#t'), 'a\n#t');
  assert.equal(addTag('a\n', '#t'), 'a\n#t');
  const tag = '#app-plan-respawn-point-eaten-3-20-3';
  assert.equal(removeTag(`a\n${tag}\nb`, tag), 'a\nb');
  assert.equal(removeTag(`a ${tag} b\r\nc`, tag), 'a b\r\nc');
  assert.equal(removeTag(`${tag}0`, tag), `${tag}0`);
  assert.deepEqual(parseTags(`x ${tag} #app-plan-respawn-point-eaten-12-1-2`).map((found) => found.number), [3, 12]);
});

// A stand-in for the server: records requests, answers from `state`.
function mockClient(state, { failNote = false } = {}) {
  const requests = [];
  const transport = async (path, { method, body }) => {
    requests.push({ path, method, body: body && JSON.parse(body) });
    if (method === 'GET') return new Response(JSON.stringify(state));
    if (failNote && path.startsWith('/api/notes/')) return new Response('', { status: 500 });
    return new Response('{}');
  };
  return { client: createClient({ transport }), requests };
}

test('writing: only what was checked, plan before note, values as strings', async () => {
  const { game, analysis } = analyzeFixture('152393-b');
  const checked = { plan: loadPlan('152393-b'), note: '' };
  const state = { ...game, 'planned-moves': checked.plan, notes: '' };

  const { client, requests } = mockClient(state);
  const done = await applyRepair({ client, gameId: 152393, checked, write: analysis.write });
  assert.deepEqual(done, { status: 'done', wrote: ['plan', 'note'] });
  assert.deepEqual(requests.map((request) => `${request.method} ${request.path}`), [
    'GET /api/games/152393?players=1&moves=1',
    'PUT /api/planned-moves/152393',
    'PUT /api/notes/152393',
  ]);
  assert.deepEqual(requests[1].body[0], { x: '21', y: '3', xv: '0', yv: '0' });
  assert.deepEqual(requests[2].body, { text: '#app-plan-respawn-point-eaten-3-20-3' });

  // Changed meanwhile (saved in the app): nothing is written.
  const changed = mockClient({ ...state, 'planned-moves': checked.plan.slice(0, -1) });
  assert.deepEqual(await applyRepair({ client: changed.client, gameId: 152393, checked, write: analysis.write }), { status: 'changed', wrote: [] });
  assert.equal(changed.requests.length, 1);
  const noteChanged = mockClient({ ...state, notes: 'neu' });
  assert.equal((await applyRepair({ client: noteChanged.client, gameId: 152393, checked, write: analysis.write })).status, 'changed');

  // The note write fails after the plan was written.
  const failing = mockClient(state, { failNote: true });
  const failed = await applyRepair({ client: failing.client, gameId: 152393, checked, write: analysis.write });
  assert.equal(failed.status, 'failed');
  assert.deepEqual(failed.wrote, ['plan']);
  assert.equal(failed.error.status, 500);
  assert.equal(failed.request, 'PUT /api/notes/152393');
  assert.equal(
    repairTexts.failed(failed.error, failed.wrote, failed.request),
    'Speichern fehlgeschlagen (PUT /api/notes/152393, Status 500). Der Plan ist gespeichert, die Notiz nicht.',
  );
});

test('samePlan compares numbers and strings alike', () => {
  assert.equal(samePlan([{ x: '1', y: '2', xv: '0', yv: '0' }], [step(1, 2, 0, 0)]), true);
  assert.equal(samePlan([step(1, 2, 0, 0)], [step(1, 2, 1, 0)]), false);
});

// Live, test game 152453 (2026-12-14, game since dropped): the plan written
// (sent) and the game after Ben saved it in the app (saved).
const live = (name) => JSON.parse(readFileSync(new URL(`./fixtures/live/${name}.json`, import.meta.url), 'utf8'));

// The app's save as the D.E.P.P. understands it (manifest: plan-repair, "The bug").
test('151226: the app save model turns the plan as meant (-b) into the saved one (-a) at both places', () => {
  const game = JSON.parse(readFileSync(new URL('./fixtures/snapshots/151226-b.json', import.meta.url), 'utf8'));
  const history = game.players.find((player) => player.id === BEN).moves;
  const meant = JSON.parse(readFileSync(new URL('./fixtures/plans/151226-b.json', import.meta.url), 'utf8'));
  const saved = JSON.parse(readFileSync(new URL('./fixtures/plans/151226-a.json', import.meta.url), 'utf8'));
  const model = appSave(history, meant);
  assert.equal(meant.length - model.length, 3, '263 → 260 entries: 251 → 247 moves');
  // Ben's recreation differs from the original route after entry 145 (one move more).
  assert.deepEqual(plain(model.slice(0, 146)), plain(saved.slice(0, 146)));
});

test('live 152453: the app saves as predicted, the D.E.P.P. repairs to what was sent', () => {
  const before = live('152453-before');
  const history = before.players.find((player) => player.id === BEN).moves;
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const sent = live(`152453-${id}-sent`);
    const saved = live(`152453-${id}-saved`);
    assert.deepEqual(plain(saved['planned-moves']), plain(appSave(history, sent)), id);
    const analysis = analyzePlan({
      map: parseMap(before.map.code), zzz: before.zzz, history, plan: saved['planned-moves'], note: '',
    });
    assert.equal(analysis.result.kind, 'valid', id);
    const eaten = { a: 1, b: 1, c: 2, d: 1, e: 0, f: 0 }[id];
    assert.equal(analysis.hints.filter((hint) => hint.kind === 'eaten').length, eaten, id);
    if (eaten) assert.deepEqual(plain(analysis.write.plan), plain(sent), id);
    else assert.equal(analysis.write.plan, null, id);
  }
});

test('live 152453: the sent plans are at risk, except the control f', () => {
  const before = live('152453-before');
  const history = before.players.find((player) => player.id === BEN).moves;
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const analysis = analyzePlan({
      map: parseMap(before.map.code), zzz: before.zzz, history, plan: live(`152453-${id}-sent`), note: '',
    });
    const risky = analysis.hints.filter((hint) => hint.kind === 'risk').length;
    assert.equal(risky, { a: 1, b: 1, c: 2, d: 1, e: 1, f: 0 }[id], id);
  }
});

function game151226(letter, note = '') {
  const game = JSON.parse(readFileSync(new URL(`./fixtures/snapshots/151226-${letter}.json`, import.meta.url), 'utf8'));
  const plan = JSON.parse(readFileSync(new URL(`./fixtures/plans/151226-${letter}.json`, import.meta.url), 'utf8'));
  const history = game.players.find((player) => player.id === BEN).moves;
  return { history, plan, analysis: analyzePlan({ map: parseMap(game.map.code), zzz: game.zzz, history, plan, note }) };
}

test('151226-a (damaged): both eaten places repaired, back to the plan as meant', () => {
  const { analysis } = game151226('a');
  assert.equal(analysis.result.kind, 'valid');
  assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['eaten', 'eaten']);
  assert.equal(analysis.label, 'Plan reparieren');
  const meant = JSON.parse(readFileSync(new URL('./fixtures/plans/151226-b.json', import.meta.url), 'utf8'));
  // Ben's recreation differs from the original route after entry 145.
  assert.deepEqual(plain(analysis.write.plan.slice(0, 146)), plain(meant.slice(0, 146)));
  assert.match(analysis.write.note, /#app-plan-respawn-point-eaten-15-96-5/);
  assert.match(analysis.write.note, /#app-plan-moves-eaten-95-14/);
});

test('151226-b (as meant): two risks, the crash restart and the moves after 95,14', () => {
  const { history, plan, analysis } = game151226('b');
  assert.equal(analysis.result.kind, 'valid');
  assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['risk', 'risk']);
  assert.equal(analysis.label, 'Notiz ergänzen');
  assert.equal(analysis.write.plan, null);
  // The model of the app's save and the D.E.P.P.'s risk spots agree.
  assert.notDeepEqual(plain(appSave(history, plan)), plain(plan));
});

test('151226-b with both tags in the note: nothing to do', () => {
  const { analysis } = game151226('b', 'Plan\n#app-plan-respawn-point-eaten-15-96-5\n#app-plan-moves-eaten-95-14');
  assert.equal(analysis.label, null);
  assert.equal(analysis.write.note, null);
});

test('a moves tag where nothing is eaten any more is stale', () => {
  const { analysis } = game151226('b', '#app-plan-respawn-point-eaten-15-96-5\n#app-plan-moves-eaten-95-14\n#app-plan-moves-eaten-1-1');
  assert.equal(analysis.label, 'Notiz aufräumen');
  assert.doesNotMatch(analysis.write.note, /moves-eaten-1-1/);
});

function game152508(letter, note = '') {
  const game = JSON.parse(readFileSync(new URL(`./fixtures/snapshots/152508-${letter}.json`, import.meta.url), 'utf8'));
  const plan = JSON.parse(readFileSync(new URL(`./fixtures/plans/152508-${letter}.json`, import.meta.url), 'utf8'));
  const history = game.players.find((player) => player.id === BEN).moves;
  return { game, history, plan, analysis: analyzePlan({ map: parseMap(game.map.code), zzz: game.zzz, history, plan, note }) };
}

test('152508: an ordinary anchor with another vector (12,4) makes the app eat 15 driven moves, as the model says', () => {
  const a = game152508('a');
  const b = game152508('b');
  // -b is -a saved in the app, with one move (45,5) added by Ben.
  assert.deepEqual(plain(appSave(plain(a.history), plain(a.plan))), plain(b.plan.slice(0, -1)));
  assert.deepEqual(a.analysis.hints.map((hint) => hint.kind), ['risk']);
  assert.equal(a.analysis.label, 'Notiz ergänzen');
});

test('152508-b (damaged): repaired back to -a (plus the added move)', () => {
  const { analysis } = game152508('b');
  const meant = game152508('a').plan;
  assert.equal(analysis.result.kind, 'valid');
  assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['eaten']);
  assert.deepEqual(plain(analysis.write.plan.slice(0, -1)), plain(meant));
  assert.equal(analysis.write.note, '#app-plan-moves-eaten-12-4');
});

test('152508-c → -d: the app follows driven moves across laps (28,3 (3,0) twice) and eats 14 entries at once', () => {
  const c = game152508('c');
  const d = game152508('d');
  // -d is -c saved in the app, with one move (45,5) added by Ben.
  assert.deepEqual(plain(appSave(plain(c.history), plain(c.plan))), plain(d.plan.slice(0, -1)));
  assert.deepEqual(c.analysis.hints.map((hint) => hint.kind), ['risk']);
});

test('152508-d (damaged): eaten, but the row-3 and the row-4 route both lead from 10,4 to 37,5: no repair (Ben)', () => {
  const { analysis } = game152508('d');
  assert.equal(analysis.result.kind, 'jump');
  assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['unclear']);
  assert.match(analysis.hints[0].text, /mehr als einen Weg von 10,4 nach 37,5/);
  assert.equal(analysis.write.plan, null);
  assert.equal(analysis.label, null);
});

test('two driven routes to the eaten field: no repair, the D.E.P.P. cannot tell which was meant', () => {
  // From 1,1 to 4,2 driven twice: once via 3,2, once via 3,1.
  const e = (x, y, xv, yv) => ({ x, y, xv, yv });
  const history = [e(1, 1, 0, 0), e(2, 1, 1, 0), e(3, 2, 1, 1), e(4, 2, 1, 0), e(3, 1, -1, -1), e(1, 1, -2, 0),
    e(2, 1, 1, 0), e(3, 1, 1, 0), e(4, 2, 1, 1), e(3, 3, -1, 1)];
  const map = parseMap(['OOOOOO', 'OSOOOO', 'OOOOOO', 'OOOOOO', 'OOOOOF'].join('\n'));
  const plan = [e(3, 3, -1, 1), e(2, 3, -1, 0), e(1, 2, -1, -1), e(1, 1, 0, -1), e(4, 2, 0, 0), e(5, 3, 1, 1), e(5, 4, 0, 1)];
  const analysis = analyzePlan({ map, zzz: 2, history, plan, note: '' });
  assert.notEqual(analysis.result.kind, 'valid');
  assert.equal(analysis.write.plan, null);
  assert.ok(analysis.hints.some((hint) => hint.kind === 'unclear'));
  // With only the second way driven, the same plan is repaired.
  const once = [...history.slice(0, 1), ...history.slice(5)];
  const repaired = analyzePlan({ map, zzz: 2, history: once, plan, note: '' });
  assert.deepEqual(plain(repaired.write.plan.slice(3, 7)), [e(1, 1, 0, -1), e(2, 1, 1, 0), e(3, 1, 1, 0), e(4, 2, 1, 1)]);
});

const ROUTE_152508 = '#app-plan-moves-eaten-10-4: 11,4 12,4 13,3 14,3 16,3 19,3 22,3 25,3 28,3 31,3 34,3 36,3 37,4 37,5';

test('152508-c: two driven routes, so the tag carries the fields of the stretch (Ben: only then)', () => {
  assert.equal(game152508('c').analysis.write.note, ROUTE_152508);
  // Unambiguous: the tag alone.
  assert.equal(game152508('a').analysis.write.note, '#app-plan-moves-eaten-12-4');
  assert.equal(game152508('c', ROUTE_152508).analysis.label, null);
});

test('152508-d with the fields in the note: repaired back to -c, note unchanged', () => {
  const { analysis } = game152508('d', `Plan\n${ROUTE_152508}`);
  assert.equal(analysis.result.kind, 'valid');
  assert.deepEqual(analysis.hints.map((hint) => hint.kind), ['eaten']);
  assert.deepEqual(plain(analysis.write.plan.slice(0, -1)), plain(game152508('c').plan));
  assert.equal(analysis.write.note, null);
});

test('stored fields that cannot be driven are ignored', () => {
  const { analysis } = game152508('d', '#app-plan-moves-eaten-10-4: 20,4 37,5');
  assert.equal(analysis.result.kind, 'jump');
  assert.equal(analysis.write.plan, null);
});

test('a tag without fields where fields are needed is replaced', () => {
  const { analysis } = game152508('c', 'x #app-plan-moves-eaten-10-4');
  assert.equal(analysis.label, 'Notiz ergänzen');
  assert.equal(analysis.write.note, `x\n${ROUTE_152508}`);
});

test('past moves: numbered as the app does, start = 1, crash entries none', () => {
  // 151672: the app says Ben 53 moves (57 entries, 4 crashes), Foley 54 (60, 6).
  const game = loadGame(151672);
  const last = (name) => {
    const player = game.players.find((p) => p.name === name);
    const numbers = historyNumbers(player.moves);
    assert.equal(numbers[0], 1);
    player.moves.forEach((entry, index) => assert.equal(numbers[index] === null, entry.crash === 1));
    return Math.max(...numbers.filter((n) => n !== null));
  };
  assert.equal(last('Ben Mor'), 53);
  assert.equal(last('Foley'), 54);
  for (const player of game.players) assert.equal(last(player.name), player.moveCount);
});
