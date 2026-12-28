// The only place that talks to the server (manifest: api-client).

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The text for a failed write; request e.g. 'PUT /api/notes/123'.
export const saveFailed = (request, error) =>
  `Speichern fehlgeschlagen (${request ? `${request}, ` : ''}Status ${error?.status ?? 0}).`;

async function parse(response) {
  if (response.status === 401) throw new ApiError(401, 'Der Key ist ungültig.');
  if (!response.ok) throw new ApiError(response.status, `Server nicht erreichbar (Status ${response.status}).`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export function createClient({ transport, getKey = () => null }) {
  async function request(path, method = 'GET', body) {
    let response;
    try {
      response = await transport(path, { method, key: getKey(), body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError(0, 'Server nicht erreichbar.');
    }
    return parse(response);
  }

  // The autopilot's page calls (manifest: autopilot): HTML replies, only the status counts.
  async function page(path) {
    let response;
    try {
      response = await transport(path, { method: 'GET', key: getKey() });
    } catch {
      throw new ApiError(0, 'Server nicht erreichbar.');
    }
    if (!response.ok) throw new ApiError(response.status, `${path.split('?')[0]}: Status ${response.status}`);
    return response.status;
  }
  const query = (values) => new URLSearchParams(Object.entries(values).filter(([, v]) => v != null)).toString();

  return {
    // Hand in one move / the start field, optionally with a Bordfunk text.
    move: (id, e, msg) => page(`/move.php?${query({ GID: id, xpos: e.x, ypos: e.y, xvec: e.xv, yvec: e.yv, movemessage: msg })}`),
    chooseStart: (id, e, msg) => page(`/move.php?${query({ GID: id, startx: e.x, starty: e.y, movemessage: msg })}`),
    // Lets the server do a due crash (as KaroRAUPE does).
    crash: (id) => page(`/showmap.php?${query({ GID: id })}`),
    // All my notes: [{ id: gameId, text }].
    listNotes: () => request('/api/notes'),
    checkUser: () => request('/api/user/check'),
    listGames: (limit) => request(`/api/games?mine=1&limit=${limit}`),
    getGame: (id, withMap) => request(`/api/games/${id}?players=1&moves=1${withMap ? '&mapcode=1' : ''}`),
    getMap: (mapId) => request(`/api/maps/${mapId}?mapcode=true`),
    deleteKey: () => request('/api/key', 'DELETE'),
    // The two writes of plan-repair, only on the user's click. Values as strings, as in the API docs.
    savePlan: (id, entries) =>
      request(`/api/planned-moves/${id}`, 'PUT', entries.map((e) => ({ x: String(e.x), y: String(e.y), xv: String(e.xv), yv: String(e.yv) }))),
    saveNote: (id, text) => request(`/api/notes/${id}`, 'PUT', { text }),
  };
}
