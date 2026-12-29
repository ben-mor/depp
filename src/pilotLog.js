// The autopilot's log (manifest: autopilot, "The log"; storage: depp.pilot.log.*).
// One localStorage key per day, `depp.pilot.log.YYYY-MM-DD` (UTC date):
//   { n: { gameId: name }, e: [[secondsSinceMidnight, gameId, code, data], …] }
// oldest entry first. A line is stored as a number from the catalogue below
// and its data; the German text is made again when the log is shown. Code -1:
// a text stored as it is (anything the catalogue does not know).
// The codes never change their meaning; a new kind of line gets a new number
// (Ben, 2026-12-28: if a text changes, the log of the last 7 days may read
// oddly until it is pruned, the data stays right).

import * as storage from './storage.js';
import { stopTexts, skipTexts } from './autopilot.js';

export const runTexts = {
  sulk: 'Du hast den D.E.P.P. nirgendwo ans Steuer gelassen und jetzt geht er schmollen.',
  idle: 'Der D.E.P.P. hat grad nix zu tun und steht pfeifend in der Ecke.',
  otherTab: 'Der D.E.P.P. fährt schon in einem anderen Tab.',
  moved: (entry, left) => `Zug nach ${entry.x},${entry.y}${left > 0 ? ` (noch ${left})` : ''}.`,
  started: (entry, left) => `Startfeld ${entry.x},${entry.y}${left > 0 ? ` (noch ${left})` : ''}.`,
  crashed: (entry) => `Crash wie geplant, weiter bei ${entry.x},${entry.y}.`,
  stopped: (reason) => `Beendet: ${reason}`,
  failed: (error) => `Fehler: ${error.message}`,
  space: (depp, all, dropped = 0) =>
    `Speicher: D.E.P.P. ${kilo(depp)}, die ganze Seite ${kilo(all)} von etwa ${kilo(QUOTA)}.` +
    (dropped ? ` ${dropped} ${dropped === 1 ? 'alter Tag' : 'alte Tage'} gelöscht.` : ''),
};

const kilo = (chars) => `${Math.ceil(chars / 1000)} K`;

// localStorage allows about 5 million characters per site, shared with the
// page itself on karopapier.de (Ben, 2026-12-28): from 50 % on the daily check
// is an error, from 75 % on the oldest days of the log go until it is below.
export const QUOTA = 5000000;
export const WARN_AT = 0.5;
export const DROP_AT = 0.75;

export const LOG_DAYS = 7;
const DAY_KEY = 'pilot.log.';
const OLD_KEY = 'pilot.log';

// --- the catalogue ---

export const RAW = -1;
export const CODES = { move: 1, start: 2, crash: 3, failed: 4, space: 5, spaceFull: 6 };

// Stops: code → [reason (function of the data), error?]. Also the stop after a
// move (4th part of a move's data).
const STOPS = {
  10: [(data) => stopTexts.bordfunk(data), true],
  11: [() => stopTexts.ambiguous, true],
  12: [() => stopTexts.repair, true],
  13: [() => stopTexts.position, true],
  14: [() => stopTexts.planEnd, false],
  15: [() => stopTexts.crashNotPlanned, true],
  16: [() => stopTexts.blocked, true],
  17: [() => stopTexts.lousy, true],
  18: [() => stopTexts.done, false],
  19: [() => stopTexts.notArrived, true],
  20: [() => stopTexts.crashElsewhere, true],
  21: [(data) => stopTexts.refused(data), true],
  22: [() => stopTexts.forbidden, true],
  23: [() => stopTexts.finished, false],
};

// Orders the run skips: code → text of the data.
const SKIPS = {
  30: () => skipTexts.manyOrders,
  31: (data) => skipTexts.zeroMoves(data),
  32: () => skipTexts.notPlaying,
};

// A stop reason → [code, data], or null if the catalogue does not know it.
function stopCode(reason) {
  const bordfunk = /^Bordfunk von (.*): der D\.E\.P\.P\. gibt das Steuer zurück\.$/.exec(reason);
  if (bordfunk) return [10, bordfunk[1]];
  const refused = /^Der Server hat den Zug abgelehnt \(Status (\d+)\)\.$/.exec(reason);
  if (refused) return [21, refused[1]];
  for (const [code, [text]] of Object.entries(STOPS)) {
    if (code !== '10' && code !== '21' && text('') === reason) return [Number(code), ''];
  }
  return null;
}

