// Everything the browser keeps, in localStorage under "depp.*" (manifest: storage).
// Falls back to memory when localStorage is blocked.

const PREFIX = 'depp.';
const DAY_MS = 24 * 60 * 60 * 1000;
const memory = new Map();

export const DEFAULT_SETTINGS = { gameLimit: 25, simpleMap: false, numberSize: 3 };
// Font size of the move numbers on the map, in CSS pixels (Ben, 2026-12-28).
export const NUMBER_SIZE = { min: 1, max: 40 };
export const clampNumberSize = (value) =>
  Math.max(NUMBER_SIZE.min, Math.min(NUMBER_SIZE.max, Math.round(Number(value)) || DEFAULT_SETTINGS.numberSize));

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

// The names of all D.E.P.P. keys, without the prefix.
function names(store = backend()) {
  return store ? Object.keys(store).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)) : [...memory.keys()];
}

function removeWhere(test) {
  const store = backend();
  for (const name of names(store).filter(test)) {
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
  return {
    gameLimit: saved.gameLimit || DEFAULT_SETTINGS.gameLimit,
    simpleMap: saved.simpleMap === true,
    numberSize: saved.numberSize == null ? DEFAULT_SETTINGS.numberSize : clampNumberSize(saved.numberSize),
  };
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
// Plain access for the pilot's log (pilotLog.js), which keeps one key per day.
export const readItem = (name) => read(name);
export const writeItem = (name, value) => write(name, value);
export const removeItem = (name) => removeWhere((n) => n === name);
export const itemNames = (prefix) => names().filter((name) => name.startsWith(prefix));

// Characters used in localStorage (keys and values): by the D.E.P.P. (`depp.*`)
// and by the whole site, which on karopapier.de shares the space with the page.
export function usage() {
  const store = backend();
  let depp = 0;
  let all = 0;
  const entries = store ? Object.keys(store).map((k) => [k, store.getItem(k) || '']) : [...memory].map(([k, v]) => [PREFIX + k, v]);
  for (const [key, value] of entries) {
    all += key.length + value.length;
    if (key.startsWith(PREFIX)) depp += key.length + value.length;
  }
  return { depp, all };
}

// The pilot's log view: 'short' (default), 'all' or 'status' (pilotButton.js).
export const getPilotLogView = () => read('pilot.logView') || 'short';
export const setPilotLogView = (view) => write('pilot.logView', view);
