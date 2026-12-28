// Loaded by the bookmark into a karopapier.de page (manifest: bookmarklet).
// Adds the "D.E.P.P." switch to the draw settings of a game page; while it is
// on, the D.E.P.P. game view replaces the page's map. The check result always
// goes into the page's status line.

import { createClient } from './api/client.js';
import { sameOriginTransport } from './api/transports.js';
import { checkGame, resultKind } from './game.js';
import { loadGame } from './data.js';
import * as storage from './storage.js';
import { el } from './ui/dom.js';
import { gameView } from './ui/gameView.js';
import { CHECK_COLOR, ERROR_COLOR } from './colors.js';
import { gameIdFromPath, isListPage, pageColors, withColors, creditLine } from './pageData.js';
import { orderWithText } from './pilot.js';
import { parseOrder } from './autopilot.js';
import { deppLimits } from './limits.js';
import { orderForm } from './ui/orderForm.js';
import { createPilot, PILOT_CSS } from './ui/pilotButton.js';
import { createOrderMarks, MARKS_CSS } from './ui/orderMarks.js';
import viewCss from './view.css';

// Set by the build (package.json); 'dev' when run unbundled.
const VERSION = typeof DEPP_VERSION === 'string' ? DEPP_VERSION : 'dev';
const STATUS_CLASS = 'depp-status';
const STATUS_COLORS = { valid: CHECK_COLOR, error: ERROR_COLOR };
const PAGE_CSS = `
.depp-hidden { display: none !important; }
.depp-disabled { opacity: 0.4 !important; pointer-events: none !important; }
.depp-note { position: fixed; right: 1rem; bottom: 1rem; z-index: 2147483647; padding: 0.6rem 0.9rem;
  background: #fff; color: #000; border: 1px solid #339; border-radius: 4px; box-shadow: 1px 2px rgba(0,0,0,.4); }
${PILOT_CSS}
${MARKS_CSS}`;
const SHADOW_CSS = `${viewCss}
:host { display: block; margin: 0.5rem 0; }
h2 { margin: 0.2rem 0; font-size: 1.1rem; }
p { margin: 0.3rem 0; }
label.link-box { margin-left: 0.8rem; cursor: pointer; }
button.link { background: none; border: none; padding: 0; margin-left: 0.8rem; font: inherit; cursor: pointer; text-decoration: underline; color: inherit; }
`;

// Page elements the switch hides or disables (references/spiele/151379).
const HIDE = ['.map-viewport', '.testmode-container', '.js-wiedad'];
const DISABLE_INPUTS = ['.js-size', '.js-border', '.js-faulpelz', '.js-wiedad-box'];
const DISABLE_SPANS = ['.drawlimit'];

const client = createClient({ transport: sameOriginTransport });
const NOT_HERE = 'Öffne ein Spiel oder die Spieleliste, dann hilft dir der D.E.P.P.';

