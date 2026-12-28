import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseOrder, setOrder, removeOrder, menuEntries, menuTexts, orderTarget,
  isDeppText, foreignBordfunk, decide, bordfunk, stopTexts, arrived, crashedAsPlanned, deppAtWheel,
  parseStop, stopKind, stopLabels,
} from '../src/autopilot.js';

// Test game 152454 (map 1, ZZZ 10, Ben alone), see test/fixtures/README.md.
const live = (name) => JSON.parse(readFileSync(new URL(`./fixtures/live/152454-${name}.json`, import.meta.url), 'utf8'));
const ME = 3348;
const LOGIN = 'Ben Mor';
const entry = (x, y, xv, yv) => ({ x, y, xv, yv });
const withPlan = (game, plan, notes = '#depp-fuer-5-zuege') => ({ ...game, 'planned-moves': plan, notes });

test('order tags are read, set and removed', () => {
  assert.equal(parseOrder(''), null);
  assert.equal(parseOrder('Notiz ohne Tag'), null);
  assert.deepEqual(parseOrder('a\n#depp-fuer-12-zuege\nb'), { count: 12, tag: '#depp-fuer-12-zuege' });
  assert.ok(parseOrder('#depp-fuer-0-zuege').error);
  assert.ok(parseOrder('#depp-fuer-2-zuege #depp-fuer-3-zuege').error);
  assert.equal(parseOrder('#depp-fuer-2-zuegex'), null);
  assert.equal(setOrder('', 4), '#depp-fuer-4-zuege');
  assert.equal(setOrder('Plan A', 4), 'Plan A\n#depp-fuer-4-zuege');
  assert.equal(setOrder('Plan A\n#depp-fuer-9-zuege\nmehr', 3), 'Plan A\n#depp-fuer-3-zuege\nmehr');
  assert.equal(removeOrder('Plan A\n#depp-fuer-9-zuege\nmehr'), 'Plan A\nmehr');
  assert.equal(removeOrder('Plan A #depp-fuer-9-zuege'), 'Plan A');
  assert.equal(removeOrder('Plan A\n#depp-fuer-9-zuege', stopTexts.blocked), `Plan A\n${stopTexts.blocked}`);
});

test('menu entries: once, several times, more than five, take back', () => {
  const plan = [
    { x: 1, y: 1, number: null },
    { x: 2, y: 2, number: 1 },
    { x: 3, y: 3, number: 2 },
    { x: 2, y: 2, number: null }, // a restart: no move
    { x: 2, y: 2, number: 3 },
  ];
  assert.deepEqual(menuEntries(plan, 3, 3, false), [{ label: menuTexts.here, count: 2 }]);
  assert.deepEqual(menuEntries(plan, 2, 2, false).map((e) => e.count), [1, 3]);
  assert.equal(menuEntries(plan, 2, 2, false)[1].label, 'Lass den D.E.P.P. bis Zug 3 ans Steuer!');
  assert.deepEqual(menuEntries(plan, 1, 1, false), []);
  assert.deepEqual(menuEntries(plan, 1, 1, true), [{ label: menuTexts.takeBack, count: 0 }]);
  const many = Array.from({ length: 7 }, (_, i) => ({ x: 5, y: 5, number: i + 1 }));
  const entries = menuEntries(many, 5, 5, true);
  assert.deepEqual(entries.map((e) => e.count), [1, 2, 3, 4, 5, undefined, 0]);
  assert.equal(entries[5].disabled, true);
  assert.equal(orderTarget(plan, 3), plan[4]);
});

