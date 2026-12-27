// Sortable game list (manifest: ui, game list).

import { el, clear } from './dom.js';
import { toRows, sortRows, dranText } from './sortGames.js';
import { markTexts } from './orderMarks.js';

const COLUMNS = [
  { key: 'id', title: 'Nummer' },
  { key: 'name', title: 'Name' },
  { key: 'dran', title: 'Dran' },
];

// marks: Map gameId → text of the games with a D.E.P.P. order (orderMarks.js);
// the returned section's setMarks(marks) shows new ones, keeping the sorting.
export function gameListScreen({ games, myId, onOpen, marks = new Map() }) {
  const rows = toRows(games, myId);
  const state = { column: 'dran', reversed: false };
  const body = el('tbody');

  let shown = marks;
  const mark = (id) => {
    const text = shown.get(id);
    if (!text) return null;
    return el('span', { className: `depp-order-mark${text === markTexts.error ? ' depp-order-error' : ''}` }, text);
  };

  const fill = () => {
    clear(body);
    for (const row of sortRows(rows, state.column, state.reversed)) {
      body.append(
        el(
          'tr',
          { tabindex: 0, onclick: () => onOpen(row.id), onkeydown: (e) => e.key === 'Enter' && onOpen(row.id) },
          el('td', { className: 'number' }, row.id),
          el('td', {}, row.name, mark(String(row.id))),
          el('td', { className: 'number' }, dranText(row)),
        ),
      );
    }
  };

  const header = (column) => {
    const sortBy = () => {
      state.reversed = state.column === column.key ? !state.reversed : false;
      state.column = column.key;
      fill();
    };
    return el('th', {}, el('button', { type: 'button', className: 'link', onclick: sortBy }, column.title));
  };

  fill();
  const section = el(
    'section',
    {},
    el('h2', {}, 'Spieleliste'),
    el('p', { className: 'hint' }, `${rows.length} Spiele. "Dran" zeigt, seit wie vielen Tagen du dran bist.`),
    el('table', { className: 'games' }, el('thead', {}, el('tr', {}, COLUMNS.map(header))), body),
  );
  section.setMarks = (next) => {
    shown = next;
    fill();
  };
  return section;
}
