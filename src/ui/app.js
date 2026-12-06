// Phase 1 app: header, screens and navigation (manifest: ui).

import { el, clear } from './dom.js';
import { loginScreen } from './login.js';
import { gameListScreen } from './gameList.js';
import { gameView } from './gameView.js';
import { gameSettingsDialog } from './gameSettings.js';
import { settingsScreen } from './settings.js';
import { logoutDialog } from './logout.js';
import { loadGame } from '../data.js';
import * as storage from '../storage.js';

export function startApp({ root, client }) {
  const main = el('main');
  const gameSettingsButton = el('button', { type: 'button', hidden: true }, 'Spieleinstellungen');
  const refreshButton = el('button', { type: 'button', hidden: true }, 'Aktualisieren');
  const nav = el(
    'nav',
    { hidden: true },
    el('button', { type: 'button', onclick: () => showList() }, 'Spieleliste'),
    refreshButton,
    gameSettingsButton,
    el('button', { type: 'button', onclick: () => showSettings() }, 'Einstellungen'),
    el('button', { type: 'button', onclick: () => askLogout() }, 'Abmelden'),
  );
  root.append(el('header', {}, el('h1', { title: 'Dein Ergebener Planungs Prüfer' }, 'D.E.P.P.'), nav), main);

  let redraw = null;
  window.addEventListener('resize', () => redraw && redraw());

  const applyColors = () =>
    document.documentElement.style.setProperty('--check', storage.getSettings().colors.check);

  const show = (content, { inGame = false } = {}) => {
    redraw = null;
    applyColors();
    nav.hidden = !storage.getKey();
    gameSettingsButton.hidden = !inGame;
    refreshButton.hidden = !inGame;
    clear(main).append(content);
  };

  const loading = (text) => show(el('p', { className: 'hint' }, text));

  // Runs a server call; a 401 sends the user back to the login.
  const guarded = async (action) => {
    try {
      await action();
    } catch (failure) {
      if (failure.status === 401) return logout(failure.message);
      show(el('p', { className: 'error', role: 'alert' }, failure.message));
    }
  };

  function showLogin(message) {
    show(loginScreen({ onLogin: login, message }));
  }

  async function login(key) {
    storage.setKey(key);
    try {
      const user = await client.checkUser();
      storage.setUser({ id: user.id, login: user.login });
      await showList();
    } catch (failure) {
      storage.clearAll();
      throw failure;
    }
  }

  function showList() {
    return guarded(async () => {
      loading('Lade Spiele …');
      const games = await client.listGames(storage.getSettings().gameLimit);
      show(gameListScreen({ games, myId: storage.getUser().id, onOpen: showGame }));
    });
  }

  function showGame(gameId) {
    return guarded(async () => {
      loading(`Lade Spiel ${gameId} …`);
      const game = await loadGame(client, gameId);
      const myId = storage.getUser().id;
      const { view, draw } = gameView({ game, myId });
      show(view, { inGame: true });
      redraw = draw;
      refreshButton.onclick = () => showGame(gameId);
      gameSettingsButton.onclick = () => {
        const dialog = gameSettingsDialog({ gameId, players: game.players, myId, onChange: draw });
        document.body.append(dialog);
        dialog.showModal();
      };
      draw();
    });
  }

  function showSettings() {
    show(settingsScreen({ onChange: applyColors }));
  }

  function logout(message) {
    storage.clearAll();
    showLogin(message);
  }

  function askLogout() {
    const dialog = logoutDialog({
      onLocal: async () => logout(),
      onServer: async () => {
        await client.deleteKey();
        logout();
      },
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  if (storage.getKey() && storage.getUser()) showList();
  else showLogin();
}
