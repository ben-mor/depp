// One game: status line and the drawn map (manifest: ui, game view).

import { el } from './dom.js';
import { parseMap } from '../map.js';
import { checkGame, findPlayer } from '../game.js';
import { dropPlayed } from '../planCheck.js';
import { drawGame } from '../render.js';
import { getSettings } from '../storage.js';
import { layerSettings } from './gameSettings.js';

function statusLine(result) {
  if (!result) return el('p', { className: 'status' }, 'Du spielst in diesem Spiel nicht mit.');
  const mark = result.valid ? el('span', { className: 'check' }, '✓ ') : null;
  const kind = result.valid ? 'valid' : result.valid === false ? 'error' : 'neutral';
  return el('p', { className: `status status-${kind}` }, mark, result.message);
}

// One tile is as wide and high as "_" in 12pt Arial (about 9 CSS pixels).
// Fixed on purpose: browser zoom makes it bigger or smaller, scrolling does the rest.
function tileSize() {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = '12pt Arial';
  return Math.max(1, Math.round(ctx.measureText('_').width));
}

export function gameView({ game, myId }) {
  const map = parseMap(game.map.code);
  const me = findPlayer(game, myId);
  const result = checkGame(game, myId);
  const canvas = el('canvas', { 'aria-label': `Karte von Spiel ${game.id}` });
  const area = el('div', { className: 'map-area' }, canvas);

  const draw = () => {
    const settings = getSettings();
    const layers = layerSettings(game.id, game.players, myId);
    const byId = Object.fromEntries(game.players.map((p) => [p.id, p]));
    drawGame(canvas, {
      map,
      layers: layers.order.map((id) => ({ player: byId[id], showFull: layers.full[id] })),
      plan: me ? dropPlayed(me.moves || [], game['planned-moves'] || []) : [],
      planResult: result,
      myColor: me ? me.color : '000000',
      colors: settings.colors,
      cellSize: tileSize(),
      pixelRatio: window.devicePixelRatio || 1,
    });
  };

  const view = el(
    'section',
    { className: 'game' },
    el('h2', {}, `${game.name}`),
    el('p', { className: 'hint' }, `Spiel ${game.id} · Karte ${game.map.name} · ZZZ ${game.zzz}`),
    statusLine(result),
    area,
  );
  return { view, draw };
}
