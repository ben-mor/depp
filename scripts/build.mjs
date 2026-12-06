// Builds the single-file outputs (manifest: build):
//   dist/depp.html     phase 1, served by server/proxy.mjs
//   dist/depp.user.js  phase 2, userscript for karopapier.de/spiele/*
// Usage: node scripts/build.mjs [--watch]

import { build, context } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const path = (relative) => new URL(relative, root).pathname;
const { version } = JSON.parse(await readFile(path('package.json'), 'utf8'));

const APP_MANIFEST = {
  name: 'D.E.P.P. – Dein Ergebener Planungs Prüfer',
  short_name: 'D.E.P.P.',
  display: 'standalone',
  start_url: '.',
};

const REPOSITORY = 'https://github.com/ben-mor/depp';
const RELEASE_URL = `${REPOSITORY}/releases/latest/download/depp.user.js`;

const USERSCRIPT_HEADER = `// ==UserScript==
// @name         D.E.P.P. – Dein Ergebener Planungs Prüfer
// @namespace    depp
// @version      ${version}
// @description  Prüft deine Planung auf karopapier.de, inklusive ZZZ bei Crash.
// @homepageURL  ${REPOSITORY}
// @updateURL    ${RELEASE_URL}
// @downloadURL  ${RELEASE_URL}
// @match        https://www.karopapier.de/spiele/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
`;

const bundleOptions = (entry) => ({
  entryPoints: [path(entry)],
  bundle: true,
  format: 'iife',
  minify: false,
  write: false,
  target: 'es2020',
  charset: 'utf8',
  logLevel: 'warning',
});

const escapeScript = (code) => code.replace(/<\/script/gi, '<\\/script');

async function writePage(result) {
  const html = await readFile(path('src/index.html'), 'utf8');
  const css = await readFile(path('src/style.css'), 'utf8');
  const manifest = `data:application/manifest+json,${encodeURIComponent(JSON.stringify(APP_MANIFEST))}`;
  const page = html
    .replace('<!-- MANIFEST -->', `<link rel="manifest" href="${manifest}">`)
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}</style>`)
    .replace('<script src="main.js"></script>', () => `<script>\n${escapeScript(result.outputFiles[0].text)}</script>`)
    .replace('<!-- VERSION -->', version);
  await writeFile(path('dist/depp.html'), page);
}

async function writeUserscript(result) {
  await writeFile(path('dist/depp.user.js'), USERSCRIPT_HEADER + result.outputFiles[0].text);
}

async function buildOnce() {
  await writePage(await build(bundleOptions('src/main.js')));
  await writeUserscript(await build(bundleOptions('src/userscript.js')));
  console.log(`Gebaut: dist/depp.html, dist/depp.user.js (Version ${version})`);
}

// Rebuilds both outputs on every change below src/.
async function watch() {
  const onEnd = { name: 'write', setup: (b) => b.onEnd(() => buildOnce().catch((e) => console.error(e.message))) };
  const ctx = await context({ ...bundleOptions('src/main.js'), plugins: [onEnd] });
  await ctx.watch();
  console.log('Beobachte src/ …');
}

await mkdir(path('dist'), { recursive: true });
if (process.argv.includes('--watch')) await watch();
else await buildOnce();
