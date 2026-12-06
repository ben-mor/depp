// All texts of the plan check (manifest: plan-check, messages).

export const messages = {
  valid: () => 'Der D.E.P.P. hat deine Planung für gut befunden.',
  vector: (step, vector) =>
    `Sogar ein D.E.P.P. sieht, dass in Zug ${step} der Vektor ${vector.x},${vector.y} nicht möglich ist.`,
  crash: (step) =>
    `Sogar ein D.E.P.P. sieht, dass Zug ${step} ein Crash ist und Zug ${step + 1} am Wiedereinstiegspunkt starten muss.`,
  jump: (step) => `Sogar ein D.E.P.P. sieht, dass du den Sprung in Zug ${step} nicht schaffen kannst.`,
  dark: () => 'Der D.E.P.P. sieht nichts im Dunkeln.',
  none: () => 'Der D.E.P.P. kann den Plan nicht finden.',
};
