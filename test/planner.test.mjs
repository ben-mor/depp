import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planContext, nextFields, stopPoint, addMove, walkPlan, fate, createEditor, change, undo, redo, isDirty, withoutLastStep, savePlanning, plannerTexts } from '../src/planner.js';
import { parseMap } from '../src/map.js';
import { readJson, BEN } from './helpers.mjs';

const e = (x, y, xv, yv) => ({ x, y, xv, yv });
const kinds = (fields) => Object.fromEntries(fields.map((f) => [`${f.x},${f.y}`, f.kind]));

// A small track: three rows of floor, start at 1,1.
const CODE = ['XXXXXXXXXX', 'XSOOOOOOOX', 'XOOOOOOOOX', 'XOOOOOOOOX', 'XXXXXXXXXX'].join('\n');
const tiny = (zzz, moves = [e(1, 1, 0, 0)]) => ({
  id: 1, zzz, cps: true, map: { code: CODE },
  players: [{ id: BEN, status: 'ok', moves }],
});
const RUN = [e(1, 1, 0, 0), e(2, 1, 1, 0), e(4, 1, 2, 0)];

test('next fields: free, doomed (too fast for the wall), hidden (wall)', () => {
  const fields = kinds(nextFields(planContext(tiny(2), BEN), RUN));
  // From 4,1 with (2,0): 7,1 (3,0) and 7,2 (3,1) can't stop before x = 9.
  assert.equal(fields['7,1'], 'doomed');
  assert.equal(fields['7,2'], 'doomed');
  assert.equal(fields['5,1'], 'free');
  assert.equal(fields['6,2'], 'free');
  assert.equal(fields['5,0'], 'hidden');
});

test('a move into a dead end: the restart follows, explicit with ZZZ 2', () => {
  const context = planContext(tiny(2), BEN);
  const plan = addMove(context, RUN, e(7, 1, 3, 0));
  // ZZZ 2: two moves back from 7,1 is 2,1.
  assert.deepEqual(plan.slice(-2), [e(7, 1, 3, 0), e(2, 1, 0, 0)]);
  const fields = kinds(nextFields(context, plan));
  assert.equal(fields['3,1'], 'free');
  assert.equal(Object.keys(fields).length, 8);
});

test('ZZZ 0: nothing stored for the restart, the next move starts at (0, 0) on the crash field', () => {
  const context = planContext(tiny(0), BEN);
  const plan = addMove(context, RUN, e(7, 1, 3, 0));
  assert.deepEqual(plan.slice(-1), [e(7, 1, 3, 0)]);
  const next = nextFields(context, plan);
  assert.ok(next.some((f) => f.x === 6 && f.y === 1 && f.xv === -1 && f.yv === 0));
  const on = addMove(context, plan, e(6, 1, -1, 0));
  assert.deepEqual(on.slice(-2), [e(7, 1, 3, 0), e(6, 1, -1, 0)]);
  const { walked } = walkPlan(context.map, 0, context.history, on);
  assert.deepEqual(walked.slice(-3).map((w) => [w.x, w.y, w.xv, w.yv, w.crash || 0]), [[7, 1, 3, 0, 0], [7, 1, 0, 0, 1], [6, 1, -1, 0, 0]]);
});

test('an empty plan starts at the car with (0, 0), as the app stores it', () => {
  const game = tiny(2, [e(1, 1, 0, 0), e(2, 1, 1, 0)]);
  assert.deepEqual(addMove(planContext(game, BEN), [], e(4, 1, 2, 0)), [e(2, 1, 0, 0), e(4, 1, 2, 0)]);
});

test('before the first move: the start fields; a car already there hides one', () => {
  const game = readJson('snapshots/152533-a.json');
  const fields = nextFields(planContext(game, BEN), []);
  const map = parseMap(game.map.code);
  assert.ok(fields.length > 0 && fields.every((f) => map.rows[f.y][f.x] === 'S'));
  const cars = game.players.filter((p) => p.id !== BEN && (p.moves || []).length).map((p) => p.moves[0]);
  for (const car of cars) assert.equal(fields.find((f) => f.x === car.x && f.y === car.y).kind, 'hidden');
  assert.deepEqual(addMove(planContext(game, BEN), [], fields[0]), [e(fields[0].x, fields[0].y, 0, 0)]);
});

test('the search: a car that can circle is safe, one too fast is doomed', () => {
  const map = parseMap(CODE);
  assert.equal(fate(map, e(4, 2, 1, 0)), 'safe');
  assert.equal(fate(map, e(7, 2, 3, 0)), 'doomed');
});

test('152454: the plan to the wall; the move there gets the restart the app stored', () => {
  const game = readJson('live/152454-16-stand.json');
  const context = planContext(game, BEN);
  const plan = [e(13, 1, 0, 0), e(14, 1, 1, 0), e(16, 1, 2, 0), e(19, 1, 3, 0), e(23, 1, 4, 0), e(28, 1, 5, 0), e(34, 1, 6, 0), e(41, 1, 7, 0)];
  const fields = kinds(nextFields(context, plan));
  assert.equal(fields['49,1'], 'doomed');
  assert.deepEqual(addMove(context, plan, e(49, 1, 8, 0)).slice(-2), [e(49, 1, 8, 0), e(13, 1, 0, 0)]);
});

