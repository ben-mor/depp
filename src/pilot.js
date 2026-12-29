// Dramatisch Energischer Planungs Pilot: orders and one round of the run
// (manifest: autopilot). Talks to the server through the client; the
// decisions are in autopilot.js, the button in ui/pilotButton.js.

import { ApiError, saveFailed } from './api/client.js';
import { loadGame } from './data.js';
import { findPlayer } from './game.js';
import * as storage from './storage.js';
import { logLine, lineText } from './pilotLog.js';
import {
  parseOrder, setOrder, removeOrder, lastTime, decide, arrived, crashedAsPlanned, stopTexts, stopNote, message,
} from './autopilot.js';

// The menu on the map: an order of `count` moves, or 0 to take it back.
// Reads the note fresh, so an edit made meanwhile is kept.
export async function giveOrder(client, gameId, count) {
  const fresh = await client.getGame(gameId, false);
  const note = fresh.notes || '';
  if (count > 0) {
    await client.saveNote(gameId, setOrder(note, count));
    storage.setPilot(gameId, { since: lastTime(fresh) });
  } else {
    await client.saveNote(gameId, removeOrder(note));
    storage.clearPilot(gameId);
  }
}

// What the game view shows after the menu on the map.
export const orderTexts = {
  given: (count) => `Der D.E.P.P. darf ${count === 1 ? 'einen Zug' : `${count} Züge`} fahren. Starte ihn in der Spieleliste mit „Lass den D.E.P.P. ans Steuer“.`,
  taken: 'Der D.E.P.P. hat das Steuer abgegeben.',
  failed: (gameId, error) => saveFailed(`PUT /api/notes/${gameId}`, error),
};

// giveOrder, and the text to show for it.
export async function orderWithText(client, gameId, count) {
  try {
    await giveOrder(client, gameId, count);
    return count > 0 ? orderTexts.given(count) : orderTexts.taken;
  } catch (error) {
    return orderTexts.failed(gameId, error);
  }
}

async function stopOrder(client, gameId, replacement = '') {
  const fresh = await client.getGame(gameId, false);
  await client.saveNote(gameId, removeOrder(fresh.notes || '', replacement));
  storage.clearPilot(gameId);
}

// Stops the order for `why` (its note: the stop tag, or '' for a normal end)
// and returns the step with the log line.
async function stopFor(client, gameId, why, note = stopNote(why)) {
  await stopOrder(client, gameId, note);
  return { line: logLine.stop(why) };
}

// { gameId: text } from GET /api/notes, whatever shape it has; null if unknown.
export function notesById(list) {
  if (Array.isArray(list)) {
    return Object.fromEntries(list.map((n) => [n.id ?? n.gameId ?? n.gid, n.text ?? '']).filter(([id]) => id != null));
  }
  if (list && typeof list === 'object') return Object.fromEntries(Object.entries(list).map(([id, n]) => [id, typeof n === 'string' ? n : n.text || '']));
  return null;
}

export { runTexts } from './pilotLog.js';

// After an action: where in the saved plan the car is now, and my move count,
// so a plan that repeats driven moves stays clear (autopilot.planPositions).
function remember(gameId, pilot, before, after, myId, at) {
  const moves = (findPlayer(after, myId).moves || []).length;
  const { moved, ...old } = pilot || { since: lastTime(before) }; // moved: written up to 0.4.0, never read
  storage.setPilot(gameId, { ...old, ...at, moves });
}

const myTurn = (game, myId) => Boolean(game.next && game.next.id === myId);

// One game: one action, and another as long as the reload after it says I am
// next again (last in one turn, first in the next; Ben, 2026-12-26). Every
// action is checked from scratch (decide). `budget` counts the moves the order
// still allows as the pilot saw it, so a note read back stale cannot make it
// drive more than ordered. Returns the log lines [code, data] (pilotLog.js).
async function driveGame(client, me, gameId) {
  const texts = [];
  let budget = null;
  for (;;) {
    const step = await driveOnce(client, me, gameId, budget);
    if (step.line) texts.push(step.line);
    if (!step.again) return texts;
    budget = step.left;
  }
}

