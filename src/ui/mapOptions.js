// The D.E.P.P. map's display options (manifest: ui): next to the bookmarklet's
// switch and links, and above the map in the local game view, so they can be
// changed while planning; kept until changed.

import { el } from './dom.js';
import { getSettings, saveSettings, NUMBER_SIZE, clampNumberSize } from '../storage.js';

// The font size of the move numbers. onChange(): redraws the map.
export function numberSizeBox(onChange = () => {}) {
  const box = el('input', { type: 'number', min: NUMBER_SIZE.min, max: NUMBER_SIZE.max, value: getSettings().numberSize, style: { width: '3.5em' } });
  box.addEventListener('change', () => {
    const numberSize = clampNumberSize(box.value);
    box.value = numberSize;
    saveSettings({ ...getSettings(), numberSize });
    onChange();
  });
  return el('label', { title: 'Schriftgröße der Zugnummern auf der Karte des D.E.P.P. (Pixel)' }, 'Zugnummern ', box);
}

// "Vereinfachte Kartendarstellung": all walls green. onChange(): redraws the map.
export function simpleMapBox(onChange = () => {}, className = null) {
  const box = el('input', { type: 'checkbox', checked: getSettings().simpleMap });
  box.addEventListener('change', () => {
    saveSettings({ ...getSettings(), simpleMap: box.checked });
    onChange();
  });
  return el('label', { className, title: 'Zeigt alle Wände grün.' }, box, ' Vereinfachte Kartendarstellung');
}
