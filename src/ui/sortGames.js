// Rows and sorting of the game list (manifest: ui, game list).

export const NOT_MY_TURN = '–';

export function toRows(games, myId) {
  return games.map((game) => ({
    id: game.id,
    name: game.name,
    dran: game.next && game.next.id === myId ? Number(game.blocked) || 0 : null,
  }));
}

const compare = {
  id: (a, b) => a.id - b.id,
  name: (a, b) => a.name.localeCompare(b.name, 'de'),
  // Highest days first, "not my turn" always last.
  dran: (a, b) => {
    if (a.dran === null && b.dran === null) return 0;
    if (a.dran === null) return 1;
    if (b.dran === null) return -1;
    return b.dran - a.dran;
  },
};

export function sortRows(rows, column, reversed = false) {
  const sorted = [...rows].sort(compare[column]);
  return reversed ? sorted.reverse() : sorted;
}

export const dranText = (row) => (row.dran === null ? NOT_MY_TURN : String(row.dran));
