// Manual only: finds out how move.php and a crash behave (autopilot, open
// questions 1 and 2). Meant for a test game where Ben is the only player.
// Every write waits for Enter. Each game state is saved as
// test/fixtures/live/<id>-NN-<what>.json; the HTML replies of move.php and
// showmap.php go to samples/move-test/ (not in git: they are whole pages).
// The key is read from DEPP_KEY and never written.
// Usage: DEPP_KEY=… node scripts/move-test.mjs 152454

import { mkdir, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { requireKey, getJson } from './lib/api.mjs';

const BASE = 'https://www.karopapier.de';
const FIXTURES = new URL('../test/fixtures/live/', import.meta.url);
const REPLIES = new URL('../samples/move-test/', import.meta.url);
const MESSAGE = 'Der D.E.P.P. darf auch mal einen Zug machen.';

const gameId = Number(process.argv[2]);
if (!gameId) {
  console.error('Spielnummer fehlt. Beispiel: DEPP_KEY=… node scripts/move-test.mjs 152454');
  process.exit(1);
}
const key = requireKey();
const myId = (await getJson('/api/user/check', key)).id;
const rl = createInterface({ input: process.stdin, output: process.stdout });
await mkdir(FIXTURES, { recursive: true });
await mkdir(REPLIES, { recursive: true });

let counter = 0;
const label = (what) => `${gameId}-${String(++counter).padStart(2, '0')}-${what}`;

async function loadGame(what) {
  const game = await getJson(`/api/games/${gameId}?mapcode=1&players=1&moves=1`, key);
  const name = label(what);
  await writeFile(new URL(`${name}.json`, FIXTURES), JSON.stringify(game));
  console.log(`  gespeichert: test/fixtures/live/${name}.json`);
  return game;
}

// GET on www.karopapier.de with the key, like KaroAPI4J. Keeps the reply.
async function call(path, what) {
  console.log(`  GET ${path}`);
  const response = await fetch(BASE + path, { headers: { 'User-Agent': 'D.E.P.P.', 'X-Auth-Key': key } });
  const text = await response.text();
  const name = label(what);
  await writeFile(new URL(`${name}.html`, REPLIES), text);
  const back = text.includes(`showmap.php?GID=${gameId}`) && text.includes('Zum Spiel zurück');
  console.log(`  Antwort: ${response.status}${response.redirected ? `, umgeleitet nach ${response.url}` : ''}, ${text.length} Zeichen, samples/move-test/${name}.html`);
  console.log(`  "Zum Spiel zurück"-Link (KaroRAUPEs Erfolgszeichen): ${back ? 'ja' : 'nein'}${text.includes('AUAAAA') ? ', enthält AUAAAA!' : ''}`);
  const plain = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  console.log(`  Text: ${plain.slice(0, 300)}${plain.length > 300 ? ' …' : ''}`);
  return text;
}

const me = (game) => game.players.find((p) => p.id === myId);

function describe(game) {
  const p = me(game);
  const moves = p.moves ?? [];
  const last = moves[moves.length - 1];
  console.log(`  Spieler ${p.name}, Status ${p.status}, Züge ${moves.length}, Crashs ${p.crashCount ?? '?'}, dran: ${game.next?.name ?? '–'}`);
  console.log(`  motion: ${JSON.stringify(p.motion ?? null)}`);
  if (last) console.log(`  letzter Eintrag: ${JSON.stringify(last)}`);
  console.log(`  possibles (${p.possibles?.length ?? 'keine Angabe'}): ${JSON.stringify(p.possibles ?? null).slice(0, 300)}`);
  return p;
}

// The fastest possible move, keeping the direction: drives into a wall soon.
function fastest(possibles, motion) {
  const score = (m) => m.xv * m.xv + m.yv * m.yv + (motion ? m.xv * motion.xv + m.yv * motion.yv : 0);
  return [...possibles].sort((a, b) => score(b) - score(a))[0];
}

async function ask(text) {
  return (await rl.question(`${text} `)).trim().toLowerCase();
}

let messageSent = false;
for (;;) {
  console.log('\n— Spielstand —');
  const game = await loadGame('stand');
  const p = describe(game);
  if (game.finished || p.status !== 'ok') {
    console.log('Spiel oder Spieler nicht mehr aktiv. Ende.');
    break;
  }
  if (game.next && game.next.id !== p.id) {
    if ((await ask('Du bist nicht dran. [Enter] neu laden, [q] Ende:')) === 'q') break;
    continue;
  }
  const possibles = p.possibles ?? [];
  const started = (p.moves ?? []).length > 0;

  if (possibles.length === 0) {
    console.log('\nKeine Möglichkeit mehr: hier kommt der Crash.');
    const choice = await ask('[Enter] showmap.php aufrufen (wie KaroRAUPE), [b] du öffnest das Spiel selbst im Browser und drückst dann Enter, [q] Ende:');
    if (choice === 'q') break;
    if (choice === 'b') await ask('Spiel im Browser öffnen, dann Enter:');
    else await call(`/showmap.php?GID=${gameId}`, 'showmap');
    await loadGame('nach-crash');
    continue;
  }

  let path;
  let what;
  if (!started) {
    const s = possibles[0];
    path = `/move.php?GID=${gameId}&startx=${s.x}&starty=${s.y}`;
    what = `start-${s.x}-${s.y}`;
    console.log(`\nVorschlag: Startfeld ${s.x},${s.y}.`);
  } else {
    const m = fastest(possibles, p.motion);
    path = `/move.php?GID=${gameId}&xpos=${m.x}&ypos=${m.y}&xvec=${m.xv}&yvec=${m.yv}`;
    if (!messageSent) path += `&movemessage=${encodeURIComponent(MESSAGE)}`;
    what = `zug-${m.x}-${m.y}`;
    console.log(`\nVorschlag: Zug nach ${m.x},${m.y} mit Vektor ${m.xv},${m.yv}${messageSent ? '' : ` und Bordfunk "${MESSAGE}"`}.`);
  }
  const choice = await ask('[Enter] senden, [f] einen unmöglichen Zug senden (Fehlerantwort ansehen), [q] Ende:');
  if (choice === 'q') break;
  if (choice === 'f') {
    const at = p.motion ?? (p.moves ?? [])[p.moves.length - 1];
    await call(`/move.php?GID=${gameId}&xpos=${at.x}&ypos=${at.y}&xvec=0&yvec=0`, 'unmoeglich');
    continue;
  }
  await call(path, what);
  if (started) messageSent = true;
}
rl.close();
