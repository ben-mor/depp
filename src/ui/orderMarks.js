// On the list pages: a mark next to every game whose note holds a
// `#depp-fuer-N-zuege` order, so the games without one can be checked without
// waiting for my turn there (manifest: autopilot, "Marks in the game list").

import { el } from './dom.js';
import { parseOrder } from '../autopilot.js';
import { notesById } from '../pilot.js';

export const MARKS_CSS = `
.depp-order-mark { margin-left: 0.4em; padding: 0 0.3em; border-radius: 0.2em; background: #ff6601; color: #fff; font-size: 0.8em; white-space: nowrap; }
.depp-order-mark.depp-order-error { background: #c00; }
`;

export const markTexts = {
  order: (count) => `D.E.P.P. fährt noch ${count} ${count === 1 ? 'Zug' : 'Züge'}`,
  error: 'D.E.P.P.: Auftrag unklar',
};

// { gameId: text } → Map gameId → mark text, for the games with an order.
export function orderMarks(notes) {
  const marks = new Map();
  for (const [id, text] of Object.entries(notes || {})) {
    const order = parseOrder(text);
    if (order) marks.set(String(id), order.error ? markTexts.error : markTexts.order(order.count));
  }
  return marks;
}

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
      link.after(el('span', { className: `depp-order-mark${want === markTexts.error ? ' depp-order-error' : ''}` }, want));
    } else if (have.textContent !== want) {
      have.textContent = want;
      have.classList.toggle('depp-order-error', want === markTexts.error);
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
    try {
      const notes = notesById(await client.listNotes());
      if (notes) marks = orderMarks(notes);
    } catch {
      // no marks this time; the page stays as it is
    } finally {
      loading = false;
    }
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
