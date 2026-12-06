// Manual only: stores one game as a test fixture (see test/fixtures/README.md).
// Writes games/<id>.json, plans/<id>-<next letter>.json and, for night maps,
// maps/<mapId>.json. The key is read from DEPP_KEY and never written.
// Usage: DEPP_KEY=… npm run fetch-fixture -- <gameId>

import { readdir, writeFile } from 'node:fs/promises';
import { requireKey, getJson } from './lib/api.mjs';

const FIXTURES = new URL('../test/fixtures/', import.meta.url);
const gameId = Number(process.argv[2]);
if (!gameId) {
  console.error('Spielnummer fehlt. Beispiel: npm run fetch-fixture -- 152362');
  process.exit(1);
}

async function nextPlanName(id) {
  const taken = (await readdir(new URL('plans/', FIXTURES))).filter((n) => n.startsWith(`${id}-`));
  const letter = String.fromCharCode('a'.charCodeAt(0) + taken.length);
  return `${id}-${letter}`;
}

async function save(relative, data) {
  await writeFile(new URL(relative, FIXTURES), JSON.stringify(data));
  console.log(`gespeichert: test/fixtures/${relative}`);
}

const key = requireKey();
const game = await getJson(`/api/games/${gameId}?mapcode=1&players=1&moves=1`, key);
await save(`games/${gameId}.json`, game);
if (game['planned-moves'] && game['planned-moves'].length > 0) {
  await save(`plans/${await nextPlanName(gameId)}.json`, game['planned-moves']);
}
if (game.map.night) {
  await save(`maps/${game.map.id}.json`, await getJson(`/api/maps/${game.map.id}?mapcode=true`, key));
}
console.log('Jetzt das erwartete Ergebnis in test/fixtures/README.md und im Test eintragen.');
