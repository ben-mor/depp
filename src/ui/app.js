// Phase 1 app: header, screens and navigation (manifest: ui).

import { el, clear } from './dom.js';
import { loginScreen } from './login.js';
import { gameListScreen } from './gameList.js';
import { gameView } from './gameView.js';
import { logoutDialog } from './logout.js';
import { loadGame } from '../data.js';
import { createPilot, PILOT_CSS } from './pilotButton.js';
import { loadMarks, MARKS_CSS } from './orderMarks.js';
import { orderWithText } from '../pilot.js';
import * as storage from '../storage.js';
import { plannerTexts } from '../planner.js';

export function startApp({ root, client }) {
  const main = el('main');
  const refreshButton = el('button', { type: 'button', hidden: true }, 'Aktualisieren');
  const nav = el(
    'nav',
    { hidden: true },
    el('button', { type: 'button', onclick: () => mayDrop() && showList() }, 'Spieleliste'),
    refreshButton,
    el('button', { type: 'button', onclick: emptyCache, title: 'Löscht die gespeicherten Karten und Spielerdaten (24 Stunden), sonst nichts.' }, 'Cache leeren'),
    el('button', { type: 'button', onclick: () => mayDrop() && askLogout() }, 'Abmelden'),
  );
  const header = el('header', {}, el('h1', { title: 'Dein Ergebener Planungs Prüfer' }, 'D.E.P.P.'), nav);
  root.append(header, main);

  // The autopilot's button, top right in the header while logged in (manifest: autopilot).
  document.head.append(el('style', {}, PILOT_CSS + MARKS_CSS));
  let list = null; // the game list on screen, for new order marks
  const pilot = createPilot(client, { onRound: () => markList() });

  // The order marks in the game list (manifest: autopilot, "Marks in the game
  // list"); without notes the list stays unmarked.
  async function markList() {
    const shown = list;
    if (!shown || !shown.isConnected) return;
    const marks = await loadMarks(client);
    if (marks) shown.setMarks(marks);
  }

  let redraw = null;
  // The planner's unsaved changes in the game on screen: ask before they are lost.
  let unsaved = () => false;
  const mayDrop = () => !unsaved() || window.confirm(plannerTexts.unsaved);
  window.addEventListener('resize', () => redraw && redraw());

  const show = (content, { inGame = false } = {}) => {
    redraw = null;
    unsaved = () => false;
    nav.hidden = !storage.getKey();
    if (storage.getKey() && storage.getUser()) pilot.ensure(document, header);
    else pilot.leave();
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
      list = gameListScreen({ games, myId: storage.getUser().id, onOpen: showGame, onLimit: showList });
      show(list);
      markList();
    });
  }

  function showGame(gameId, notice = null) {
    return guarded(async () => {
      loading(`Lade Spiel ${gameId} …`);
      const game = await loadGame(client, gameId);
      const myId = storage.getUser().id;
      const onOrder = (count) => mayDrop() && orderWithText(client, gameId, count).then((text) => showGame(gameId, text));
      const { view, draw, isDirty } = gameView({ game, myId, client, notice, onRepaired: (text) => showGame(gameId, text), onOrder, mapOptions: true });
      show(view, { inGame: true });
      unsaved = isDirty;
      redraw = draw;
      refreshButton.onclick = () => mayDrop() && showGame(gameId);
      draw();
    });
  }

  // Only the 24 h cache of maps and player data (manifest: storage); the
  // key, the settings and the per-game choices stay.
  function emptyCache(event) {
    storage.clearCache();
    const button = event.currentTarget;
    button.textContent = 'Cache geleert';
    setTimeout(() => { button.textContent = 'Cache leeren'; }, 2000);
  }

  function logout(message) {
    pilot.leave();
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
