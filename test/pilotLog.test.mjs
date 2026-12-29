import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logLine, lineText, runTexts, addPilotLog, getPilotLog, dayOf, RAW, CODES, QUOTA } from '../src/pilotLog.js';
import { stopTexts } from '../src/autopilot.js';
import * as storage from '../src/storage.js';

const at = (y, m, d, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min);
const reset = () => storage.clearAll();

test('log codes: every stop, skip and move reads back as the same text', () => {
  const stops = [
    [stopTexts.bordfunk('Didi, der Erste'), true], [stopTexts.ambiguous, true], [stopTexts.repair, true],
    [stopTexts.position, true], [stopTexts.planEnd, false], [stopTexts.crashNotPlanned, true],
    [stopTexts.blocked, true], [stopTexts.lousy, true], [stopTexts.done, false],
    [stopTexts.notArrived, true], [stopTexts.crashElsewhere, true], [stopTexts.refused(503), true],
  ];
  for (const [reason, error] of stops) {
    const [code, data] = logLine.stop(reason);
    assert.notEqual(code, RAW, reason);
    assert.deepEqual(lineText(code, data), { text: runTexts.stopped(reason), error }, reason);
  }
  for (const reason of ['Mehr als ein #depp-fuer-…-Tag in der Notiz.', '#depp-fuer-0-zuege: mindestens 1 Zug.', 'Du spielst hier nicht mit.']) {
    const [code, data] = logLine.skip(reason);
    assert.notEqual(code, RAW);
    assert.deepEqual(lineText(code, data), { text: reason, error: true });
  }
  const entry = { x: 216, y: 19 };
  assert.deepEqual(lineText(...logLine.moved('move', entry, 2)), { text: runTexts.moved(entry, 2), error: false });
  assert.deepEqual(lineText(...logLine.moved('start', entry, 0)), { text: runTexts.started(entry, 0), error: false });
  assert.deepEqual(lineText(...logLine.moved('move', entry, 0, stopTexts.lousy)), {
    text: `${runTexts.moved(entry, 0)} ${runTexts.stopped(stopTexts.lousy)}`, error: true,
  });
  assert.deepEqual(lineText(...logLine.crashed({ x: 13, y: 1 })), { text: runTexts.crashed({ x: 13, y: 1 }), error: false });
  assert.deepEqual(lineText(...logLine.failed(new Error('weg'))), { text: 'Fehler: weg', error: true });
  // Unknown: stored as text, code -1.
  assert.deepEqual(logLine.stop('Etwas ganz Neues.'), [RAW, 'Beendet: Etwas ganz Neues.']);
  assert.deepEqual(lineText(RAW, 'Beendet: Etwas ganz Neues.'), { text: 'Beendet: Etwas ganz Neues.', error: false });
});

test('log: one key per day, short entries, names once per day, read back newest first', () => {
  reset();
  const now = at(2026, 12, 28, 14, 3);
  const name = 'CraZZZy Crash Challenge 7 - Challenge 4.4.3 - Geradeaus Variante 1 | 5er Challenge | ZZZ=0';
  addPilotLog([
    { t: now, gameId: 151452, name, code: CODES.crash, data: '217,20' },
    { t: now + 1000, gameId: 151452, name, code: CODES.move, data: '216,19,2' },
  ], now);
  const day = storage.readItem('pilot.log.2026-12-28');
  assert.deepEqual(day.n, { 151452: name });
  // The day's first write starts with the space check.
  assert.deepEqual(day.e.map((e) => e.slice(1, 3)), [[0, CODES.space], [151452, CODES.crash], [151452, CODES.move]]);
  assert.deepEqual(day.e[2], [14 * 3600 + 3 * 60 + 1, 151452, CODES.move, '216,19,2']);
  const log = getPilotLog();
  assert.deepEqual(log.map((e) => e.text).slice(0, 2), ['Zug nach 216,19 (noch 2).', 'Crash wie geplant, weiter bei 217,20.']);
  assert.equal(log[0].t, now + 1000);
  assert.equal(log[0].name, name);
  assert.match(log[2].text, /^Speicher: D\.E\.P\.P\. \d+ K, die ganze Seite \d+ K von etwa 5000 K\.$/);
});

test('log: the first write of a day drops the days before the last 7', () => {
  reset();
  for (const d of [20, 21, 27]) addPilotLog([{ t: at(2026, 12, d, 23, 59), gameId: 1, name: 'A', code: CODES.move, data: '1,1,1' }], at(2026, 12, d, 23, 59));
  addPilotLog([{ t: at(2026, 12, 28, 0, 1), gameId: 1, name: 'A', code: CODES.move, data: '1,1,1' }], at(2026, 12, 28, 0, 1));
  // Kept: 21 (7 days before the 28th, its 23:59 entry is 7 days 0:02 old), 27, 28.
  assert.deepEqual(storage.itemNames('pilot.log.').sort(), ['pilot.log.2026-12-21', 'pilot.log.2026-12-27', 'pilot.log.2026-12-28']);
  assert.equal(dayOf(at(2026, 12, 28, 23, 59)), '2026-12-28');
});

