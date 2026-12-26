// The Karopapier app's save of a plan, as far as known (manifest: plan-repair,
// issue #1; 152453 a–f, 151226): an anchor (plan index >= 1) whose field is at
// some history index i, followed by h[i+1]; the stretch goes on as long as
// each step from one plan entry's field to the next entry was driven, at any
// visit, whatever the vector there (152508-c/d). The stretch is dropped, its last
// entry stays as a restart (0,0). A restart anchor goes too; an ordinary
// anchor stays. A stretch up to the plan end is dropped altogether.
// Used by the tests and by scripts/save-test.mjs, not by the D.E.P.P. itself.

const same = (a, b) => a && b && a.x === b.x && a.y === b.y && a.xv === b.xv && a.yv === b.yv;
// Was the step from the field of `from` to `to` driven (any visit, any vector at `from`)?
const follows = (history, from, to) =>
  Boolean(to) && history.some((at, i) => at.x === from.x && at.y === from.y && same(history[i + 1], to));

export function appSave(history, plan) {
  const out = [];
  for (let j = 0; j < plan.length; j++) {
    const entry = plan[j];
    let m = 0;
    if (j > 0 && follows(history, entry, plan[j + 1])) {
      m = 1;
      while (follows(history, plan[j + m], plan[j + m + 1])) m++;
    }
    if (m > 0) {
      if (!(entry.xv === 0 && entry.yv === 0)) out.push(entry);
      if (j + m === plan.length - 1) break;
      out.push({ ...plan[j + m], xv: 0, yv: 0 });
      j += m;
      continue;
    }
    out.push(entry);
  }
  return out;
}
