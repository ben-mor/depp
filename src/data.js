// Loads a game with its map. Day maps are cached for 24 h; night maps change
// with every move, so their map always comes fresh with the game.

import { cacheGet, cacheSet } from './storage.js';

export async function loadGame(client, gameId) {
  const cached = cacheGet(`map.${gameId}`);
  if (cached && !cached.night) {
    const game = await client.getGame(gameId, false);
    return { ...game, map: { ...game.map, code: cached.code } };
  }
  const game = await client.getGame(gameId, true);
  if (!game.map.night) cacheSet(`map.${gameId}`, { night: 0, code: game.map.code });
  return game;
}
