# build

`scripts/build.mjs` – turns `src/` into single files. Uses `esbuild` (dev dependency only).

## Outputs

| File | Phase | Content |
|---|---|---|
| `dist/depp.html` | 1 | One HTML file: CSS and JS inlined, proxy transport, full UI. Served by `server/proxy.mjs`. |
| `dist/depp.user.js` | 2 | One userscript, `@match https://www.karopapier.de/spiele/*`. Contains only api-client (same-origin), map, rules, crash, plan-check and the status div in `#statusinfo` (see [ui](ui.md)). |

## Steps

1. Bundle `src/main.js` (phase 1) and `src/userscript.js` (phase 2) with esbuild
   (`format: iife`, `minify: false` so it stays readable and checkable).
2. Phase 1: read `src/index.html`, replace the `<link>` with an inline `<style>`
   and the `<script src>` with an inline `<script>`, write `dist/depp.html`.
3. Phase 2: put the userscript header in front of the bundle, write `dist/depp.user.js`.

The version from `package.json` goes into the page footer and the userscript header.

## Commands

```bash
npm run build
```

Dev in phase 1: `npm run dev` = build on change + start the proxy.

## "App" feel

`dist/depp.html` contains a web app manifest as a data URL and a theme colour,
so the browser can pin it like an app. No service worker (it would need a second file).
