// Node-side API access for the manual scripts. The key comes only from DEPP_KEY.

const API = 'https://www.karopapier.de';

export function requireKey() {
  const key = process.env.DEPP_KEY;
  if (!key) {
    console.error('DEPP_KEY fehlt. Beispiel: DEPP_KEY=… npm run …');
    process.exit(1);
  }
  return key;
}

export async function getJson(path, key) {
  const headers = { 'User-Agent': 'D.E.P.P.' };
  if (key) headers['X-Auth-Key'] = key;
  const response = await fetch(API + path, { headers });
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response.json();
}
