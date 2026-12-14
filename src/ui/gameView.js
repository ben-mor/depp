// One game: status line and the drawn map (manifest: ui, game view).

import { el } from './dom.js';
import { parseMap } from '../map.js';
import { analyzeGame, findPlayer } from '../game.js';
import { applyRepair, repairTexts } from '../planRepair.js';
import { drawGame, targetColors, dullColors } from '../render.js';
import { targetStatus, FINISH } from '../targets.js';
import { getGameSettings, saveGameSettings, getSettings } from '../storage.js';
import { layerSettings, layerList } from './gameSettings.js';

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

const targetName = (id) => (id === FINISH ? 'Ziel' : `CP ${id}`);

const swatch = ([a, b]) =>
  el('span', { className: 'swatch', style: { background: `conic-gradient(${a} 0 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0)` } });

function targetState(target) {
  if (target.passed) return ['erreicht', 'passed'];
  if (target.planned) return ['geplant', 'planned'];
  return ['nicht geplant', 'missing'];
}

// Checkpoints and finish with their state; the checkbox shows or dulls them.
function targetList(targets, onToggle) {
  return el(
    'ul',
    { className: 'targets' },
    targets.map((target) => {
      const [text, kind] = targetState(target);
      const checkbox = el('input', { type: 'checkbox', checked: !target.hidden, title: 'Auf der Karte hervorheben' });
      checkbox.addEventListener('change', () => onToggle(target.id, !checkbox.checked));
      return el(
        'li',
        { className: `target target-${kind}` },
        el('label', {}, checkbox, swatch(target.hidden ? dullColors(target.id) : targetColors(target.id)),
          ` ${targetName(target.id)}: `, el('span', { className: 'target-state' }, text)),
      );
    }),
  );
}

// Plan repair (manifest: plan-repair): its hints, and one button that writes
// only on the click. onDone(text) reloads the game and shows the text.
function repairBox(game, analysis, client, onDone) {
  if (!analysis || analysis.hints.length === 0) return null;
  const hints = analysis.hints.map((hint) => el('p', { className: 'repair-hint' }, hint.text));
  if (!analysis.label || !client) return el('div', { className: 'repair' }, hints);
  const button = el('button', { type: 'button', className: 'repair-button', title: analysis.changes.join('\n') }, analysis.label);
  button.addEventListener('click', async () => {
    button.disabled = true;
    let text;
    try {
      const checked = { plan: game['planned-moves'] || [], note: game.notes || '' };
      const outcome = await applyRepair({ client, gameId: game.id, checked, write: analysis.write });
      text = outcome.status === 'done' ? repairTexts.done(outcome.wrote)
        : outcome.status === 'changed' ? repairTexts.changed()
        : repairTexts.failed(outcome.error, outcome.wrote, outcome.request);
    } catch (error) {
      text = repairTexts.failed(error, []);
    }
    onDone(text);
  });
  return el('div', { className: 'repair' }, hints, button);
}

// game.players may carry the colours shown on the page (bookmarklet);
// extra: nodes shown under the title (e.g. the bookmarklet's links);
// client and onRepaired(text): for the plan-repair button; notice: a text
// shown above the status line (e.g. the result of the last repair).
export function gameView({ game, myId, extra = null, client = null, onRepaired = () => {}, notice = null }) {
  const map = parseMap(game.map.code);
  const me = findPlayer(game, myId);
  const analysis = analyzeGame(game, myId);
  const result = analysis ? analysis.result : null;
  const canvas = el('canvas', { 'aria-label': `Karte von Spiel ${game.id}` });
  const area = el('div', { className: 'map-area' }, canvas);
  const plan = analysis ? analysis.plan : [];
  const listSlot = el('div');

  // Saved per game: { [target]: true (dull) | false (shown) }; default dulls passed ones.
  const hiddenTargets = () => (getGameSettings(game.id) || {}).targets || {};
  const toggle = (id, hide) => {
    const saved = getGameSettings(game.id) || {};
    saveGameSettings(game.id, { ...saved, targets: { ...(saved.targets || {}), [id]: hide } });
    draw();
  };

  const draw = () => {
    const targets = targetStatus(map, me ? me.moves || [] : [], plan, hiddenTargets());
    listSlot.replaceChildren(targetList(targets, toggle));
    const layers = layerSettings(game.id, game.players, myId);
    const byId = Object.fromEntries(game.players.map((p) => [p.id, p]));
    drawGame(canvas, {
      map,
      layers: layers.order.map((id) => ({ player: byId[id], showFull: layers.full[id] })),
      plan,
      targets,
      planResult: result,
      myColor: me ? me.color : '000000',
      cellSize: tileSize(),
      pixelRatio: window.devicePixelRatio || 1,
      simpleMap: getSettings().simpleMap,
    });
  };

  const view = el(
    'section',
    { className: 'game' },
    el('h2', {}, `${game.name}`),
    el('p', { className: 'hint' }, `Spiel ${game.id} · Karte ${game.map.name} · ZZZ ${game.zzz}`, extra),
    notice ? el('p', { className: 'repair-notice', role: 'status' }, notice) : null,
    statusLine(result),
    repairBox(game, analysis, client, onRepaired),
    listSlot,
    layerList({ gameId: game.id, players: game.players, myId, onChange: () => draw() }),
    area,
  );
  return { view, draw };
}
