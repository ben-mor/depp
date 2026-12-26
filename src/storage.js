// Everything the browser keeps, in localStorage under "depp.*" (manifest: storage).
// Falls back to memory when localStorage is blocked.

const PREFIX = 'depp.';
const DAY_MS = 24 * 60 * 60 * 1000;
const memory = new Map();

export const DEFAULT_SETTINGS = { gameLimit: 25, simpleMap: false };

function backend() {
  try {
    const store = globalThis.localStorage;
    store.setItem(`${PREFIX}probe`, '1');
    store.removeItem(`${PREFIX}probe`);
    return store;
  } catch {
    return null;
  }
}

function read(name) {
  const store = backend();
  const raw = store ? store.getItem(PREFIX + name) : memory.get(name);
  if (raw === null || raw === undefined) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function write(name, value) {
  const raw = JSON.stringify(value);
  const store = backend();
  if (store) store.setItem(PREFIX + name, raw);
  else memory.set(name, raw);
}

function removeWhere(test) {
  const store = backend();
  const names = store
    ? Object.keys(store).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length))
    : [...memory.keys()];
  for (const name of names.filter(test)) {
    if (store) store.removeItem(PREFIX + name);
    else memory.delete(name);
  }
}

export const getKey = () => read('key');
export const setKey = (key) => write('key', key);
export const getUser = () => read('user');
export const setUser = (user) => write('user', user);

export function getSettings() {
  const saved = read('settings') || {};
  return { gameLimit: saved.gameLimit || DEFAULT_SETTINGS.gameLimit, simpleMap: saved.simpleMap === true };
}

export const saveSettings = (settings) => write('settings', settings);
// Bookmarklet: the D.E.P.P. switch on the game page is on.
export const isActive = () => read('active') === true;
export const setActive = (on) => write('active', on);

export const getGameSettings = (gameId) => read(`game.${gameId}`);
export const saveGameSettings = (gameId, settings) => write(`game.${gameId}`, settings);

export function cacheGet(name, now = Date.now()) {
  const entry = read(`cache.${name}`);
  return entry && now - entry.savedAt < DAY_MS ? entry.data : null;
}

export function cacheSet(name, data, now = Date.now()) {
  write(`cache.${name}`, { savedAt: now, data });
}

export const clearCache = () => removeWhere((name) => name.startsWith('cache.'));
export const clearAll = () => removeWhere(() => true);

// Autopilot (manifest: autopilot): per game { since, moved }, and the run's log.
export const getPilot = (gameId) => read(`pilot.${gameId}`);
export const setPilot = (gameId, value) => write(`pilot.${gameId}`, value);
export const clearPilot = (gameId) => removeWhere((name) => name === `pilot.${gameId}`);
export const getPilotLog = () => read('pilot.log') || [];
export function addPilotLog(entry, keep = 10) {
  write('pilot.log', [entry, ...getPilotLog()].slice(0, keep));
}
