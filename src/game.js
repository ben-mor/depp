// Turns a game response from the API into the inputs of the plan check.

import { parseMap } from './map.js';
import { analyzePlan } from './planRepair.js';

export function findPlayer(game, userId) {
  return (game.players || []).find((player) => player.id === userId) || null;
}

// The check with plan-repair: { result, plan, write, hints, changes, label }
// (manifest: plan-repair), or null if the user does not play in this game.
export function analyzeGame(game, userId, mapCode = game.map && game.map.code) {
  const player = findPlayer(game, userId);
  if (!player) return null;
  return analyzePlan({
    map: parseMap(mapCode),
    zzz: game.zzz,
    history: player.moves || [],
    plan: game['planned-moves'] || [],
    note: game.notes || '',
  });
}

export function checkGame(game, userId, mapCode) {
  const analysis = analyzeGame(game, userId, mapCode);
  return analysis ? analysis.result : null;
}
