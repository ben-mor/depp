# build

`scripts/build.mjs` – turns `src/` into single files. Uses `esbuild` (dev dependency only).

## Outputs

| File | Phase | Content |
|---|---|---|
| `dist/depp.html` | 1 | One HTML file: CSS (`style.css` + `view.css`) and JS inlined, proxy transport, full UI. Served by `server/proxy.mjs`. For testing and debugging. |
| `dist/pages/depp.js` | 2 | The bookmarklet script (`src/bookmarklet.js`), with a header line (version, source). `view.css` is bundled as text for the shadow root. |
| `dist/pages/depp-<version>.js` | 2 | The same file under a versioned name, for the pinned bookmark. |
| `dist/pages/index.html` | 2 | German install page with both bookmarks (see [bookmarklet](bookmarklet.md)). |

## Steps

1. Bundle `src/main.js` and `src/bookmarklet.js` with esbuild (`format: iife`,
   `minify: false` so it stays readable and checkable, `.css` as text).
2. Phase 1: read `src/index.html`, replace the `<link>` with an inline `<style>`
   and the `<script src>` with an inline `<script>`, write `dist/depp.html`.
3. Phase 2: write `depp.js` and `depp-<version>.js`, compute the `sha384` of
   the file, write `index.html` with the normal and the pinned bookmark.
   The script address is `https://ben-mor.github.io/depp/`; `DEPP_PAGES_URL`
   overrides it (e.g. `http://localhost:8053/pages/` with the mock server).

The version from `package.json` goes into the page footer, the script header
and the install page.

## Release

`.github/workflows/release.yml`, on a pushed tag `v*`: tests, build, a GitHub
release with `depp-<version>.js`, then GitHub Pages with `dist/pages/` plus the
`depp-*.js` of all earlier releases, so old pinned bookmarks keep working.
Also startable by hand from `main` (`workflow_dispatch`) to deploy Pages again.
The `github-pages` environment allows deploys from `main` and from `v*` tags
(tag rule added 2026-12-14; without it a tag release cannot deploy).
A released `depp-<version>.js` never changes: if the release already has it,
the new build must be byte-identical, otherwise the workflow stops (raise the
version).
Pages must be set to source "GitHub Actions" once (Ben).

## Commands

```bash
npm run build
```

Dev in phase 1: `npm run dev` = build on change (both entries) + start the proxy.

## "App" feel

`dist/depp.html` contains a web app manifest as a data URL and a theme colour,
so the browser can pin it like an app. No service worker (it would need a second file).
