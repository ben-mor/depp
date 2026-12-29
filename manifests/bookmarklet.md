# bookmarklet

The way the D.E.P.P. gets to everyone (built 2026-12-14, `src/bookmarklet.js`,
page reading in `src/pageData.js`). A small bookmark
loads the D.E.P.P. from GitHub Pages into the karopapier.de page. No extension,
no key, no server of our own, no install beyond dragging a bookmark.

Why: the D.E.P.P. makes better plans possible. As long as only Ben has it, that
is an unfair advantage. It has to be as easy to get as the browser game itself.
Rejected: local tool like KaroRAUPE (needs IT skills), userscript managers
(ask for access to all pages; Firefox cannot narrow that), own extension
(store accounts, reviews), integration into Karopapier (Didi's code), hosted
page with a proxy (would hold other people's keys).

## How it works

The bookmark is a `javascript:` address:

```js
javascript:(()=>{if(window.depp)return window.depp.toggle();const s=document.createElement('script');s.src='https://ben-mor.github.io/depp/depp.js?h='+Math.floor(Date.now()/36e5);document.head.appendChild(s)})()
```

1. The user opens a karopapier.de page and clicks the bookmark.
2. The bookmark adds a `<script>` from GitHub Pages to the page. The script runs
   as part of karopapier.de.
3. API calls go to `/api/*` on the same origin with the user's login cookie:
   no key, no CORS, no proxy.
4. A second click toggles the D.E.P.P. panel instead of loading again
   (`window.depp`).

`?h=` changes once an hour, so a new version is live within an hour without a
new bookmark. The address `ben-mor.github.io/depp` follows the repository in
the userscript header; to be confirmed when Pages is set up.

Checked 2026-12-14 (Ben): karopapier.de sends no Content-Security-Policy, so
the script may load. If Didi adds one, the D.E.P.P. stops loading. That is
intended: it is his off switch, and the D.E.P.P. does not try to get around it.

## What runs on the page

### The `D.E.P.P.` switch

The script adds one checkbox to the draw settings of the game page
(`.drawsettings-container`), after `NA:WIEDAD?`:

```
… | FAUL:PELZ [x] | NA:WIEDAD? [ ] | D.E.P.P. [ ] Zugnummern [3]
```

Same markup as its neighbours (`| <label title="Dein Ergebener Planungs Prüfer">D.E.P.P. <input type="checkbox" class="js-depp-box"></label>`).
After it, `Zugnummern` with a number field (1–40, default 3): the font size of
the move numbers on the D.E.P.P. map in CSS pixels ([render](render.md)), kept
in `depp.settings` until changed, the same setting as above the map in the local UI (Ben,
2026-12-28; `mapOptions.js`). A change redraws the map at once.

The game's creator can change this ([limits](limits.md)): with `#keine-deppen`
nothing is added (no switch, no status line, no view); with
`#keine-depp-plaene` the switch is `| D.E.P.P. Züge [n] Speichern` instead,
and the page's own map stays. Until the game is loaded, the checkbox shows.
The page's own script (`/app/app.js`) builds this area and may rebuild it (game
change without reload), so a MutationObserver adds the checkbox again whenever
it is missing. The state is saved (`depp.active`), so after a reload and a
click on the bookmark the D.E.P.P. comes back as it was.

**On:**

| Page element (from `references/spiele/151379`) | While on |
|---|---|
| `.map-viewport` (map, plan, possible moves) | hidden; the D.E.P.P. view takes its place |
| `.testmode-container` (RATZFATZ, undo, `Zieh so!`) | hidden: no moves while the D.E.P.P. is shown |
| the `<br>` between `.testmode-container` and `.drawsettings-container` | hidden |
| `.drawlimit` (Zuganzeige Pos/1/2/5/10/Alle) | disabled (greyed, not clickable) |
| `.js-size` (Feldgröße), `.js-border` (Rahmen) | disabled; the D.E.P.P. map ignores them |
| `.js-faulpelz`, `.js-wiedad-box` | disabled |
| `.js-wiedad` (NA:WIEDAD? round slider, if open) | hidden; its checkbox keeps its state, so off shows it again |

"Disabled" = `disabled` on inputs, `aria-disabled` plus `pointer-events: none`
and reduced opacity on the `.drawlimit` spans. Nothing of the page is removed
or changed otherwise; **off** restores exactly the previous state (hidden
elements shown again, disabled controls enabled again).

Everything else stays: status line, Bordfunk, player table, notes.

The footer line `Präsentiert von: …` gets ` und einem D.E.P.P. v<version>` appended (e.g. `v0.4.1`)
(the version of the script running now, from `package.json` at build time;
Ben, 2026-12-14), on every page where the bookmark was clicked, switch on or
off.
The check result also goes into `#statusinfo` as before (see [ui](ui.md),
the status line of the userscript), whether the switch is on or off.

### The D.E.P.P. view

One element `#depp-root` in place of `.map-viewport`, with a **shadow root**,
so the page's CSS does not reach in and ours does not leak out. It contains,
from today's game view ([ui](ui.md), [render](render.md)):

- the check message, with links after the title line: `Aktualisieren`
  (loads the game again and checks anew), the checkbox
  `Vereinfachte Kartendarstellung` (all walls green, kept in `depp.settings`
  until changed; Ben, 2026-12-14) and `Vergiss den D.E.P.P.`,
- the plan-repair hints and button, if the app's bug hit this plan
  ([plan-repair](plan-repair.md)); writes only on the click,
- the checkboxes for checkpoints and finish ([targets](targets.md)),
- the map with the checkpoint borders. Tile size fixed as today, scaled only by
  browser zoom; `Feldgröße` and `Rahmen` of the page are ignored,
- **new, always visible:** the player list for the map layers. One row per
  player, in layer order: colour, name, checkbox `Verlauf` (all moves / only the
  last), ▲ ▼ for the layer order. Built like the checkpoint boxes inside the
  D.E.P.P. view, not as a column in the page's player table: that table is
  built, sorted and rebuilt by the page's script, our own list is not.
  It sits above the map in one wrapping row, like the checkpoint boxes, so it
  stays visible on wide maps (the standalone UI has the same list).

**Colours:**

- Players: as shown on the page, read from the `Farben` cell of each row of
  `#playerTable` (`background-color`), matched by name. Fallback: `color` from
  the API (the standalone UI always uses that).
- Map: the colour settings (`Wand`, `Boden`, `Gitter`, `Häkchen`, `Dunkel`,
  `Farben zurücksetzen`) are dropped. The map follows Karopapier's look.
  Note: Karopapier's map colours are not in its CSS: the map is a server
  image (`/map/{id}.png?size=…&border=…`) and the checkpoints are images
  (`/images/mapfields/N.png`, see `references/css/`). So the colours are fixed
  values measured from those images (`references/maps/`, table in
  [map](map.md)), the same in the bookmarklet and in the standalone UI,
  grid included.

### What is not needed on the page

| Phase 1 | Bookmarklet |
|---|---|
| Login with key, logout dialog, key storage | gone: the login cookie is enough; `checkUser` gives the own id |
| Proxy transport | same-origin transport |
| Game list | not needed: one game per page |
| Settings | none; only `Aktualisieren`, `Vereinfachte Kartendarstellung` and `Vergiss den D.E.P.P.` in the view |
| Storage | `localStorage` of karopapier.de, every key prefixed `depp.`; no cache ([storage](storage.md)) |

- Not logged in (`401`): the view says `Melde dich bei Karopapier an, dann klick nochmal auf den D.E.P.P.`
- A page that is not a game: no checkbox; a short note in the corner
  `Öffne ein Spiel, dann prüft der D.E.P.P. deine Planung.` that disappears after a few seconds.

### `Vergiss den D.E.P.P.`

Removes everything the D.E.P.P. stored on karopapier.de: every `localStorage`
key starting with `depp.` (switch state, game settings, checkpoint choices,
the pilot's state and log). Nothing else: no Karopapier data, no cookie, no other
key. Then it reloads the page, which also unloads the script, the switch and
the view; the page is back to how Karopapier left it.

After a reload the page has forgotten the script: one click on the bookmark per page load.

## The standalone UI stays

Today's UI (proxy, key login, game list, mock server) stays for testing and
debugging. Both use the same modules for the game view; only the frame differs
(standalone: header, list, login; bookmarklet: the switch on the game page).

## The userscript is dropped

`dist/depp.user.js` and `src/userscript.js` go when the bookmarklet is built.
Its status line in `#statusinfo` moves into the bookmarklet script.

## Trust

- The source is public on GitHub; the loaded file is not minified, so anyone
  can read what runs.
- The script talks to nothing but `/api/*` on karopapier.de (ground rule in the
  [README](README.md)); and the autopilot's `/move.php` and `/showmap.php` and,
  to hear when it is my turn, Karopapier's own push service
  `wss://papa.karopapier.de/socket.io/` (read only, [autopilot](autopilot.md)).
- Whoever controls the GitHub page controls what runs in the user's session.
  For people who want to rule that out, the install page also offers a **pinned**
  bookmark: it loads a versioned file (`depp-<version>.js`) with
  `integrity="sha384-…"` and `crossOrigin="anonymous"`; the browser refuses any
  other content. Updates then need a new bookmark.

## Install page

`index.html` on GitHub Pages, German:

- what the D.E.P.P. checks and what it never does (the later wiki page links here),
- the bookmark as a link to drag into the bookmarks bar (normal and pinned),
  each also as a copyable address block for adding the bookmark by hand,
- no mobile instructions: the D.E.P.P. is not meant for phones (Ben),
- what to do when nothing happens: script blockers (NoScript, uBlock Origin,
  Privacy Badger) must allow `ben-mor.github.io` (NoScript, Ben, 2026-12-14),
- a link to the wiki page `D.E.P.P.` (draft: `docs/wiki/D.E.P.P..wiki`),
- the version and a link to the source.

## Build

`scripts/build.mjs` gets two more outputs (see [build](build.md)):
`dist/pages/depp.js` (+ `depp-<version>.js`) and `dist/pages/index.html` with
the bookmark addresses and the integrity hash filled in. Publishing to GitHub
Pages is Ben's step (push).

## Trying it locally

`node scripts/mock-server.mjs` (launch config `depp-mock`) serves the saved game
page `references/spiele/151379` at `/spiele/{id}` for any fixture game and
`dist/pages/` at `/pages/`. Build with
`DEPP_PAGES_URL=http://localhost:8053/pages/ npm run build`, open e.g.
`http://localhost:8053/spiele/151388` and run the bookmark from
`/pages/index.html`. The saved page has none of Karopapier's own scripts and
styles, so it looks plain; the player names there are not those of the
fixture game, so the API colours are used.

Plan repair: `http://localhost:8053/mock/plan/152393-b` loads that fixture plan
(with its snapshot) as the state of game 152393; the mock keeps `PUT`s of plan
and note in memory and logs them, so the button can be tried without the
server.

## The autopilot

**"Dramatisch Energischer Planungs Pilot"** (also D.E.P.P.), see
[autopilot](autopilot.md). Same bookmark, same script. Where the script runs:

| Page | What it adds |
|---|---|
| `/spiele/{id}` | the switch and view above; in the view the map menu `Lass den D.E.P.P. … ans Steuer!`, the orange ring and the order line under the checkpoints |
| `/spiele/`, `/spiele/?…`, `/dran/` | the button `Lass den D.E.P.P. ans Steuer` next to the heading, and the run |
| any other page | the short note as today |

The note for other pages then reads `Öffne ein Spiel oder die Spieleliste, dann
hilft dir der D.E.P.P.` The mock server also serves `references/spiele/_` at
`/spiele/` and `references/dran` at `/dran/`.
