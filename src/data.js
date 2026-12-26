// Loads a game with its map. Day maps are cached for 24 h; night maps change
// with every move, so their map always comes fresh with the game.

import { cacheGet, cacheSet } from './storage.js';
import { withoutCheckpoints } from './map.js';

// Checkpoints off: their fields are floor (map.withoutCheckpoints), so the
// target list, the border and the finish rule only know the finish.
export const ownMap = (game) =>
  game.cps === false && game.map && game.map.code ? { ...game, map: { ...game.map, code: withoutCheckpoints(game.map.code) } } : game;

export async function loadGame(client, gameId) {
  const cached = cacheGet(`map.${gameId}`);
  if (cached && !cached.night) {
    const game = await client.getGame(gameId, false);
    return ownMap({ ...game, map: { ...game.map, code: cached.code } });
  }
  const game = await client.getGame(gameId, true);
  if (!game.map.night) cacheSet(`map.${gameId}`, { night: 0, code: game.map.code });
  return ownMap(game);
}
