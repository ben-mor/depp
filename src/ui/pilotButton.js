// The button "Lass den D.E.P.P. ans Steuer" on the list pages and the run
// behind it (manifest: autopilot). Lives in the page, not in a shadow root;
// the run survives the page's own page changes (swup) between list pages.

import { el } from './dom.js';
import { runRound, runTexts } from '../pilot.js';
import { getPilotLogView, setPilotLogView } from '../storage.js';
import { getPilotLog, addPilotLog } from '../pilotLog.js';
import { listenForTurns } from '../push.js';
import { ORDER_COLOR, STOP_COLOR } from '../colors.js';

const ROUND_MS = 2 * 60 * 1000;
// After Karopapier's push says "your turn": a round this much later, so a
// burst of events is one round (manifest: autopilot, "Push (turted)").
const PUSH_DELAY_MS = 2000;
const LABEL = 'Lass den D.E.P.P. ans Steuer';
const SHORT_LOG = 10;

// The button "Loganzeige" cycles through the views of the log (Ben, 2026-12-28):
// short: status line and the last 10 entries (as before); all: a floating
// panel with the whole kept log; status: the status line only.
const VIEWS = ['short', 'all', 'status'];
export const logTexts = {
  button: 'Loganzeige',
  views: { short: 'Loganzeige: Status und die letzten Einträge', all: 'Loganzeige: das ganze Log', status: 'Loganzeige: nur der Status' },
  inactive: 'Der D.E.P.P. ist in diesem Tab nicht am Steuer.',
  empty: 'Noch nichts im Log.',
};

export const PILOT_CSS = `
.depp-pilot { float: right; text-align: right; max-width: 26rem; margin: 0 0 0.5rem 1rem; font-size: 0.9rem; }
.depp-pilot button { font: inherit; padding: 0.3rem 0.7rem; cursor: pointer; }
.depp-pilot button[aria-pressed="true"] { background: ${ORDER_COLOR}; color: #fff; border-style: inset; }
.depp-pilot .depp-pilot-status { margin: 0.3rem 0 0; }
.depp-pilot { position: relative; }
.depp-pilot .depp-pilot-buttons { display: flex; gap: 0.3rem; justify-content: flex-end; }
.depp-pilot ul { list-style: none; margin: 0.2rem 0 0; padding: 0; opacity: 0.8; }
.depp-pilot .depp-log-error { color: ${STOP_COLOR}; font-weight: bold; }
.depp-pilot .depp-log-all { position: absolute; right: 0; top: 100%; z-index: 1000; width: min(36rem, 90vw); max-height: 60vh;
  overflow: auto; margin: 0.2rem 0 0; padding: 0.4rem 0.6rem; text-align: left; opacity: 1;
  background: Canvas; color: CanvasText; border: 1px solid GrayText; box-shadow: 1px 2px rgba(0,0,0,.4); }
header > .depp-pilot { float: none; margin: 0 0 0 auto; }
`;

// localStorage 'depp.push' = 'off': no push, polling only (the mock run in
// tests, so nothing connects to Karopapier from there).
const pushOff = () => {
  try {
    return localStorage.getItem('depp.push') === 'off';
  } catch {
    return false;
  }
};

const time = (ms) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

