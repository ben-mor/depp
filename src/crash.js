// Where the server puts a player after a crash. Copies Didi's original code,
// bug included (manifest: crash, docs/zzz_bei_crash.html).

export function isCrashEntry(entry) {
  return entry.crash === 1 || entry.crash === true;
}

export function isAdminRelocation(entry) {
  return isCrashEntry(entry) && typeof entry.msg === 'string' && entry.msg.includes('versetzt');
}

// history: move entries oldest first, crash entries included, before the crash.
export function resetPoint(history, zzz) {
  const rows = [...history].reverse();
  const maxMoves = rows.length;
  const skip = Math.min(zzz, maxMoves - 1);
  let i = skip;
  let walker = 0;
  let row = rows[0];
  while (i >= 0) {
    row = rows[walker];
    if (isCrashEntry(row)) {
      i = skip + walker + i >= maxMoves ? maxMoves - walker - 1 : i + skip;
    }
    i--;
    walker++;
  }
  return { x: row.x, y: row.y, index: maxMoves - walker };
}
