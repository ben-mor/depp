// The font size box for the move numbers on the D.E.P.P. map (manifest: ui):
// next to the bookmarklet's D.E.P.P. checkbox and above the map in the local
// game view, so it can be changed while planning; kept until changed.

import { el } from './dom.js';
import { getSettings, saveSettings, NUMBER_SIZE, clampNumberSize } from '../storage.js';

// onChange(): redraws the map with the new size.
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
