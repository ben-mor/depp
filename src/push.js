// Listens to Karopapier's push service "turted" for "your turn" (manifest:
// autopilot, "Push (turted)"). A plain WebSocket speaking the frames the
// page's socket.io 2.x client speaks (Engine.IO 3), no library:
//   in  0{…pingInterval…}  open        out 2  ping (every pingInterval)
//   in  3                  pong
//   in  40                 connected   out 42["IDENT",{"username":login}]
//   in  42["OK",{…}]       accepted
//   in  42["EVENT",{"event":…,"payload":{gid,…}}]
// Sends nothing but the login it already knows; joins no channel.
// The push only says *when* to look; the round checks everything itself.

export const PUSH_URL = 'wss://papa.karopapier.de/socket.io/?EIO=3&transport=websocket';
const RETRY_MS = [1000, 5000, 15000, 60000];

// Is this event "my turn in game gid"? Returns the game id or null.
export function turnIn(event, payload, myId) {
  if (!payload || payload.gid == null) return null;
  if (event === 'yourTurn') return Number(payload.gid);
  if (event === 'otherMoved' && Number(payload.nextId) === Number(myId)) return Number(payload.gid);
  return null;
}

// Starts listening; onTurn(gameId) on every "my turn". Reconnects with growing
// delay until close(). Returns { close }.
export function listenForTurns({ login, myId, onTurn, url = PUSH_URL, WebSocketImpl = globalThis.WebSocket, timers = globalThis }) {
  let ws = null;
  let ping = null;
  let retry = null;
  let failures = 0;
  let closed = false;

  const stopPing = () => {
    timers.clearInterval(ping);
    ping = null;
  };

  function connect() {
    if (closed || !WebSocketImpl) return;
    ws = new WebSocketImpl(url);
    ws.onmessage = ({ data }) => handle(String(data));
    ws.onclose = () => {
      stopPing();
      if (closed) return;
      const wait = RETRY_MS[Math.min(failures, RETRY_MS.length - 1)];
      failures++;
      retry = timers.setTimeout(connect, wait);
    };
    ws.onerror = () => {}; // onclose follows
  }

  function handle(frame) {
    if (frame[0] === '0') {
      let open = {};
      try {
        open = JSON.parse(frame.slice(1));
      } catch {
        open = {};
      }
      stopPing();
      ping = timers.setInterval(() => ws && ws.readyState === 1 && ws.send('2'), open.pingInterval || 25000);
      return;
    }
    if (frame === '40') {
      ws.send(`42${JSON.stringify(['IDENT', { username: login }])}`);
      return;
    }
    if (!frame.startsWith('42')) return;
    let name;
    let body;
    try {
      [name, body] = JSON.parse(frame.slice(2));
    } catch {
      return;
    }
    if (name === 'OK') failures = 0;
    if (name !== 'EVENT' || !body) return;
    const gid = turnIn(body.event, body.payload, myId);
    if (gid != null) onTurn(gid);
  }

  connect();
  return {
    close() {
      closed = true;
      stopPing();
      timers.clearTimeout(retry);
      if (ws) ws.close();
      ws = null;
    },
  };
}
