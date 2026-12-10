// Manual only: stores one game as a test fixture (see test/fixtures/README.md).
// Frozen files are never overwritten: games/<id>.json and maps/<mapId>.json are
// only written when missing. Every download also keeps the game as it is now in
// snapshots/<id>-<letter>.json, next to plans/<id>-<letter>.json (same letter),
// so a plan is always tested against the game it was saved in.
// The key is read from DEPP_KEY and never written.
// Usage: DEPP_KEY=… npm run fetch-fixture -- <gameId>

import { access, mkdir, readdir, writeFile } from 'node:fs/promises';
import { requireKey, getJson } from './lib/api.mjs';

const FIXTURES = new URL('../test/fixtures/', import.meta.url);
const gameId = Number(process.argv[2]);
if (!gameId) {
  console.error('Spielnummer fehlt. Beispiel: npm run fetch-fixture -- 152362');
  process.exit(1);
}

const exists = (relative) => access(new URL(relative, FIXTURES)).then(() => true, () => false);

async function names(folder) {
  await mkdir(new URL(folder, FIXTURES), { recursive: true });
  return readdir(new URL(folder, FIXTURES));
}

// Next free letter for this game, counted over plans and snapshots.
async function nextName(id) {
  const taken = new Set();
  for (const folder of ['plans/', 'snapshots/']) {
    for (const n of await names(folder)) {
      const match = n.match(new RegExp(`^${id}-([a-z])\\.`));
      if (match) taken.add(match[1]);
    }
  }
  let letter = 'a';
  while (taken.has(letter)) letter = String.fromCharCode(letter.charCodeAt(0) + 1);
  return `${id}-${letter}`;
}

async function save(relative, data) {
  await writeFile(new URL(relative, FIXTURES), JSON.stringify(data));
  console.log(`gespeichert: test/fixtures/${relative}`);
}

async function saveIfMissing(relative, data) {
  if (await exists(relative)) return console.log(`bleibt wie es ist: test/fixtures/${relative}`);
  await save(relative, data);
}

const key = requireKey();
const game = await getJson(`/api/games/${gameId}?mapcode=1&players=1&moves=1`, key);
const map = game.map.night ? await getJson(`/api/maps/${game.map.id}?mapcode=true`, key) : null;
const name = await nextName(gameId);

await saveIfMissing(`games/${gameId}.json`, game);
if (map) await saveIfMissing(`maps/${game.map.id}.json`, map);
await save(`snapshots/${name}.json`, game);
if (map) await save(`snapshots/${name}.map.json`, map);
if (game['planned-moves'] && game['planned-moves'].length > 0) {
  await save(`plans/${name}.json`, game['planned-moves']);
}
console.log('Jetzt das erwartete Ergebnis in test/fixtures/README.md und im Test eintragen.');
