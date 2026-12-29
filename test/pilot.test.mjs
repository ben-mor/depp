import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { giveOrder, runRound, runTexts, checkPilotEntries } from '../src/pilot.js';
import * as storage from '../src/storage.js';
import { bordfunk, stopTexts } from '../src/autopilot.js';
import { ApiError } from '../src/api/client.js';
import { simMove, simShowmap, possiblesOf } from '../scripts/lib/simGame.mjs';

const ME = { id: 3348, login: 'Ben Mor' };
const ID = 152454;
const e = (x, y, xv, yv) => ({ x, y, xv, yv });

// A client on one simulated game (152454 after its crash, Ben alone).
// `next`: who the game says is next after a move; by default someone else, so
// the pilot makes one move per round as in a game with others.
function fakeClient(plan, notes = '', { next = { id: 1, name: 'Didi' } } = {}) {
  const game = JSON.parse(readFileSync(new URL('./fixtures/live/152454-16-stand.json', import.meta.url), 'utf8'));
  game['planned-moves'] = plan;
  game.notes = notes;
  game.next = next;
  const calls = [];
  const copy = () => JSON.parse(JSON.stringify(game));
  return {
    game,
    calls,
    listNotes: async () => [{ id: ID, text: game.notes }],
    listGames: async () => [{ id: ID, name: game.name, next: { id: ME.id }, finished: false }],
    getGame: async (id, withMap) => { calls.push(['load', withMap]); return copy(); },
    saveNote: async (id, text) => { calls.push(['note', text]); game.notes = text; },
    move: async (id, m, msg) => {
      calls.push(['move', `${m.x},${m.y}`, msg]);
      const status = simMove(game, ME.id, { xpos: m.x, ypos: m.y, xvec: m.xv, yvec: m.yv, movemessage: msg });
      game.next = next;
      if (status !== 200) throw new ApiError(status, 'refused');
    },
    chooseStart: async () => { throw new Error('not here'); },
    crash: async () => { calls.push(['crash']); simShowmap(game, ME.id); game.next = next; },
  };
}

// To the right until the wall, the crash puts the car back on 13,1 (the
// plan's first field again), then 14,2.
const PLAN = [
  e(13, 1, 0, 0), e(14, 1, 1, 0), e(16, 1, 2, 0), e(19, 1, 3, 0), e(23, 1, 4, 0), e(28, 1, 5, 0),
  e(34, 1, 6, 0), e(41, 1, 7, 0), e(49, 1, 8, 0), e(13, 1, 0, 0), e(14, 2, 1, 1),
];

test('no order anywhere: the D.E.P.P. sulks', async () => {
  const client = fakeClient(PLAN, 'nur eine Notiz');
  assert.deepEqual(await runRound(client, ME), { state: 'sulk', log: [] });
});

test('an order drives the plan: moves, the planned crash, the plan end', async () => {
  const client = fakeClient(PLAN);
  await giveOrder(client, ID, 12);
  assert.equal(client.game.notes, '#depp-fuer-12-zuege');
  const texts = [];
  for (let i = 0; i < 10; i++) texts.push((await runRound(client, ME)).log.map((l) => l.text).join(' '));
  const steps = PLAN.slice(1, 9);
  assert.deepEqual(texts, [
    ...steps.map((s, i) => runTexts.moved(s, 11 - i)),
    runTexts.crashed(e(13, 1)),
    `${runTexts.moved(e(14, 2), 0)} ${runTexts.stopped(stopTexts.planEnd)}`,
  ]);
  const moves = client.calls.filter((c) => c[0] === 'move');
  assert.equal(moves[0][2], bordfunk.first(ME.login));
  assert.equal(moves[1][2], null);
  assert.equal(moves[8][2], bordfunk.last(ME.login));
  assert.equal(client.game.notes, '');
  assert.equal((await runRound(client, ME)).state, 'sulk');
});

test('the countdown ends the order', async () => {
  const client = fakeClient(PLAN, 'Plan A\n#depp-fuer-2-zuege');
  const first = await runRound(client, ME);
  assert.equal(first.log[0].text, runTexts.moved(e(14, 1), 1));
  assert.equal(client.game.notes, 'Plan A\n#depp-fuer-1-zuege');
  const second = await runRound(client, ME);
  assert.equal(second.log[0].text, `${runTexts.moved(e(16, 1), 0)} ${runTexts.stopped(stopTexts.done)}`);
  assert.equal(client.game.notes, 'Plan A');
});

