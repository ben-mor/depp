// D.E.P.P. settings only, never server settings (manifest: ui, settings).

import { el } from './dom.js';
import { getSettings, saveSettings, clearCache, DEFAULT_SETTINGS, NUMBER_SIZE, clampNumberSize } from '../storage.js';

export function settingsScreen() {
  const settings = getSettings();
  const note = el('p', { className: 'hint', role: 'status' });

  const limit = el('input', { type: 'number', id: 'limit', min: 1, max: 500, value: settings.gameLimit });
  limit.addEventListener('change', () => {
    settings.gameLimit = Math.max(1, Math.min(500, Number(limit.value) || DEFAULT_SETTINGS.gameLimit));
    limit.value = settings.gameLimit;
    saveSettings(settings);
    note.textContent = 'Gespeichert.';
  });

  const simple = el('input', { type: 'checkbox', id: 'simple', checked: settings.simpleMap });
  simple.addEventListener('change', () => {
    settings.simpleMap = simple.checked;
    saveSettings(settings);
    note.textContent = 'Gespeichert.';
  });

  const numbers = el('input', { type: 'number', id: 'numbers', min: NUMBER_SIZE.min, max: NUMBER_SIZE.max, value: settings.numberSize });
  numbers.addEventListener('change', () => {
    settings.numberSize = clampNumberSize(numbers.value);
    numbers.value = settings.numberSize;
    saveSettings(settings);
    note.textContent = 'Gespeichert.';
  });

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
    el('div', { className: 'row' }, el('label', { for: 'simple', title: 'Zeigt alle Wände grün.' }, 'Vereinfachte Kartendarstellung'), simple),
    el('div', { className: 'row' }, el('label', { for: 'numbers', title: 'Pixel' }, 'Schriftgröße der Zugnummern'), numbers),
    el('div', { className: 'row' }, el('button', { type: 'button', onclick: emptyCache }, 'Cache leeren')),
    note,
  );
}