test('Bordfunk: D.E.P.P. and server texts do not count, other players do', () => {
  assert.ok(isDeppText('Ben Mor hat den D.E.P.P. ans Steuer gelassen.'));
  assert.ok(isDeppText('Der D.E.P.P. hat Didi das Steuer zurückgegeben.'));
  assert.ok(isDeppText(bordfunk.only()));
  assert.ok(isDeppText('-:KIch werde 4 Züge zurückgesetztK:-'));
  assert.ok(!isDeppText('Na, wer fährt denn hier?'));
  const game = live('16-stand');
  const other = (msg, t) => ({ id: 1, name: 'Didi', moves: [{ x: 1, y: 1, xv: 0, yv: 0, t, msg }] });
  const talk = { ...game, players: [...game.players, other('Hallo Ben', '2026-12-15 12:00:00')] };
  assert.deepEqual(foreignBordfunk(talk, ME, '2026-12-15 11:50:00'), { name: 'Didi', msg: 'Hallo Ben' });
  assert.equal(foreignBordfunk(talk, ME, '2026-12-15 12:30:00'), null);
  const old = { ...game, players: [...game.players, other('Hallo Ben', '2026-12-15 11:00:00')] };
  assert.equal(foreignBordfunk(old, ME, null), null); // before my last move
  const depp = { ...game, players: [...game.players, other('Didi hat den D.E.P.P. ans Steuer gelassen.', '2026-12-15 12:00:00')] };
  assert.equal(foreignBordfunk(depp, ME, '2026-12-15 11:50:00'), null);
});

test('no order or an unclear one: skip', () => {
  const game = live('16-stand');
  assert.equal(decide(withPlan(game, [], ''), ME, LOGIN).action, 'skip');
  assert.equal(decide(withPlan(game, [], '#depp-fuer-0-zuege'), ME, LOGIN).action, 'skip');
});

// The game as if my D.E.P.P. took the wheel at my first move.
function atWheel(game) {
  const copy = JSON.parse(JSON.stringify(game));
  copy.players[0].moves[1].msg = bordfunk.first(LOGIN); // was 'darf auch mal …'
  return copy;
}

test('after the crash: the next planned move, first move with Bordfunk', () => {
  const game = withPlan(live('16-stand'), [entry(13, 1, 0, 0), entry(12, 2, -1, 1), entry(10, 4, -2, 2)]);
  const d = decide(game, ME, LOGIN);
  assert.equal(d.action, 'move');
  assert.deepEqual(d.entry, { ...entry(12, 2, -1, 1), number: 1, putBack: false });
  assert.equal(d.message, bordfunk.first(LOGIN));
  assert.equal(d.last, false);
  const later = decide(atWheel(game), ME, LOGIN);
  assert.equal(later.message, null);
});

test('the last move and an order of one move', () => {
  const plan = [entry(13, 1, 0, 0), entry(12, 2, -1, 1), entry(10, 4, -2, 2)];
  const one = decide(withPlan(live('16-stand'), plan, '#depp-fuer-1-zuege'), ME, LOGIN);
  assert.equal(one.message, bordfunk.only());
  assert.equal(one.last, true);
  const end = decide(atWheel(withPlan(live('16-stand'), plan.slice(0, 2))), ME, LOGIN);
  assert.equal(end.message, bordfunk.last(LOGIN));
  assert.equal(end.last, true);
});

test('the car is not where the plan goes on: stop', () => {
  // Ben's case: the plan goes on from a field and vector where the car is not.
  const game = withPlan(live('16-stand'), [entry(14, 1, 1, 0), entry(16, 1, 2, 0)]);
  assert.deepEqual(decide(game, ME, LOGIN), { action: 'stop', reason: stopTexts.position, note: stopTexts.note(stopTexts.position) });
});

test('plan end: stop', () => {
  assert.equal(decide(withPlan(live('16-stand'), [entry(13, 1, 0, 0)]), ME, LOGIN).reason, stopTexts.planEnd);
});