test('the editor: one history, undo and redo, dirty against the saved plan', () => {
  const editor = createEditor(RUN);
  assert.equal(isDirty(editor), false);
  change(editor, [...RUN, e(5, 1, 1, 0)]);
  change(editor, []);
  assert.equal(isDirty(editor), true);
  undo(editor);
  assert.equal(editor.entries.length, 4);
  undo(editor);
  assert.equal(isDirty(editor), false);
  redo(editor);
  assert.equal(editor.entries.length, 4);
  change(editor, RUN);
  assert.deepEqual(editor.redo, []);
  assert.equal(isDirty(editor), false);
});

function saveClient(game) {
  const calls = [];
  return {
    calls,
    getGame: async () => JSON.parse(JSON.stringify(game)),
    savePlan: async (id, plan) => { calls.push(['plan', plan]); game['planned-moves'] = plan; },
    saveNote: async (id, text) => { calls.push(['note', text]); game.notes = text; },
  };
}

test('saving: writes the plan, an empty plan as []', async () => {
  const game = { ...tiny(2), 'planned-moves': RUN, notes: 'x' };
  const client = saveClient(game);
  const outcome = await savePlanning({ client, game, myId: BEN, entries: [], checked: { plan: RUN, note: 'x' } });
  assert.equal(outcome.status, 'done');
  assert.equal(outcome.text, plannerTexts.saved(false));
  assert.deepEqual(client.calls, [['plan', []]]);
});

test('saving: nothing written when the plan changed on the server meanwhile', async () => {
  const game = { ...tiny(2), 'planned-moves': RUN.slice(0, 2), notes: '' };
  const client = saveClient(game);
  const outcome = await savePlanning({ client, game, myId: BEN, entries: RUN, checked: { plan: RUN, note: '' } });
  assert.equal(outcome.status, 'changed');
  assert.deepEqual(outcome.fresh['planned-moves'], RUN.slice(0, 2));
  assert.deepEqual(client.calls, []);
});

test('the stop point: braking from the end of the plan, until both parts are 0 or 1', () => {
  const context = planContext(tiny(2), BEN);
  // From 4,1 with (2,0): one move with (1,0) to 5,1.
  assert.deepEqual(stopPoint(context, RUN), { x: 5, y: 1 });
  // Already slow: here.
  assert.deepEqual(stopPoint(context, RUN.slice(0, 2)), { x: 2, y: 1 });
  // (4,0): (3,0), (2,0), (1,0) → 6 to the right of 23,1.
  const game = readJson('live/152454-16-stand.json');
  const fast = [e(13, 1, 0, 0), e(14, 1, 1, 0), e(16, 1, 2, 0), e(19, 1, 3, 0), e(23, 1, 4, 0)];
  assert.deepEqual(stopPoint(planContext(game, BEN), fast), { x: 29, y: 1 });
  // Before the first move: none.
  assert.equal(stopPoint(planContext(readJson('snapshots/152533-a.json'), BEN), []), null);
});

test('an illegal move never crashes: no restart, the walls on its way don\'t count, legal moves come back', () => {
  const context = planContext(tiny(2), BEN);
  const start = [...RUN, e(5, 1, 1, 0)];
  // 6,0 is in the wall: planned anyway, no restart after it.
  const inWall = addMove(context, start, e(6, 0, 1, -1));
  assert.deepEqual(inWall.slice(-1), [e(6, 0, 1, -1)]);
  assert.ok(nextFields(context, inWall).every((f) => f.kind === 'hidden'));
  // Through the wall back onto the floor: from there the fields show again.
  const out = addMove(context, addMove(context, inWall, e(7, 0, 1, 0)), e(8, 1, 1, 1));
  assert.deepEqual(out.slice(-2), [e(7, 0, 1, 0), e(8, 1, 1, 1)]);
  assert.ok(nextFields(context, out).some((f) => f.kind !== 'hidden'));
  const { walked } = walkPlan(context.map, 2, context.history, out);
  assert.deepEqual(walked.slice(-3).map((w) => Boolean(w.illegal)), [true, true, true]);
});

test('Rückgängig without changes left takes the last step off the plan, also the saved one', () => {
  const context = planContext(tiny(2), BEN);
  const crashed = addMove(context, RUN, e(7, 1, 3, 0)); // ... 7,1 (3,0), restart 2,1
  const editor = createEditor(crashed);
  undo(editor);
  assert.deepEqual(editor.entries, RUN);
  assert.equal(isDirty(editor), true);
  undo(editor);
  assert.deepEqual(editor.entries, RUN.slice(0, 2));
  undo(editor);
  assert.deepEqual(editor.entries, []);
  undo(editor);
  assert.deepEqual(editor.entries, []);
  redo(editor);
  redo(editor);
  assert.deepEqual(editor.entries, RUN);
  assert.equal(withoutLastStep([]), null);
});