// What the pilot logs, as [code, data].
export const logLine = {
  stop: (reason) => stopCode(reason) || [RAW, runTexts.stopped(reason)],
  skip(reason) {
    if (reason === SKIPS[30]()) return [30, ''];
    if (reason === SKIPS[32]()) return [32, ''];
    const zero = /^(#depp-fuer-\d+-zuege): mindestens 1 Zug\.$/.exec(reason);
    if (zero) return [31, zero[1]];
    return [RAW, reason];
  },
  // A start or move, with the stop it ended the order with, if any.
  moved(action, entry, left, stopReason = null) {
    const code = action === 'start' ? CODES.start : CODES.move;
    const stop = stopReason ? stopCode(stopReason) : null;
    return [code, [entry.x, entry.y, left, ...(stop ? [stop[0]] : [])].join(',')];
  },
  crashed: (entry) => [CODES.crash, `${entry.x},${entry.y}`],
  failed: (error) => [CODES.failed, error.message],
};

// [code, data] → { text, error }.
export function lineText(code, data = '') {
  if (code === CODES.move || code === CODES.start) {
    const [x, y, left, stop] = data.split(',').map(Number);
    const moved = (code === CODES.start ? runTexts.started : runTexts.moved)({ x, y }, left);
    if (!stop || !STOPS[stop]) return { text: moved, error: false };
    const [reason, error] = STOPS[stop];
    return { text: `${moved} ${runTexts.stopped(reason(''))}`, error };
  }
  if (code === CODES.crash) {
    const [x, y] = data.split(',');
    return { text: runTexts.crashed({ x, y }), error: false };
  }
  if (code === CODES.failed) return { text: runTexts.failed({ message: data }), error: true };
  if (code === CODES.space || code === CODES.spaceFull) {
    const [depp, all, dropped] = data.split(',').map(Number);
    return { text: runTexts.space(depp, all, dropped || 0), error: code === CODES.spaceFull };
  }
  if (STOPS[code]) return { text: runTexts.stopped(STOPS[code][0](data)), error: STOPS[code][1] };
  if (SKIPS[code]) return { text: SKIPS[code](data), error: true };
  return { text: String(data), error: false };
}

// --- the day keys ---

// Days are UTC days (Ben, 2026-12-29): a change of time zone neither splits
// nor repeats a day, and the daily check runs once per UTC day. The times
// are shown in local time.
export const dayOf = (ms) => storage.utcDay(ms);
function midnight(day) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
// The first day kept: 7 days before today, so the oldest entry is at most
// 7 days 23:59 old (Ben, 2026-12-28).
function firstDay(now) {
  return dayOf(midnight(dayOf(now)) - LOG_DAYS * 24 * 60 * 60 * 1000);
}

// [secondsSinceMidnight, gameId, code, data] of one entry on its day.
const stored = (day, t, gameId, code, data) => [Math.round((t - midnight(day)) / 1000), gameId, code, data];

const days = () => storage.itemNames(DAY_KEY).map((name) => name.slice(DAY_KEY.length)).sort();
const readDay = (day) => storage.readItem(DAY_KEY + day) || { n: {}, e: [] };

// Writes a day; if the browser's space runs out, the oldest other days go
// first, then the older half of this day, until it fits.
function writeDay(day, value) {
  let log = value;
  for (;;) {
    try {
      storage.writeItem(DAY_KEY + day, log);
      return;
    } catch {
      const older = days().filter((d) => d < day);
      if (older.length) storage.removeItem(DAY_KEY + older[0]);
      else if (log.e.length > 1) log = { ...log, e: log.e.slice(Math.floor(log.e.length / 2)) };
      else return;
    }
  }
}

// The log of 0.3.3 and before (one key, newest first, texts): into the day
// keys as texts (code -1).
function migrate() {
  const old = storage.readItem(OLD_KEY);
  if (!Array.isArray(old)) return;
  storage.removeItem(OLD_KEY);
  const byDay = new Map();
  for (const entry of [...old].reverse()) {
    if (!entry || typeof entry.t !== 'number') continue;
    const day = dayOf(entry.t);
    if (!byDay.has(day)) byDay.set(day, readDay(day));
    const value = byDay.get(day);
    value.n[entry.gameId] = entry.name;
    value.e.push(stored(day, entry.t, entry.gameId, RAW, entry.text));
  }
  for (const [day, value] of byDay) writeDay(day, value);
}

// Once a day (the first write of a day): days before the 7 go, and so do
// game settings not seen for 30 days (storage.tidy). From 75 % of the space
// on all game settings go at once, then the oldest days before today, one by
// one, until it is below. Then a line says how much space the D.E.P.P. and
// the whole page use.
function daily(now) {
  const first = firstDay(now);
  const today = dayOf(now);
  for (const day of days()) if (day < first) storage.removeItem(DAY_KEY + day);
  storage.tidy(now);
  let used = storage.usage();
  if (used.all >= QUOTA * DROP_AT) {
    storage.clearGameSettings();
    used = storage.usage();
  }
  let dropped = 0;
  for (const day of days()) {
    if (used.all < QUOTA * DROP_AT || day >= today) break;
    storage.removeItem(DAY_KEY + day);
    dropped++;
    used = storage.usage();
  }
  const code = used.all >= QUOTA * WARN_AT ? CODES.spaceFull : CODES.space;
  return { t: now, gameId: 0, name: 'D.E.P.P.', code, data: `${used.depp},${used.all}${dropped ? `,${dropped}` : ''}` };
}

// entries: [{ t, gameId, name, code, data }], oldest first (one round).
export function addPilotLog(entries, now = Date.now()) {
  migrate();
  const today = dayOf(now);
  const all = days().includes(today) ? [...entries] : [daily(now), ...entries];
  const byDay = new Map();
  for (const entry of all) {
    const day = dayOf(entry.t);
    if (!byDay.has(day)) byDay.set(day, readDay(day));
    const value = byDay.get(day);
    if (entry.gameId) value.n[entry.gameId] = entry.name;
    value.e.push(stored(day, entry.t, entry.gameId, entry.code, entry.data ?? ''));
  }
  for (const [day, value] of byDay) writeDay(day, value);
}

// The whole kept log, newest first: [{ t, gameId, name, text, error }].
export function getPilotLog() {
  migrate();
  const log = [];
  for (const day of days().reverse()) {
    const { n = {}, e = [] } = readDay(day);
    const start = midnight(day);
    for (let i = e.length - 1; i >= 0; i--) {
      const [sec, gameId, code, data] = e[i];
      const name = gameId ? n[gameId] || String(gameId) : 'D.E.P.P.';
      log.push({ t: start + sec * 1000, gameId, name, ...lineText(code, data) });
    }
  }
  return log;
}
