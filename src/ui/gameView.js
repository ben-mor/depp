// One game: status line and the drawn map (manifest: ui, game view).

import { el } from './dom.js';
import { analyzeGame, findPlayer, gameMap, resultKind } from '../game.js';
import { applyRepair, repairTexts } from '../planRepair.js';
import { drawGame, targetColors, dullColors, fieldAtPoint } from '../render.js';
import { parseOrder, menuEntries, menuTexts, orderTarget } from '../autopilot.js';
import { targetStatus, FINISH } from '../targets.js';
import { getGameSettings, saveGameSettings, getSettings } from '../storage.js';
import { layerSettings, layerList } from './gameSettings.js';
import { deppLimits, limitTexts } from '../limits.js';
import { orderForm } from './orderForm.js';

function statusLine(result) {
  if (!result) return el('p', { className: 'status' }, 'Du spielst in diesem Spiel nicht mit.');
  const mark = result.valid ? el('span', { className: 'check' }, '✓ ') : null;
  const kind = resultKind(result);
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

// The autopilot's order (manifest: autopilot): its line under the checkpoints.
// forbidden (#keine-depp-piloten): a line saying so, and the take-back button
// for an order written anyway.
function orderLine(order, onOrder, forbidden = false) {
  if (forbidden) {
    const takeBack = order && order.count && onOrder
      ? el('button', { type: 'button', className: 'order-button', onclick: () => onOrder(0) }, menuTexts.takeBack)
      : null;
    return el('p', { className: 'order' }, `${limitTexts.noPilot} `, takeBack);
  }
  if (!order || !onOrder) return null;
  if (order.error) return el('p', { className: 'order order-error' }, `Der D.E.P.P. versteht die Notiz nicht: ${order.error}`);
  return el(
    'p',
    { className: 'order' },
    `${menuTexts.left(order.count)} `,
    el('button', { type: 'button', className: 'order-button', onclick: () => onOrder(0) }, menuTexts.takeBack),
  );
}

// The menu at a click on the map; closes on a click elsewhere or Esc.
function orderMenu(entries, left, top, onOrder, close) {
  const menu = el(
    'ul',
    { className: 'order-menu', role: 'menu', style: { left: `${left}px`, top: `${top}px` } },
    entries.map((entry) =>
      el(
        'li',
        { role: 'menuitem', className: entry.disabled ? 'disabled' : null, 'aria-disabled': entry.disabled ? 'true' : null },
        entry.disabled
          ? entry.label
          : el('button', { type: 'button', onclick: () => { close(); onOrder(entry.count); } }, entry.label),
      ),
    ),
  );
  menu.addEventListener('click', (event) => event.stopPropagation());
  return menu;
}

// game.players may carry the colours shown on the page (bookmarklet);
// extra: nodes shown under the title (e.g. the bookmarklet's links);
// client and onRepaired(text): for the plan-repair button; notice: a text
// shown above the status line (e.g. the result of the last repair).
// onOrder(count): the autopilot's menu on the map gives an order of `count`
// moves (0 = take it back); without it there is no menu.
export function gameView({ game, myId, extra = null, client = null, onRepaired = () => {}, notice = null, onOrder: orderGiven = null }) {
  const title = [
    el('h2', {}, `${game.name}`),
    el('p', { className: 'hint' }, `Spiel ${game.id} · Karte ${game.map.name} · ZZZ ${game.zzz}`, extra),
    notice ? el('p', { className: 'repair-notice', role: 'status' }, notice) : null,
  ];
  // What the creator allows (manifest: limits): no D.E.P.P., or only the order.
  const limits = deppLimits(game);
  if (limits.none) return { view: el('section', { className: 'game' }, title, el('p', { className: 'status' }, limitTexts.none)), draw: () => {} };
  if (limits.noPlans) {
    const order = parseOrder(game.notes);
    const form = orderGiven ? el('p', {}, orderForm({ count: order && order.count ? order.count : 0, onSave: orderGiven })) : null;
    return { view: el('section', { className: 'game' }, title, el('p', { className: 'status' }, limitTexts.noPlans), form), draw: () => {} };
  }
  const onOrder = limits.noPilot ? null : orderGiven;
  const map = gameMap(game);
  const me = findPlayer(game, myId);
  const analysis = analyzeGame(game, myId);
  const result = analysis ? analysis.result : null;
  const canvas = el('canvas', { 'aria-label': `Karte von Spiel ${game.id}` });
  const area = el('div', { className: 'map-area' }, canvas);
  const plan = analysis ? analysis.plan : [];
  const listSlot = el('div');
  const order = analysis ? parseOrder(game.notes) : null;
  const target = order && order.count && onOrder ? orderTarget(plan, order.count) : null;
  let geometry = null;
  let menu = null;
  const closeMenu = () => {
    if (menu) menu.remove();
    menu = null;
  };
  if (onOrder && analysis) {
    canvas.addEventListener('click', (event) => {
      event.stopPropagation();
      closeMenu();
      if (!geometry) return;
      const { x, y } = fieldAtPoint(geometry, event.offsetX, event.offsetY);
      const entries = menuEntries(plan, x, y, Boolean(order && order.count));
      if (entries.length === 0) return;
      menu = orderMenu(entries, event.offsetX + 4, event.offsetY + 4, onOrder, closeMenu);
      area.append(menu);
    });
    canvas.style.cursor = 'pointer';
    document.addEventListener('keydown', (event) => event.key === 'Escape' && closeMenu());
  }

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
    geometry = drawGame(canvas, {
      map,
      layers: layers.order.map((id) => ({ player: byId[id], showFull: layers.full[id] })),
      plan,
      targets,
      planResult: result,
      myColor: me ? me.color : '000000',
      cellSize: tileSize(),
      pixelRatio: window.devicePixelRatio || 1,
      simpleMap: getSettings().simpleMap,
      numberSize: getSettings().numberSize,
      orderTarget: target,
    });
  };

  const view = el(
    'section',
    { className: 'game' },
    title,
    statusLine(result),
    repairBox(game, analysis, client, onRepaired),
    listSlot,
    orderLine(order, limits.noPilot ? orderGiven : onOrder, limits.noPilot),
    layerList({ gameId: game.id, players: game.players, myId, onChange: () => draw() }),
    area,
  );
  view.addEventListener('click', closeMenu);
  return { view, draw };
}
