// Saves the server-rendered map (and its PNG) into samples/ to read the checkpoint colours.
// Usage: node probe/fetch-map-image.mjs <mapId>

import { mkdir, writeFile } from 'node:fs/promises';

const API = 'https://www.karopapier.de';
const MAP_ID = process.argv[2] || '12138';
const OUT_DIR = new URL('../samples/', import.meta.url);

const PATHS = [
  [`/map/${MAP_ID}`, `map_${MAP_ID}.txt`],
  [`/map/${MAP_ID}.png?size=5&border=0&cps=true`, `map_${MAP_ID}.png`],
  [`/map/${MAP_ID}.png?size=5&border=0`, `map_${MAP_ID}_default.png`],
  [`/map/${MAP_ID}.png?size=5&border=0&cps=1`, `map_${MAP_ID}_cps1.png`],
];

async function fetchOne([path, name]) {
  const response = await fetch(API + path, { headers: { 'User-Agent': 'D.E.P.P.' } });
  const body = Buffer.from(await response.arrayBuffer());
  await writeFile(new URL(name, OUT_DIR), body);
  console.log(`${response.status} ${response.headers.get('content-type')} ${path} (${body.length} bytes)`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  for (const entry of PATHS) {
    await fetchOne(entry);
  }
}

main().catch((error) => {
  console.error('Fetch failed:', error.message);
  process.exit(1);
});
