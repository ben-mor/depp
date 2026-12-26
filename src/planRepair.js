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
// Optionally followed by the fields of the stretch the app eats (`: 11,4 12,4 …`),
// written only when the D.E.P.P. could not tell the route from the history
// alone (Ben, 2026-12-26).
const FIELDS = '(?:: (\\d+,\\d+(?: \\d+,\\d+)*))?';
const TAG_PATTERN = new RegExp(`#app-plan-respawn-point-eaten-(\\d+)-(\\d+)-(\\d+)(?![\\d-])${FIELDS}`, 'g');
// The same bug without a crash (issue #1, 151226): moves eaten after the plan
// entry at X,Y, which repeats a field of the history.
export const MOVES_TAG_PREFIX = '#app-plan-moves-eaten-';
const MOVES_TAG_PATTERN = new RegExp(`#app-plan-moves-eaten-(\\d+)-(\\d+)(?![\\d-])${FIELDS}`, 'g');
const parseFields = (text) => (text ? text.split(' ').map((pair) => { const [x, y] = pair.split(',').map(Number); return { x, y }; }) : null);
const withFields = (tag, fields) => (fields ? `${tag}: ${fields.map((f) => `${f.x},${f.y}`).join(' ')}` : tag);

export const tagFor = (crash) => `${TAG_PREFIX}${crash.number}-${crash.point.x}-${crash.point.y}`;
export const movesTagFor = (spot) => `${MOVES_TAG_PREFIX}${spot.anchor.x}-${spot.anchor.y}`;

export function parseTags(note) {
  return [...(note || '').matchAll(TAG_PATTERN)].map((match) => ({
    tag: match[0],
    base: `${TAG_PREFIX}${match[1]}-${match[2]}-${match[3]}`,
    number: Number(match[1]),
    point: { x: Number(match[2]), y: Number(match[3]) },
    fields: parseFields(match[4]),
  }));
}