// One action in one game, fresh from the server.
// Returns { line, again, left }: `line` the log line [code, data]; `again` when the action went as planned, the
// order goes on and I am next again; `left` the moves the order still allows.
async function driveOnce(client, me, gameId, budget) {
  const game = await loadGame(client, gameId);
  const pilot = storage.getPilot(gameId);
  const d = decide(game, me.id, me.login, pilot);
  if (d.action === 'skip') return parseOrder(game.notes) ? { line: logLine.skip(d.reason) } : {};
  if (d.action === 'stop') return stopFor(client, gameId, d.reason, d.note);
  if (budget != null && budget <= 0) return {};
  if (budget === 1 && (d.action === 'start' || d.action === 'move') && !d.last && !d.lousy && !d.finished) {
    d.last = true;
    d.message = message(findPlayer(game, me.id).moves || [], true, me.login);
  }
  if (d.action === 'crash') {
    await client.crash(gameId);
    const after = await reload(client, gameId);
    if (!crashedAsPlanned(after, me.id, d.entry)) return stopFor(client, gameId, stopTexts.crashElsewhere);
    remember(gameId, pilot, game, after, me.id, d.at);
    return { line: logLine.crashed(d.entry), again: myTurn(after, me.id), left: budget };
  }
  // start or move
  const before = (findPlayer(game, me.id).moves || []).length;
  try {
    if (d.action === 'start') await client.chooseStart(gameId, d.entry, d.message);
    else await client.move(gameId, d.entry, d.message);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status === 0) throw error;
    return stopFor(client, gameId, stopTexts.refused(error.status));
  }
  const after = await reload(client, gameId);
  remember(gameId, pilot, game, after, me.id, d.at);
  if (!arrived(after, me.id, d.entry, before)) return stopFor(client, gameId, stopTexts.notArrived);
  if (d.finished) {
    await stopOrder(client, gameId, stopNote(stopTexts.finished));
    return { line: logLine.moved(d.action, d.entry, 0, stopTexts.finished) };
  }
  const order = parseOrder(after.notes);
  const count = Math.min(order && order.count ? order.count : 0, budget ?? Infinity);
  const left = count - 1;
  const shown = d.last ? 0 : left;
  if (left <= 0 || d.last) {
    const why = d.lousy ? stopTexts.lousy : left <= 0 ? stopTexts.done : stopTexts.planEnd;
    await stopOrder(client, gameId, stopNote(why));
    return { line: logLine.moved(d.action, d.entry, shown, why) };
  }
  await client.saveNote(gameId, setOrder(after.notes || '', left));
  return { line: logLine.moved(d.action, d.entry, shown), again: myTurn(after, me.id), left };
}

// The load after an action only looks at my moves, my rank, whose turn it is
// and the note, never the map: so without it (Ben, 2026-12-29).
const reload = (client, gameId) => client.getGame(gameId, false);

// Once a UTC month (Ben, 2026-12-29): pilot entries left behind go, e.g. when
// the order was deleted in the app's note, or the game finished or was
// deleted. One load per entry, without the map. On another error (network)
// the entry stays until the next month.
const CHECKED = 'pilot.checked';
export async function checkPilotEntries(client, myId, now = Date.now()) {
  const month = storage.utcDay(now).slice(0, 7);
  if (storage.readItem(CHECKED) === month) return;
  storage.writeItem(CHECKED, month);
  for (const gameId of storage.pilotGames()) {
    try {
      const game = await client.getGame(gameId, false);
      if (game.finished || !findPlayer(game, myId) || !parseOrder(game.notes)) storage.clearPilot(gameId);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) storage.clearPilot(gameId);
    }
  }
}

// One round. Returns { state: 'sulk' | 'idle' | 'worked', log: [{ gameId, name, code, data, text, error }] }.
export async function runRound(client, me) {
  await checkPilotEntries(client, me.id);
  let notes = null;
  try {
    notes = notesById(await client.listNotes());
  } catch {
    notes = null; // unknown: only the games where I am next are looked at
  }
  const ordered = notes ? Object.keys(notes).filter((id) => parseOrder(notes[id])).map(Number) : null;
  if (ordered && ordered.length === 0) return { state: 'sulk', log: [] };
  const games = await client.listGames(500);
  const due = games.filter((g) => g.next && g.next.id === me.id && !g.finished && (!ordered || ordered.includes(g.id)));
  const log = [];
  for (const game of due) {
    let texts;
    try {
      texts = await driveGame(client, me, game.id);
    } catch (error) {
      texts = [logLine.failed(error)];
    }
    for (const [code, data] of texts) log.push({ gameId: game.id, name: game.name, code, data, ...lineText(code, data) });
  }
  if (log.length === 0) return { state: 'idle', log };
  return { state: 'worked', log };
}