test('a wrong plan is driven as far as the server lets it (Ben, 2026-12-26)', () => {
  const order = (game) => ({ ...game, notes: '#depp-fuer-5-zuege' });
  // The next move is wrong: the server does not offer it, so the lousy-plan text goes into the note.
  const wrong = decide(order(withPlan(live('16-stand'), [entry(13, 1, 0, 0), entry(11, 3, -2, 2)])), ME, LOGIN);
  assert.deepEqual([wrong.action, wrong.note], ['stop', `#depp-gestoppt-lausig: ${stopTexts.lousy}`]);
  // The move after the next one is wrong: the next one is the last possible
  // one, carries the text as Bordfunk and ends the order.
  const later = decide(order(withPlan(live('16-stand'), [entry(13, 1, 0, 0), entry(12, 2, -1, 1), entry(9, 2, -3, 0)])), ME, LOGIN);
  assert.deepEqual([later.action, later.last, later.lousy, later.message], ['move', true, true, stopTexts.lousy]);
  // An error further on: an ordinary move.
  const far = decide(order(withPlan(live('16-stand'), [entry(13, 1, 0, 0), entry(12, 2, -1, 1), entry(10, 4, -2, 2), entry(5, 4, -5, 0)])), ME, LOGIN);
  assert.deepEqual([far.action, far.last, far.lousy], ['move', false, false]);
});

test('another car on the target: stop with the text for the note', () => {
  const game = live('16-stand');
  const player = { ...game.players[0], possibles: game.players[0].possibles.filter((p) => !(p.x === 12 && p.y === 2)) };
  const didi = { id: 1, name: 'Didi', status: 'ok', moves: [{ x: 12, y: 2, xv: 0, yv: 0, t: '2026-12-15 11:00:00' }] };
  const d = decide(withPlan({ ...game, players: [player, didi] }, [entry(13, 1, 0, 0), entry(12, 2, -1, 1)]), ME, LOGIN);
  assert.deepEqual(d, { action: 'stop', reason: stopTexts.blocked, note: `#depp-gestoppt-weg: ${stopTexts.blocked}` });
  assert.equal(stopTexts.blocked, 'Der D.E.P.P. hat das andere Auto nicht kommen sehen.');
});

test('the server refuses the move and no car is there: a lousy plan', () => {
  // The server leaves out a move the D.E.P.P.'s rules allow (first seen on 152503,
  // before issue #3 put that rule into rules.js).
  const game = live('16-stand');
  const player = { ...game.players[0], possibles: game.players[0].possibles.filter((p) => !(p.x === 12 && p.y === 2)) };
  const gone = { id: 1, name: 'Didi', status: 'kicked', moves: [{ x: 12, y: 2, xv: 0, yv: 0, t: '2026-12-15 11:00:00' }] };
  const d = decide(withPlan({ ...game, players: [player, gone] }, [entry(13, 1, 0, 0), entry(12, 2, -1, 1)]), ME, LOGIN);
  assert.deepEqual(d, { action: 'stop', reason: stopTexts.lousy, note: `#depp-gestoppt-lausig: ${stopTexts.lousy}` });
});

test('a planned crash: the server does it (152454-13, no possibles)', () => {
  const game = live('13-stand');
  assert.equal(game.players[0].possibles, undefined);
  const d = decide(withPlan(game, [entry(3, 11, -4, 4), entry(13, 1, 0, 0), entry(12, 2, -1, 1)]), ME, LOGIN);
  assert.equal(d.action, 'crash');
  assert.equal(d.entry.x, 13);
  // The crash put the car on the planned restart.
  assert.ok(crashedAsPlanned(live('16-stand'), ME, d.entry));
  assert.ok(!crashedAsPlanned(live('16-stand'), ME, entry(12, 1, 0, 0)));
});

test('a crash is due but not planned: stop', () => {
  const game = live('16-stand');
  const player = { ...game.players[0], possibles: undefined };
  const d = decide(withPlan({ ...game, players: [player] }, [entry(13, 1, 0, 0), entry(12, 2, -1, 1)]), ME, LOGIN);
  assert.equal(d.reason, stopTexts.crashNotPlanned);
});

