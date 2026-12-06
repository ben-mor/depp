// Login screen: the user enters only the API key (manifest: ui, login).

import { el } from './dom.js';

export function loginScreen({ onLogin, message }) {
  const input = el('input', { type: 'password', id: 'key', autocomplete: 'off', required: true });
  const error = el('p', { className: 'error', role: 'alert' }, message || '');
  const submit = async (event) => {
    event.preventDefault();
    error.textContent = '';
    try {
      await onLogin(input.value.trim());
    } catch (failure) {
      error.textContent = failure.message;
    }
  };
  return el(
    'form',
    { className: 'login', onsubmit: submit },
    el('h2', {}, 'Anmelden'),
    el('label', { for: 'key' }, 'API-Key'),
    input,
    el('button', { type: 'submit' }, 'Anmelden'),
    el(
      'p',
      { className: 'hint' },
      'Den Key findest du auf karopapier.de unter ',
      el('code', {}, '/api/key'),
      ', solange du dort angemeldet bist. Der D.E.P.P. speichert nur den Key, nie Name oder Passwort.',
    ),
    error,
  );
}
