// Manual only: finds out what the Karopapier app does when it saves a plan
// that repeats moves already driven (issue #1). Like the 152453 test: the
// script writes a test plan through the API, Ben opens the game in the app and
// saves it, the script loads it again and compares with the model
// (scripts/lib/appSave.mjs).
//
// Before: a new game on map 1 (checkpoints on, Ben alone). Drive these moves
// by hand in the app (start field included):
//   13,2 · 14,2 · 16,2 · 19,2 · 22,2 · 24,2 · 25,2 · 25,3 · 24,4 · 22,4
// Then: DEPP_KEY=… node scripts/save-test.mjs <gameId>
//
// Per scenario: test/fixtures/live/<id>-<x>-sent.json (the plan written) and
// <id>-<x>-saved.json (the game after the save in the app). Every write waits
// for Enter. The key is read from DEPP_KEY and never written.

import { mkdir, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { requireKey, getJson } from './lib/api.mjs';
import { appSave } from './lib/appSave.mjs';

const BASE = 'https://www.karopapier.de';
const OUT = new URL('../test/fixtures/live/', import.meta.url);
const e = (x, y, xv, yv) => ({ x, y, xv, yv });

const HISTORY = [e(13, 2, 0, 0), e(14, 2, 1, 0), e(16, 2, 2, 0), e(19, 2, 3, 0), e(22, 2, 3, 0),
  e(24, 2, 2, 0), e(25, 2, 1, 0), e(25, 3, 0, 1), e(24, 4, -1, 1), e(22, 4, -2, 0)];
// Back to the left along row 4, up through 13,3, then into row 2 again.
const LEAD = [e(22, 4, -2, 0), e(19, 4, -3, 0), e(16, 4, -3, 0), e(14, 4, -2, 0), e(13, 4, -1, 0), e(13, 3, 0, -1)];
const SCENARIOS = {
  a: { what: '14,2 mit anderem Vektor, dann drei Züge wie gefahren (16,2 · 19,2 · 22,2), dann eigene',
    plan: [...LEAD, e(14, 2, 1, -1), e(16, 2, 2, 0), e(19, 2, 3, 0), e(22, 2, 3, 0), e(25, 2, 3, 0), e(27, 2, 2, 0)] },
  b: { what: '14,2 mit anderem Vektor, dann nur ein Zug wie gefahren (16,2), dann eigene',
    plan: [...LEAD, e(14, 2, 1, -1), e(16, 2, 2, 0), e(18, 2, 2, 0), e(20, 2, 2, 0), e(22, 2, 2, 0)] },
  c: { what: 'über das Startfeld 13,2, dann vier Züge wie gefahren (14,2 · 16,2 · 19,2 · 22,2), dann eigene',
    plan: [...LEAD, e(13, 2, 0, -1), e(14, 2, 1, 0), e(16, 2, 2, 0), e(19, 2, 3, 0), e(22, 2, 3, 0), e(25, 2, 3, 0), e(27, 2, 2, 0)] },
  d: { what: 'Kontrolle: 14,2 mit anderem Vektor, danach nichts wie gefahren (Reihe 1)',
    plan: [...LEAD, e(14, 2, 1, -1), e(16, 1, 2, -1), e(19, 1, 3, 0), e(22, 1, 3, 0)] },
};

const gameId = Number(process.argv[2]);
if (!gameId) {
  console.error('Spielnummer fehlt. Beispiel: DEPP_KEY=… node scripts/save-test.mjs 152510');
  process.exit(1);
}
const key = requireKey();
const rl = createInterface({ input: process.stdin, output: process.stdout });
await mkdir(OUT, { recursive: true });
const show = (list) => list.map((m) => `${m.x},${m.y}(${m.xv},${m.yv})`).join(' ');
const plain = (list) => list.map((m) => e(Number(m.x), Number(m.y), Number(m.xv), Number(m.yv)));
const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));

const load = () => getJson(`/api/games/${gameId}?mapcode=1&players=1&moves=1`, key);
const me = (await getJson('/api/user/check', key)).id;
const before = await load();
const history = plain((before.players.find((p) => p.id === me) || {}).moves || []);
if (!same(history, HISTORY)) {
  console.log(`Der Verlauf passt nicht. Erwartet: ${show(HISTORY)}`);
  console.log(`Im Spiel:                  ${show(history)}`);
  process.exit(1);
}
await writeFile(new URL(`${gameId}-before.json`, OUT), JSON.stringify(before));
console.log(`Verlauf passt. Gespeichert: test/fixtures/live/${gameId}-before.json`);

async function putPlan(plan) {
  const body = JSON.stringify(plan.map((m) => ({ x: String(m.x), y: String(m.y), xv: String(m.xv), yv: String(m.yv) })));
  const response = await fetch(`${BASE}/api/planned-moves/${gameId}`, {
    method: 'PUT',
    headers: { 'User-Agent': 'D.E.P.P.', 'X-Auth-Key': key, 'Content-Type': 'application/json' },
    body,
  });
  if (!response.ok) throw new Error(`PUT /api/planned-moves/${gameId}: Status ${response.status}`);
}

for (const [id, { what, plan }] of Object.entries(SCENARIOS)) {
  console.log(`\nSzenario ${id}: ${what}`);
  console.log(`  Plan:   ${show(plan)}`);
  console.log(`  Modell: ${show(appSave(HISTORY, plan))}`);
  const answer = await rl.question('  Enter schreibt den Plan (s = überspringen, q = Ende): ');
  if (answer === 'q') break;
  if (answer === 's') continue;
  await putPlan(plan);
  await writeFile(new URL(`${gameId}-${id}-sent.json`, OUT), JSON.stringify(plan));
  const check = plain((await load())['planned-moves'] || []);
  console.log(`  Geschrieben${same(check, plan) ? '' : ` – aber der Server zeigt: ${show(check)}`}.`);
  await rl.question(`  Öffne Spiel ${gameId} in der App, ändere nichts, speichere die Planung, dann Enter: `);
  const after = await load();
  await writeFile(new URL(`${gameId}-${id}-saved.json`, OUT), JSON.stringify(after));
  const saved = plain(after['planned-moves'] || []);
  console.log(`  App:    ${show(saved)}`);
  console.log(`  ${same(saved, appSave(HISTORY, plan)) ? 'Wie das Modell.' : 'ANDERS als das Modell.'}`);
}
rl.close();
console.log('\nFertig. Die Dateien liegen in test/fixtures/live/.');
