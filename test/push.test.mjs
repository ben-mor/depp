import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listenForTurns, turnIn, PUSH_URL } from '../src/push.js';

const ME = 3348;
// What turted sent during Ben's probe on 152503 (three bots and Ben).
const probe = readFileSync(new URL('./fixtures/turted/152503-probe.jsonl', import.meta.url), 'utf8')
  .trim().split('\n').map((line) => JSON.parse(line));
const incoming = probe.filter((r) => r.dir === 'in').map((r) => r.frame);

// A WebSocket that records what is sent and lets the test feed frames.
function fakeSockets() {
  const made = [];
  class FakeSocket {
    constructor(url) {
      this.url = url;
      this.sent = [];
      this.readyState = 1;
      made.push(this);
    }
    send(frame) { this.sent.push(frame); }
    close() { this.readyState = 3; }
    feed(frame) { this.onmessage({ data: frame }); }
    drop() { this.readyState = 3; this.onclose(); }
  }
  return { FakeSocket, made };
}

// Timers the test runs by hand.
function fakeTimers() {
  const pending = [];
  return {
    pending,
    setTimeout: (f, ms) => { pending.push({ f, ms, kind: 'timeout' }); return pending.length; },
    clearTimeout: () => {},
    setInterval: (f, ms) => { pending.push({ f, ms, kind: 'interval' }); return pending.length; },
    clearInterval: () => {},
  };
}

test('turnIn: yourTurn, or otherMoved with me as next', () => {
  assert.equal(turnIn('yourTurn', { gid: 152503 }, ME), 152503);
  assert.equal(turnIn('otherMoved', { gid: 152503, nextId: ME }, ME), 152503);
  assert.equal(turnIn('otherMoved', { gid: 152503, nextId: 410 }, ME), null);
  assert.equal(turnIn('youMoved', { gid: 152503 }, ME), null);
  assert.equal(turnIn('anyOtherMoved', { gid: 1, nextId: ME }, ME), null);
});

test('the probe replayed: IDENT with the login, a turn for every "my turn"', () => {
  const { FakeSocket, made } = fakeSockets();
  const timers = fakeTimers();
  const turns = [];
  listenForTurns({ login: 'Ben Mor', myId: ME, onTurn: (gid) => turns.push(gid), WebSocketImpl: FakeSocket, timers });
  const ws = made[0];
  assert.equal(ws.url, PUSH_URL);
  for (const frame of incoming) ws.feed(frame);
  assert.deepEqual(ws.sent, ['42["IDENT",{"username":"Ben Mor"}]'], 'only IDENT, no JOIN');
  // 20:18:41 and 20:19:01: yourTurn plus otherMoved with nextId 3348 each.
  assert.deepEqual(turns, [152503, 152503, 152503, 152503]);
  const ping = timers.pending.find((t) => t.kind === 'interval');
  assert.equal(ping.ms, 25000);
  ping.f();
  assert.equal(ws.sent.at(-1), '2');
});

test('reconnects after a drop with growing delay, not after close()', () => {
  const { FakeSocket, made } = fakeSockets();
  const timers = fakeTimers();
  const listener = listenForTurns({ login: 'Ben Mor', myId: ME, onTurn: () => {}, WebSocketImpl: FakeSocket, timers });
  made[0].drop();
  const first = timers.pending.at(-1);
  assert.equal(first.ms, 1000);
  first.f();
  assert.equal(made.length, 2);
  made[1].drop();
  assert.equal(timers.pending.at(-1).ms, 5000);
  listener.close();
  const before = timers.pending.length;
  made[1].onclose();
  assert.equal(timers.pending.length, before, 'no retry once closed');
});

test('garbage frames are ignored', () => {
  const { FakeSocket, made } = fakeSockets();
  const turns = [];
  listenForTurns({ login: 'x', myId: ME, onTurn: (g) => turns.push(g), WebSocketImpl: FakeSocket, timers: fakeTimers() });
  for (const frame of ['0nojson', '42notjson', '42["EVENT",null]', '6', '']) made[0].feed(frame);
  assert.deepEqual(turns, []);
});
