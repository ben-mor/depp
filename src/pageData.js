// What the bookmarklet reads from the karopapier.de page (manifest: bookmarklet).
// No DOM of its own: takes the document, so tests can pass a stand-in.

import { cssColorToHex } from './colors.js';

// The footer line "Präsentiert von: …" (Karopapier's page), or null.
export function creditLine(doc) {
  return [...doc.querySelectorAll('footer div')].find((div) => div.firstChild?.textContent?.trim().startsWith('Präsentiert von:')) || null;
}

export function gameIdFromPath(pathname) {
  const match = pathname.match(/\/spiele\/(\d+)/);
  return match ? Number(match[1]) : null;
}

// The autopilot's list pages: /spiele/ (with any query) and /dran/.
export const isListPage = (pathname) => /^\/(spiele|dran)\/?$/.test(pathname);

// { name: 'rrggbb' } from the "Farben" cells of the page's player table.
export function pageColors(doc) {
  const colors = {};
  for (const row of doc.querySelectorAll('#playerTable tr.playerTableRow')) {
    const [colorCell, nameCell] = row.cells;
    const color = colorCell && cssColorToHex(colorCell.style.backgroundColor);
    const name = nameCell && nameCell.textContent.trim();
    if (color && name) colors[name] = color;
  }
  return colors;
}

// The game with the players' colours as the page shows them; API colour otherwise.
export const withColors = (game, colors) => ({
  ...game,
  players: game.players.map((p) => (colors[p.name] ? { ...p, color: colors[p.name] } : p)),
});
