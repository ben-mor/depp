// Parses Karopapier map codes and answers what is on a cell.

const FLOOR = 'O';
const START = 'S';
const FINISH = 'F';
const DARK = '.';

export function parseMap(code) {
  const rows = code.replace(/\r/g, '').split('\n');
  while (rows.length > 0 && rows[rows.length - 1] === '') rows.pop();
  const width = Math.max(...rows.map((row) => row.length));
  return { rows, width, height: rows.length };
}

export function charAt(map, x, y) {
  if (y < 0 || y >= map.height || x < 0) return null;
  const char = map.rows[y][x];
  return char === undefined ? null : char;
}

export function fieldAt(map, x, y) {
  const char = charAt(map, x, y);
  if (char === null) return 'wall';
  // P (parc fermé) is where finished players are parked. Nobody drives
  // through it: no real move in 477 games with P touches one. So: wall.
  if (char === FLOOR) return 'floor';
  if (char === START) return 'start';
  if (char === FINISH) return 'finish';
  if (char === DARK) return 'dark';
  if (char >= '1' && char <= '9') return 'checkpoint';
  return 'wall';
}

export function isPassable(map, x, y) {
  const field = fieldAt(map, x, y);
  return field !== 'wall' && field !== 'dark';
}

export function isDark(map, x, y) {
  return fieldAt(map, x, y) === 'dark';
}

export function checkpointOf(map, x, y) {
  return fieldAt(map, x, y) === 'checkpoint' ? charAt(map, x, y) : null;
}
