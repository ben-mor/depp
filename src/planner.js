// The planner (manifest: planner): the next fields after the plan's end, a move
// added to the plan (with the crash restart the server will do), the undo
// history and the save. Logic only, no DOM.

import { fieldAt } from './map.js';
import { cellsAlongLine } from './geometry.js';
import { crashState, isReachable, targets, testMove } from './rules.js';
import { resetPoint } from './crash.js';
import { checkPlan } from './planCheck.js';
import { reachedBy, targetsOf, FINISH } from './targets.js';
import { analyzeGame, findPlayer, gameMap } from './game.js';
import { saveFailed } from './api/client.js';
import { samePlace, isRestart, vectorOf, plain, samePlan } from './entries.js';

export const plannerTexts = {
  here: 'Hierhin planen',
  undo: 'Rückgängig',
  redo: 'Wiederholen',
  clear: 'Planung löschen',
  save: 'Planung speichern',
  saveFirst: 'Erst die Planung speichern, dann darf der D.E.P.P. ans Steuer.',
  unsaved: 'Deine Planung ist noch nicht gespeichert. Änderungen verwerfen?',
  saved: (note) => `Der D.E.P.P. hat deine Planung gespeichert${note ? ' und die Notiz angepasst' : ''}.`,
  changed: 'Planung oder Notiz haben sich auf dem Server inzwischen geändert. Der D.E.P.P. hat nichts gespeichert. Speicherst du nochmal, ersetzt deine Planung die neue.',
  failed: (request, error, wrotePlan) => `${saveFailed(request, error)}${wrotePlan ? ' Die Planung ist gespeichert, die Notiz nicht.' : ''}`,
};

const restartAt = (point) => ({ x: point.x, y: point.y, xv: 0, yv: 0 });

// The plan walked like the server would drive it: the real history up to the
// plan's first entry, then the plan, every crash as a crash entry (explicit
// restart, or the implicit one at the car's own field with ZZZ 0). A broken
// plan is walked on as it is (Ben: planning goes on at its end). An illegal
// move (wall in the way, a vector the car can't reach) is marked `illegal`
// and never ends in a crash: the walls on its way don't count (Ben). From
// inside a wall every move is illegal again; the first legal move brings the
// crash rule back.
// Returns { walked, real } with `real` the number of entries that are no planned
// move (the history part, and a crash restart due now).
export function walkPlan(map, zzz, history, entries) {
  if (entries.length === 0) return { walked: [...history], real: history.length };
  let walked;
  if (history.length === 0) walked = [restartAt(entries[0])];
  else {
    const { anchorIndex } = checkPlan({ map, zzz, history, plan: entries });
    if (anchorIndex < 0) walked = [...history, plain(entries[0])];
    else {
      walked = history.slice(0, anchorIndex + 1);
      // A crash due now and the plan starts at its reset point.
      if (!samePlace(walked[walked.length - 1], entries[0])) walked.push({ ...restartAt(entries[0]), crash: 1 });
    }
  }
  const real = walked.length;
  for (const entry of entries.slice(1)) {
    const previous = walked[walked.length - 1];
    if (!previous.illegal && crashState(map, previous, vectorOf(previous)) === 'crash') {
      if (isRestart(entry)) {
        walked.push({ ...plain(entry), crash: 1 });
        continue;
      }
      const point = resetPoint(walked, zzz);
      if (samePlace(point, previous)) walked.push({ ...restartAt(point), crash: 1 });
    }
    const from = walked[walked.length - 1];
    walked.push(isLegal(map, from, entry) ? plain(entry) : { ...plain(entry), illegal: true });
  }
  return { walked, real };
}

// A move the server would take: the vector fits the positions, the car can
// reach it, and no wall is in the way (a dark field may be).
function isLegal(map, from, entry) {
  const fits = entry.x - from.x === entry.xv && entry.y - from.y === entry.yv;
  return fits && isReachable(vectorOf(from), vectorOf(entry)) && testMove(map, from, entry) !== 'blocked';
}

// Where the next move starts: the end of the walk, or the reset point when a
// crash is due there. `restart`: the entry to store first (null when the reset
// point is where the car stands, ZZZ 0: nothing is stored, but the speed is
// (0, 0) all the same).
function nextStart(map, zzz, walked) {
  const last = walked[walked.length - 1];
  if (last.illegal || crashState(map, last, vectorOf(last)) !== 'crash') return { from: last, restart: null };
  const point = resetPoint(walked, zzz);
  const from = { ...restartAt(point), crash: 1 };
  return { from, restart: samePlace(point, last) ? null : restartAt(point) };
}

// --- crash unavoidable? ---

