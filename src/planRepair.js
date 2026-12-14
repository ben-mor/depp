// Detects and repairs the app's "respawn point eaten" bug (manifest: plan-repair).
// Can go when the Karopapier app is fixed.

import { checkPlan, dropPlayed } from './planCheck.js';
import { messages } from './messages.js';
import { isCrashEntry } from './crash.js';

const samePlace = (a, b) => a.x === b.x && a.y === b.y;
const sameMove = (a, b) => samePlace(a, b) && a.xv === b.xv && a.yv === b.yv;
const isZero = (entry) => entry.xv === 0 && entry.yv === 0;
const plain = (entry) => ({ x: entry.x, y: entry.y, xv: entry.xv, yv: entry.yv });

export const TAG_PREFIX = '#app-plan-respawn-point-eaten-';
const TAG_PATTERN = /#app-plan-respawn-point-eaten-(\d+)-(\d+)-(\d+)(?![\d-])/g;

export const tagFor = (crash) => `${TAG_PREFIX}${crash.number}-${crash.point.x}-${crash.point.y}`;

export function parseTags(note) {
  return [...(note || '').matchAll(TAG_PATTERN)].map((match) => ({
    tag: match[0],
    number: Number(match[1]),
    point: { x: Number(match[2]), y: Number(match[3]) },
  }));
}

// A new tag goes on its own line at the end.
export function addTag(note, tag) {
  const text = note || '';
  if (text === '') return tag;
  return text.endsWith('\n') ? text + tag : `${text}\n${tag}`;
}

// Cuts the tag out; its line goes too if it holds nothing else.
export function removeTag(note, tag) {
  const lines = (note || '').split('\n');
  const kept = [];
  for (const line of lines) {
    if (!line.includes(tag)) {
      kept.push(line);
      continue;
    }
    if (line.trim() === tag) continue;
    kept.push(line.replace(new RegExp(` ?${tag.replace(/[-#]/g, '\\$&')}(?![\\d-])`), ''));
  }
  return kept.join('\n');
}

// The latest history entry at `point`, or -1.
function latestAt(history, point) {
  for (let i = history.length - 1; i >= 0; i--) if (samePlace(history[i], point)) return i;
  return -1;
}

// Eaten: the route h[i+1] … h[i+m] the app swallowed, or null if it is not this bug.
function eatenRoute(history, point, entry, next) {
  if (!isZero(entry) || samePlace(entry, point)) return null;
  const i = latestAt(history, point);
  if (i < 0) return null;
  const found = [];
  for (let m = 1; i + m < history.length; m++) {
    const after = history[i + m + 1];
    if (samePlace(history[i + m], entry) && !(next && after && sameMove(next, after))) found.push(m);
  }
  if (found.length !== 1) return null;
  const route = history.slice(i + 1, i + 1 + found[0]);
  // The plan re-drove it from the restart: no crash on the way, and the first
  // move must start from standstill (151045-b is a plain crash error).
  if (route.some(isCrashEntry) || Math.abs(route[0].xv) > 1 || Math.abs(route[0].yv) > 1) return null;
  return route.map(plain);
}

// At risk: a correct restart followed by exactly the move played from there before.
function atRisk(history, plan, crash) {
  if (!crash.explicit) return false;
  const next = plan[crash.step];
  const i = latestAt(history, crash.point);
  return Boolean(next && i >= 0 && history[i + 1] && sameMove(next, history[i + 1]));
}

const texts = {
  risk: (crash) =>
    `Achtung: Die App wird beim nächsten Speichern den Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) verschlucken.`,
  eaten: (crash) =>
    `Die App hat den Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) verschluckt. Der D.E.P.P. prüft den Plan so, wie du ihn gemeint hast.`,
  eatenLast: (crash) =>
    `Die App hat vermutlich den Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) verschluckt.`,
  stale: (tag) => `In der Notiz steht ${tag}, aber dazu gibt es keinen Crash mehr.`,
};

// The app's move numbers (Ben, 2026-12-14, 151806-a): only real moves count.
// The plan's start entry (where the player stands) and crash restarts
// (vector (0, 0)) are no moves and get null. Before the first move of the game
// the start entry is the move "placing the car" (wiki: "Was zählt als Zug?").
export function moveNumbers(plan, gameStarted = true) {
  let move = 0;
  return plan.map((entry, index) => {
    if (index === 0) return gameStarted ? null : ++move;
    return entry.xv === 0 && entry.yv === 0 ? null : ++move;
  });
}

// Rewrites a check result (entry indices of the checked plan) in the app's
// move numbers. Keeps the entry index as `index` for the map.
function renumber(result, numbers) {
  const at = (index) => {
    for (let i = index; i < numbers.length; i++) if (numbers[i] != null) return numbers[i];
    return null;
  };
  const before = (index) => {
    for (let i = index; i >= 0; i--) if (numbers[i] != null) return numbers[i];
    return 0;
  };
  const crashes = result.crashes?.map((crash) => ({ ...crash, move: before(crash.step - 2) }));
  if (result.step == null) return { ...result, crashes };
  const step = result.kind === 'crash' ? before(result.step - 2) : at(result.step - 1) ?? before(result.step - 1);
  const message = {
    vector: () => messages.vector(step, result.vector),
    crash: () => messages.crash(step),
    jump: () => messages.jump(step),
    dark: () => result.message,
  }[result.kind]();
  return { ...result, step, index: result.step, message, crashes };
}

