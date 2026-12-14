// The only place that talks to the server (manifest: api-client).

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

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

  return {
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
