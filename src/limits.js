// What the game's creator allows the D.E.P.P. (manifest: limits). Tags in the
// game's `comment` (the "Bemerkung" when the game is created; Ben, 2026-12-28):
//   #keine-deppen        no D.E.P.P. at all: no checker, no planner, no pilot
//   #keine-depp-piloten  no pilot: checker and planner only
//   #keine-depp-plaene   no checker and no planner: the game page only asks how
//                        many moves the pilot may drive, and the pilot drives
//                        the app's plan blindly
// Tactical crashes and the start direction are social rules: not enforced.

const has = (comment, tag) => new RegExp(`#${tag}(?![\\w-])`, 'i').test(comment || '');

// { none, noPilot, noPlans }; `none` implies the other two.
export function deppLimits(game) {
  const comment = (game && game.comment) || '';
  const none = has(comment, 'keine-deppen');
  return {
    none,
    noPilot: none || has(comment, 'keine-depp-piloten'),
    noPlans: none || has(comment, 'keine-depp-plaene'),
  };
}

export const limitTexts = {
  none: 'In diesem Spiel will der Spielersteller keine D.E.P.P.en (#keine-deppen).',
  noPilot: 'In diesem Spiel darf der D.E.P.P. nicht ans Steuer (#keine-depp-piloten).',
  noPlans: 'In diesem Spiel will der Spielersteller keine D.E.P.P.-Pläne (#keine-depp-plaene). Der D.E.P.P. prüft hier nichts und fährt nur die Planung der App, bis der Server einen Zug ablehnt.',
  ordersLabel: 'D.E.P.P. Züge',
  ordersTitle: 'Wie viele Züge darf der D.E.P.P. fahren? 0 = gar keine.',
  save: 'Speichern',
};
