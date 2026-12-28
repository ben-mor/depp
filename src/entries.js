// Small helpers for move and plan entries ({ x, y, xv, yv }), shared by the
// plan check, plan repair and the autopilot.

export const samePlace = (a, b) => a.x === b.x && a.y === b.y;
export const sameMove = (a, b) => samePlace(a, b) && a.xv === b.xv && a.yv === b.yv;
// Vector (0, 0): a crash restart (or the plan's start entry as the app saves it).
export const isRestart = (entry) => entry.xv === 0 && entry.yv === 0;
export const vectorOf = (entry) => ({ x: entry.xv, y: entry.yv });
export const plain = (entry) => ({ x: entry.x, y: entry.y, xv: entry.xv, yv: entry.yv });
// The server sometimes sends numbers as strings.
export const toNumbers = (entry) => ({ x: Number(entry.x), y: Number(entry.y), xv: Number(entry.xv), yv: Number(entry.yv) });

// A plan as one comparable string.
export const planKey = (saved) => JSON.stringify((saved || []).map(toNumbers).map((e) => [e.x, e.y, e.xv, e.yv]));
export const samePlan = (a = [], b = []) => planKey(a) === planKey(b);
