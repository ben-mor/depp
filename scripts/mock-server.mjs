// Development only: serves dist/depp.html and answers /api/* from the test
// fixtures, so the UI can be tried without the real server or a real key.
// Any key except "falsch" is accepted. Usage: node scripts/mock-server.mjs

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const PORT = Number(process.env.DEPP_MOCK_PORT || 8053);
const root = new URL('../', import.meta.url);
const fixture = (path) => new URL(`test/fixtures/${path}`, root);

async function answer(url, key) {
  if (key === 'falsch') return { status: 401, body: '' };
  if (url.pathname === '/api/user/check') return { status: 200, file: fixture('user/user_check.json') };
  if (url.pathname === '/api/key') return { status: 200, body: '{}' };
  if (url.pathname === '/api/games') {
    const games = JSON.parse(await readFile(fixture('user/games_mine_1_limit_200.json'), 'utf8'));
    games.unshift({ id: 152362, name: 'Crashtest (Fixture)', next: null, blocked: 0 });
    const limit = Number(url.searchParams.get('limit') || 25);
    return { status: 200, body: JSON.stringify(games.slice(0, limit)) };
  }
  const game = url.pathname.match(/^\/api\/games\/(\d+)$/);
  if (game) return { status: 200, file: fixture(`games/${game[1]}.json`) };
  return { status: 404, body: '' };
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  try {
    if (url.pathname === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return response.end(await readFile(new URL('dist/depp.html', root)));
    }
    const { status, file, body } = await answer(url, request.headers['x-auth-key']);
    const content = file ? await readFile(file) : body;
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(content);
  } catch {
    console.log(`Mock: 404 ${url.pathname}`);
    response.writeHead(404);
    response.end('');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Mock: http://localhost:${PORT}`));