export function parseMovesTags(note) {
  return [...(note || '').matchAll(MOVES_TAG_PATTERN)].map((match) => ({
    tag: match[0],
    base: `${MOVES_TAG_PREFIX}${match[1]}-${match[2]}`,
    anchor: { x: Number(match[1]), y: Number(match[2]) },
    fields: parseFields(match[3]),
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

// Every history index at `point`.
function visitsOf(history, point) {
  const found = [];
  for (let i = 0; i < history.length; i++) if (samePlace(history[i], point)) found.push(i);
  return found;
}

// The moves driven so far, as steps from one field to the next (the vector
// of a step follows from the two fields). The app's save follows them across
// visits and laps: in 152508-c the plan rode the second lap up to 28,3 and on
// as in the first lap, and the app ate it all in one go (152508-d). Ben: the
// row-4 route (2,0 steps) would have been eaten the same way, so the vector a
// field was reached with doesn't matter.
const stateKey = (entry) => `${entry.x},${entry.y},${entry.xv},${entry.yv}`;
function stepsAfter(history, from) {
  const found = new Map();
  for (let i = 0; i + 1 < history.length; i++) {
    if (samePlace(history[i], from)) found.set(stateKey(history[i + 1]), history[i + 1]);
  }
  return [...found.values()];
}
const driven = (history, from, to) => Boolean(to) && stepsAfter(history, from).some((step) => sameMove(step, to));
const fitsAfter = (vector, step) => Math.abs(step.xv - vector.xv) <= 1 && Math.abs(step.yv - vector.yv) <= 1;

// The route of driven steps from the field of `from` to the field of `entry`
// that the app swallowed: drivable (each vector within one of the one before,
// starting from `start`), no state twice, no crash, and `next` not driven
// after it (else the app would have eaten `next` too). Exactly one such route,
// or null: with two or more the D.E.P.P. can't tell which was meant (152508-d).
function uniqueRoute(history, from, entry, next, start) {
  const routes = [];
  const walk = (at, vector, route, seen) => {
    for (const step of stepsAfter(history, at)) {
      if (routes.length > 1) return;
      if (seen.has(stateKey(step)) || isCrashEntry(step) || !fitsAfter(vector, step)) continue;
      const longer = [...route, plain(step)];
      if (samePlace(step, entry) && !driven(history, step, next)) routes.push(longer);
      walk(step, step, longer, new Set([...seen, stateKey(step)]));
    }
  };
  walk(from, start, [], new Set());
  return routes.length === 1 ? routes[0] : routes.length > 1 ? 'unclear' : null;
}

// The route written in the note (fields only), with the vectors that follow
// from them, if it can be driven from `start` at `from` and ends on `entry`'s
// field. Else null.
function storedRoute(fields, from, entry, start) {
  if (!fields || !fields.length || !samePlace(fields[fields.length - 1], entry)) return null;
  const route = [];
  let at = from;
  let vector = start;
  for (const field of fields) {
    const step = { x: field.x, y: field.y, xv: field.x - at.x, yv: field.y - at.y };
    if (!fitsAfter(vector, step) || isZero(step)) return null;
    route.push(step);
    at = step;
    vector = step;
  }
  return route;
}

// The fields to write with the tag of a risk spot: only when the D.E.P.P.
// could not get the eaten stretch back from the history alone (two routes,
// or another one than planned). null when the history is enough.
function fieldsFor(history, plan, spot) {
  const end = spot.index + spot.length;
  if (end >= plan.length - 1) return null; // the app drops it all, nothing to repair
  const from = plan[spot.index];
  const start = isZero(from) ? { xv: 0, yv: 0 } : from;
  const stretch = plan.slice(spot.index + 1, end + 1).map(plain);
  const found = uniqueRoute(history, from, plan[end], plan[end + 1], start);
  if (Array.isArray(found) && found.length === stretch.length && found.every((step, i) => sameMove(step, stretch[i]))) return null;
  return stretch.map((step) => ({ x: step.x, y: step.y }));
}

// Eaten at a crash: the route the app swallowed after the restart at `point`,
// or null if it is not this bug. Every visit of `point` counts (151226: the
// second of three). The plan re-drove it from the restart: no crash on the
// way, and the first move starts from standstill (151045-b is a plain crash error).
function eatenRoute(history, point, entry, next) {
  if (!isZero(entry) || samePlace(entry, point)) return null;
  return uniqueRoute(history, point, entry, next, { xv: 0, yv: 0 });
}

// Eaten without a crash (151226, entry 144): `entry` is (0,0) right after the
// ordinary move `anchor`, whose field is in the history. The route the app
// swallowed, or null. Its first move must be reachable from `anchor`'s vector.
function eatenMoves(history, anchor, entry, next) {
  if (!anchor || isZero(anchor) || !isZero(entry) || samePlace(entry, anchor)) return null;
  return uniqueRoute(history, anchor, entry, next, anchor);
}

// Where the next save in the app will eat moves (issue #1): plan entries
// (index >= 1) whose field is in the history and whose next entry was driven
// from there; the stretch goes on as long as each entry was driven from the
// one before (any visit of that state). Returns [{ index, anchor, eaten }]
// (eaten = entries lost).
export function riskSpots(history, plan) {
  const spots = [];
  for (let j = 1; j < plan.length; j++) {
    if (!driven(history, plan[j], plan[j + 1])) continue;
    let m = 1;
    while (driven(history, plan[j + m], plan[j + m + 1])) m++;
    spots.push({ index: j, length: m, anchor: plain(plan[j]), eaten: isZero(plan[j]) ? m : m - 1 });
    j += m;
  }
  return spots;
}

const texts = {
  risk: (crash) =>
    `Achtung: Die App wird beim nächsten Speichern den Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) verschlucken.`,
  eaten: (crash) =>
    `Die App hat den Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) verschluckt. Der D.E.P.P. prüft den Plan so, wie du ihn gemeint hast.`,
  eatenLast: (crash) =>
    `Die App hat vermutlich den Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) verschluckt.`,
  stale: (tag) => `In der Notiz steht ${tag}, aber dazu gibt es keinen Crash mehr.`,
  movesRisk: (spot, move) =>
    `Achtung: Die App wird beim nächsten Speichern Züge nach Zug ${move} (${spot.anchor.x},${spot.anchor.y}) verschlucken, weil sie dort schon gefahrene Züge wiederholen.`,
  movesEaten: (spot, move) =>
    `Die App hat nach Zug ${move} (${spot.anchor.x},${spot.anchor.y}) Züge verschluckt, die schon gefahrene wiederholen. Der D.E.P.P. prüft den Plan so, wie du ihn gemeint hast.`,
  movesUnclear: (spot, move) =>
    `Die App hat nach Zug ${move} (${spot.anchor.x},${spot.anchor.y}) vermutlich Züge verschluckt, die schon gefahrene wiederholen. Welche, weiß der D.E.P.P. nicht: Du bist mehr als einen Weg von ${spot.anchor.x},${spot.anchor.y} nach ${spot.to.x},${spot.to.y} gefahren. Trag sie in der App wieder ein.`,
  crashUnclear: (crash, to) =>
    `Die App hat vermutlich den Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) verschluckt. Welche Züge danach, weiß der D.E.P.P. nicht: Du bist mehr als einen Weg von ${crash.point.x},${crash.point.y} nach ${to.x},${to.y} gefahren.`,
  movesStale: (tag) => `In der Notiz steht ${tag}, aber an der Stelle verschluckt die App nichts mehr.`,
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
  const crashTags = parseTags(note);
  const movesTags = parseMovesTags(note);
  const repairedAt = [];
  const movesRepaired = [];
  const unclear = [];
  const unclearCrash = [];
  const hints = [];
  let result;
  for (let round = 0; round <= stored.length; round++) {
    result = checkPlan({ map, zzz, history, plan });
    if (result.kind === 'vector' || result.kind === 'jump') {
      // Eaten without a crash: a (0,0) entry after an ordinary move.
      const index = result.step - 1;
      if (index < 2 || index === plan.length - 1) break; // only with moves after it
      const kept = movesTags.find((tag) => samePlace(tag.anchor, plan[index - 1]) && tag.fields);
      const route = (kept && !isZero(plan[index - 1]) && isZero(plan[index]) && storedRoute(kept.fields, plan[index - 1], plan[index], plan[index - 1]))
        || eatenMoves(history, plan[index - 1], plan[index], plan[index + 1]);
      if (route === 'unclear') unclear.push({ index: index - 1, anchor: plain(plan[index - 1]), to: plain(plan[index]) });
      if (!Array.isArray(route)) break;
      movesRepaired.push({ index: index - 1, anchor: plain(plan[index - 1]), eaten: route.length - 1 });
      plan = [...plan.slice(0, index), ...route, ...plan.slice(index + 1)];
      numbers = [...numbers.slice(0, index), ...route.map(() => null), ...numbers.slice(index + 1)];
      putBack = [...putBack.slice(0, index), ...route.map(() => true), ...putBack.slice(index + 1)];
      continue;
    }
    if (result.kind !== 'crash') break;
    const crash = result.crashes[result.crashes.length - 1];
    const index = result.step - 1;
    const kept = crashTags.find((tag) => tag.number === crash.number && samePlace(tag.point, crash.point) && tag.fields);
    const route = (kept && isZero(plan[index]) && !samePlace(plan[index], crash.point)
      && storedRoute(kept.fields, crash.point, plan[index], { xv: 0, yv: 0 }))
      || eatenRoute(history, crash.point, plan[index], plan[index + 1]);
    if (route === 'unclear') unclearCrash.push({ crash, to: plain(plan[index]) });
    if (!Array.isArray(route)) break;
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
  // At risk: where the app's next save would eat moves (riskSpots), on the
  // plan as checked. A spot at a planned crash restart is that crash's risk.
  const spots = riskSpots(history, plan);
  const crashSpot = (i) => raw[i] && raw[i].explicit && spots.some((spot) => spot.index === raw[i].step - 1);
  const risky = crashes.filter((crash, i) => !repaired.includes(crash) && crashSpot(i));
  const crashSteps = new Set(raw.map((crash) => crash.step - 1));
  const repairedSpots = new Set(movesRepaired.map((spot) => spot.index));
  const movesRisky = spots.filter((spot) => !crashSteps.has(spot.index) && !repairedSpots.has(spot.index));
  const moveAt = (index) => {
    for (let i = index; i >= 0; i--) if (numbers[i] != null) return numbers[i];
    return 0;
  };
  for (const crash of repaired) hints.push({ kind: 'eaten', crash });
  for (const crash of risky) hints.push({ kind: 'risk', crash });
  for (const hint of hints) if (hint.crash) hint.text = (hint.kind === 'eatenLast' ? texts.eatenLast : texts[hint.kind])(hint.crash);
  for (const spot of movesRepaired) hints.push({ kind: 'eaten', spot, text: texts.movesEaten(spot, moveAt(spot.index)) });
  for (const spot of unclear) hints.push({ kind: 'unclear', spot, text: texts.movesUnclear(spot, moveAt(spot.index)) });
  for (const { crash, to } of unclearCrash) {
    const shown = crashes.find((found) => found.number === crash.number) || crash;
    hints.push({ kind: 'unclear', crash: shown, text: texts.crashUnclear(shown, to) });
  }
  for (const spot of movesRisky) hints.push({ kind: 'risk', spot, text: texts.movesRisk(spot, moveAt(spot.index)) });

  const spotAt = (index) => spots.find((spot) => spot.index === index);
  const crashFields = (crash) => {
    const at = raw.find((found) => found.number === crash.number);
    const spot = at && spotAt(at.step - 1);
    return spot ? fieldsFor(history, plan, spot) : null;
  };
  const wanted = [...repaired, ...risky].map((crash) => withFields(tagFor(crash), crashFields(crash)));
  const wantedBases = [...repaired, ...risky].map(tagFor);
  const known = crashes.map(tagFor);
  const reached = result.kind === 'valid' ? Infinity : Math.max(0, ...crashes.map((crash) => crash.number));
  const present = crashTags;
  const gone = present.filter((tag) => !known.includes(tag.base) && tag.number <= reached);
  const outdated = present.filter((tag) => wantedBases.includes(tag.base) && !wanted.includes(tag.tag));
  const stale = [...gone, ...outdated].map((tag) => tag.tag);
  const missing = wanted.filter((tag) => !present.some((found) => found.tag === tag));
  for (const tag of gone) hints.push({ kind: 'stale', tag: tag.tag, text: texts.stale(tag.base) });
  const movesSpots = [...movesRepaired.map((spot) => spotAt(spot.index) || spot), ...movesRisky];
  const movesWanted = [...new Set(movesSpots.map((spot) => withFields(movesTagFor(spot), spot.length ? fieldsFor(history, plan, spot) : null)))];
  const movesWantedBases = movesSpots.map(movesTagFor);
  const movesGone = movesTags.filter((tag) => !movesWantedBases.includes(tag.base));
  const movesOutdated = movesTags.filter((tag) => movesWantedBases.includes(tag.base) && !movesWanted.includes(tag.tag));
  const movesMissing = movesWanted.filter((tag) => !movesTags.some((found) => found.tag === tag));
  for (const tag of movesGone) hints.push({ kind: 'stale', tag: tag.tag, text: texts.movesStale(tag.base) });
  stale.push(...[...movesGone, ...movesOutdated].map((tag) => tag.tag));
  missing.push(...movesMissing);

  let newNote = note || '';
  for (const tag of stale) newNote = removeTag(newNote, tag);
  for (const tag of missing) newNote = addTag(newNote, tag);
  const writePlan = repaired.length || movesRepaired.length ? [...saved.slice(0, offset).map(plain), ...plan] : null;
  const writeNote = newNote !== (note || '') ? newNote : null;

  const changes = [
    ...repaired.map((crash) => `Wiedereinstieg bei Crash ${crash.number} (${crash.point.x},${crash.point.y}) wieder einsetzen`),
    ...movesRepaired.map((spot) => `Verschluckte Züge nach ${spot.anchor.x},${spot.anchor.y} wieder einsetzen`),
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
