// Manual, offline: runs crash and move checks over every game saved in samples/
// and test/fixtures/games/. Usage: npm run check-samples

import { readdir, readFile } from 'node:fs/promises';
import { checkGame, summaryLine } from './lib/checkGames.mjs';

const FOLDERS = ['samples/', 'samples/ccc/', 'test/fixtures/games/'];
const root = new URL('../', import.meta.url);

async function gameFiles(folder) {
  try {
    const names = await readdir(new URL(folder, root));
    return names.filter((n) => n.endsWith('.json')).map((n) => new URL(folder + n, root));
  } catch {
    return [];
  }
}

const totals = { games: 0, crashes: 0, moves: 0, relocations: 0, special: 0, errors: 0 };
const seen = new Set();
for (const folder of FOLDERS) {
  for (const file of await gameFiles(folder)) {
    const game = JSON.parse(await readFile(file, 'utf8'));
    if (!game || !game.players || !game.map || !game.map.code || seen.has(game.id)) continue;
    seen.add(game.id);
    const count = checkGame(game);
    const errors = count.crashErrors.length + count.moveErrors.length;
    if (errors) console.log(summaryLine(game.id, count));
    totals.games++;
    totals.crashes += count.crashes;
    totals.moves += count.moves;
    totals.relocations += count.relocations;
    totals.special += count.special;
    totals.errors += errors;
  }
}
console.log(
  `${totals.games} Spiele, ${totals.crashes} Crashs, ${totals.moves} Züge, ` +
    `${totals.relocations} Versetzungen und ${totals.special} Sonderzüge übersprungen, ${totals.errors} Abweichungen`,
);
process.exitCode = totals.errors ? 1 : 0;
