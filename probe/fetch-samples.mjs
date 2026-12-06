// Saves raw API responses into samples/ so the data formats can be inspected.
// Public endpoints work without a key. Set DEPP_KEY to also fetch private ones.
// Usage: DEPP_KEY=... node probe/fetch-samples.mjs [gameId]

import { mkdir, writeFile } from 'node:fs/promises';

const API = 'https://www.karopapier.de';
const GAME_ID = process.argv[2] || '44773';
const KEY = process.env.DEPP_KEY || '';
const OUT_DIR = new URL('../samples/', import.meta.url);

const PUBLIC_PATHS = [
  `/api/games/${GAME_ID}?mapcode=1&players=1&moves=1`,
  `/api/maps/${process.env.DEPP_MAP || 1}?mapcode=true`,
  '/api/mapcode/1',
  `/api/gamemap/${GAME_ID}`,
];

const PRIVATE_PATHS = [
  '/api/user/check',
  '/api/games?mine=1',
  '/api/games?mine=1&limit=200',
  '/api/users/3348/dran',
  '/api/planned-moves',
  `/api/planned-moves/${GAME_ID}`,
];

function fileName(path) {
  return path.replace(/^\/api\//, '').replace(/[^a-zA-Z0-9]+/g, '_') + '.json';
}

async function fetchOne(path) {
  const headers = { 'User-Agent': 'D.E.P.P.' };
  if (KEY) headers['X-Auth-Key'] = KEY;
  const response = await fetch(API + path, { headers });
  const body = await response.text();
  await writeFile(new URL(fileName(path), OUT_DIR), body);
  console.log(`${response.status} ${path} (${body.length} bytes)`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const paths = KEY ? [...PUBLIC_PATHS, ...PRIVATE_PATHS] : PUBLIC_PATHS;
  for (const path of paths) {
    await fetchOne(path);
  }
}

main().catch((error) => {
  console.error('Fetch failed:', error.message);
  process.exit(1);
});