// listen: starts the push listener ({ login, myId, onTurn }) → { close };
// replaceable for tests, null for none.
// onRound: called after every round (the notes may have changed).
export function createPilot(client, { listen = listenForTurns, onRound = null } = {}) {
  let active = false;
  let busy = false;
  let timer = null;
  let release = null;
  let status = '';
  let me = null;
  let box = null;
  let push = null;
  let pushTimer = null;
  let again = false;

  function cycleView() {
    const view = getPilotLogView();
    setPilotLogView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]);
    render();
  }

  // An error line starts with a red ✖.
  const line = (e) =>
    el('li', {}, e.error ? [el('span', { className: 'depp-log-error', 'aria-label': 'Fehler' }, '✖'), ' '] : null, `${time(e.t)} ${e.name}: ${e.text}`);

  function render() {
    if (!box) return;
    const view = VIEWS.includes(getPilotLogView()) ? getPilotLogView() : 'short';
    const buttons = el(
      'div',
      { className: 'depp-pilot-buttons' },
      el('button', { type: 'button', title: logTexts.views[view], onclick: cycleView }, logTexts.button),
      el('button', { type: 'button', 'aria-pressed': active ? 'true' : 'false', onclick: toggle }, LABEL),
    );
    const entries = getPilotLog();
    // The status line: in the status-only view also when the run is off.
    const shown = status || (view === 'status' && !active ? logTexts.inactive : '');
    let log = null;
    if (view === 'short' && entries.length) log = el('ul', {}, entries.slice(0, SHORT_LOG).map(line));
    if (view === 'all') log = el('ul', { className: 'depp-log-all' }, entries.length ? entries.map(line) : el('li', {}, logTexts.empty));
    box.replaceChildren(
      ...[buttons, shown ? el('p', { className: 'depp-pilot-status', role: 'status' }, shown) : null, log].filter(Boolean),
    );
  }

  // The next poll: always ROUND_MS after the last round, whatever started it.
  function schedule() {
    clearTimeout(timer);
    timer = active ? setTimeout(round, ROUND_MS) : null;
  }

  // Karopapier says it is my turn somewhere: a round soon, or right after the
  // running one. The round finds out itself which games to drive.
  function pushed() {
    if (!active) return;
    if (busy) {
      again = true;
      return;
    }
    clearTimeout(pushTimer);
    pushTimer = setTimeout(round, PUSH_DELAY_MS);
  }

  async function round() {
    if (busy || !active) return;
    clearTimeout(pushTimer);
    busy = true;
    try {
      me = me || (await client.checkUser());
      if (!push && listen && !pushOff()) push = listen({ login: me.login, myId: me.id, onTurn: pushed });
      const result = await runRound(client, me);
      if (result.log.length) addPilotLog(result.log.map((entry) => ({ t: Date.now(), ...entry })));
      if (result.state === 'sulk') {
        stop(runTexts.sulk);
        return;
      }
      status = result.state === 'idle' ? runTexts.idle : `Letzte Runde ${time(Date.now())}.`;
    } catch (error) {
      status = error.status === 401 ? 'Melde dich bei Karopapier an, dann klick nochmal.' : runTexts.failed(error);
    } finally {
      busy = false;
      schedule();
      render();
      if (onRound) onRound();
      if (again) {
        again = false;
        pushed();
      }
    }
  }

  function begin() {
    active = true;
    status = 'Der D.E.P.P. schaut nach …';
    render();
    round();
  }

  function start() {
    if (!navigator.locks) return begin();
    navigator.locks.request('depp-pilot', { ifAvailable: true }, (lock) => {
      if (!lock) {
        status = runTexts.otherTab;
        render();
        return undefined;
      }
      begin();
      return new Promise((resolve) => { release = resolve; });
    });
  }

  function stop(text = '') {
    active = false;
    clearTimeout(timer);
    clearTimeout(pushTimer);
    timer = null;
    again = false;
    if (push) push.close();
    push = null;
    if (release) release();
    release = null;
    status = text;
    render();
  }

  function toggle() {
    if (active) stop();
    else start();
  }

  return {
    // Puts the button next to the page heading (again, after a page change);
    // with `container` (the local UI's header) at its end instead.
    ensure(doc, container = null) {
      if (container) {
        box = box || el('div', { className: 'depp-pilot' });
        if (box.parentNode !== container || container.lastElementChild !== box) {
          container.append(box);
          render();
        }
        return;
      }
      const heading = doc.querySelector('#swup h1') || doc.querySelector('h1');
      if (!heading) return;
      if (box && box.isConnected && box.nextElementSibling === heading) return;
      box = box || el('div', { className: 'depp-pilot' });
      heading.parentNode.insertBefore(box, heading);
      render();
    },
    // Left the list pages: the run ends.
    leave() {
      if (active) stop();
      if (box) box.remove();
    },
    get active() {
      return active;
    },
  };
}
