// All texts of the plan check (manifest: plan-check, messages).

export const messages = {
  valid: () => 'Der D.E.P.P. hat deine Planung für gut befunden.',
  vector: (step, vector) =>
    `Sogar ein D.E.P.P. sieht, dass in Zug ${step} der Vektor ${vector.x},${vector.y} nicht möglich ist.`,
  // move: the app's number of the move after which the crash comes.
  crash: (move) =>
    `Sogar ein D.E.P.P. sieht, dass nach Zug ${move} ein Crash kommt und der Plan am Wiedereinstiegspunkt weitergehen muss.`,
  jump: (step) => `Sogar ein D.E.P.P. sieht, dass du den Sprung in Zug ${step} nicht schaffen kannst.`,
  dark: () => 'Der D.E.P.P. sieht nichts im Dunkeln.',
  none: () => 'Der D.E.P.P. kann den Plan nicht finden.',
};
