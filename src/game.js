// Turns a game response from the API into the inputs of the plan check.

import { parseMap } from './map.js';
import { checkPlan } from './planCheck.js';

export function findPlayer(game, userId) {
  return (game.players || []).find((player) => player.id === userId) || null;
}

export function checkGame(game, userId, mapCode = game.map && game.map.code) {
  const player = findPlayer(game, userId);
  if (!player) return null;
  return checkPlan({
    map: parseMap(mapCode),
    zzz: game.zzz,
    history: player.moves || [],
    plan: game['planned-moves'] || [],
  });
}
