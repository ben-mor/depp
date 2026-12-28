// On the list pages: a mark next to every game whose note holds a
// `#depp-fuer-N-zuege` order, so the games without one can be checked without
// waiting for my turn there, and next to every game where the pilot stopped
// for an error (`#depp-gestoppt-…`) (manifest: autopilot, "Marks in the game list").

import { el } from './dom.js';
import { parseOrder, parseStop, stopLabels, movesText } from '../autopilot.js';
import { notesById } from '../pilot.js';
import { ORDER_COLOR, STOP_COLOR } from '../colors.js';

export const MARKS_CSS = `
.depp-order-mark { margin-left: 0.4em; padding: 0 0.3em; border-radius: 0.2em; background: ${ORDER_COLOR}; color: #fff; font-size: 0.8em; white-space: nowrap; }
.depp-order-mark.depp-order-error { background: ${STOP_COLOR}; }
`;

export const markTexts = {
  order: (count) => `D.E.P.P. fährt noch ${movesText(count)}`,
};

// { gameId: text } → Map gameId → { text, error, title? } for the games with
// an order or a stop tag. An order wins over an old stop tag.
export function orderMarks(notes) {
  const marks = new Map();
  for (const [id, note] of Object.entries(notes || {})) {
    const order = parseOrder(note);
    const stop = parseStop(note);
    if (order && order.error) marks.set(String(id), { text: stopLabels.unklar, error: true, title: order.error });
    else if (order) marks.set(String(id), { text: markTexts.order(order.count), error: false });
    else if (stop) {
      const text = stopLabels[stop.kind] || stop.reason || stopLabels.gestoppt;
      marks.set(String(id), { text, error: true, title: stop.reason || null });
    }
  }
  return marks;
}

// The marks of all my games, fresh from the server; null if the notes can't
// be loaded (then the list stays as it is).
export async function loadMarks(client) {
  try {
    const notes = notesById(await client.listNotes());
    return notes ? orderMarks(notes) : null;
  } catch {
    return null;
  }
}

// The mark as a node (the game lists of the page and of the local UI).
export function markNode(mark) {
  return el('span', { className: `depp-order-mark${mark.error ? ' depp-order-error' : ''}`, title: mark.title || null }, mark.text);
}

const sameMark = (node, mark) =>
  node.textContent === mark.text &&
  node.classList.contains('depp-order-error') === mark.error &&
  (node.getAttribute('title') || null) === (mark.title || null);

// The game name links in the page's game tables (not the preview images).
function nameLinks(doc) {
  const root = doc.querySelector('#swup') || doc.body;
  return [...root.querySelectorAll('table a[href^="/spiele/"]')].filter(
    (a) => /^\/spiele\/\d+\/?$/.test(a.getAttribute('href')) && !a.querySelector('img'),
  );
}

// Sets the marks; changes the page only where a mark is missing, wrong or
// stale, so the page's MutationObserver calls end without changes.
export function applyMarks(doc, marks) {
  for (const link of nameLinks(doc)) {
    const id = link.getAttribute('href').match(/\d+/)[0];
    const want = marks.get(id) || null;
    const next = link.nextElementSibling;
    const have = next && next.classList.contains('depp-order-mark') ? next : null;
    if (!want) {
      if (have) have.remove();
    } else if (!have) {
      link.after(markNode(want));
    } else if (!sameMark(have, want)) {
      have.replaceWith(markNode(want));
    }
  }
}

// Loads the notes when a list page is shown (again, after a page change) and
// when `refresh` is called (after a pilot round); in between the marks come
// from what was loaded.
export function createOrderMarks(client) {
  let marks = null;
  let shownFor = null;
  let loading = false;

  async function load(doc) {
    loading = true;
    marks = (await loadMarks(client)) || marks;
    loading = false;
    if (marks) applyMarks(doc, marks);
  }

  return {
    ensure(doc, href) {
      if (href !== shownFor && !loading) {
        shownFor = href;
        load(doc);
      }
      if (marks) applyMarks(doc, marks);
    },
    refresh(doc) {
      if (!loading) load(doc);
    },
  };
}
