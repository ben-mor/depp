// Builds the outputs (manifest: build):
//   dist/depp.html              standalone UI, served by server/proxy.mjs (testing, debugging)
//   dist/pages/depp.js          the bookmarklet script for GitHub Pages
//   dist/pages/depp-<v>.js      the same, versioned, for the pinned bookmark
//   dist/pages/index.html       install page with both bookmarks
// Usage: node scripts/build.mjs [--watch]
// DEPP_PAGES_URL overrides where the bookmarks load the script from.

import { build, context } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const path = (relative) => new URL(relative, root).pathname;
const { version } = JSON.parse(await readFile(path('package.json'), 'utf8'));

const REPOSITORY = 'https://github.com/ben-mor/depp';
const PAGES_URL = process.env.DEPP_PAGES_URL || 'https://ben-mor.github.io/depp/';

const APP_MANIFEST = {
  name: 'D.E.P.P. – Dein Ergebener Planungs Prüfer',
  short_name: 'D.E.P.P.',
  display: 'standalone',
  start_url: '.',
};

const bundleOptions = (entry) => ({
  entryPoints: [path(entry)],
  bundle: true,
  format: 'iife',
  minify: false,
  write: false,
  target: 'es2020',
  charset: 'utf8',
  loader: { '.css': 'text' },
  define: { DEPP_VERSION: JSON.stringify(version) },
  logLevel: 'warning',
});

const escapeScript = (code) => code.replace(/<\/script/gi, '<\\/script');
const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

async function writePage(result) {
  const html = await readFile(path('src/index.html'), 'utf8');
  const css = (await readFile(path('src/style.css'), 'utf8')) + (await readFile(path('src/view.css'), 'utf8'));
  const manifest = `data:application/manifest+json,${encodeURIComponent(JSON.stringify(APP_MANIFEST))}`;
  const page = html
    .replace('<!-- MANIFEST -->', `<link rel="manifest" href="${manifest}">`)
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}</style>`)
    .replace('<script src="main.js"></script>', () => `<script>\n${escapeScript(result.outputFiles[0].text)}</script>`)
    .replace('<!-- VERSION -->', version);
  await writeFile(path('dist/depp.html'), page);
}

// The bookmark: loads the script once (a second click toggles the switch).
// ?h= changes every hour, so a new version is live within an hour.
export function bookmark(src, integrity = null) {
  const pin = integrity ? `s.integrity='${integrity}';s.crossOrigin='anonymous';` : '';
  const url = integrity ? `'${src}'` : `'${src}?h='+Math.floor(Date.now()/36e5)`;
  return `javascript:(()=>{if(window.depp)return window.depp.toggle();const s=document.createElement('script');${pin}s.src=${url};document.head.appendChild(s)})()`;
}

function installPage(normal, pinned) {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>D.E.P.P. – Dein Ergebener Planungs Prüfer</title>
<style>
body { font-family: system-ui, sans-serif; line-height: 1.5; max-width: 42rem; margin: 2rem auto; padding: 0 1rem; }
a.bookmark { display: inline-block; padding: 0.4rem 0.9rem; border: 2px solid; border-radius: 6px; font-weight: bold; text-decoration: none; }
code { word-break: break-all; }
pre.link { white-space: pre-wrap; word-break: break-all; padding: 0.5rem 0.7rem; border: 1px solid; border-radius: 4px; }
</style>
</head>
<body>
<h1>D.E.P.P. – Dein Ergebener Planungs Prüfer</h1>
<p>Der D.E.P.P. prüft deine Planung auf <a href="https://www.karopapier.de">Karopapier</a>:
Vektoren, Wände, Crashs mit ZZZ, Checkpoints und Ziel. Er zeigt das Spiel mit deiner Planung
auf einer eigenen Karte. Wenn du willst, fährt er deine Planung auch selbst.</p>
<h2>Was er nie tut</h2>
<ul>
<li>Er zieht nicht von sich aus. Nur wenn du ihn auf der Karte ans Steuer lässt und auf der Spieleliste den Knopf <i>Lass den D.E.P.P. ans Steuer</i> drückst, fährt er deine Planung, höchstens so viele Züge, wie du ihm erlaubt hast. Schreibt jemand anderes im Bordfunk, gibt er das Steuer zurück.</li>
<li>Er plant nicht. Nur wenn ein Fehler der App deine Planung kaputt gemacht hat, bietet er eine Reparatur an; geändert wird erst, wenn du auf den Knopf klickst.</li>
<li>Er redet mit niemandem außer mit Karopapier selbst, mit deiner normalen Anmeldung. Kein Key, kein Passwort, kein fremder Server.</li>
<li>Er läuft nur, wenn du das Lesezeichen anklickst, und nur in diesem Tab.</li>
</ul>
<h2>So bekommst du ihn</h2>
<p>Zieh diesen Knopf in deine Lesezeichenleiste:</p>
<p><a class="bookmark" href="${escapeHtml(normal)}">D.E.P.P.</a></p>
<p>Oder leg selbst ein Lesezeichen an und kopiere das hier als Adresse hinein:</p>
<pre class="link"><code>${escapeHtml(normal)}</code></pre>
<p>Dann: ein Spiel auf Karopapier öffnen, auf das Lesezeichen klicken. Neben <i>NA:WIEDAD?</i>
erscheint ein Kästchen <b>D.E.P.P.</b>; ist es an, ersetzt der D.E.P.P. die Karte.
Nach jedem Neuladen der Seite einmal klicken.</p>
<p><b>Nichts passiert?</b> Blockiert ein Add-on wie NoScript, uBlock Origin oder Privacy Badger
Skripte von fremden Seiten, dort <code>ben-mor.github.io</code> erlauben.</p>
<h2>Festgenagelte Version</h2>
<p>Das normale Lesezeichen lädt immer die neueste Version (spätestens nach einer Stunde).
Wer nur genau diese Version ${version} will: dieses Lesezeichen prüft den Inhalt per Prüfsumme,
der Browser lädt nichts anderes. Für ein Update brauchst du dann ein neues Lesezeichen.</p>
<p><a class="bookmark" href="${escapeHtml(pinned)}">D.E.P.P. ${version}</a></p>
<p>Oder als Adresse zum Kopieren:</p>
<pre class="link"><code>${escapeHtml(pinned)}</code></pre>
<p>Mehr dazu im <a href="https://wiki.karopapier.de/D.E.P.P.">Karopapier-Wiki</a>.</p>
<h2>Vergessen</h2>
<p>Im D.E.P.P. gibt es den Link <i>Vergiss den D.E.P.P.</i>: er löscht alles, was der D.E.P.P.
im Browser gespeichert hat, und lädt die Seite neu.</p>
<p>Version ${version} · <a href="${REPOSITORY}">Quelltext</a> · <a href="depp.js">depp.js</a></p>
</body>
</html>
`;
}

