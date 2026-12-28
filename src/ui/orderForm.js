// #keine-depp-plaene (manifest: limits): instead of the D.E.P.P.'s map, only
// "D.E.P.P. Züge [n] Speichern". onSave(count) writes the order; 0 removes it.

import { el } from './dom.js';
import { limitTexts } from '../limits.js';

export function orderForm({ count = 0, onSave }) {
  const input = el('input', { type: 'number', min: 0, value: count, className: 'js-depp-moves', style: { width: '4em' } });
  const button = el('button', { type: 'button', className: 'js-depp-save' }, limitTexts.save);
  button.addEventListener('click', () => {
    const value = Math.max(0, Math.floor(Number(input.value)) || 0);
    input.value = value;
    button.disabled = true;
    onSave(value);
  });
  return el('span', { className: 'depp-order-form' }, el('label', { title: limitTexts.ordersTitle }, `${limitTexts.ordersLabel} `, input), ' ', button);
}
