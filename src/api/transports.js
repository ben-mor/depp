// How requests leave the browser. Phase 1: through the local proxy (which sets
// the User-Agent). Phase 2: on karopapier.de itself, with the login cookie.

export function proxyTransport(path, { method, key }) {
  const headers = key ? { 'X-Auth-Key': key } : {};
  return fetch(path, { method, headers });
}

export function sameOriginTransport(path, { method }) {
  return fetch(path, { method, credentials: 'same-origin', headers: { 'X-Client': 'D.E.P.P.' } });
}
