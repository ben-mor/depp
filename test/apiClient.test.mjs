import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, ApiError } from '../src/api/client.js';
import { loadGame as loadGameData } from '../src/data.js';
import { clearAll, getSettings, saveSettings, clampNumberSize, tidy, getGameSettings, saveGameSettings, itemNames, readItem, writeItem } from '../src/storage.js';

const names = () => itemNames('').sort();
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

test('every game load brings its map, nothing is cached', async () => {
  clearAll();
  const day = loadGame(152362);
  const { transport, calls } = mockTransport({ '/api/games/152362?players=1&moves=1&mapcode=1': day });
  const client = createClient({ transport });
  await loadGameData(client, 152362);
  const second = await loadGameData(client, 152362);
  assert.deepEqual(calls.map((c) => c.path), Array(2).fill('/api/games/152362?players=1&moves=1&mapcode=1'));
  assert.equal(second.map.code, day.map.code);
  assert.deepEqual(names(), []);
});

test('tidy: the old map cache goes, game settings not seen for 30 days go', () => {
  clearAll();
  const now = Date.UTC(2026, 11, 29, 12);
  const day = 24 * 60 * 60 * 1000;
  writeItem('cache.map.152362', { savedAt: 1, data: { night: 0, code: 'XX' } });
  saveGameSettings(1, { full: {} }, now - 31 * day);
  saveGameSettings(2, { full: {} }, now - 30 * day);
  writeItem('game.3', { full: {} }); // from before `seen`
  saveSettings({ gameLimit: 30 });
  tidy(now);
  assert.deepEqual(names(), ['game.2', 'game.3', 'settings']);
  assert.equal(readItem('game.3').seen, '2026-12-29');
  // Reading the settings marks them as seen today, once a day.
  getGameSettings(2, now);
  assert.equal(readItem('game.2').seen, '2026-12-29');
  tidy(now + 30 * day);
  assert.deepEqual(names(), ['game.2', 'game.3', 'settings']);
  tidy(now + 31 * day);
  assert.deepEqual(names(), ['settings']);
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
