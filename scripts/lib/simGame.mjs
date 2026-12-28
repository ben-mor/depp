// A tiny stand-in for Karopapier's move handling, for the mock server and the
// autopilot tests (manifest: tests). One game JSON, changed in place: start
// field, moves (only if in `possibles`), the crash through showmap.php, the finish
// (parked at (0, rank - 1)).
// Possibles ignore other players.

import { parseMap, fieldAt } from '../../src/map.js';
import { legalMoves } from '../../src/rules.js';
import { resetPoint } from '../../src/crash.js';
import { finishes } from '../../src/autopilot.js';

let clock = Date.parse('2026-12-16T10:00:00Z');
const now = () => {
  clock += 1000;
  return new Date(clock).toISOString().replace('T', ' ').slice(0, 19);
};

const playerOf = (game, id) => game.players.find((p) => p.id === id);

// The moves the server would offer; undefined when a crash is due (as the API).
export function possiblesOf(game, player) {
  const map = parseMap(game.map.code);
  const moves = player.moves || [];
  if (moves.length === 0) {
    const starts = [];
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (fieldAt(map, x, y) === 'start') starts.push({ x, y, xv: 0, yv: 0 });
    return starts;
  }
  const last = moves[moves.length - 1];
  const list = legalMoves(map, last, { x: last.xv, y: last.yv }).map((m) => ({ x: m.x, y: m.y, xv: m.x - last.x, yv: m.y - last.y }));
  return list.length ? list : undefined;
}

function refresh(game, player) {
  player.possibles = possiblesOf(game, player);
  if (player.possibles === undefined) delete player.possibles;
  game.next = { id: player.id, name: player.name };
}

// Returns the HTTP status move.php would answer: 200 or 400.
export function simMove(game, playerId, params) {
  const player = playerOf(game, playerId);
  refresh(game, player);
  const msg = params.movemessage || undefined;
  if (params.startx != null) {
    if ((player.moves || []).length > 0) return 400;
    const x = Number(params.startx);
    const y = Number(params.starty);
    if (!player.possibles.some((p) => p.x === x && p.y === y)) return 400;
    player.moves = [{ x, y, xv: 0, yv: 0, t: now(), ...(msg ? { msg } : {}) }];
  } else {
    const move = { x: Number(params.xpos), y: Number(params.ypos), xv: Number(params.xvec), yv: Number(params.yvec) };
    const ok = (player.possibles || []).some((p) => p.x === move.x && p.y === move.y && p.xv === move.xv && p.yv === move.yv);
    if (!ok) return 400;
    const done = finishes(game, player.moves, move);
    player.moves.push({ ...move, t: now(), ...(msg ? { msg } : {}) });
    // In the finish: parked off the track at (0, rank - 1) (151045-c).
    if (done) {
      player.rank = 1 + game.players.filter((p) => p.status === 'ok' && p.rank > 0).length;
      player.moves.push({ x: 0, y: player.rank - 1, xv: 0, yv: 0, t: now() });
    }
  }
  refresh(game, player);
  return 200;
}

// showmap.php: does a due crash. Returns true if it crashed.
export function simShowmap(game, playerId) {
  const player = playerOf(game, playerId);
  refresh(game, player);
  if (player.possibles || !(player.moves || []).length) return false;
  const point = resetPoint(player.moves, game.zzz);
  const back = player.moves.length - 1 - point.index;
  player.moves.push({ x: point.x, y: point.y, xv: 0, yv: 0, t: now(), msg: `-:KIch werde ${back} Züge zurückgesetztK:-`, crash: 1 });
  player.crashCount = (player.crashCount || 0) + 1;
  refresh(game, player);
  return true;
}
