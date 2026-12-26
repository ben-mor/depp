// Manual only: listens to Karopapier's push service "turted" and prints what
// arrives, to learn what the autopilot could wake on (manifest: autopilot,
// "Push (turted)"). Sends nothing but the handshake, IDENT and JOIN; makes no
// moves, needs no key.
//
// What the page does (samples/page/app/Karo.js and 305.js, module 8977):
// socket.io client (2.x, Engine.IO 3) to appOptions.turtedHost
// https://papa.karopapier.de/, path /socket.io; emit IDENT {username: login},
// JOIN {channel: "karochat"} and {channel: "livelog"}; the server emits
// EVENT {event, payload}: otherMoved (games of the identified user), anyOtherMoved
// (livelog, all games), CHAT:MESSAGE, msg.
//
// Every frame goes to samples/turted/probe-<time>.jsonl (not in git).
// Usage: node scripts/turted-probe.mjs "Ben Mor" [minutes=10] [--livelog] [--eio=4]
//   --livelog  also join "livelog" (moves of all games; only counted on screen)
//   --eio=4    try Engine.IO 4 if the server refuses 3

import { mkdir, appendFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const login = args.find((a) => !a.startsWith('--') && Number.isNaN(Number(a)));
const minutes = Number(args.find((a) => !a.startsWith('--') && !Number.isNaN(Number(a))) || 10);
const livelog = args.includes('--livelog');
const eio = args.includes('--eio=4') ? 4 : 3;
if (!login) {
  console.error('Login fehlt. Beispiel: node scripts/turted-probe.mjs "Ben Mor" 10');
  process.exit(1);
}

const URL_ = `wss://papa.karopapier.de/socket.io/?EIO=${eio}&transport=websocket`;
const OUT = new URL('../samples/turted/', import.meta.url);
await mkdir(OUT, { recursive: true });
const file = new URL(`probe-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`, OUT);
const stamp = () => new Date().toLocaleTimeString('de-DE');
const save = (dir, frame) => appendFile(file, `${JSON.stringify({ t: new Date().toISOString(), dir, frame })}\n`);

console.log(`${stamp()} verbinde ${URL_} als "${login}", ${minutes} Minuten. Mitschnitt: samples/turted/${file.pathname.split('/').pop()}`);
const ws = new WebSocket(URL_);
let ping = null;
let others = 0;

const send = (frame) => {
  save('out', frame);
  ws.send(frame);
};
const emit = (name, data) => send(`42${JSON.stringify([name, data])}`);

ws.addEventListener('open', () => console.log(`${stamp()} WebSocket offen`));
ws.addEventListener('error', (e) => console.log(`${stamp()} Fehler: ${e.message || e.type}`));
ws.addEventListener('close', (e) => {
  console.log(`${stamp()} geschlossen (Code ${e.code}${e.reason ? `, ${e.reason}` : ''})`);
  clearInterval(ping);
  process.exit(0);
});

ws.addEventListener('message', ({ data }) => {
  const frame = String(data);
  save('in', frame);
  const type = frame[0];
  if (type === '0') {
    // Engine.IO open: {sid, pingInterval, pingTimeout, upgrades}
    const open = JSON.parse(frame.slice(1));
    console.log(`${stamp()} Engine.IO offen: pingInterval ${open.pingInterval} ms`);
    if (eio === 3) ping = setInterval(() => send('2'), open.pingInterval);
    if (eio === 4) send('40');
    return;
  }
  if (type === '2') return send('3'); // Engine.IO 4: the server pings
  if (type === '3') return; // Engine.IO 3: pong
  if (frame.startsWith('40')) {
    console.log(`${stamp()} Socket.IO verbunden, sende IDENT und JOIN`);
    emit('IDENT', { username: login });
    emit('JOIN', { channel: 'karochat' });
    if (livelog) emit('JOIN', { channel: 'livelog' });
    return;
  }
  if (frame.startsWith('42')) {
    const [name, body] = JSON.parse(frame.slice(2));
    const event = name === 'EVENT' ? body.event : name;
    const payload = name === 'EVENT' ? body.payload : body;
    if (event === 'anyOtherMoved') {
      others++;
      if (others % 10 === 1) console.log(`${stamp()} anyOtherMoved (bisher ${others}, nur gezählt)`);
      return;
    }
    console.log(`${stamp()} ${event}: ${JSON.stringify(payload)}`);
    return;
  }
  console.log(`${stamp()} unbekannter Rahmen: ${frame.slice(0, 200)}`);
});

setTimeout(() => {
  console.log(`${stamp()} Zeit um, ${others} anyOtherMoved gezählt.`);
  ws.close();
}, minutes * 60 * 1000);