test('a move the server refuses, no car there: the lousy-plan text goes into the note', async () => {
  const client = fakeClient(PLAN, '#depp-fuer-3-zuege');
  const original = client.getGame;
  client.getGame = async () => {
    const game = await original();
    game.players[0].possibles = game.players[0].possibles.filter((p) => !(p.x === 14 && p.y === 1));
    return game;
  };
  const round = await runRound(client, ME);
  assert.equal(round.log[0].text, runTexts.stopped(stopTexts.lousy));
  assert.equal(client.game.notes, `#depp-gestoppt-lausig: ${stopTexts.lousy}`);
  assert.equal(round.log[0].error, true);
  assert.equal(client.calls.filter((c) => c[0] === 'move').length, 0);
});

test('taking the order back keeps the rest of the note', async () => {
  const client = fakeClient(PLAN, 'Plan A\n#depp-fuer-4-zuege');
  await giveOrder(client, ID, 0);
  assert.equal(client.game.notes, 'Plan A');
});

test('a plan that repeats driven moves: without the pilot memory, stop', async () => {
  // 152454-16: 13,1 → 12,2 → … → 3,11, crash back to 13,1. The same loop again
  // as a plan: the car can be at its start or at its restart.
  const loop = [e(13, 1, 0, 0), e(12, 2, -1, 1), e(10, 4, -2, 2), e(7, 7, -3, 3), e(3, 11, -4, 4), e(13, 1, 0, 0), e(14, 2, 1, 1)];
  const client = fakeClient(loop, '#depp-fuer-3-zuege');
  const round = await runRound(client, ME);
  assert.equal(round.log[0].text, runTexts.stopped(stopTexts.ambiguous));
  // The reason stays in the note, so the game left standing shows why.
  assert.equal(client.game.notes, `#depp-gestoppt-verloren: ${stopTexts.ambiguous}`);
});

test('the car is not where the plan goes on: the reason replaces the order in the note', async () => {
  const client = fakeClient([e(14, 1, 1, 0), e(16, 1, 2, 0)], 'Plan A\n#depp-fuer-3-zuege');
  const round = await runRound(client, ME);
  assert.equal(round.log[0].text, runTexts.stopped(stopTexts.position));
  assert.equal(client.game.notes, `Plan A\n#depp-gestoppt-auto: ${stopTexts.position}`);
});

test('my turn again after the move: the next move in the same round', async () => {
  // Alone in the game, I am always next: the order is driven in one round.
  const client = fakeClient(PLAN, 'Plan A\n#depp-fuer-3-zuege', { next: { id: ME.id, name: ME.login } });
  const round = await runRound(client, ME);
  assert.deepEqual(round.log.map((l) => l.text), [
    runTexts.moved(e(14, 1), 2),
    runTexts.moved(e(16, 1), 1),
    `${runTexts.moved(e(19, 1), 0)} ${runTexts.stopped(stopTexts.done)}`,
  ]);
  const moves = client.calls.filter((c) => c[0] === 'move');
  assert.deepEqual(moves.map((m) => m[2]), [bordfunk.first(ME.login), null, bordfunk.last(ME.login)]);
  assert.equal(client.game.notes, 'Plan A');
  // A normal end: no ✖ in the log.
  assert.deepEqual(round.log.map((l) => l.error), [false, false, false]);
});

test('my turn again, but the note reads back stale: never more moves than ordered', async () => {
  const client = fakeClient(PLAN, '#depp-fuer-2-zuege', { next: { id: ME.id, name: ME.login } });
  const save = client.saveNote;
  client.saveNote = async (id, text) => { if (!text.includes('#depp-fuer-1-zuege')) await save(id, text); };
  const round = await runRound(client, ME);
  const moves = client.calls.filter((c) => c[0] === 'move');
  assert.equal(moves.length, 2);
  assert.equal(moves[1][2], bordfunk.last(ME.login));
  assert.equal(round.log[1].text, `${runTexts.moved(e(16, 1), 0)} ${runTexts.stopped(stopTexts.done)}`);
});

test('a wrong plan: drive to the last possible move, the lousy-plan text as its Bordfunk', async () => {
  // 14,1 → 16,1, then a jump the car can't make.
  const wrongPlan = [e(13, 1, 0, 0), e(14, 1, 1, 0), e(16, 1, 2, 0), e(25, 1, 9, 0)];
  const client = fakeClient(wrongPlan, 'Plan A\n#depp-fuer-9-zuege', { next: { id: ME.id, name: ME.login } });
  const round = await runRound(client, ME);
  const moves = client.calls.filter((c) => c[0] === 'move');
  assert.deepEqual(moves.map((m) => [m[1], m[2]]), [['14,1', bordfunk.first(ME.login)], ['16,1', stopTexts.lousy]]);
  assert.equal(round.log[1].text, `${runTexts.moved(e(16, 1), 0)} ${runTexts.stopped(stopTexts.lousy)}`);
  assert.equal(client.game.notes, `Plan A\n#depp-gestoppt-lausig: ${stopTexts.lousy}`);
  assert.deepEqual(round.log.map((l) => l.error), [false, true]);
});

