// Sortable game list (manifest: ui, game list).

import { el, clear } from './dom.js';
import { toRows, sortRows, dranText } from './sortGames.js';
import { markNode } from './orderMarks.js';
import { getSettings, saveSettings, DEFAULT_SETTINGS } from '../storage.js';

const COLUMNS = [
  { key: 'id', title: 'Nummer' },
  { key: 'name', title: 'Name' },
  { key: 'dran', title: 'Dran' },
];

// marks: Map gameId → mark of the games with a D.E.P.P. order or stop (orderMarks.js);
// the returned section's setMarks(marks) shows new ones, keeping the sorting.
// onLimit(): the number of games was changed and saved; loads the list again.
export function gameListScreen({ games, myId, onOpen, marks = new Map(), onLimit = () => {} }) {
  const rows = toRows(games, myId);
  const state = { column: 'dran', reversed: false };
  const body = el('tbody');

  let shown = marks;
  const mark = (id) => {
    const found = shown.get(id);
    return found ? markNode(found) : null;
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
    limitBox(onLimit),
    el('p', { className: 'hint' }, `${rows.length} Spiele. "Dran" zeigt, seit wie vielen Tagen du dran bist.`),
    el('table', { className: 'games' }, el('thead', {}, el('tr', {}, COLUMNS.map(header))), body),
  );
  section.setMarks = (next) => {
    shown = next;
    fill();
  };
  return section;
}

// "Anzahl Spiele in der Liste" at the top of the list; kept until changed.
function limitBox(onLimit) {
  const box = el('input', { type: 'number', min: 1, max: 500, value: getSettings().gameLimit, style: { width: '4.5em' } });
  box.addEventListener('change', () => {
    const gameLimit = Math.max(1, Math.min(500, Math.round(Number(box.value)) || DEFAULT_SETTINGS.gameLimit));
    box.value = gameLimit;
    saveSettings({ ...getSettings(), gameLimit });
    onLimit();
  });
  return el('p', { className: 'list-limit' }, el('label', {}, 'Anzahl Spiele in der Liste ', box));
}
