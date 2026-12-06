// Manual only: loads all own games from the server, one request at a time, and
// runs the crash and move checks plus the plan check.
// Usage: DEPP_KEY=… npm run check-live

import { requireKey, getJson } from './lib/api.mjs';
import { checkGame, summaryLine } from './lib/checkGames.mjs';
import { checkGame as checkPlanOf } from '../src/game.js';

const key = requireKey();
const user = await getJson('/api/user/check', key);
const games = await getJson('/api/games?mine=1&limit=500', key);
let errors = 0;

for (const { id } of games) {
  const game = await getJson(`/api/games/${id}?mapcode=1&players=1&moves=1`, key);
  const count = checkGame(game);
  errors += count.crashErrors.length + count.moveErrors.length;
  const plan = checkPlanOf(game, user.id);
  console.log(`${summaryLine(id, count)} | Planung: ${plan ? plan.message : '–'}`);
}

console.log(`${games.length} Spiele, ${errors} Abweichungen`);
process.exitCode = errors ? 1 : 0;
