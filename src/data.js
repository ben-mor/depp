// Loads a game with its map, always fresh from the server (Ben, 2026-12-29:
// a few loads an hour, not worth a cache that fills the browser's storage).

import { withoutCheckpoints } from './map.js';

// Checkpoints off: their fields are floor (map.withoutCheckpoints), so the
// target list, the border and the finish rule only know the finish.
export const ownMap = (game) =>
  game.cps === false && game.map && game.map.code ? { ...game, map: { ...game.map, code: withoutCheckpoints(game.map.code) } } : game;

export async function loadGame(client, gameId) {
  return ownMap(await client.getGame(gameId, true));
}