test('log: the space check is an error from 50 % of the space on', () => {
  reset();
  storage.writeItem('ballast', 'x'.repeat(QUOTA * 0.49));
  addPilotLog([], at(2026, 12, 27, 9));
  assert.equal(getPilotLog()[0].error, false);
  storage.writeItem('ballast', 'x'.repeat(QUOTA * 0.5));
  addPilotLog([], at(2026, 12, 28, 9));
  const [check] = getPilotLog();
  assert.equal(check.error, true);
  assert.match(check.text, /^Speicher: D\.E\.P\.P\. \d+ K, die ganze Seite 25\d\d K von etwa 5000 K\.$/);
  reset();
});

test('log: from 75 % on the oldest days go until it is below, today stays', () => {
  reset();
  const line = (d) => ({ t: at(2026, 12, d, 10), gameId: 1, name: 'A', code: CODES.failed, data: 'x'.repeat(QUOTA * 0.05) });
  for (const d of [23, 24, 25, 26, 27]) addPilotLog([line(d)], at(2026, 12, d, 10));
  // The page's own data: with the 5 days of ~5 % each, about 81 %.
  storage.writeItem('ballast', 'x'.repeat(QUOTA * 0.56));
  addPilotLog([line(28)], at(2026, 12, 28, 10));
  // 23 and 24 went (81 % → 76 % → 71 %), today's line came after the check.
  assert.deepEqual(storage.itemNames('pilot.log.').sort(), ['pilot.log.2026-12-25', 'pilot.log.2026-12-26', 'pilot.log.2026-12-27', 'pilot.log.2026-12-28']);
  const check = getPilotLog().find((e) => e.text.startsWith('Speicher'));
  assert.equal(check.error, true);
  assert.match(check.text, / 2 alte Tage gelöscht\.$/);
  reset();
});

test('log: the one-key log of 0.3.3 moves into the day keys as texts', () => {
  reset();
  storage.writeItem('pilot.log', [
    { t: at(2026, 12, 27, 20, 21), gameId: 152454, name: 'Training', text: 'Zug nach 14,1. Beendet: Alle erlaubten Züge gefahren.' },
    { t: at(2026, 12, 26, 9, 0), gameId: 152454, name: 'Training', text: 'Zug nach 13,1.' },
  ]);
  const log = getPilotLog();
  assert.deepEqual(log.map((e) => [e.t, e.name, e.text]), [
    [at(2026, 12, 27, 20, 21), 'Training', 'Zug nach 14,1. Beendet: Alle erlaubten Züge gefahren.'],
    [at(2026, 12, 26, 9, 0), 'Training', 'Zug nach 13,1.'],
  ]);
  assert.equal(storage.readItem('pilot.log'), null);
  reset();
});

test('log: days are UTC days, whatever the time zone (one space line per UTC day)', () => {
  reset();
  const late = at(2026, 12, 28, 23, 30);
  const early = at(2026, 12, 29, 0, 30);
  addPilotLog([{ t: late, gameId: 1, name: 'A', code: CODES.move, data: '1,1,1' }], late);
  addPilotLog([{ t: early, gameId: 1, name: 'A', code: CODES.move, data: '2,1,0' }], early);
  addPilotLog([{ t: early + 60000, gameId: 1, name: 'A', code: CODES.move, data: '3,1,0' }], early + 60000);
  assert.deepEqual(storage.itemNames('pilot.log.').sort(), ['pilot.log.2026-12-28', 'pilot.log.2026-12-29']);
  const log = getPilotLog();
  assert.equal(log.filter((entry) => entry.gameId === 0).length, 2);
  assert.deepEqual(log.filter((entry) => entry.gameId === 1).map((entry) => entry.t), [early + 60000, early, late]);
});

test('log: from 75 % on all game settings go at once, before any day of the log', () => {
  reset();
  const now = at(2026, 12, 28, 10);
  addPilotLog([{ t: at(2026, 12, 27, 10), gameId: 1, name: 'A', code: CODES.move, data: '1,1,1' }], at(2026, 12, 27, 10));
  // Game settings of about 8 % of the space, the rest of the page about 70 %.
  for (let id = 1; id <= 4; id++) storage.saveGameSettings(id, { full: {}, ballast: 'x'.repeat(QUOTA * 0.02) }, now);
  storage.writeItem('ballast', 'x'.repeat(QUOTA * 0.7));
  addPilotLog([], now);
  assert.deepEqual(storage.itemNames('game.'), []);
  assert.deepEqual(storage.itemNames('pilot.log.').sort(), ['pilot.log.2026-12-27', 'pilot.log.2026-12-28']);
});
