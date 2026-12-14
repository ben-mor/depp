// Per game: whose history is shown, and the layer order (manifest: ui, game view).

import { el } from './dom.js';
import { getGameSettings, saveGameSettings } from '../storage.js';

// Saved settings merged with defaults: own history full, opponents last move only.
export function layerSettings(gameId, players, myId) {
  const saved = getGameSettings(gameId) || {};
  const ids = players.map((p) => p.id);
  const order = (saved.order || []).filter((id) => ids.includes(id));
  for (const id of ids) if (!order.includes(id)) order.push(id);
  const full = {};
  for (const id of ids) full[id] = saved.full && id in saved.full ? saved.full[id] : id === myId;
  return { order, full };
}

// The player list next to the map, always visible. Top of the list = top layer.
export function layerList({ gameId, players, myId, onChange }) {
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const list = el('ol', { className: 'layers', title: 'Oben in der Liste liegt oben auf der Karte.' });
  let settings = layerSettings(gameId, players, myId);

  const save = () => {
    saveGameSettings(gameId, { ...(getGameSettings(gameId) || {}), ...settings });
    onChange();
    fill();
  };
  // order is the drawing order (bottom first).
  const move = (id, delta) => {
    const index = settings.order.indexOf(id);
    const target = index + delta;
    if (target < 0 || target >= settings.order.length) return;
    [settings.order[index], settings.order[target]] = [settings.order[target], settings.order[index]];
    save();
  };
  const row = (id, position, count) => {
    const player = byId[id];
    const checkbox = el('input', { type: 'checkbox', checked: settings.full[id] });
    checkbox.addEventListener('change', () => {
      settings.full[id] = checkbox.checked;
      save();
    });
    return el(
      'li',
      {},
      el('span', { className: 'swatch', style: { background: `#${player.color}` } }),
      el('label', { className: 'player' }, checkbox, ` ${player.name}`),
      el('button', { type: 'button', onclick: () => move(id, 1), title: 'Ebene nach oben', disabled: position === 0 }, '▲'),
      el('button', { type: 'button', onclick: () => move(id, -1), title: 'Ebene nach unten', disabled: position === count - 1 }, '▼'),
    );
  };
  const fill = () => {
    settings = layerSettings(gameId, players, myId);
    const top = [...settings.order].reverse();
    list.replaceChildren(...top.map((id, i) => row(id, i, top.length)));
  };
  fill();
  return el('div', { className: 'layer-box' }, el('span', { className: 'layer-head' }, 'Verlauf:'), list);
}