function start() {
  let current = null; // { gameId, state: 'loading' | 'ready' | 'error', game, user, result, error }
  let host = null;
  let shadow = null;
  let shownKey = null; // what the view shows now, to rebuild only on change
  let redraw = null;
  const marks = createOrderMarks(client);
  const pilot = createPilot(client, { onRound: () => isListPage(location.pathname) && marks.refresh(document) });

  document.head.append(el('style', { id: 'depp-page-style' }, PAGE_CSS));

  function note(text) {
    const box = el('div', { className: 'depp-note', role: 'status' }, text);
    document.body.append(box);
    setTimeout(() => box.remove(), 4000);
  }

  let loads = 0;
  async function load(gameId, notice = null) {
    loads += 1;
    current = { gameId, state: 'loading', notice, loaded: loads };
    shownKey = null;
    try {
      const [user, game] = await Promise.all([client.checkUser(), loadGame(client, gameId)]);
      if (current.gameId !== gameId) return;
      current = { gameId, state: 'ready', user, game, result: checkGame(game, user.id), notice, loaded: loads };
    } catch (failure) {
      if (current.gameId !== gameId) return;
      current = { gameId, state: 'error', error: failure };
    }
    shownKey = null;
    update();
  }

  // What the creator allows (manifest: limits): 'check' (the D.E.P.P. as
  // usual; also while loading), 'orders' (#keine-depp-plaene: only the number
  // of moves for the pilot) or 'none' (#keine-deppen).
  function mode() {
    if (!current || current.state !== 'ready') return 'check';
    const limits = deppLimits(current.game);
    return limits.none ? 'none' : limits.noPlans ? 'orders' : 'check';
  }

  // --- status line in #statusinfo, also while the switch is off ---
  function renderStatus() {
    const status = document.getElementById('statusinfo');
    const result = current && current.state === 'ready' && mode() === 'check' ? current.result : null;
    if (!status) return;
    let div = status.querySelector(`.${STATUS_CLASS}`);
    if (!result) {
      if (div) div.remove();
      return;
    }
    const kind = resultKind(result);
    if (div && div.textContent === result.message && div.classList.contains(`depp-${kind}`)) return;
    if (!div) {
      div = document.createElement('div');
      status.append(div);
    }
    div.className = `${STATUS_CLASS} depp-${kind}`;
    div.style.color = STATUS_COLORS[kind] || '';
    div.textContent = result.message;
  }

  // --- the switch ---
  // Depending on mode(): the checkbox and the number size, the order form, or nothing.
  function ensureSwitch() {
    const box = document.querySelector('.drawsettings-container > div');
    if (!box) return;
    const now = mode();
    const key = now === 'orders' ? `orders|${current.gameId}|${current.loaded}` : now;
    const old = box.querySelector('.depp-switch');
    if (old && old.dataset.key !== key) old.remove();
    if (now === 'none') return;
    if (now === 'orders') {
      if (!box.querySelector('.depp-switch')) {
        const order = parseOrder(current.game.notes);
        const gameId = current.gameId;
        const form = orderForm({
          count: order && order.count ? order.count : 0,
          onSave: async (count) => {
            note(await orderWithText(client, gameId, count));
            load(gameId);
          },
        });
        const item = el('span', { className: 'depp-switch', 'data-key': key }, '| ', form, '\n');
        box.insertBefore(item, box.querySelector('.draw-wiedad'));
      }
      return;
    }
    let input = box.querySelector('.js-depp-box');
    if (!input) {
      input = el('input', { type: 'checkbox', className: 'js-depp-box' });
      input.addEventListener('change', () => {
        storage.setActive(input.checked);
        update();
      });
      const item = el(
        'span',
        { className: 'depp-switch', 'data-key': key },
        '| ',
        el('label', { title: 'Dein Ergebener Planungs Prüfer' }, 'D.E.P.P. ', input),
        ' ',
        numberSizeBox(),
        '\n',
      );
      box.insertBefore(item, box.querySelector('.draw-wiedad'));
    }
    input.checked = storage.isActive();
  }

  // Font size of the move numbers on the D.E.P.P. map; kept until changed.
  function numberSizeBox() {
    const { min, max } = storage.NUMBER_SIZE;
    const box = el('input', { type: 'number', min, max, value: storage.getSettings().numberSize, style: { width: '3.5em' } });
    box.addEventListener('change', () => {
      const numberSize = storage.clampNumberSize(box.value);
      box.value = numberSize;
      storage.saveSettings({ ...storage.getSettings(), numberSize });
      if (redraw) redraw();
    });
    return el('label', { title: 'Schriftgröße der Zugnummern auf der Karte des D.E.P.P. (Pixel)' }, 'Zugnummern ', box);
  }

  // --- hiding and disabling the page's own map controls ---
  function applyPage(on) {
    const all = (selectors) => selectors.flatMap((s) => [...document.querySelectorAll(s)]);
    if (!on) {
      document.querySelectorAll('.depp-hidden').forEach((node) => node.classList.remove('depp-hidden'));
      document.querySelectorAll('.depp-disabled').forEach((node) => {
        node.classList.remove('depp-disabled');
        node.removeAttribute('aria-disabled');
      });
      document.querySelectorAll('[data-depp-disabled]').forEach((node) => {
        node.disabled = false;
        delete node.dataset.deppDisabled;
      });
      return;
    }
    const brs = all(['.drawsettings-container']).map((n) => n.previousElementSibling).filter((n) => n && n.tagName === 'BR');
    for (const node of [...all(HIDE), ...brs]) node.classList.add('depp-hidden');
    for (const node of all(DISABLE_SPANS)) {
      node.classList.add('depp-disabled');
      node.setAttribute('aria-disabled', 'true');
    }
    for (const node of all(DISABLE_INPUTS)) {
      if (node.disabled || node.dataset.deppDisabled) continue;
      node.disabled = true;
      node.dataset.deppDisabled = '1';
    }
  }

  // --- the D.E.P.P. view in place of the map ---
  function placeHost() {
    const viewport = document.querySelector('.map-viewport');
    if (!viewport) return false;
    if (!host) {
      host = el('div', { id: 'depp-root' });
      shadow = host.attachShadow({ mode: 'open' });
    }
    if (host.nextElementSibling !== viewport) viewport.parentNode.insertBefore(host, viewport);
    return true;
  }

  function links() {
    return [
      el('button', { type: 'button', className: 'link', onclick: () => current && load(current.gameId) }, 'Aktualisieren'),
      simpleMapBox(),
      el('button', { type: 'button', className: 'link', onclick: forget, title: 'Löscht alles, was der D.E.P.P. hier gespeichert hat, und lädt die Seite neu.' }, 'Vergiss den D.E.P.P.'),
    ];
  }

  // "Vereinfachte Kartendarstellung": all walls green; kept until changed.
  function simpleMapBox() {
    const box = el('input', { type: 'checkbox', checked: storage.getSettings().simpleMap });
    box.addEventListener('change', () => {
      storage.saveSettings({ ...storage.getSettings(), simpleMap: box.checked });
      if (redraw) redraw();
    });
    return el('label', { className: 'link-box', title: 'Zeigt alle Wände grün.' }, box, ' Vereinfachte Kartendarstellung');
  }

  function renderView() {
    const colors = pageColors(document);
    const key = current ? `${current.gameId}|${current.state}|${JSON.stringify(colors)}` : 'none';
    if (key === shownKey) return;
    shownKey = key;
    redraw = null;
    const content = el('div', { className: 'depp' });
    shadow.replaceChildren(el('style', {}, SHADOW_CSS), content);
    if (!current || current.state === 'loading') {
      content.append(el('p', { className: 'hint' }, 'Der D.E.P.P. lädt das Spiel …'));
      return;
    }
    if (current.state === 'error') {
      const text = current.error.status === 401
        ? 'Melde dich bei Karopapier an, dann klick nochmal auf den D.E.P.P.'
        : current.error.message;
      content.append(el('p', { className: 'error', role: 'alert' }, text, links()));
      return;
    }
    const { view, draw } = gameView({
      game: withColors(current.game, colors),
      myId: current.user.id,
      extra: links(),
      client,
      notice: current.notice,
      onRepaired: (text) => load(current.gameId, text),
      onOrder: (count) => order(current.gameId, count),
    });
    content.append(view);
    redraw = draw;
    draw();
  }

  // The autopilot's menu on the map (manifest: autopilot).
  async function order(gameId, count) {
    load(gameId, await orderWithText(client, gameId, count));
  }

  function forget() {
    storage.clearAll();
    location.reload();
  }

  // " und einem D.E.P.P. v0.2.2" after "Präsentiert von: …", the version running now.
  function ensureCredit() {
    const line = creditLine(document);
    if (!line || line.querySelector('.depp-credit')) return;
    line.append(el('span', { className: 'depp-credit' }, ` und einem D.E.P.P. v${VERSION}`));
  }

  let busy = false;
  function update() {
    if (busy) return;
    busy = true;
    try {
      ensureCredit();
      if (isListPage(location.pathname)) {
        pilot.ensure(document);
        marks.ensure(document, location.href);
        return;
      }
      pilot.leave();
      const gameId = gameIdFromPath(location.pathname);
      if (!gameId) return;
      if (!current || current.gameId !== gameId) load(gameId);
      ensureSwitch();
      renderStatus();
      const on = storage.isActive() && mode() === 'check';
      applyPage(on);
      if (on && placeHost()) renderView();
      else if (!on && host) {
        host.remove();
        shownKey = null;
        redraw = null;
      }
    } finally {
      busy = false;
    }
  }

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      update();
    });
  };

  window.depp = {
    toggle() {
      if (isListPage(location.pathname)) return undefined;
      if (!gameIdFromPath(location.pathname)) return note(NOT_HERE);
      storage.setActive(!storage.isActive());
      update();
    },
  };

  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', () => redraw && redraw());
  if (!gameIdFromPath(location.pathname) && !isListPage(location.pathname)) note(NOT_HERE);
  update();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.depp) start();
