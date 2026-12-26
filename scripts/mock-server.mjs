// Development only: serves dist/depp.html and answers /api/* from the test
// fixtures, so the UI can be tried without the real server or a real key.
// Any key except "falsch" is accepted. Usage: node scripts/mock-server.mjs
// For the bookmarklet: /spiele/{id} serves the saved game page
// references/spiele/151379 (for any fixture game), /pages/* serves dist/pages/.
// Plan repair: PUT /api/planned-moves/{id} and /api/notes/{id} are kept in
// memory (logged) and served with the game. GET /mock/plan/{name} loads the
// fixture plan (and its snapshot, if any) as the game's state, e.g. 152393-b.
// Autopilot: /spiele/ and /dran/ serve the saved list pages; /move.php and
// /showmap.php change the in-memory game (scripts/lib/simGame.mjs);
// GET /mock/live/{name}?plan=x,y,xv,yv;… loads test/fixtures/live/{name}.json
// with that plan as the state of its game, e.g. 152454-16-stand.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { simMove, simShowmap } from './lib/simGame.mjs';

const PORT = Number(process.env.DEPP_MOCK_PORT || 8053);
const root = new URL('../', import.meta.url);
const fixture = (path) => new URL(`test/fixtures/${path}`, root);

const games = new Map(); // id -> game JSON changed by /mock/plan, /mock/live, a PUT or a move
const ME = 3348; // test/fixtures/user/user_check.json

async function gameJson(id) {
  if (!games.has(id)) games.set(id, JSON.parse(await readFile(fixture(`games/${id}.json`), 'utf8')));
  return games.get(id);
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function answer(url, key, request) {
  if (key === 'falsch') return { status: 401, body: '' };
  if (url.pathname === '/api/user/check') return { status: 200, file: fixture('user/user_check.json') };
  if (url.pathname === '/api/key') return { status: 200, body: '{}' };
  if (url.pathname === '/api/notes') {
    return { status: 200, body: JSON.stringify([...games.entries()].filter(([, g]) => g.notes).map(([id, g]) => ({ id: Number(id), text: g.notes }))) };
  }
  if (url.pathname === '/api/games') {
    const list = JSON.parse(await readFile(fixture('user/games_mine_1_limit_200.json'), 'utf8'));
    list.unshift({ id: 152362, name: 'Crashtest (Fixture)', next: null, blocked: 0 });
    for (const [id, g] of games) if (!list.some((x) => String(x.id) === id)) list.unshift({ id: Number(id), name: g.name, next: g.next, blocked: 0 });
    for (const x of list) if (games.has(String(x.id))) x.next = games.get(String(x.id)).next;
    const games2 = list;
    const limit = Number(url.searchParams.get('limit') || 25);
    return { status: 200, body: JSON.stringify(games2.slice(0, limit)) };
  }
  const game = url.pathname.match(/^\/api\/games\/(\d+)$/);
  if (game) return { status: 200, body: JSON.stringify(await gameJson(game[1])) };
  const write = url.pathname.match(/^\/api\/(planned-moves|notes)\/(\d+)$/);
  if (write && request.method === 'PUT') {
    const body = JSON.parse(await readBody(request));
    const target = await gameJson(write[2]);
    if (write[1] === 'notes') target.notes = body.text;
    else target['planned-moves'] = body.map((e) => ({ x: Number(e.x), y: Number(e.y), xv: Number(e.xv), yv: Number(e.yv) }));
    console.log(`Mock: PUT ${url.pathname}`, JSON.stringify(body).slice(0, 200));
    return { status: 200, body: '{}' };
  }
  if (url.pathname === '/move.php' || url.pathname === '/showmap.php') {
    const id = url.searchParams.get('GID');
    const target = await gameJson(id);
    const params = Object.fromEntries(url.searchParams);
    if (url.pathname === '/showmap.php') {
      const crashed = simShowmap(target, ME);
      console.log(`Mock: showmap ${id}${crashed ? ' → AUAAAA!' : ''}`);
      return { status: 200, body: crashed ? 'AUAAAA!' : 'Karte', type: 'text/html' };
    }
    const status = simMove(target, ME, params);
    console.log(`Mock: move.php ${url.search} → ${status}`);
    return { status, body: status === 200 ? 'Danke. Zum Spiel zurück' : 'Nenene, Du Schummler', type: 'text/html' };
  }
  const liveState = url.pathname.match(/^\/mock\/live\/((\d+)-[\w-]+)$/);
  if (liveState) {
    const base = JSON.parse(await readFile(fixture(`live/${liveState[1]}.json`), 'utf8'));
    const planText = url.searchParams.get('plan') || '';
    base['planned-moves'] = planText.split(';').filter(Boolean).map((e) => {
      const [x, y, xv, yv] = e.split(',').map(Number);
      return { x, y, xv, yv };
    });
    base.notes = url.searchParams.get('note') || '';
    base.next = { id: ME, name: 'Ben Mor' };
    games.set(liveState[2], base);
    return { status: 200, body: JSON.stringify({ loaded: liveState[1], plan: base['planned-moves'].length }) };
  }
  const plan = url.pathname.match(/^\/mock\/plan\/((\d+)-[a-z])$/);
  if (plan) {
    const snapshot = fixture(`snapshots/${plan[1]}.json`);
    const base = JSON.parse(await readFile(snapshot, 'utf8').catch(() => readFile(fixture(`games/${plan[2]}.json`), 'utf8')));
    base['planned-moves'] = JSON.parse(await readFile(fixture(`plans/${plan[1]}.json`), 'utf8'));
    base.notes = url.searchParams.get('note') || '';
    games.set(plan[2], base);
    return { status: 200, body: JSON.stringify({ loaded: plan[1] }) };
  }
  return { status: 404, body: '' };
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  try {
    if (url.pathname === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return response.end(await readFile(new URL('dist/depp.html', root)));
    }
    const list = { '/spiele/': 'references/spiele/_', '/spiele': 'references/spiele/_', '/dran/': 'references/dran', '/dran': 'references/dran' }[url.pathname];
    if (list) {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return response.end(await readFile(new URL(list, root)));
    }
    if (/^\/spiele\/\d+$/.test(url.pathname)) {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return response.end(await readFile(new URL('references/spiele/151379', root)));
    }
    const page = url.pathname.match(/^\/pages\/([\w.-]+)$/);
    if (page) {
      const type = page[1].endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8';
      const content = await readFile(new URL(`dist/pages/${page[1]}`, root));
      response.writeHead(200, { 'Content-Type': `${type}`, 'Access-Control-Allow-Origin': '*' });
      return response.end(content);
    }
    const { status, file, body, type } = await answer(url, request.headers['x-auth-key'], request);
    const content = file ? await readFile(file) : body;
    response.writeHead(status, { 'Content-Type': type || 'application/json' });
    response.end(content);
  } catch {
    console.log(`Mock: 404 ${url.pathname}`);
    response.writeHead(404);
    response.end('');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Mock: http://localhost:${PORT}`));