test('a Bordfunk of another player stops the pilot', () => {
  const game = live('16-stand');
  const didi = { id: 1, name: 'Didi', status: 'ok', moves: [{ x: 20, y: 1, xv: 0, yv: 0, t: '2026-12-15 12:00:00', msg: 'Moin' }] };
  const d = decide(withPlan({ ...game, players: [...game.players, didi] }, [entry(13, 1, 0, 0), entry(12, 2, -1, 1)]), ME, LOGIN, { since: '2026-12-15 11:50:00' });
  assert.equal(d.reason, stopTexts.bordfunk('Didi'));
});

test('before the first move: the start field', () => {
  const game = live('01-stand');
  const d = decide(withPlan(game, [entry(13, 2, 0, 0), entry(13, 3, 0, 1)]), ME, LOGIN);
  assert.equal(d.action, 'start');
  assert.equal(d.entry.y, 2);
  assert.ok(arrived(live('03-stand'), ME, entry(13, 1, 0, 0), 0));
  assert.ok(!arrived(live('03-stand'), ME, entry(13, 2, 0, 0), 0));
});

test('after a move: arrived as planned', () => {
  assert.ok(arrived(live('07-stand'), ME, entry(12, 2, -1, 1), 1));
  assert.ok(!arrived(live('07-stand'), ME, entry(12, 2, -1, 1), 2));
  assert.ok(!arrived(live('07-stand'), ME, entry(13, 2, 0, 1), 1));
});

test('152502-b: the app saved the start entry with vector 0,0; the pilot drives on', () => {
  // Car on 14,1 with (1,0); the saved plan starts 14,1 (0,0), then 16,1 (2,0).
  const game = JSON.parse(readFileSync(new URL('./fixtures/snapshots/152502-b.json', import.meta.url), 'utf8'));
  game.notes = '#depp-fuer-3-zuege';
  const d = decide(game, ME, LOGIN);
  assert.equal(d.action, 'move');
  assert.deepEqual([d.entry.x, d.entry.y, d.entry.xv, d.entry.yv], [16, 1, 2, 0]);
});

test('who holds the wheel: the latest of my own Bordfunk decides', () => {
  const m = (msg) => ({ x: 1, y: 1, xv: 0, yv: 0, msg });
  assert.equal(deppAtWheel([]), false);
  assert.equal(deppAtWheel([m(bordfunk.first(LOGIN)), m(null), m('-:KIch werde 2 Züge zurückgesetztK:-')]), true);
  assert.equal(deppAtWheel([m(bordfunk.first(LOGIN)), m(bordfunk.last(LOGIN))]), false);
  assert.equal(deppAtWheel([m(bordfunk.first(LOGIN)), m(stopTexts.lousy)]), false);
  assert.equal(deppAtWheel([m(bordfunk.only())]), false);
  assert.equal(deppAtWheel([m(bordfunk.first(LOGIN)), m('Jetzt fahr ich wieder selbst.')]), false);
});

test('a new order while the D.E.P.P. still holds the wheel: no second start Bordfunk', () => {
  const game = atWheel(withPlan(live('16-stand'), [entry(13, 1, 0, 0), entry(12, 2, -1, 1), entry(10, 4, -2, 2)]));
  assert.equal(decide(game, ME, LOGIN, null).message, null);
});

test('texts of another player\'s D.E.P.P. never stop mine, the lousy-plan text included', () => {
  for (const text of [bordfunk.first('Didi'), bordfunk.last('Didi'), bordfunk.only(), stopTexts.lousy]) assert.equal(isDeppText(text), true);
  assert.equal(isDeppText('Na, wer fährt da?'), false);
});

