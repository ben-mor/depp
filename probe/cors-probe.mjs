// Checks whether the Karopapier API allows cross-origin requests from a browser.
// Node is not bound by CORS, so this only reads the headers the server sends back.
// Usage: node probe/cors-probe.mjs [origin]

const API = 'https://www.karopapier.de';
const ORIGIN = process.argv[2] || 'https://example.github.io';
const CLIENT = 'D.E.P.P.';

const CORS_HEADERS = [
  'access-control-allow-origin',
  'access-control-allow-methods',
  'access-control-allow-headers',
  'access-control-allow-credentials',
  'access-control-max-age',
  'vary',
];

function printHeaders(title, response) {
  console.log(`\n== ${title}: HTTP ${response.status}`);
  for (const name of CORS_HEADERS) {
    console.log(`${name}: ${response.headers.get(name) ?? '(missing)'}`);
  }
}

async function preflight(path, requestHeaders) {
  const response = await fetch(API + path, {
    method: 'OPTIONS',
    headers: {
      Origin: ORIGIN,
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': requestHeaders,
    },
  });
  printHeaders(`Preflight ${path} [${requestHeaders}]`, response);
}

async function simpleGet(path) {
  const response = await fetch(API + path, {
    headers: { Origin: ORIGIN, 'User-Agent': CLIENT },
  });
  printHeaders(`GET ${path}`, response);
}

async function main() {
  console.log(`Origin used: ${ORIGIN}`);
  await simpleGet('/api/user/check');
  await simpleGet('/api/games/44773?client=depp');
  await preflight('/api/user/check', 'x-auth-key');
  await preflight('/api/user/check', 'x-auth-key,x-client');
  await preflight('/api/key', 'x-auth-login,x-auth-password,x-client');
}

main().catch((error) => {
  console.error('Probe failed:', error.message);
  process.exit(1);
});
