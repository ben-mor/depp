// Per game: whose history is shown, and the layer order (manifest: ui, game settings).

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

export function gameSettingsDialog({ gameId, players, myId, onChange }) {
  const settings = layerSettings(gameId, players, myId);
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const list = el('ol', { className: 'layers' });
  const save = () => {
    saveGameSettings(gameId, { ...(getGameSettings(gameId) || {}), ...settings });
    onChange();
    fill();
  };
  // order is the drawing order (bottom first); the list shows the top layer first.
  const move = (id, delta) => {
    const index = settings.order.indexOf(id);
    const target = index + delta;
    if (target < 0 || target >= settings.order.length) return;
    [settings.order[index], settings.order[target]] = [settings.order[target], settings.order[index]];
    save();
  };
  const row = (id) => {
    const player = byId[id];
    const checkbox = el('input', { type: 'checkbox', checked: settings.full[id], id: `full-${id}` });
    checkbox.addEventListener('change', () => {
      settings.full[id] = checkbox.checked;
      save();
    });
    return el(
      'li',
      {},
      el('span', { className: 'swatch', style: { background: `#${player.color}` } }),
      el('span', { className: 'player' }, player.name),
      checkbox,
      el('label', { for: `full-${id}` }, 'Verlauf anzeigen'),
      el('button', { type: 'button', onclick: () => move(id, 1), title: 'Ebene nach oben' }, '▲'),
      el('button', { type: 'button', onclick: () => move(id, -1), title: 'Ebene nach unten' }, '▼'),
    );
  };
  const fill = () => list.replaceChildren(...[...settings.order].reverse().map(row));
  fill();

  const dialog = el(
    'dialog',
    { className: 'game-settings' },
    el('h2', {}, 'Spieleinstellungen'),
    el('p', { className: 'hint' }, 'Reihenfolge der Ebenen: oben in der Liste liegt oben auf der Karte.'),
    list,
    el('form', { method: 'dialog' }, el('button', {}, 'Schließen')),
  );
  dialog.addEventListener('close', () => dialog.remove());
  return dialog;
}