test('151457 (ZZZ 0): crash entries the plan leaves out are skipped, the car stands on the plan', () => {
  const read = (path) => JSON.parse(readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8'));
  const game = withPlan(read('snapshots/151457-a.json'), read('plans/151457-a.json'), '#depp-fuer-3-zuege');
  const d = decide(game, ME, LOGIN);
  assert.equal(d.action, 'move');
  assert.deepEqual([d.entry.x, d.entry.y, d.entry.xv, d.entry.yv], [378, 4, 3, 1]);
  assert.equal(d.at.reached, 15);
  // No order in the note as fetched: nothing to do.
  assert.equal(decide({ ...game, notes: read('snapshots/151457-a.json').notes }, ME, LOGIN).action, 'skip');
});

test('stop tags: written with their kind, read back, cleared by a new order or stop', () => {
  assert.equal(stopTexts.note(stopTexts.position), `#depp-gestoppt-auto: ${stopTexts.position}`);
  assert.deepEqual(parseStop(`Plan A\n#depp-gestoppt-weg: ${stopTexts.blocked}\nmehr`), { kind: 'weg', reason: stopTexts.blocked });
  // By hand, without a kind (151452-b).
  assert.deepEqual(parseStop('#depp-gestoppt: D.E.P.P. Plan lausig'), { kind: null, reason: 'D.E.P.P. Plan lausig' });
  assert.deepEqual(parseStop('#depp-gestoppt'), { kind: null, reason: '' });
  assert.equal(parseStop('#depp-gestopptx'), null);
  const stopped = `Plan A\n${stopTexts.note(stopTexts.lousy)}`;
  assert.equal(setOrder(stopped, 3), 'Plan A\n#depp-fuer-3-zuege');
  assert.equal(removeOrder(`${stopped}\n#depp-fuer-2-zuege`, stopTexts.note(stopTexts.position)), `Plan A\n${stopTexts.note(stopTexts.position)}`);
});

test('stop kinds: every error stop has a label, the normal ends none', () => {
  const kinds = {
    [stopTexts.bordfunk('Didi')]: 'funk',
    [stopTexts.ambiguous]: 'verloren',
    [stopTexts.repair]: 'angefressen',
    [stopTexts.position]: 'auto',
    [stopTexts.crashNotPlanned]: 'lausig',
    [stopTexts.lousy]: 'lausig',
    [stopTexts.blocked]: 'weg',
    [stopTexts.refused(500)]: 'regeln',
    [stopTexts.notArrived]: 'konfus',
    [stopTexts.crashElsewhere]: 'konfus',
  };
  for (const [reason, kind] of Object.entries(kinds)) {
    assert.equal(stopKind(reason), kind, reason);
    assert.ok(stopLabels[kind]);
  }
});

test('151452 (ZZZ 0): the crash the app stores without a restart entry is driven', () => {
  // The plan goes 217,20 (5,0) → 216,19 (-1,-1): no move is left at 217,20,
  // the car crashes there (reset point = where it stands) and goes on from (0,0).
  const read = (path) => JSON.parse(readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8'));
  const after = withPlan(read('snapshots/151452-a.json'), read('plans/151452-a.json'), '#depp-fuer-3-zuege');
  const before = JSON.parse(JSON.stringify(after));
  const me = before.players.find((p) => p.id === ME);
  me.moves.pop();
  delete me.possibles;
  const crash = decide(before, ME, LOGIN);
  assert.equal(crash.action, 'crash');
  assert.deepEqual(crash.entry, entry(217, 20, 0, 0));
  assert.equal(crash.at.reached, 10);
  // After the crash (as saved): the next move from (0,0).
  const move = decide(after, ME, LOGIN);
  assert.equal(move.action, 'move');
  assert.deepEqual([move.entry.x, move.entry.y, move.entry.xv, move.entry.yv], [216, 19, -1, -1]);
  // The same with the pilot memory of the crash.
  const pilot = { since: '', moved: true, plan: crash.at.plan, reached: 10, moves: after.players.find((p) => p.id === ME).moves.length };
  assert.equal(decide(after, ME, LOGIN, pilot).action, 'move');
});
