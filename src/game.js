// Turns a game response from the API into the inputs of the plan check.

import { parseMap } from './map.js';
import { analyzePlan } from './planRepair.js';

// The parsed map of a game. With checkpoints off (`cps: false`), a move may not
// touch a finish field after a start field (rules, issue #3).
export function gameMap(game, code = game.map && game.map.code) {
  const map = parseMap(code);
  return game.cps === false ? { ...map, noCheckpoints: true } : map;
}

export function findPlayer(game, userId) {
  return (game.players || []).find((player) => player.id === userId) || null;
}

// The check with plan-repair: { result, plan, write, hints, changes, label }
// (manifest: plan-repair), or null if the user does not play in this game.
export function analyzeGame(game, userId, mapCode = game.map && game.map.code) {
  const player = findPlayer(game, userId);
  if (!player) return null;
  return analyzePlan({
    map: gameMap(game, mapCode),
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
