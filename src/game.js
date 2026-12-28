// Turns a game response from the API into the inputs of the plan check.

import { parseMap } from './map.js';
import { analyzePlan } from './planRepair.js';

// The parsed map of a game. With checkpoints off (`cps: false`), a move may not
// touch a finish field after a start field (rules, issue #3).
export function gameMap(game) {
  const map = parseMap(game.map.code);
  return game.cps === false ? { ...map, noCheckpoints: true } : map;
}

export function findPlayer(game, userId) {
  return (game.players || []).find((player) => player.id === userId) || null;
}

// The check with plan-repair: { result, plan, write, hints, changes, label }
// (manifest: plan-repair), or null if the user does not play in this game.
export function analyzeGame(game, userId) {
  const player = findPlayer(game, userId);
  if (!player) return null;
  return analyzePlan({
    map: gameMap(game),
    zzz: game.zzz,
    history: player.moves || [],
    plan: game['planned-moves'] || [],
    note: game.notes || '',
  });
}

// 'valid', 'error' or 'neutral' (dark, no plan): the colour of the status line.
export const resultKind = (result) => (result.valid ? 'valid' : result.valid === false ? 'error' : 'neutral');

export function checkGame(game, userId) {
  const analysis = analyzeGame(game, userId);
  return analysis ? analysis.result : null;
}
