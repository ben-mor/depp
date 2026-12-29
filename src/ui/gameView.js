// One game: status line and the drawn map (manifest: ui, game view).

import { el } from './dom.js';
import { analyzeGame, findPlayer, gameMap, resultKind } from '../game.js';
import { applyRepair, repairTexts } from '../planRepair.js';
import { drawGame, targetColors, dullColors, fieldAtPoint } from '../render.js';
import { parseOrder, menuEntries, menuTexts, orderTarget } from '../autopilot.js';
import { targetStatus, FINISH } from '../targets.js';
import { numberSizeBox, simpleMapBox } from './mapOptions.js';
import { getGameSettings, saveGameSettings, getSettings } from '../storage.js';
import { layerSettings, layerList } from './gameSettings.js';
import { deppLimits, limitTexts } from '../limits.js';
import { orderForm } from './orderForm.js';
import { planContext, nextFields, stopPoint, addMove, createEditor, change, undo, canUndo, redo, isDirty, savePlanning, plannerTexts } from '../planner.js';
import { plain } from '../entries.js';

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

// The menu at a click on the map, planning entries first, the pilot's last
// (Ben, 2026-12-28); closes on a click elsewhere or Esc. entries: { label, run }
// or { label, disabled }.
function mapMenu(entries, left, top, close) {
  const menu = el(
    'ul',
    { className: 'order-menu', role: 'menu', style: { left: `${left}px`, top: `${top}px` } },
    entries.map((entry) =>
      el(
        'li',
        { role: 'menuitem', className: entry.disabled ? 'disabled' : null, 'aria-disabled': entry.disabled ? 'true' : null },
        entry.disabled
          ? entry.label
          : el('button', { type: 'button', onclick: () => { close(); entry.run(); } }, entry.label),
      ),
    ),
  );
  menu.addEventListener('click', (event) => event.stopPropagation());
  return menu;
}

// The planner's buttons (manifest: planner).
function planBar(editor, { onUndo, onRedo, onClear, onSave }, saving) {
  const button = (label, onclick, disabled, title = null) => el('button', { type: 'button', className: 'plan-button', onclick, disabled, title }, label);
  return el(
    'div',
    { className: 'plan-bar' },
    button(plannerTexts.undo, onUndo, !canUndo(editor), 'Strg+Z'),
    button(plannerTexts.redo, onRedo, editor.redo.length === 0, 'Strg+Y'),
    button(plannerTexts.clear, onClear, editor.entries.length === 0),
    button(plannerTexts.save, onSave, saving || !isDirty(editor)),
  );
}

