# ui

`src/ui/` – all screens. German text, English code. No framework, plain DOM.

Phase 1 (standalone, for testing and debugging) has the full UI below. Phase 2 (bookmarklet) shows the game view on the game page, see [phase 2 output](#phase-2-output).

## Phase 1

### Header (always visible after login)

`D.E.P.P.` | `Spieleliste` | `Aktualisieren` (only in the game view) | `Cache leeren` | `Abmelden`

There is no settings screen (Ben, 2026-12-28): each D.E.P.P. setting sits
where it is used. They are only D.E.P.P. settings, never server settings,
kept in `depp.settings` ([storage](storage.md)).

`Cache leeren` removes only the 24 h cache of maps and player data
(`clearCache()`); the key, the settings and the per-game choices stay. The
button says `Cache geleert` for two seconds. `Abmelden` removes all of it.

`Aktualisieren` loads the open game again (moves, plan, players) and checks it
anew. The day map still comes from the 24 h cache.

### Login (`login.js`)

- One field `API-Key`, button `Anmelden`.
  Hint text: where to find the key (`karopapier.de/api/key` while logged in).
- Calls `checkUser()`. Success: store key and user, go to game list. `401`: `Der Key ist ungültig.`

### Game list (`gameList.js`)

At the top, `Anzahl Spiele in der Liste [n]` (1–500, default 25): how many
games are loaded; a change saves it and loads the list again. Table, click on
a header sorts, click again reverses.

| Column | Content | Default sort |
|---|---|---|
| Nummer | game id | |
| Name | game name | |
| Dran | days on turn (`blocked`) if `next.id` is me, else `–` | highest days → lowest → `–` |

Default sort: `Dran`. Click on a row opens the game.

After the name, the D.E.P.P.'s order mark for games with a `#depp-fuer-N-zuege` tag (see [autopilot](autopilot.md), "Marks in the game list"). The notes are loaded after the list is shown and again after every round of the run; the sorting stays.

Header (0.3.0, [autopilot](autopilot.md)): while logged in, the button `Lass den D.E.P.P. ans Steuer` and its log at the right end.

### Game view (`gameView.js`)

The game's creator can switch it off in parts ([limits](limits.md)): with
`#keine-deppen` only the title and the text; with `#keine-depp-plaene` the
title, the text and the form `D.E.P.P. Züge [n] Speichern` (`orderForm.js`);
with `#keine-depp-piloten` everything below, but no order menu and no orange
ring.

The map is the [planner](planner.md): next fields, the map menu with
`Hierhin planen`, the button row above the map. Unsaved changes: see there.


- Status line: the message from [plan-check](plan-check.md): green checkmark
  when valid, red when invalid, normal text colour for `Der D.E.P.P. sieht nichts im Dunkeln.`
- List of checkpoints and finish with their state and a bright / dull checkbox ([targets](targets.md)).
- Player list `Verlauf:` (`gameSettings.js`), always visible, one row like the
  checkpoint list: per player colour, checkbox with the name (all moves / only
  the last move), ▲ ▼ for the layer order. Left = top layer. Saved per game
  ([storage](storage.md)). Above the map, so it stays visible on wide maps.
- Map options (`mapOptions.js`, local UI only; the bookmarklet has them next
  to its switch and in its links), right of the planner's buttons above the
  map, so they can be changed while planning; a change redraws at once:
  - `Zugnummern [n]`: the font size of the move numbers, 1–40, default 3 (CSS
    pixels, [render](render.md));
  - `Vereinfachte Kartendarstellung`: checkbox, default off; all walls green.
- Plan repair ([plan-repair](plan-repair.md)): its hints under the status line
  and one button (`Plan reparieren` / `Notiz ergänzen` / `Notiz aufräumen`).
  Writes only on the click; after writing the game is loaded and checked again.
- Canvas from [render](render.md), fixed tile size; the map area scrolls when the map is bigger than the window.
- Player colours: from the API; in the bookmarklet as shown on the page.

No colour settings: the map uses Karopapier's colours ([map](map.md)),
the checkmark is `#00A000`.

### Logout

Dialog with two buttons:

- `Nur hier abmelden`: deletes all D.E.P.P. data in the browser.
- `Key auf dem Server löschen`: also sends `DELETE /api/key`. Warning text:
  `Achtung: Damit wird der Key ungültig. Alle Programme, die diesen Key benutzen – auch die Karopapier-App – sind danach abgemeldet.`

Both end on the login screen.

## Phase 2 output

The bookmarklet on the game page: the `D.E.P.P.` switch, the same game view in
a shadow root, and the status line in `#statusinfo`. See [bookmarklet](bookmarklet.md).

Status line, also while the switch is off: a second `<div>` inside
`#statusinfo`, after the server's own line:

```html
<span id="statusinfo">
  <div>Du bist dran, bitte mach Deinen Zug bei 151655</div>
  <div class="depp-status depp-valid">Der D.E.P.P. hat deine Planung für gut befunden.</div>
</span>
```

- Class per result: `depp-valid` (checkmark green), `depp-error` (red, also
  for a jump), `depp-dark` (no colour, page text colour).
- The page builds `#statusinfo` itself and may replace it, so a
  MutationObserver adds the div again whenever it is missing.
- The page may switch games without a reload; the check runs again for the new game.
- Only one D.E.P.P. div at a time. Not logged in (`401`) or not a player in this game: no div.

## Colours

Only the colours above, the fixed checkpoint/start/finish colours and the red
error mark are set; for the [autopilot](autopilot.md): the orange of its
pressed button and order marks (`#ff6601`), the red of error marks and the
log's ✖ (`#c00`), and the floating log panel (system colours `Canvas`,
`CanvasText`, `GrayText`). Everything else (text, background, buttons, table) is left
to the browser with `color-scheme: light dark`. The colours used in the
code are constants in `src/colors.js` (`CHECK_COLOR`, `ERROR_COLOR`,
`ORDER_COLOR`, `STOP_COLOR`); `src/view.css` repeats the first two as
`--check` and `--error`.
