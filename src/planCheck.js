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

// Finds where step 1 sits in the real history. Returns the history up to there, or null.
function anchorHistory(map, history, first) {
  if (history.length === 0) {
    return fieldAt(map, first.x, first.y) === 'start' ? [{ ...first, xv: 0, yv: 0 }] : null;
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

// Checks a crash restart. Returns a failure, or null if the step is the right reset entry.
function checkRestart(step, history, zzz, entry) {
  const point = resetPoint(history, zzz);
  const isReset = isZero(vectorOf(entry)) && samePlace(entry, point);
  return isReset ? null : fail.crash(step, { x: point.x, y: point.y });
}

export function checkPlan({ map, zzz, history, plan }) {
  if (!plan || plan.length === 0) return result('none', null, messages.none());
  const anchored = anchorHistory(map, history, plan[0]);
  if (!anchored) return fail.vector(1, plan[0]);
  const walked = [...anchored];
  for (let step = 2; step <= plan.length; step++) {
    const previous = walked[walked.length - 1];
    const entry = plan[step - 1];
    const state = crashState(map, previous, vectorOf(previous));
    if (state === 'unknown') return fail.dark(step);
    if (state === 'crash') {
      const failure = checkRestart(step, walked, zzz, entry);
      if (failure) return failure;
      walked.push({ x: entry.x, y: entry.y, xv: 0, yv: 0, crash: 1 });
      continue;
    }
    const failure = checkStep(map, step, previous, entry);
    if (failure) return failure;
    walked.push(entry);
  }
  return result('valid', null, messages.valid());
}
