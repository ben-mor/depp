// Dramatisch Energischer Planungs Pilot: the logic (manifest: autopilot).
// No DOM, no network: note tags, menu entries, the Bordfunk check and the
// decision for one game.

import { analyzeGame, findPlayer, gameMap } from './game.js';
import { reachedBy, FINISH } from './targets.js';
import { playedAlong, dropPlayed } from './planCheck.js';
import { moveNumbers } from './planRepair.js';
import { deppLimits } from './limits.js';
import { resetPoint, isCrashEntry } from './crash.js';
import { appendLine, cutTags } from './notes.js';
import { samePlace, sameMove as same, isRestart, toNumbers, planKey } from './entries.js';

export { planKey };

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
const clearStops = (note) => cutTags(note, STOP_PATTERN);

// "1 Zug", "3 Züge".
export const movesText = (count) => `${count} ${count === 1 ? 'Zug' : 'Züge'}`;

// Why the pilot skips a game (also the log's codes 30–32, pilotLog.js).
export const skipTexts = {
  manyOrders: 'Mehr als ein #depp-fuer-…-Tag in der Notiz.',
  zeroMoves: (tag) => `${tag}: mindestens 1 Zug.`,
  notPlaying: 'Du spielst hier nicht mit.',
};

// null (no order), { count, tag } or { error } (not corrected, game skipped).
export function parseOrder(note) {
  const found = [...(note || '').matchAll(ORDER_PATTERN)];
  if (found.length === 0) return null;
  if (found.length > 1) return { error: skipTexts.manyOrders };
  const count = Number(found[0][1]);
  if (count < 1) return { error: skipTexts.zeroMoves(found[0][0]) };
  return { count, tag: found[0][0] };
}

// Replaces the order tag, or puts it on a new line at the end. A stop tag
// from an earlier order goes.
export function setOrder(note, count) {
  const text = clearStops(note);
  const tag = orderTag(count);
  const order = parseOrder(text);
  if (order && order.tag) return text.replace(order.tag, tag);
  return appendLine(text, tag);
}

// Removes every order tag and every old stop tag; with `replacement` the order
// tag is replaced by that text. A line that held only a tag goes too (unless
// replaced).
export const removeOrder = (note, replacement = '') => cutTags(clearStops(note), ORDER_PATTERN, replacement);

// --- the menu on the map ---

export const menuTexts = {
  here: 'Lass den D.E.P.P. bis hier ans Steuer!',
  upTo: (move) => `Lass den D.E.P.P. bis Zug ${move} ans Steuer!`,
  overwhelmed: 'Der D.E.P.P. ist überfordert und versteht nicht, bis zu welchem Zug du ihn ans Steuer lassen wollen würdest.',
  takeBack: 'Nimm dem D.E.P.P. das Steuer weg.',
  left: (count) => `Der D.E.P.P. darf noch ${movesText(count)} fahren.`,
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
  forbidden: 'Der Spielersteller will in diesem Spiel keinen D.E.P.P. am Steuer.',
  finished: 'Der D.E.P.P. ist dann mal ins Ziel gefahren.',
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
  verboten: 'Hier darf der D.E.P.P. nicht ans Steuer',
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
    [stopTexts.forbidden]: 'verboten',
  };
  return kinds[reason] || 'gestoppt';
}

// Stops that are no error: the order or the plan is used up. No note for them.
const normalEnds = new Set([stopTexts.done, stopTexts.planEnd, stopTexts.finished]);
export const stopNote = (reason) => (normalEnds.has(reason) ? '' : stopTexts.note(reason));


// Where in the saved plan the car can stand: every history entry on the plan's
// first field after which all later moves follow the plan. Returns the saved
// plan indices (sorted, unique). More than one: the plan repeats moves already
// driven (e.g. a crash back onto the plan's first field) and only the pilot's
// own memory can tell which one it is.
export function planPositions(history, saved) {
  const plan = (saved || []).map(toNumbers);
  const found = new Set();
  if (plan.length === 0) return [];
  for (let i = 0; i < history.length; i++) {
    if (!samePlace(history[i], plan[0])) continue;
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
  if (!me) return { action: 'skip', reason: skipTexts.notPlaying };
  // The creator forbids it (#keine-deppen, #keine-depp-piloten).
  if (deppLimits(game).noPilot) return { action: 'stop', reason: stopTexts.forbidden };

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

// #keine-depp-plaene: the app's plan as it is, without check and repair; the
// server's `possibles` alone say when it ends (Ben, 2026-12-28).
function blindAnalysis(game, myId) {
  const history = (findPlayer(game, myId).moves || []);
  const plan = dropPlayed(history, game['planned-moves'] || []);
  const numbers = moveNumbers(plan, history.length > 0);
  return { write: {}, plan: plan.map((entry, i) => ({ ...entry, number: numbers[i] })), result: { valid: null, kind: 'none' } };
}

function decideOn(game, myId, login, pilot, order, me, history) {
  const analysis = deppLimits(game).noPlans ? blindAnalysis(game, myId) : analyzeGame(game, myId);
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
    // The move into the finish ends the order quietly: no Bordfunk (Ben, 2026-12-28).
    if (action === 'move' && finishes(game, history, entry)) return { action, entry, last: true, lousy: false, finished: true, message: null, offset };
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
    if (samePlace(plan[0], point)) return { action: 'crash', entry: plan[0], offset: dropped };
  }
  // The app saves the plan's first entry (where the car stands) with vector
  // (0, 0) (152502-b, 151806-b); its real vector comes from the history, as in
  // the plan check. So the field must match, the vector only if one is saved.
  // After an implicit restart (below) the car stands on the plan's field with
  // the crash entry's (0, 0).
  const here =
    samePlace(plan[0], current) && (isRestart(plan[0]) || same(plan[0], current) || isCrashEntry(current));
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
    if (samePlace(point, current) && !isCrashEntry(current)) {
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
    return last && samePlace(last, entry);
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

// Does the move from the end of `history` to `entry` reach the finish (all
// checkpoints passed, or none on the map)?
export function finishes(game, history, entry) {
  const map = gameMap(game);
  const before = reachedBy(map, history);
  return !before.has(FINISH) && reachedBy(map, [...history, entry], before).has(FINISH);
}

// After a move or start: did it arrive as planned? After the move into the
// finish the server adds one more entry, the car parked off the track at
// (0, rank - 1) with vector (0, 0) (151045-c).
export function arrived(game, myId, entry, before) {
  const player = findPlayer(game, myId) || {};
  const moves = player.moves || [];
  const made = moves[before];
  const extra = moves.length - before - 1;
  const parked = extra === 1 && player.rank > 0;
  return (extra === 0 || parked) && Boolean(made) && samePlace(made, entry) && (before === 0 || same(made, entry));
}

// After a crash: is the car on the planned restart?
export function crashedAsPlanned(game, myId, entry) {
  const moves = (findPlayer(game, myId) || {}).moves || [];
  const last = moves[moves.length - 1];
  return Boolean(last && isCrashEntry(last) && samePlace(last, entry));
}