// A state (field and vector) is safe when the car can go on from it for ever
// without a crash, doomed when every way on crashes, unknown when that depends
// on a dark field. Searched over (field, vector), depth first, the slowest
// moves first; a state already on the search path closes a circle: safe.
// `finishOk`: all checkpoints are passed, so a move into the finish is safe
// (the race ends there).
const fates = new WeakMap();

function fateCache(map, finishOk) {
  if (!fates.has(map)) fates.set(map, [new Map(), new Map()]);
  return fates.get(map)[finishOk ? 1 : 0];
}

const stateKey = (s) => `${s.x},${s.y},${s.xv},${s.yv}`;
const speed = (s) => Math.max(Math.abs(s.xv), Math.abs(s.yv)) * 100 + Math.abs(s.xv) + Math.abs(s.yv);
const touchesFinish = (map, from, to) => cellsAlongLine(from, to).some((cell) => fieldAt(map, cell.x, cell.y) === 'finish');

export function fate(map, state, finishOk = false) {
  const memo = fateCache(map, finishOk);
  const start = stateKey(state);
  if (memo.has(start)) return memo.get(start);
  const onPath = new Set();
  const stack = [];
  const children = (s) =>
    targets(s, vectorOf(s))
      .map((to) => ({ to, test: testMove(map, s, to) }))
      .filter(({ test }) => test !== 'blocked')
      .map(({ to, test }) => (test === 'unknown' ? { value: 'unknown' } : finishOk && touchesFinish(map, s, to) ? { value: 'safe' } : { state: to }))
      .sort((a, b) => (a.state ? speed(a.state) : -1) - (b.state ? speed(b.state) : -1));
  const push = (s) => {
    const key = stateKey(s);
    onPath.add(key);
    stack.push({ key, children: children(s), i: 0, best: 'doomed' });
  };
  const combine = (frame, value) => {
    if (value === 'safe') frame.best = 'safe';
    else if (value === 'unknown' && frame.best === 'doomed') frame.best = 'unknown';
  };
  push(state);
  let result = 'doomed';
  while (stack.length) {
    const frame = stack[stack.length - 1];
    if (frame.best === 'safe' || frame.i >= frame.children.length) {
      memo.set(frame.key, frame.best);
      onPath.delete(frame.key);
      stack.pop();
      if (stack.length) combine(stack[stack.length - 1], frame.best);
      else result = frame.best;
      continue;
    }
    const child = frame.children[frame.i++];
    if (child.value) {
      combine(frame, child.value);
      continue;
    }
    const key = stateKey(child.state);
    if (memo.has(key)) combine(frame, memo.get(key));
    else if (onPath.has(key)) combine(frame, 'safe');
    else push(child.state);
  }
  return result;
}

// --- next fields ---

// The fields of the other cars in the race now (for the next real move only).
function otherCars(game, myId) {
  return (game.players || [])
    .filter((p) => p.id !== myId && p.status === 'ok' && !(p.rank > 0))
    .map((p) => (p.moves || [])[(p.moves || []).length - 1])
    .filter(Boolean);
}

function startFields(map) {
  const found = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (fieldAt(map, x, y) === 'start') found.push({ x, y, xv: 0, yv: 0 });
  return found;
}

// The planner's state for one game: map, zzz, my history, others' cars.
export function planContext(game, myId) {
  const me = findPlayer(game, myId);
  return { map: gameMap(game), zzz: game.zzz, history: (me && me.moves) || [], cars: otherCars(game, myId) };
}

// The fields after the plan's end (Ben, 2026-12-28), each { x, y, xv, yv, kind }:
// 'free' (white), 'doomed' (red: a crash is unavoidable after it), 'dark'
// (unknown), 'hidden' (a wall in the way, off the map, or another car stands
// there now; not drawn, but still plannable). Before the first move: the
// start fields.
export function nextFields(context, entries) {
  const { map, zzz, history, cars } = context;
  const carAt = (field) => cars.some((car) => samePlace(car, field));
  if (history.length === 0 && entries.length === 0) {
    return startFields(map).map((field) => ({ ...field, kind: carAt(field) ? 'hidden' : 'free' }));
  }
  const { walked, real } = walkPlan(map, zzz, history, entries);
  const { from } = nextStart(map, zzz, walked);
  const now = walked.length === real;
  const passed = reachedBy(map, walked);
  const checkpoints = targetsOf(map).map((t) => t.id).filter((id) => id !== FINISH);
  const finishOk = !passed.has(FINISH) && (map.noCheckpoints || checkpoints.every((id) => passed.has(id)));
  return targets(from, vectorOf(from)).map((to) => {
    const test = testMove(map, from, to);
    if (test === 'blocked' || (now && carAt(to))) return { ...to, kind: 'hidden' };
    if (test === 'unknown') return { ...to, kind: 'dark' };
    if (finishOk && touchesFinish(map, from, to)) return { ...to, kind: 'free' };
    const value = fate(map, to, finishOk);
    return { ...to, kind: value === 'safe' ? 'free' : value === 'doomed' ? 'doomed' : 'dark' };
  });
}

