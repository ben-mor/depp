// D.E.P.P. settings only, never server settings (manifest: ui, settings).

import { el } from './dom.js';
import { getSettings, saveSettings, clearCache, DEFAULT_SETTINGS } from '../storage.js';

const COLOR_LABELS = { wall: 'Wand', floor: 'Boden', grid: 'Gitter', check: 'Häkchen', dark: 'Dunkel' };

export function settingsScreen({ onChange }) {
  const settings = getSettings();
  const note = el('p', { className: 'hint', role: 'status' });
  const save = (text) => {
    saveSettings(settings);
    onChange();
    note.textContent = text;
  };

  const limit = el('input', { type: 'number', id: 'limit', min: 1, max: 500, value: settings.gameLimit });
  limit.addEventListener('change', () => {
    settings.gameLimit = Math.max(1, Math.min(500, Number(limit.value) || DEFAULT_SETTINGS.gameLimit));
    limit.value = settings.gameLimit;
    save('Gespeichert.');
  });

  const colorInputs = Object.entries(COLOR_LABELS).map(([key, label]) => {
    const input = el('input', { type: 'color', id: `color-${key}`, value: settings.colors[key] });
    input.addEventListener('change', () => {
      settings.colors[key] = input.value;
      save('Gespeichert.');
    });
    return { key, input, row: el('div', { className: 'row' }, el('label', { for: `color-${key}` }, label), input) };
  });

  const resetColors = () => {
    settings.colors = { ...DEFAULT_SETTINGS.colors };
    colorInputs.forEach(({ key, input }) => (input.value = settings.colors[key]));
    save('Farben zurückgesetzt.');
  };

  const emptyCache = () => {
    clearCache();
    note.textContent = 'Cache geleert.';
  };

  return el(
    'section',
    { className: 'settings' },
    el('h2', {}, 'Einstellungen'),
    el('p', { className: 'hint' }, 'Nur Einstellungen des D.E.P.P., nicht die von Karopapier.'),
    el('div', { className: 'row' }, el('label', { for: 'limit' }, 'Anzahl Spiele in der Liste'), limit),
    el('h3', {}, 'Farben'),
    colorInputs.map((c) => c.row),
    el(
      'div',
      { className: 'row' },
      el('button', { type: 'button', onclick: resetColors }, 'Farben zurücksetzen'),
      el('button', { type: 'button', onclick: emptyCache }, 'Cache leeren'),
    ),
    note,
  );
}
