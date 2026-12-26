// Manual only: looks for maps where the finish can be reached without
// touching any checkpoint field, to find out (in a game with checkpoints off)
// whether the finish then counts at once (issue #2). Reads maps only, no game.
// Map codes are cached in samples/maps/ (not in git), so a second run asks
// the server for nothing new.
// Usage: DEPP_KEY=… node scripts/find-finish-map.mjs [max maps to load=80]

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { getJson } from './lib/api.mjs';
import { parseMap, fieldAt } from '../src/map.js';
import { legalMoves } from '../src/rules.js';
import { cellsAlongLine } from '../src/geometry.js';

const key = process.env.DEPP_KEY || null;
const limit = Number(process.argv[2] || 80);
const CACHE = new URL('../samples/maps/', import.meta.url);
await mkdir(CACHE, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const list = await getJson('/api/maps', key);
const maps = Array.isArray(list) ? list : Object.values(list);
console.log(`${maps.length} Karten in der Liste. Felder: ${Object.keys(maps[0] || {}).join(', ')}`);

const cpCount = (m) => (Array.isArray(m.cps) ? m.cps.length : 0);
const candidates = maps
  .filter((m) => !m.night && cpCount(m) > 0 && m.active !== false)
  .sort((a, b) => (a.cols * a.rows || 0) - (b.cols * b.rows || 0))
  .slice(0, limit);
console.log(`${candidates.length} Kandidaten (Tag, mit Checkpoints, kleinste zuerst).`);

async function codeOf(id) {
  const file = new URL(`${id}.json`, CACHE);
  try {
    return JSON.parse(await readFile(file, 'utf8')).code;
  } catch {
    await sleep(300); // gently
    const map = await getJson(`/api/maps/${id}?mapcode=true`, key);
    await writeFile(file, JSON.stringify(map));
    return map.code;
  }
}

// Fewest moves from standstill on a start field to a move that touches the
// finish, never touching a checkpoint field (avoid) or ignoring them. A first
// move from the start straight onto the finish is skipped: that is the wrong
// way (issue #3), the server would not offer it.
function fewestMoves(map, avoid) {
  const kind = (c) => fieldAt(map, c.x, c.y);
  let frontier = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (fieldAt(map, x, y) === 'start') frontier.push({ x, y, xv: 0, yv: 0 });
  const seen = new Set();
  for (let depth = 1; depth <= 60 && frontier.length; depth++) {
    const next = [];
    for (const s of frontier) {
      for (const m of legalMoves(map, s, { x: s.xv, y: s.yv })) {
        const cells = cellsAlongLine(s, m);
        if (avoid && cells.some((c) => kind(c) === 'checkpoint')) continue;
        if (cells.some((c) => kind(c) === 'finish')) {
          if (cells.some((c) => kind(c) === 'start')) continue; // wrong way from the start line
          return depth;
        }
        const state = { x: m.x, y: m.y, xv: m.x - s.x, yv: m.y - s.y };
        const k = `${state.x},${state.y},${state.xv},${state.yv}`;
        if (!seen.has(k)) {
          seen.add(k);
          next.push(state);
        }
      }
    }
    frontier = next;
  }
  return null;
}

const found = [];
for (const m of candidates) {
  let code;
  try {
    code = await codeOf(m.id);
  } catch (error) {
    console.log(`  ${m.id}: ${error.message}`);
    continue;
  }
  if (!code) continue;
  const map = parseMap(code);
  const without = fewestMoves(map, true);
  if (without == null) continue;
  const any = fewestMoves(map, false);
  found.push({ id: m.id, name: m.name, size: `${map.width}x${map.height}`, cps: cpCount(m), without, any });
  console.log(`  ${m.id} ${m.name}: Ziel ohne Checkpoint-Feld in ${without} Zügen (mit Checkpoints egal: ${any})`);
}
console.log(`\n${found.length} Karten, auf denen das Ziel ohne Checkpoint-Feld erreichbar ist (ohne Richtungsregel, die prüft der Server).`);
for (const f of found.sort((a, b) => a.without - b.without).slice(0, 15)) {
  console.log(`  Karte ${f.id} "${f.name}" (${f.size}, ${f.cps} CPs): ${f.without} Züge`);
}
