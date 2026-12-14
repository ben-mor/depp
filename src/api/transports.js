// How requests leave the browser. Phase 1: through the local proxy (which sets
// the User-Agent). Phase 2: on karopapier.de itself, with the login cookie.

// body: a JSON string or undefined.
const json = (body) => (body === undefined ? {} : { 'Content-Type': 'application/json' });

export function proxyTransport(path, { method, key, body }) {
  const headers = { ...(key ? { 'X-Auth-Key': key } : {}), ...json(body) };
  return fetch(path, { method, headers, body });
}

export function sameOriginTransport(path, { method, body }) {
  return fetch(path, { method, body, credentials: 'same-origin', headers: { 'X-Client': 'D.E.P.P.', ...json(body) } });
}