// Where the car stands still enough if it brakes from the plan's end on:
// every move takes 1 off each part of the vector, until both are 0 or ±1
// (Ben). Walls are not looked at. null before the first move.
export function stopPoint(context, entries) {
  const { map, zzz, history } = context;
  if (history.length === 0 && entries.length === 0) return null;
  const { walked } = walkPlan(map, zzz, history, entries);
  const { from } = nextStart(map, zzz, walked);
  const brake = (v) => v - Math.sign(v);
  let { x, y } = from;
  let xv = from.xv;
  let yv = from.yv;
  while (Math.abs(xv) > 1 || Math.abs(yv) > 1) {
    xv = brake(xv);
    yv = brake(yv);
    x += xv;
    y += yv;
  }
  return { x, y };
}

// The plan with one more move to `field` (one of nextFields). Adds the crash
// restart before it when one is due and not yet stored, and after it when the
// move ends in a dead end, so the plan shows where it goes on. An empty plan
// first gets the car's field with (0, 0), as the app stores it.
export function addMove(context, entries, field) {
  const { map, zzz, history } = context;
  const move = { x: field.x, y: field.y, xv: field.xv, yv: field.yv };
  if (history.length === 0 && entries.length === 0) return [restartAt(field)];
  let plan = entries.length ? entries.map(plain) : [restartAt(history[history.length - 1])];
  const before = nextStart(map, zzz, walkPlan(map, zzz, history, plan).walked);
  if (before.restart) plan = [...plan, before.restart];
  plan = [...plan, move];
  const after = nextStart(map, zzz, walkPlan(map, zzz, history, plan).walked);
  if (after.restart) plan = [...plan, after.restart];
  return plan;
}

// --- the editor: one undo history for every change ---

export function createEditor(entries) {
  const start = (entries || []).map(plain);
  return { saved: start, entries: start, undo: [], redo: [] };
}

export function change(editor, entries) {
  editor.undo.push(editor.entries);
  editor.redo = [];
  editor.entries = entries;
}

// Takes back the last change; with none left, takes the last step off the
// plan, also of the saved plan (Ben). Either can be redone.
export function undo(editor) {
  const previous = editor.undo.length ? editor.undo.pop() : withoutLastStep(editor.entries);
  if (previous === null) return;
  editor.redo.push(editor.entries);
  editor.entries = previous;
}

export const canUndo = (editor) => editor.undo.length > 0 || editor.entries.length > 0;

// The plan without its last move, and without the restart entries after it
// (they belong to the move into the dead end). Only the first entry (where
// the car stands) left: no plan. null when there is nothing to take.
export function withoutLastStep(entries) {
  if (entries.length === 0) return null;
  let end = entries.length;
  while (end > 1 && isRestart(entries[end - 1])) end--;
  end--;
  return end <= 1 ? [] : entries.slice(0, end);
}

export function redo(editor) {
  if (!editor.redo.length) return;
  editor.undo.push(editor.entries);
  editor.entries = editor.redo.pop();
}

export const isDirty = (editor) => !samePlan(editor.entries, editor.saved);

// --- saving ---

// "Planung speichern": loads the game again and writes only if plan and note
// are still the ones loaded (`checked`). Then the plan (an empty plan is no
// plan: []), then the note tags of the plan repair the new plan needs (at risk
// of the app bug, stale tags). Returns { status: 'done' | 'changed' | 'failed',
// text, fresh? } (`fresh`: the game as it is now, after 'changed').
export async function savePlanning({ client, game, myId, entries, checked }) {
  let fresh;
  try {
    fresh = await client.getGame(game.id, false);
  } catch (error) {
    return { status: 'failed', text: plannerTexts.failed(`GET /api/games/${game.id}`, error, false) };
  }
  if (!samePlan(fresh['planned-moves'] || [], checked.plan || []) || (fresh.notes || '') !== (checked.note || '')) {
    return { status: 'changed', text: plannerTexts.changed, fresh };
  }
  const plan = entries.map(plain);
  let wrotePlan = false;
  let request = `PUT /api/planned-moves/${game.id}`;
  try {
    await client.savePlan(game.id, plan);
    wrotePlan = true;
    const analysis = analyzeGame({ ...game, 'planned-moves': plan, notes: fresh.notes || '' }, myId);
    const note = analysis && analysis.write.note;
    if (note != null) {
      request = `PUT /api/notes/${game.id}`;
      await client.saveNote(game.id, note);
    }
    return { status: 'done', text: plannerTexts.saved(note != null) };
  } catch (error) {
    return { status: 'failed', text: plannerTexts.failed(request, error, wrotePlan) };
  }
}
