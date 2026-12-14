// Checks a saved plan and reports the first problem (manifest: plan-check).

import { fieldAt } from './map.js';
import { crashState, isReachable, testMove } from './rules.js';
import { resetPoint } from './crash.js';
import { messages } from './messages.js';

const vectorOf = (entry) => ({ x: entry.xv, y: entry.yv });
const isZero = (vector) => vector.x === 0 && vector.y === 0;
const samePlace = (a, b) => a.x === b.x && a.y === b.y;

function result(kind, step, message, extra = {}) {
  const valid = kind === 'valid' ? true : kind === 'dark' || kind === 'none' ? null : false;
  return { valid, kind, step, message, ...extra };
}

const fail = {
  vector: (step, entry) => result('vector', step, messages.vector(step, vectorOf(entry))),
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
  let played = 0;
  while (
    played + 1 < plan.length &&
    start + played + 1 < history.length &&
    sameMove(plan[played + 1], history[start + played + 1])
  ) {
    played++;
  }
  return plan.slice(played);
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

// Checks the step after a crash and adds it to `walked`. Returns a failure, or null.
// Explicit restart: the step is the reset point with vector (0, 0).
// Implicit restart: the reset point is where the player already stands (always
// with ZZZ 0). The planner cannot store that spot twice, so the step is the
// first move away from it, starting from vector (0, 0).
function checkRestart(map, step, walked, zzz, entry) {
  const point = resetPoint(walked, zzz);
  const restart = { x: point.x, y: point.y, xv: 0, yv: 0, crash: 1 };
  if (isZero(vectorOf(entry)) && samePlace(entry, point)) {
    walked.push(restart);
    return null;
  }
  // Re-saving a plan whose restart is on a start field drops the restart entry
  // (Karopapier's planner); the next entry stays, but with vector (0, 0).
  // Read it as the first move from the restart (151588-a).
  if (isZero(vectorOf(entry)) && fieldAt(map, point.x, point.y) === 'start' && !samePlace(entry, point)) {
    const moved = { ...entry, xv: entry.x - point.x, yv: entry.y - point.y };
    const failure = checkStep(map, step, restart, moved);
    if (failure?.kind === 'dark') return failure;
    if (!failure) {
      walked.push(restart, moved);
      return null;
    }
  }
  if (samePlace(walked[walked.length - 1], point)) {
    const failure = checkStep(map, step, restart, entry);
    if (failure?.kind === 'dark') return failure;
    if (!failure) {
      walked.push(restart, entry);
      return null;
    }
  }
  return fail.crash(step, { x: point.x, y: point.y });
}

export function checkPlan({ map, zzz, history, plan: saved }) {
  if (!saved || saved.length === 0) return result('none', null, messages.none());
  const plan = dropPlayed(history, saved);
  const anchored = anchorHistory(map, history, plan[0], zzz);
  if (!anchored) return fail.vector(1, plan[0]);
  const walked = [...anchored];
  for (let step = 2; step <= plan.length; step++) {
    const previous = walked[walked.length - 1];
    const entry = plan[step - 1];
    const state = crashState(map, previous, vectorOf(previous));
    if (state === 'unknown') return fail.dark(step);
    if (state === 'crash') {
      const failure = checkRestart(map, step, walked, zzz, entry);
      if (failure) return failure;
      continue;
    }
    const failure = checkStep(map, step, previous, entry);
    if (failure) return failure;
    walked.push(entry);
  }
  return result('valid', null, messages.valid());
}
