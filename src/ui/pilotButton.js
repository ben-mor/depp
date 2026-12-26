// The button "Lass den D.E.P.P. ans Steuer" on the list pages and the run
// behind it (manifest: autopilot). Lives in the page, not in a shadow root;
// the run survives the page's own page changes (swup) between list pages.

import { el } from './dom.js';
import { runRound, runTexts } from '../pilot.js';
import { getPilotLog, addPilotLog } from '../storage.js';

const ROUND_MS = 2 * 60 * 1000;
const LABEL = 'Lass den D.E.P.P. ans Steuer';

export const PILOT_CSS = `
.depp-pilot { float: right; text-align: right; max-width: 26rem; margin: 0 0 0.5rem 1rem; font-size: 0.9rem; }
.depp-pilot button { font: inherit; padding: 0.3rem 0.7rem; cursor: pointer; }
.depp-pilot button[aria-pressed="true"] { background: #ff6601; color: #fff; border-style: inset; }
.depp-pilot .depp-pilot-status { margin: 0.3rem 0 0; }
.depp-pilot ul { list-style: none; margin: 0.2rem 0 0; padding: 0; opacity: 0.8; }
header > .depp-pilot { float: none; margin: 0 0 0 auto; }
`;

const time = (ms) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export function createPilot(client) {
  let active = false;
  let busy = false;
  let timer = null;
  let release = null;
  let status = '';
  let me = null;
  let box = null;

  function render() {
    if (!box) return;
    const button = el('button', { type: 'button', 'aria-pressed': active ? 'true' : 'false', onclick: toggle }, LABEL);
    const log = getPilotLog().map((e) => el('li', {}, `${time(e.t)} ${e.name}: ${e.text}`));
    box.replaceChildren(
      ...[
        button,
        status ? el('p', { className: 'depp-pilot-status', role: 'status' }, status) : null,
        log.length ? el('ul', {}, log) : null,
      ].filter(Boolean),
    );
  }

  async function round() {
    if (busy || !active) return;
    busy = true;
    try {
      me = me || (await client.checkUser());
      const result = await runRound(client, me);
      for (const entry of result.log) addPilotLog({ t: Date.now(), ...entry });
      if (result.state === 'sulk') {
        stop(runTexts.sulk);
        return;
      }
      status = result.state === 'idle' ? runTexts.idle : `Letzte Runde ${time(Date.now())}.`;
    } catch (error) {
      status = error.status === 401 ? 'Melde dich bei Karopapier an, dann klick nochmal.' : runTexts.failed(error);
    } finally {
      busy = false;
      render();
    }
  }

  function begin() {
    active = true;
    status = 'Der D.E.P.P. schaut nach …';
    render();
    timer = setInterval(round, ROUND_MS);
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
    clearInterval(timer);
    timer = null;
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