// Checks the plan with the repair applied. Returns:
// - result: the check result (of the repaired plan), in stored step numbers,
// - plan: the dropped plan as checked (repaired), with `numbers` (stored step
//   or null) and `putBack` (true for entries put back) per entry,
// - write: { plan, note } to write on the click (each null if unchanged),
// - hints, changes (for the button title), label (button text or null).
export function analyzePlan({ map, zzz, history, plan: saved = [], note = '' }) {
  const stored = saved.length ? dropPlayed(history, saved) : [];
  const offset = saved.length - stored.length;
  let plan = stored.map(plain);
  let numbers = moveNumbers(plan, history.length > 0);
  let putBack = plan.map(() => false);
  const repairedAt = [];
  const hints = [];
  let result;
  for (let round = 0; round <= stored.length; round++) {
    result = checkPlan({ map, zzz, history, plan });
    if (result.kind !== 'crash') break;
    const crash = result.crashes[result.crashes.length - 1];
    const index = result.step - 1;
    const route = eatenRoute(history, crash.point, plan[index], plan[index + 1]);
    if (!route) break;
    if (index === plan.length - 1) {
      hints.push({ kind: 'eatenLast', crash, text: null });
      break;
    }
    const restart = { x: crash.point.x, y: crash.point.y, xv: 0, yv: 0 };
    repairedAt.push(crash.number);
    plan = [...plan.slice(0, index), restart, ...route, ...plan.slice(index + 1)];
    numbers = [...numbers.slice(0, index), null, ...route.map(() => null), ...numbers.slice(index + 1)];
    putBack = [...putBack.slice(0, index), ...route.map(() => true), true, ...putBack.slice(index + 1)];
  }
  const raw = result.crashes || [];
  result = renumber(result, numbers);
  const crashes = result.crashes || [];
  const repaired = crashes.filter((crash) => repairedAt.includes(crash.number));
  const risky = crashes.filter((crash, i) => !repaired.includes(crash) && atRisk(history, plan, raw[i]));
  for (const crash of repaired) hints.push({ kind: 'eaten', crash });
  for (const crash of risky) hints.push({ kind: 'risk', crash });
  for (const hint of hints) if (hint.crash) hint.text = (hint.kind === 'eatenLast' ? texts.eatenLast : texts[hint.kind])(hint.crash);

  const wanted = [...repaired, ...risky].map(tagFor);
  const known = crashes.map(tagFor);
  const reached = result.kind === 'valid' ? Infinity : Math.max(0, ...crashes.map((crash) => crash.number));
  const present = parseTags(note);
  const stale = present.filter((tag) => !known.includes(tag.tag) && tag.number <= reached).map((tag) => tag.tag);
  const missing = wanted.filter((tag) => !present.some((found) => found.tag === tag));
  for (const tag of stale) hints.push({ kind: 'stale', tag, text: texts.stale(tag) });

  let newNote = note || '';
  for (const tag of stale) newNote = removeTag(newNote, tag);
  for (const tag of missing) newNote = addTag(newNote, tag);
  const writePlan = repaired.length ? [...saved.slice(0, offset).map(plain), ...plan] : null;
  const writeNote = newNote !== (note || '') ? newNote : null;

  const changes = [
    ...repaired.map((crash) => `Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) wieder einsetzen`),
    ...missing.map((tag) => `Notiz: ${tag} ergänzen`),
    ...stale.map((tag) => `Notiz: ${tag} entfernen`),
  ];
  const label = writePlan ? 'Plan reparieren' : missing.length ? 'Notiz ergänzen' : stale.length ? 'Notiz aufräumen' : null;
  return {
    result,
    plan: plan.map((entry, i) => ({ ...entry, number: numbers[i], putBack: putBack[i] })),
    write: { plan: writePlan, note: writeNote },
    hints,
    changes,
    label,
  };
}

const toNumbers = (entry) => ({ x: Number(entry.x), y: Number(entry.y), xv: Number(entry.xv), yv: Number(entry.yv) });
export const samePlan = (a = [], b = []) =>
  a.length === b.length && a.every((entry, i) => sameMove(toNumbers(entry), toNumbers(b[i])));

// The click: loads the game again, writes only if plan and note are still the
// ones checked. Plan first, then note. Returns { status: 'done' | 'changed' | 'failed', wrote, error? }.
export async function applyRepair({ client, gameId, checked, write }) {
  let fresh;
  try {
    fresh = await client.getGame(gameId, false);
  } catch (error) {
    return { status: 'failed', wrote: [], error, request: `GET /api/games/${gameId}` };
  }
  if (!samePlan(fresh['planned-moves'] || [], checked.plan || []) || (fresh.notes || '') !== (checked.note || '')) {
    return { status: 'changed', wrote: [] };
  }
  const wrote = [];
  let request = null;
  try {
    if (write.plan) {
      request = `PUT /api/planned-moves/${gameId}`;
      await client.savePlan(gameId, write.plan);
      wrote.push('plan');
    }
    if (write.note != null) {
      request = `PUT /api/notes/${gameId}`;
      await client.saveNote(gameId, write.note);
      wrote.push('note');
    }
  } catch (error) {
    return { status: 'failed', wrote, error, request };
  }
  return { status: 'done', wrote };
}

export const repairTexts = {
  done: (wrote) =>
    wrote.includes('plan')
      ? 'Der D.E.P.P. hat Plan und Notiz angepasst. Ist das Spiel in der App offen, lade es dort neu, bevor du speicherst.'
      : 'Der D.E.P.P. hat die Notiz angepasst.',
  changed: () => 'Plan oder Notiz haben sich inzwischen geändert. Der D.E.P.P. hat nichts geschrieben und neu geprüft.',
  failed: (error, wrote, request) =>
    `Speichern fehlgeschlagen (${request ? `${request}, ` : ''}Status ${error?.status ?? 0}).${wrote.includes('plan') ? ' Der Plan ist gespeichert, die Notiz nicht.' : ''}`,
};
