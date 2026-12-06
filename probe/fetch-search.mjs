// Searches games by name and saves every hit with map, players and moves into samples/<folder>/.
// Public data only, no key. Requests run one after another.
// Usage: node probe/fetch-search.mjs <name> <folder>

import { mkdir, writeFile } from 'node:fs/promises';

const API = 'https://www.karopapier.de';
const NAME = process.argv[2] || 'CraZZZy';
const FOLDER = process.argv[3] || 'ccc';
const OUT_DIR = new URL(`../samples/${FOLDER}/`, import.meta.url);
const PAUSE_MS = 300;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(path) {
  const response = await fetch(API + path, { headers: { 'User-Agent': 'D.E.P.P.' } });
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response.json();
}

async function search(finished) {
  const query = `name=${encodeURIComponent(NAME)}&nameStart=0&mine=0&limit=500&finished=${finished}`;
  return getJson(`/api/games?${query}`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const hits = [...(await search(false)), ...(await search(true))];
  const ids = [...new Set(hits.map((game) => game.id))];
  await writeFile(new URL('_list.json', OUT_DIR), JSON.stringify(hits));
  console.log(`${ids.length} games found`);
  for (const id of ids) {
    const game = await getJson(`/api/games/${id}?mapcode=1&players=1&moves=1`);
    await writeFile(new URL(`${id}.json`, OUT_DIR), JSON.stringify(game));
    console.log(`saved ${id}`);
    await sleep(PAUSE_MS);
  }
}

main().catch((error) => {
  console.error('Search failed:', error.message);
  process.exit(1);
});