async function writePages(result) {
  const code = `// D.E.P.P. – Dein Ergebener Planungs Prüfer ${version} · ${REPOSITORY}\n${result.outputFiles[0].text}`;
  const versioned = `depp-${version}.js`;
  const integrity = `sha384-${createHash('sha384').update(code).digest('base64')}`;
  await mkdir(path('dist/pages'), { recursive: true });
  await writeFile(path('dist/pages/depp.js'), code);
  await writeFile(path(`dist/pages/${versioned}`), code);
  const page = installPage(bookmark(`${PAGES_URL}depp.js`), bookmark(`${PAGES_URL}${versioned}`, integrity));
  await writeFile(path('dist/pages/index.html'), page);
}

async function buildOnce() {
  await writePage(await build(bundleOptions('src/main.js')));
  await writePages(await build(bundleOptions('src/bookmarklet.js')));
  console.log(`Gebaut: dist/depp.html, dist/pages/ (Version ${version}, Skript von ${PAGES_URL})`);
}

// Rebuilds all outputs on every change below src/.
async function watch() {
  const onEnd = { name: 'write', setup: (b) => b.onEnd(() => buildOnce().catch((e) => console.error(e.message))) };
  const entryPoints = [path('src/main.js'), path('src/bookmarklet.js')];
  const ctx = await context({ ...bundleOptions('src/main.js'), entryPoints, outdir: path('dist/watch'), plugins: [onEnd] });
  await ctx.watch();
  console.log('Beobachte src/ …');
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  await mkdir(path('dist'), { recursive: true });
  if (process.argv.includes('--watch')) await watch();
  else await buildOnce();
}