// 151045-c: Ben's last move 49,18 → 48,17 went into the finish; the server
// added the parked entry 0,1 (0, 0) and the pilot stopped as "not arrived".
// Rewound to before that move: the pilot finishes quietly.
test('the move into the finish: no Bordfunk, no stop tag, ends the order', async () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
  const game = read('snapshots/151045-c.json');
  const me = game.players.find((p) => p.id === ME.id);
  me.moves = me.moves.slice(0, -2);
  me.rank = 0;
  me.possibles = possiblesOf(game, me);
  game['planned-moves'] = read('plans/151045-c.json');
  game.notes = 'Plan fertig D\n#depp-fuer-5-zuege';
  game.next = { id: ME.id, name: ME.login };
  const calls = [];
  const copy = () => JSON.parse(JSON.stringify(game));
  const client = {
    listNotes: async () => [{ id: game.id, text: game.notes }],
    listGames: async () => [{ id: game.id, name: game.name, next: { id: ME.id }, finished: false }],
    getGame: async () => copy(),
    saveNote: async (id, text) => { calls.push(['note', text]); game.notes = text; },
    move: async (id, m, msg) => {
      calls.push(['move', `${m.x},${m.y}`, msg]);
      const status = simMove(game, ME.id, { xpos: m.x, ypos: m.y, xvec: m.xv, yvec: m.yv, movemessage: msg });
      game.next = { id: 1411, name: 'ultimate' };
      if (status !== 200) throw new ApiError(status, 'refused');
    },
  };
  const round = await runRound(client, ME);
  assert.deepEqual(calls[0], ['move', '48,17', null]);
  assert.deepEqual(me.moves.slice(-2).map((m) => [m.x, m.y, m.msg]), [[48, 17, undefined], [0, 1, undefined]]);
  assert.equal(game.notes, 'Plan fertig D');
  assert.deepEqual(round.log.map((l) => [l.text, l.error]), [['Zug nach 48,17. Beendet: Der D.E.P.P. ist dann mal ins Ziel gefahren.', false]]);
});

test('the load after a move leaves out the map; the entry keeps no `moved`', async () => {
  const client = fakeClient(PLAN, '#depp-fuer-2-zuege');
  storage.setPilot(ID, { since: '', moved: true });
  await runRound(client, ME);
  // giveOrder was not used: the round loads with the map, moves, and loads again without it.
  const loads = client.calls.filter((c) => c[0] === 'load').map((c) => c[1]);
  assert.deepEqual(loads.slice(-2), [true, false]);
  const entry = storage.getPilot(ID);
  assert.equal('moved' in entry, false);
  assert.equal(entry.moves > 0, true);
  storage.clearPilot(ID);
});

test('once a month the pilot entries left behind go', async () => {
  const games = {
    1: { finished: false, notes: '#depp-fuer-3-zuege', players: [{ id: ME.id }] }, // still ordered: stays
    2: { finished: false, notes: 'nur eine Notiz', players: [{ id: ME.id }] }, // order deleted in the app
    3: { finished: true, notes: '#depp-fuer-3-zuege', players: [{ id: ME.id }] }, // game over
    4: { finished: false, notes: '#depp-fuer-3-zuege', players: [{ id: 99 }] }, // I am not in it
  };
  const loaded = [];
  const client = {
    getGame: async (id, withMap) => {
      loaded.push([id, withMap]);
      if (id === 5) throw new ApiError(404, 'gone');
      if (id === 6) throw new ApiError(0, 'offline');
      return games[id];
    },
  };
  for (const id of [1, 2, 3, 4, 5, 6]) storage.setPilot(id, { since: '' });
  const now = Date.UTC(2027, 0, 1, 8);
  await checkPilotEntries(client, ME.id, now);
  assert.deepEqual(storage.pilotGames().sort(), [1, 6]);
  assert.ok(loaded.every(([, withMap]) => withMap === false));
  // Not again in the same month.
  storage.setPilot(2, { since: '' });
  await checkPilotEntries(client, ME.id, now + 20 * 24 * 60 * 60 * 1000);
  assert.deepEqual(storage.pilotGames().sort(), [1, 2, 6]);
  // The next month: 6 answers again and has no order, 2 still has none.
  games[6] = { finished: false, notes: '', players: [{ id: ME.id }] };
  await checkPilotEntries({ getGame: async (id) => (id === 6 ? games[6] : games[id]) }, ME.id, Date.UTC(2027, 1, 1, 8));
  assert.deepEqual(storage.pilotGames(), [1]);
  for (const id of [1]) storage.clearPilot(id);
});