// game.players may carry the colours shown on the page (bookmarklet);
// extra: nodes shown under the title (e.g. the bookmarklet's links);
// client and onRepaired(text): for the plan-repair button and the planner's
// save (both reload the game and show the text); notice: a text shown above
// the status line (e.g. the result of the last repair).
// onOrder(count): the autopilot's menu on the map gives an order of `count`
// moves (0 = take it back); without it there are no pilot entries.
// editor: the planner's state from an earlier view of the same load (so a
// redraw keeps unsaved changes); a new one otherwise.
// mapOptions: the map's display options above the map (local UI; the
// bookmarklet has them next to its switch and in its links).
// Returns { view, draw, editor, isDirty }.
export function gameView({ game, myId, extra = null, client = null, onRepaired = () => {}, notice = null, onOrder: orderGiven = null, editor: given = null, mapOptions = false }) {
  const noticeSlot = el('div');
  const showNotice = (text) => noticeSlot.replaceChildren(text ? el('p', { className: 'repair-notice', role: 'status' }, text) : '');
  showNotice(notice);
  const title = [
    el('h2', {}, `${game.name}`),
    el('p', { className: 'hint' }, `Spiel ${game.id} · Karte ${game.map.name} · ZZZ ${game.zzz}`, extra),
    noticeSlot,
  ];
  const quiet = { draw: () => {}, editor: null, isDirty: () => false };
  // What the creator allows (manifest: limits): no D.E.P.P., or only the order.
  const limits = deppLimits(game);
  if (limits.none) return { ...quiet, view: el('section', { className: 'game' }, title, el('p', { className: 'status' }, limitTexts.none)) };
  if (limits.noPlans) {
    const order = parseOrder(game.notes);
    const form = orderGiven ? el('p', {}, orderForm({ count: order && order.count ? order.count : 0, onSave: orderGiven })) : null;
    return { ...quiet, view: el('section', { className: 'game' }, title, el('p', { className: 'status' }, limitTexts.noPlans), form) };
  }
  const onOrder = limits.noPilot ? null : orderGiven;
  const map = gameMap(game);
  const me = findPlayer(game, myId);
  const base = analyzeGame(game, myId);
  // The planner needs my car and a way to save.
  const planning = Boolean(base && client);
  const context = planning ? planContext(game, myId) : null;
  const editor = given || createEditor(base ? base.plan.map(plain) : []);
  let checked = { plan: game['planned-moves'] || [], note: game.notes || '' };
  let saving = false;
  const dirty = () => planning && isDirty(editor);
  // The check of the plan as edited (the saved one while nothing changed).
  const current = () => (dirty() ? analyzeGame({ ...game, 'planned-moves': editor.entries }, myId) : base);

  const canvas = el('canvas', { 'aria-label': `Karte von Spiel ${game.id}` });
  const area = el('div', { className: 'map-area' }, canvas);
  const statusSlot = el('div');
  const repairSlot = el('div');
  const listSlot = el('div');
  const barSlot = el('div');
  const order = base ? parseOrder(game.notes) : null;
  let analysis = base;
  let next = [];
  let geometry = null;
  let menu = null;
  const closeMenu = () => {
    if (menu) menu.remove();
    menu = null;
  };

  const edit = (entries) => {
    change(editor, entries);
    draw();
  };
  const actions = {
    onUndo: () => { undo(editor); draw(); },
    onRedo: () => { redo(editor); draw(); },
    onClear: () => edit([]),
    onSave: async () => {
      saving = true;
      draw();
      const outcome = await savePlanning({ client, game, myId, entries: editor.entries, checked });
      saving = false;
      if (outcome.status === 'done') return onRepaired(outcome.text);
      if (outcome.fresh) checked = { plan: outcome.fresh['planned-moves'] || [], note: outcome.fresh.notes || '' };
      showNotice(outcome.text);
      draw();
    },
  };

  if (base && (onOrder || planning)) {
    canvas.addEventListener('click', (event) => {
      event.stopPropagation();
      closeMenu();
      if (!geometry) return;
      const { x, y } = fieldAtPoint(geometry, event.offsetX, event.offsetY);
      const entries = [];
      const field = planning ? next.find((f) => f.x === x && f.y === y) : null;
      const pilot = onOrder ? menuEntries(analysis.plan, x, y, Boolean(order && order.count)) : [];
      const plan = () => edit(addMove(context, editor.entries, field));
      // A next field plans at once. Only where the plan also has a point there
      // and the pilot's entries can be clicked (no unsaved changes), the menu
      // offers both, planning first (Ben).
      if (field && (pilot.length === 0 || dirty())) return plan();
      if (field) entries.push({ label: plannerTexts.here, run: plan });
      if (pilot.length && dirty()) entries.push({ label: plannerTexts.saveFirst, disabled: true });
      else entries.push(...pilot.map((entry) => (entry.disabled ? entry : { label: entry.label, run: () => onOrder(entry.count) })));
      if (entries.length === 0) return;
      menu = mapMenu(entries, event.offsetX + 4, event.offsetY + 4, closeMenu);
      area.append(menu);
    });
    canvas.style.cursor = 'pointer';
    document.addEventListener('keydown', (event) => event.key === 'Escape' && closeMenu());
  }

  // Ctrl+Z / Ctrl+Y (also Ctrl+Shift+Z) while the view is shown and no input
  // has the focus; the warning when the page is left with unsaved changes.
  if (planning) {
    const onKey = (event) => {
      if (!view.isConnected) return document.removeEventListener('keydown', onKey);
      if (!(event.ctrlKey || event.metaKey) || /^(INPUT|TEXTAREA|SELECT)$/.test((event.target && event.target.tagName) || '')) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) actions.onUndo();
      else if (key === 'y' || (key === 'z' && event.shiftKey)) actions.onRedo();
      else return;
      event.preventDefault();
    };
    const onLeave = (event) => {
      if (!view.isConnected) return window.removeEventListener('beforeunload', onLeave);
      if (!dirty()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onLeave);
  }

  // Saved per game: { [target]: true (dull) | false (shown) }; default dulls passed ones.
  const hiddenTargets = () => (getGameSettings(game.id) || {}).targets || {};
  const toggle = (id, hide) => {
    const saved = getGameSettings(game.id) || {};
    saveGameSettings(game.id, { ...saved, targets: { ...(saved.targets || {}), [id]: hide } });
    draw();
  };

  const draw = () => {
    analysis = current();
    const result = analysis ? analysis.result : null;
    const plan = analysis ? analysis.plan : [];
    next = planning ? nextFields(context, editor.entries) : [];
    const stop = planning ? stopPoint(context, editor.entries) : null;
    statusSlot.replaceChildren(statusLine(result));
    // The repair belongs to the saved plan: not while it is being changed.
    repairSlot.replaceChildren(dirty() ? '' : repairBox(game, base, client, onRepaired) || '');
    barSlot.replaceChildren(planning ? planBar(editor, actions, saving) : '');
    const target = !dirty() && order && order.count && onOrder ? orderTarget(plan, order.count) : null;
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
      nextFields: next,
      stopPoint: stop,
    });
  };

  const view = el(
    'section',
    { className: 'game' },
    title,
    statusSlot,
    repairSlot,
    listSlot,
    orderLine(order, limits.noPilot ? orderGiven : onOrder, limits.noPilot),
    layerList({ gameId: game.id, players: game.players, myId, onChange: () => draw() }),
    el('div', { className: 'map-tools' }, barSlot, mapOptions ? numberSizeBox(() => draw()) : null, mapOptions ? simpleMapBox(() => draw()) : null),
    area,
  );
  view.addEventListener('click', closeMenu);
  return { view, draw, editor, isDirty: dirty };
}
