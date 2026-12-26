// Phase 1 only: serves dist/depp.html and forwards /api/* (and the autopilot's
// /move.php and /showmap.php) to Karopapier
// (manifest: proxy). No dependencies.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const PORT = Number(process.env.DEPP_PORT || 8052);
const HOST = '127.0.0.1';
const API = 'https://www.karopapier.de';
const PAGE = new URL('../dist/depp.html', import.meta.url);
const FORWARDED_METHODS = new Set(['GET', 'DELETE']);
// PUT only for the two writes of plan-repair (and the autopilot's note).
const WRITABLE = /^\/api\/(planned-moves|notes)\/\d+$/;
// The autopilot's two page calls (manifest: autopilot), GET only.
const PILOT_PAGES = new Set(['/move.php', '/showmap.php']);
const MAX_BODY = 100_000;

function log(request, status) {
  const path = request.url.split('?')[0];
  console.log(`${new Date().toISOString()} ${request.method} ${path} ${status}`);
}

async function servePage(request, response) {
  try {
    const html = await readFile(PAGE);
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(html);
    log(request, 200);
  } catch {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('dist/depp.html fehlt. Bitte zuerst "npm run build" ausführen.');
    log(request, 500);
  }
}

function forwardHeaders(request) {
  const headers = { 'User-Agent': 'D.E.P.P.' };
  if (request.headers['x-auth-key']) headers['X-Auth-Key'] = request.headers['x-auth-key'];
  if (request.headers['content-type']) headers['Content-Type'] = request.headers['content-type'];
  return headers;
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function forward(request, response) {
  try {
    const body = request.method === 'PUT' ? await readBody(request) : undefined;
    const upstream = await fetch(API + request.url, { method: request.method, headers: forwardHeaders(request), body });
    const answer = Buffer.from(await upstream.arrayBuffer());
    response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'application/json' });
    response.end(answer);
    log(request, upstream.status);
  } catch {
    response.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Karopapier nicht erreichbar.');
    log(request, 502);
  }
}

function notFound(request, response) {
  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end('Nicht gefunden.');
  log(request, 404);
}

const server = createServer((request, response) => {
  const path = request.url.split('?')[0];
  if (request.method === 'GET' && (path === '/' || path === '/index.html')) return servePage(request, response);
  if (path.startsWith('/api/') && FORWARDED_METHODS.has(request.method)) return forward(request, response);
  if (request.method === 'PUT' && WRITABLE.test(path)) return forward(request, response);
  if (request.method === 'GET' && PILOT_PAGES.has(path)) return forward(request, response);
  return notFound(request, response);
});

server.listen(PORT, HOST, () => console.log(`D.E.P.P. läuft auf http://localhost:${PORT}`));
