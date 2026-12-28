import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, ApiError } from '../src/api/client.js';
import { loadGame as loadGameData } from '../src/data.js';
import { cacheGet, cacheSet, clearAll, getSettings, saveSettings, clampNumberSize } from '../src/storage.js';
import { loadGame } from './helpers.mjs';

// A fake server: answers from a table of paths, records every call.
function mockTransport(answers) {
  const calls = [];
  const transport = async (path, options) => {
    calls.push({ path, ...options });
    const answer = answers[path];
    if (answer === undefined) return new Response('', { status: 404 });
    if (typeof answer === 'number') return new Response('', { status: answer });
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  return { transport, calls };
}

test('sends the key and the game limit', async () => {
  const { transport, calls } = mockTransport({ '/api/games?mine=1&limit=25': [] });
  const client = createClient({ transport, getKey: () => 'k123' });
  assert.deepEqual(await client.listGames(25), []);
  assert.equal(calls[0].key, 'k123');
  assert.equal(calls[0].method, 'GET');
});

test('401 becomes an ApiError with the German message', async () => {
  const { transport } = mockTransport({ '/api/user/check': 401 });
  const client = createClient({ transport });
  await assert.rejects(client.checkUser(), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 401);
    assert.equal(error.message, 'Der Key ist ungültig.');
    return true;
  });
});

test('network failure and other status codes', async () => {
  const broken = createClient({ transport: async () => { throw new Error('offline'); } });
  await assert.rejects(broken.checkUser(), { status: 0 });
  const { transport } = mockTransport({ '/api/user/check': 500 });
  await assert.rejects(createClient({ transport }).checkUser(), { message: 'Server nicht erreichbar (Status 500).' });
});

test('logout deletes the key with DELETE', async () => {
  const { transport, calls } = mockTransport({ '/api/key': {} });
  await createClient({ transport }).deleteKey();
  assert.equal(calls[0].method, 'DELETE');
});

test('day map is cached, night map is always fetched with the game', async () => {
  clearAll();
  const day = loadGame(152362);
  const { transport, calls } = mockTransport({
    '/api/games/152362?players=1&moves=1&mapcode=1': day,
    '/api/games/152362?players=1&moves=1': { ...day, map: { ...day.map, code: undefined } },
  });
  const client = createClient({ transport });
  await loadGameData(client, 152362);
  const second = await loadGameData(client, 152362);
  assert.deepEqual(calls.map((c) => c.path), [
    '/api/games/152362?players=1&moves=1&mapcode=1',
    '/api/games/152362?players=1&moves=1',
  ]);
  assert.equal(second.map.code, day.map.code);

  const night = loadGame(150844);
  const nightServer = mockTransport({ '/api/games/150844?players=1&moves=1&mapcode=1': night });
  const nightClient = createClient({ transport: nightServer.transport });
  await loadGameData(nightClient, 150844);
  await loadGameData(nightClient, 150844);
  assert.equal(nightServer.calls.length, 2);
  assert.ok(nightServer.calls.every((c) => c.path.endsWith('&mapcode=1')));
});

test('cache entries expire after 24 hours', () => {
  clearAll();
  const now = Date.now();
  cacheSet('x', 42, now);
  assert.equal(cacheGet('x', now + 1000), 42);
  assert.equal(cacheGet('x', now + 25 * 60 * 60 * 1000), null);
});

test('settings default to 25 games', () => {
  clearAll();
  assert.equal(getSettings().gameLimit, 25);
  saveSettings({ gameLimit: 50 });
  assert.equal(getSettings().gameLimit, 50);
});

test('the simplified map is off until switched on, and stays on', () => {
  clearAll();
  assert.equal(getSettings().simpleMap, false);
  saveSettings({ ...getSettings(), simpleMap: true });
  assert.equal(getSettings().simpleMap, true);
  assert.equal(getSettings().gameLimit, 25);
});

test('the move numbers are 3 px until changed, between 1 and 40', () => {
  clearAll();
  assert.equal(getSettings().numberSize, 3);
  saveSettings({ ...getSettings(), numberSize: 12 });
  assert.equal(getSettings().numberSize, 12);
  assert.equal(getSettings().simpleMap, false);
  assert.equal(clampNumberSize(0), 3);
  assert.equal(clampNumberSize('abc'), 3);
  assert.equal(clampNumberSize(99), 40);
  assert.equal(clampNumberSize(-5), 1);
  assert.equal(clampNumberSize('7.6'), 8);
});
