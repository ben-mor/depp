// Logout dialog: local only, or also delete the key on the server (manifest: ui, logout).

import { el } from './dom.js';

const WARNING =
  'Achtung: Damit wird der Key ungültig. Alle Programme, die diesen Key benutzen – auch die Karopapier-App – sind danach abgemeldet.';

export function logoutDialog({ onLocal, onServer }) {
  const error = el('p', { className: 'error', role: 'alert' });
  const dialog = el('dialog', { className: 'logout' });
  const run = async (action) => {
    try {
      await action();
      dialog.close();
    } catch (failure) {
      error.textContent = failure.message;
    }
  };
  dialog.append(
    el('h2', {}, 'Abmelden'),
    el('p', {}, 'Alle Daten des D.E.P.P. in diesem Browser werden gelöscht.'),
    el('button', { type: 'button', onclick: () => run(onLocal) }, 'Nur hier abmelden'),
    el('p', { className: 'warning' }, WARNING),
    el('button', { type: 'button', onclick: () => run(onServer) }, 'Key auf dem Server löschen'),
    error,
    el('form', { method: 'dialog' }, el('button', {}, 'Abbrechen')),
  );
  dialog.addEventListener('close', () => dialog.remove());
  return dialog;
}
