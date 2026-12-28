// Dramatisch Energischer Planungs Pilot: the logic (manifest: autopilot).
// No DOM, no network: note tags, menu entries, the Bordfunk check and the
// decision for one game.

import { analyzeGame, findPlayer } from './game.js';
import { playedAlong } from './planCheck.js';
import { resetPoint, isCrashEntry } from './crash.js';

const ORDER_PATTERN = /#depp-fuer-(\d+)-zuege(?![\w-])/g;
export const orderTag = (count) => `#depp-fuer-${count}-zuege`;
// After a stop for an error: `#depp-gestoppt-<kind>: <reason>`, to the end of
// the line. The kind picks the short label in the game lists (stopLabels).
const STOP_PATTERN = /#depp-gestoppt(?:-([a-z]+))?(?![\w-])(?::[^\n]*)?/g;
export const stopTag = (kind, reason) => `#depp-gestoppt-${kind}: ${reason}`;

// null (no stop tag) or { kind, reason } of the first one (kind null and
// reason '' when the tag has none, e.g. written by hand).
export function parseStop(note) {
  const found = new RegExp(STOP_PATTERN.source).exec(note || '');
  if (!found) return null;
  return { kind: found[1] || null, reason: found[0].replace(/^#depp-gestoppt(-[a-z]+)?:?\s*/, '').trim() };
}

// Removes every stop tag (and a line left empty by it).
function clearStops(note) {
  return (note || '')
    .split('\n')
    .flatMap((line) => {
      if (!line.match(STOP_PATTERN)) return [line];
      const changed = line.replace(STOP_PATTERN, '').replace(/ {2,}/g, ' ').trimEnd();
      return changed.trim() === '' ? [] : [changed];
    })
    .join('\n');
}

// null (no order), { count, tag } or { error } (not corrected, game skipped).
export function parseOrder(note) {
  const found = [...(note || '').matchAll(ORDER_PATTERN)];
  if (found.length === 0) return null;
  if (found.length > 1) return { error: 'Mehr als ein #depp-fuer-…-Tag in der Notiz.' };
  const count = Number(found[0][1]);
  if (count < 1) return { error: `${found[0][0]}: mindestens 1 Zug.` };
  return { count, tag: found[0][0] };
}

// Replaces the order tag, or puts it on a new line at the end. A stop tag
// from an earlier order goes.
export function setOrder(note, count) {
  const text = clearStops(note);
  const tag = orderTag(count);
  const order = parseOrder(text);
  if (order && order.tag) return text.replace(order.tag, tag);
  if (text === '') return tag;
  return text.endsWith('\n') ? text + tag : `${text}\n${tag}`;
}

// Removes every order tag and every old stop tag; with `replacement` the order
// tag is replaced by that text. A line that held only a tag goes too (unless
// replaced).
export function removeOrder(note, replacement = '') {
  const lines = clearStops(note).split('\n');
  const kept = [];
  for (const line of lines) {
    if (!line.match(ORDER_PATTERN)) {
      kept.push(line);
      continue;
    }
    const changed = line.replace(ORDER_PATTERN, replacement).replace(/ {2,}/g, ' ').trimEnd();
    if (changed.trim() !== '') kept.push(changed);
  }
  return kept.join('\n');
}

// --- the menu on the map ---

export const menuTexts = {
  here: 'Lass den D.E.P.P. bis hier ans Steuer!',
  upTo: (move) => `Lass den D.E.P.P. bis Zug ${move} ans Steuer!`,
  overwhelmed: 'Der D.E.P.P. ist überfordert und versteht nicht, bis zu welchem Zug du ihn ans Steuer lassen wollen würdest.',
  takeBack: 'Nimm dem D.E.P.P. das Steuer weg.',
  left: (count) => `Der D.E.P.P. darf noch ${count} ${count === 1 ? 'Zug' : 'Züge'} fahren.`,
};

// plan: the analysed plan (entries with `number`, the app's move number or null).
// Returns [{ label, count?, disabled? }] for a click on field x,y; [] = no menu.
export function menuEntries(plan, x, y, hasOrder) {
  const moves = plan.filter((entry) => entry.number != null && entry.x === x && entry.y === y).map((entry) => entry.number);
  if (moves.length === 0 && !hasOrder) return [];
  const entries = moves.length === 1
    ? [{ label: menuTexts.here, count: moves[0] }]
    : moves.slice(0, 5).map((move) => ({ label: menuTexts.upTo(move), count: move }));
  if (moves.length > 5) entries.push({ label: menuTexts.overwhelmed, disabled: true });
  if (hasOrder) entries.push({ label: menuTexts.takeBack, count: 0 });
  return entries;
}

// The plan entry of the order's last move, for the orange ring.
export const orderTarget = (plan, count) => plan.find((entry) => entry.number === count) || null;

// --- Bordfunk ---

export const bordfunk = {
  first: (login) => `${login} hat den D.E.P.P. ans Steuer gelassen.`,
  last: (login) => `Der D.E.P.P. hat ${login} das Steuer zurückgegeben.`,
  only: () => 'Der D.E.P.P. darf auch mal einen Zug machen.',
};

const TAKES = / hat den D\.E\.P\.P\. ans Steuer gelassen\.$/;
const GIVES_BACK = [
  /^Der D\.E\.P\.P\. hat .+ das Steuer zurückgegeben\.$/,
  /^Der D\.E\.P\.P\. darf auch mal einen Zug machen\.$/,
  /^Der D\.E\.P\.P\. wollte tun was der Plan ihm gesagt hat, aber der Plan war lausig\./,
];
const SERVER = /^-:K.*K:-$/; // the server's own crash messages
// Texts of any player's D.E.P.P. (and the server): no reason to stop.
export const isDeppText = (msg) => [TAKES, ...GIVES_BACK, SERVER].some((pattern) => pattern.test(msg.trim()));

// Does my D.E.P.P. hold the wheel, as the Bordfunk says? The latest of my own
// messages decides: "… ans Steuer gelassen." yes; a text that gives the wheel
// back, or anything I wrote myself, no; none at all, no. So the first-move
// Bordfunk comes once per stint, not with every new order or after a stop
// without a move, and the same in every tab and frame (Ben, 2026-12-26).
export function deppAtWheel(moves) {
  for (let i = (moves || []).length - 1; i >= 0; i--) {
    const msg = (moves[i].msg || '').trim();
    if (!msg || SERVER.test(msg)) continue;
    return TAKES.test(msg);
  }
  return false;
}

// Server time 'YYYY-MM-DD HH:MM:SS' compares as text.
export const lastTime = (game) =>
  (game.players || []).flatMap((p) => p.moves || []).reduce((max, move) => (move.t && move.t > max ? move.t : max), '');

// The first Bordfunk of another player after `since`, not from a D.E.P.P., or null.
// Without `since`: after my last move.
export function foreignBordfunk(game, myId, since) {
  const me = findPlayer(game, myId);
  const mine = me ? me.moves || [] : [];
  const from = since || (mine.length ? mine[mine.length - 1].t || '' : '');
  for (const player of game.players || []) {
    if (player.id === myId) continue;
    for (const move of player.moves || []) {
      if (move.msg && (move.t || '') > from && !isDeppText(move.msg)) return { name: player.name, msg: move.msg };
    }
  }
  return null;
}

// --- the decision for one game ---

export const stopTexts = {
  bordfunk: (name) => `Bordfunk von ${name}: der D.E.P.P. gibt das Steuer zurück.`,
  repair: 'Der Plan muss erst repariert werden.',
  position: 'Das Auto steht nicht da, wo der Plan weitergeht.',
  planEnd: 'Die Planung ist zu Ende.',
  crashNotPlanned: 'Ein Crash steht an, der nicht im Plan ist.',
  blocked: 'Der D.E.P.P. hat das andere Auto nicht kommen sehen.',
  lousy: 'Der D.E.P.P. wollte tun was der Plan ihm gesagt hat, aber der Plan war lausig. Darum bleibt der D.E.P.P. hier stehen.',
  done: 'Alle erlaubten Züge gefahren.',
  notArrived: 'Der Zug ist nicht wie geplant angekommen.',
  crashElsewhere: 'Der Crash hat das Auto woandershin gesetzt als geplant.',
  refused: (status) => `Der Server hat den Zug abgelehnt (Status ${status}).`,
  ambiguous: 'Der Plan wiederholt schon gefahrene Züge; der D.E.P.P. weiß nicht, wo im Plan er steht.',
  // In place of the order tag when the pilot stops for an error, so a game
  // left standing shows why in the note (Ben, 2026-12-27), as a tag the game
  // lists can mark (Ben, 2026-12-28).
  note: (reason) => stopTag(stopKind(reason), reason),
};

// The short labels of the game lists (Ben, 2026-12-28); the long texts above
// stay in the note and the log.
export const stopLabels = {
  unklar: 'Was soll der D.E.P.P. machen?',
  funk: 'Hat wer dem D.E.P.P. dazwischengefunkt',
  verloren: 'Der D.E.P.P. kennt sich nimmer aus',
  angefressen: 'Die App hat den Plan angefressen',
  auto: 'Der D.E.P.P. steht nicht beim Auto',
  lausig: 'Der Plan ist lausig',
  weg: 'Da ist wer dem D.E.P.P. im Weg',
  regeln: 'Da haben sich wohl die Regeln geändert',
  konfus: 'Der Server macht den D.E.P.P. konfus',
  gestoppt: 'Der D.E.P.P. ist gestoppt',
};

// The kind of a stop reason, for its tag and label.
export function stopKind(reason) {
  if (reason.startsWith('Bordfunk von ')) return 'funk';
  if (reason.startsWith('Der Server hat den Zug abgelehnt')) return 'regeln';
  const kinds = {
    [stopTexts.ambiguous]: 'verloren',
    [stopTexts.repair]: 'angefressen',
    [stopTexts.position]: 'auto',
    [stopTexts.crashNotPlanned]: 'lausig',
    [stopTexts.lousy]: 'lausig',
    [stopTexts.blocked]: 'weg',
    [stopTexts.notArrived]: 'konfus',
    [stopTexts.crashElsewhere]: 'konfus',
  };
  return kinds[reason] || 'gestoppt';
}

// Stops that are no error: the order or the plan is used up. No note for them.
const normalEnds = new Set([stopTexts.done, stopTexts.planEnd]);
export const stopNote = (reason) => (normalEnds.has(reason) ? '' : stopTexts.note(reason));

const same = (a, b) => a.x === b.x && a.y === b.y && a.xv === b.xv && a.yv === b.yv;
const isRestart = (entry) => entry.xv === 0 && entry.yv === 0;
const num = (e) => ({ x: Number(e.x), y: Number(e.y), xv: Number(e.xv), yv: Number(e.yv) });
export const planKey = (saved) => JSON.stringify((saved || []).map(num).map((e) => [e.x, e.y, e.xv, e.yv]));

// Where in the saved plan the car can stand: every history entry on the plan's
// first field after which all later moves follow the plan. Returns the saved
// plan indices (sorted, unique). More than one: the plan repeats moves already
// driven (e.g. a crash back onto the plan's first field) and only the pilot's
// own memory can tell which one it is.
export function planPositions(history, saved) {
  const plan = (saved || []).map(num);
  const found = new Set();
  if (plan.length === 0) return [];
  for (let i = 0; i < history.length; i++) {
    if (history[i].x !== plan[0].x || history[i].y !== plan[0].y) continue;
    const { played, end } = playedAlong(history, i, plan);
    // Crash entries after the last move played (ZZZ 0) don't move the car on.
    if (history.slice(end + 1).every(isCrashEntry)) found.add(played);
  }
  return [...found].sort((a, b) => a - b);
}

// game: fresh, with map code. pilot: { since, moved, plan, reached, moves } from
// storage or null; plan/reached/moves: the saved plan, the index in it the car
// reached with the pilot's last action, and the number of my moves then.
// Every action carries `at`: { plan, reached } to remember after it.
// Returns one of
//   { action: 'skip', reason }            no order or an unclear one: nothing to do
//   { action: 'stop', reason, note }      remove the order; `note` replaces the tag
//                                         (the reason, '' for a normal end)
//   { action: 'start', entry, message }   choose the start field
//   { action: 'move', entry, message, last }
//   { action: 'crash', entry }            let the server crash, entry = planned restart
export function decide(game, myId, login, pilot = null) {
  const d = decideAll(game, myId, login, pilot);
  return d.action === 'stop' && d.note == null ? { ...d, note: stopNote(d.reason) } : d;
}

function decideAll(game, myId, login, pilot) {
  const order = parseOrder(game.notes);
  if (!order) return { action: 'skip', reason: 'Kein Auftrag.' };
  if (order.error) return { action: 'skip', reason: order.error };
  const me = findPlayer(game, myId);
  if (!me) return { action: 'skip', reason: 'Du spielst hier nicht mit.' };

  const foreign = foreignBordfunk(game, myId, pilot && pilot.since);
  if (foreign) return { action: 'stop', reason: stopTexts.bordfunk(foreign.name) };

  const history = me.moves || [];
  const saved = game['planned-moves'] || [];
  const key = planKey(saved);
  let start = 0;
  if (pilot && pilot.plan === key && pilot.moves === history.length && pilot.reached < saved.length) start = pilot.reached;
  else if (history.length > 0) {
    const positions = planPositions(history, saved);
    if (positions.length > 1) return { action: 'stop', reason: stopTexts.ambiguous };
    if (positions.length === 1) start = positions[0];
  }
  const trimmed = start > 0 ? { ...game, 'planned-moves': saved.slice(start) } : game;
  const d = decideOn(trimmed, myId, login, pilot, order, me, history);
  return d.offset != null ? { ...d, at: { plan: key, reached: start + d.offset } } : d;
}

function decideOn(game, myId, login, pilot, order, me, history) {
  const analysis = analyzeGame(game, myId);
  if (analysis.write.plan) return { action: 'stop', reason: stopTexts.repair };
  const plan = analysis.plan;
  const result = analysis.result;
  const possibles = me.possibles;
  // offset: index in the given plan of the entry the action reaches.
  const dropped = (game['planned-moves'] || []).length - plan.length;

  if (plan.length === 0) return { action: 'stop', reason: stopTexts.planEnd };
  // A wrong plan is driven as far as the server lets it (Ben, 2026-12-26): the
  // check does not stop a move, `possibles` does. It only tells which move is
  // the last one still possible: the one before the step the check fails at
  // (a vector the car can't reach, a wall, a crash the plan gets wrong). That
  // move carries the lousy-plan text as its Bordfunk and ends the order.
  const failsAt = result.valid !== true && result.kind !== 'none' && result.kind !== 'dark' ? result.index ?? 1 : Infinity;
  const finish = (action, entry, offset, nextStep) => {
    const lousy = failsAt === nextStep && !(order.count === 1);
    const last = lousy || order.count === 1 || !plan.slice(nextStep - 1).some((e) => e.number != null);
    return { action, entry, last, lousy, message: lousy ? stopTexts.lousy : message(history, last, login), offset };
  };

  // Before the first move: plan entry 1 is the start field (move 1).
  if (history.length === 0) {
    const entry = plan[0];
    if (!(possibles || []).some((p) => p.x === entry.x && p.y === entry.y)) return refused(game, myId, entry);
    return finish('start', entry, dropped, 2);
  }

  const current = history[history.length - 1];
  // A crash is due and the plan starts at its restart (saved that way by the app).
  if (!possibles && isRestart(plan[0]) && !same(plan[0], current)) {
    const point = resetPoint(history, game.zzz);
    if (plan[0].x === point.x && plan[0].y === point.y) return { action: 'crash', entry: plan[0], offset: dropped };
  }
  // The app saves the plan's first entry (where the car stands) with vector
  // (0, 0) (152502-b, 151806-b); its real vector comes from the history, as in
  // the plan check. So the field must match, the vector only if one is saved.
  // After an implicit restart (below) the car stands on the plan's field with
  // the crash entry's (0, 0).
  const here =
    plan[0].x === current.x && plan[0].y === current.y && (isRestart(plan[0]) || same(plan[0], current) || isCrashEntry(current));
  if (!here) return { action: 'stop', reason: stopTexts.position };
  if (plan.length < 2) return { action: 'stop', reason: stopTexts.planEnd };

  const next = plan[1];
  if (isRestart(next)) {
    if (!possibles) return { action: 'crash', entry: next, offset: dropped + 1 };
    return { action: 'stop', reason: stopTexts.position };
  }
  if (!possibles) {
    // Implicit restart (always with ZZZ 0, 151452): the reset point is where
    // the car stands, so the app stores no (0, 0) entry and the plan goes on
    // with the first move away from it, as in the plan check (checkRestart).
    // The crash is not a plan entry: the car stays at plan[0].
    const point = resetPoint(history, game.zzz);
    if (point.x === current.x && point.y === current.y && !isCrashEntry(current)) {
      return { action: 'crash', entry: { x: current.x, y: current.y, xv: 0, yv: 0 }, offset: dropped };
    }
    return { action: 'stop', reason: stopTexts.crashNotPlanned, note: stopTexts.note(stopTexts.lousy) };
  }
  if (!possibles.some((p) => same(p, next))) return refused(game, myId, next);
  return finish('move', next, dropped + 1, 3);
}

// The server does not offer the planned target. A car of another player in
// the race stands there: 'blocked'. Otherwise the plan asks for a move the
// server does not allow (e.g. the finish rule without checkpoints, issue #3): 'lousy'.
function refused(game, myId, entry) {
  const carThere = (game.players || []).some((p) => {
    if (p.id === myId || p.status !== 'ok') return false;
    const moves = p.moves || [];
    const last = moves[moves.length - 1];
    return last && last.x === entry.x && last.y === entry.y;
  });
  const text = carThere ? stopTexts.blocked : stopTexts.lousy;
  return { action: 'stop', reason: text, note: stopTexts.note(text) };
}

export function message(history, last, login) {
  const first = !deppAtWheel(history);
  if (first && last) return bordfunk.only();
  if (first) return bordfunk.first(login);
  if (last) return bordfunk.last(login);
  return null;
}

// After a move or start: did it arrive as planned?
export function arrived(game, myId, entry, before) {
  const moves = (findPlayer(game, myId) || {}).moves || [];
  const last = moves[moves.length - 1];
  return moves.length === before + 1 && last && last.x === entry.x && last.y === entry.y && (before === 0 || same(last, entry));
}

// After a crash: is the car on the planned restart?
export function crashedAsPlanned(game, myId, entry) {
  const moves = (findPlayer(game, myId) || {}).moves || [];
  const last = moves[moves.length - 1];
  return Boolean(last && isCrashEntry(last) && last.x === entry.x && last.y === entry.y);
}
