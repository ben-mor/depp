// Phase 2 entry point: runs on karopapier.de/spiele/{id} and adds the result of
// the plan check to the status block of the page (manifest: ui, phase 2 output).

import { createClient } from './api/client.js';
import { sameOriginTransport } from './api/transports.js';
import { checkGame } from './game.js';

const CLASS = 'depp-status';
const COLORS = { valid: '#00a000', error: '#ff0000' };

const client = createClient({ transport: sameOriginTransport });
let shown = null; // { gameId, result }

function gameIdFromUrl() {
  const match = location.pathname.match(/\/spiele\/(\d+)/);
  return match ? Number(match[1]) : null;
}

function kindOf(result) {
  if (result.valid) return 'valid';
  return result.valid === false ? 'error' : 'dark';
}

function render() {
  const status = document.getElementById('statusinfo');
  if (!status || !shown || !shown.result) return;
  const kind = kindOf(shown.result);
  let div = status.querySelector(`.${CLASS}`);
  if (div && div.textContent === shown.result.message && div.classList.contains(`depp-${kind}`)) return;
  if (!div) {
    div = document.createElement('div');
    status.append(div);
  }
  div.className = `${CLASS} depp-${kind}`;
  div.style.color = COLORS[kind] || '';
  div.textContent = shown.result.message;
}

async function check(gameId) {
  shown = { gameId, result: null };
  try {
    const [user, game] = await Promise.all([client.checkUser(), client.getGame(gameId, true)]);
    if (!shown || shown.gameId !== gameId) return;
    shown.result = checkGame(game, user.id);
    render();
  } catch (failure) {
    console.log('D.E.P.P.:', failure.message);
  }
}

function onPageChange() {
  const gameId = gameIdFromUrl();
  if (gameId && (!shown || shown.gameId !== gameId)) check(gameId);
  render();
}

new MutationObserver(onPageChange).observe(document.body, { childList: true, subtree: true });
onPageChange();
