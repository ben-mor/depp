// Checks a saved plan and reports the first problem (manifest: plan-check).

import { fieldAt } from './map.js';
import { crashState, isReachable, testMove } from './rules.js';
import { resetPoint, isCrashEntry } from './crash.js';
import { messages } from './messages.js';

const vectorOf = (entry) => ({ x: entry.xv, y: entry.yv });
const isZero = (vector) => vector.x === 0 && vector.y === 0;
const samePlace = (a, b) => a.x === b.x && a.y === b.y;

function result(kind, step, message, extra = {}) {
  const valid = kind === 'valid' ? true : kind === 'dark' || kind === 'none' ? null : false;
  return { valid, kind, step, message, ...extra };
}

const fail = {
  vector: (step, entry) => result('vector', step, messages.vector(step, vectorOf(entry)), { vector: vectorOf(entry) }),
  crash: (step, point) => result('crash', step, messages.crash(step - 1), { resetPoint: point }),
  jump: (step) => result('jump', step, messages.jump(step)),
  dark: (step) => result('dark', step, messages.dark()),
};

const sameMove = (a, b) => samePlace(a, b) && a.xv === b.xv && a.yv === b.yv;

// Karopapier keeps the moves played since the plan was saved at its start.
// Drops them, so the plan starts at the last played one of them and the step
// numbers match the planner on Karopapier.
export function dropPlayed(history, plan) {
  if (!plan || plan.length === 0) return plan || [];
  let start = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    if (samePlace(history[i], plan[0])) {
      start = i;
      break;
    }
  }
  if (start < 0) return plan;
  return plan.slice(playedAlong(history, start, plan).played);
}

// How far the plan follows the history from history[start] (on plan[0]'s
// field): { played, end } = plan entries played after plan[0], last history
// index used. A crash entry in the history that the plan leaves out is
// skipped: with ZZZ 0 the plan goes on from the crash point without a (0, 0)
// entry (151457: 372,3 (4,-2), crash, 372,2 (0,-1), crash, 373,3).
export function playedAlong(history, start, plan) {
  let played = 0;
  let at = start;
  for (;;) {
    let next = at + 1;
    const wanted = plan[played + 1];
    if (!wanted) break;
    while (next < history.length && isCrashEntry(history[next]) && !sameMove(wanted, history[next])) next++;
    if (next >= history.length || !sameMove(wanted, history[next])) break;
    played++;
    at = next;
  }
  return { played, end: at };
}

// Finds where step 1 sits in the real history. Returns the history up to there, or null.
// Pending crash: no legal move is left at the current position, so the next
// turn is a crash the server has not recorded yet. A plan that starts at its
// reset point starts there with vector (0, 0) (151388-a).
function anchorHistory(map, history, first, zzz) {
  if (history.length === 0) {
    return fieldAt(map, first.x, first.y) === 'start' ? [{ ...first, xv: 0, yv: 0 }] : null;
  }
  const current = history[history.length - 1];
  if (crashState(map, current, vectorOf(current)) === 'crash') {
    const point = resetPoint(history, zzz);
    if (samePlace(point, first)) return [...history, { x: point.x, y: point.y, xv: 0, yv: 0, crash: 1 }];
  }
  for (let i = history.length - 1; i >= 0; i--) {
    if (samePlace(history[i], first)) return history.slice(0, i + 1);
  }
  return null;
}

// Checks one step after the previous state. Returns a failure, or null if fine.
function checkStep(map, step, previous, entry) {
  const vector = vectorOf(entry);
  if (isZero(vector)) return fail.jump(step);
  const moved = { x: entry.x - previous.x, y: entry.y - previous.y };
  const fits = moved.x === vector.x && moved.y === vector.y;
  if (!fits || !isReachable(vectorOf(previous), vector)) return fail.vector(step, entry);
  const move = testMove(map, previous, entry);
  if (move === 'blocked') return fail.vector(step, entry);
  if (move === 'unknown') return fail.dark(step);
  return null;
}

const crashCount = (entries) => entries.filter((entry) => entry.crash === 1 || entry.crash === true).length;

// Checks the step after a crash and adds it to `walked`. Returns a failure, or null.
// Explicit restart: the step is the reset point with vector (0, 0).
// Implicit restart: the reset point is where the player already stands (always
// with ZZZ 0). The planner cannot store that spot twice, so the step is the
// first move away from it, starting from vector (0, 0).
// Every crash goes into `crashes`: its number in the game (played and planned
// crashes, from 1), the step that must restart, the reset point and whether
// the plan has an explicit restart entry (manifest: plan-repair).
function checkRestart(map, step, walked, zzz, entry, crashes) {
  const point = resetPoint(walked, zzz);
  const crash = { number: crashCount(walked) + 1, step, point: { x: point.x, y: point.y }, explicit: false };
  crashes.push(crash);
  const restart = { x: point.x, y: point.y, xv: 0, yv: 0, crash: 1 };
  if (isZero(vectorOf(entry)) && samePlace(entry, point)) {
    crash.explicit = true;
    walked.push(restart);
    return null;
  }
  if (samePlace(walked[walked.length - 1], point)) {
    const failure = checkStep(map, step, restart, entry);
    if (failure?.kind === 'dark') return failure;
    if (!failure) {
      walked.push(restart, entry);
      return null;
    }
  }
  return fail.crash(step, crash.point);
}

// The result also carries `crashes` (all crashes up to where the check
// stopped) and `anchorIndex` (history index of step 1, or -1).
export function checkPlan({ map, zzz, history, plan: saved }) {
  if (!saved || saved.length === 0) return result('none', null, messages.none());
  const plan = dropPlayed(history, saved);
  const crashes = [];
  const done = (outcome, anchorIndex = -1) => ({ ...outcome, crashes, anchorIndex });
  const anchored = anchorHistory(map, history, plan[0], zzz);
  if (!anchored) return done(fail.vector(1, plan[0]));
  const anchorIndex = Math.min(anchored.length, history.length) - 1;
  const walked = [...anchored];
  for (let step = 2; step <= plan.length; step++) {
    const previous = walked[walked.length - 1];
    const entry = plan[step - 1];
    const state = crashState(map, previous, vectorOf(previous));
    if (state === 'unknown') return done(fail.dark(step), anchorIndex);
    if (state === 'crash') {
      const failure = checkRestart(map, step, walked, zzz, entry, crashes);
      if (failure) return done(failure, anchorIndex);
      continue;
    }
    const failure = checkStep(map, step, previous, entry);
    if (failure) return done(failure, anchorIndex);
    walked.push(entry);
  }
  return done(result('valid', null, messages.valid()), anchorIndex);
}
