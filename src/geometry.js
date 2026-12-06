// Exact line-versus-cell test, integer math only.
// A cell (cx, cy) is the open square (cx-0.5, cx+0.5) x (cy-0.5, cy+0.5).
// The segment runs between two cell centres. Touching only an edge or a corner
// does not count as crossing the cell.

// A fraction n/d with d > 0.
function frac(n, d) {
  return d < 0 ? { n: -n, d: -d } : { n, d };
}

function less(a, b) {
  return a.n * b.d < b.n * a.d;
}

function max(a, b) {
  return less(a, b) ? b : a;
}

function min(a, b) {
  return less(a, b) ? a : b;
}

// Parameter range [lo, hi] (as fractions of the segment) inside the open slab
// around cell coordinate c on one axis, or null if the segment never is inside.
function slab(p0, delta, c) {
  if (delta === 0) {
    return p0 === c ? { lo: frac(0, 1), hi: frac(1, 1) } : null;
  }
  const a = frac(2 * c - 1 - 2 * p0, 2 * delta);
  const b = frac(2 * c + 1 - 2 * p0, 2 * delta);
  return less(a, b) ? { lo: a, hi: b } : { lo: b, hi: a };
}

export function crossesCell(from, to, cell) {
  const sx = slab(from.x, to.x - from.x, cell.x);
  const sy = slab(from.y, to.y - from.y, cell.y);
  if (!sx || !sy) return false;
  const lo = max(max(sx.lo, sy.lo), frac(0, 1));
  const hi = min(min(sx.hi, sy.hi), frac(1, 1));
  return less(lo, hi);
}

// All cells the segment crosses, including the start and end cell.
export function cellsOnLine(from, to) {
  const cells = [];
  for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x++) {
    for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y++) {
      if (crossesCell(from, to, { x, y })) cells.push({ x, y });
    }
  }
  return cells;
}
