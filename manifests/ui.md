# ui

`src/ui/` – all screens. German text, English code. No framework, plain DOM.

Phase 1 has the full UI below. Phase 2 has only the [phase 2 output](#phase-2-output).

## Phase 1

### Header (always visible after login)

`D.E.P.P.` | `Spieleliste` | `Aktualisieren` (only in the game view) | `Spieleinstellungen` (only in the game view) | `Einstellungen` | `Abmelden`

`Aktualisieren` loads the open game again (moves, plan, players) and checks it
anew. The day map still comes from the 24 h cache.

### Login (`login.js`)

- One field `API-Key`, button `Anmelden`.
  Hint text: where to find the key (`karopapier.de/api/key` while logged in).
- Calls `checkUser()`. Success: store key and user, go to game list. `401`: `Der Key ist ungültig.`

### Game list (`gameList.js`)

Loads as many games as set in the settings (default 25). Table, click on a
header sorts, click again reverses.

| Column | Content | Default sort |
|---|---|---|
| Nummer | game id | |
| Name | game name | |
| Dran | days on turn (`blocked`) if `next.id` is me, else `–` | highest days → lowest → `–` |

Default sort: `Dran`. Click on a row opens the game.

### Game view (`gameView.js`)

- Status line: the message from [plan-check](plan-check.md): green checkmark
  when valid, red when invalid, normal text colour for `Der D.E.P.P. sieht nichts im Dunkeln.`
- Dark cells (`.`) are drawn in the colour `Dunkel` (settings).
- List of checkpoints and finish with their state and a bright / dull checkbox ([targets](targets.md)).
- Canvas from [render](render.md), fixed tile size; the page scrolls when the map is bigger than the window.

### Game settings (`gameSettings.js`), button in the header

Per player: checkbox `Verlauf anzeigen` (all moves / only last move), up/down
buttons for the layer order. Saved per game ([storage](storage.md)).

### Settings (`settings.js`)

Only D.E.P.P. settings, never server settings.

- `Anzahl Spiele in der Liste`: number, default 25.
- Colour pickers: `Wand` (`#00FF00`), `Boden` (`#BBBBBB`), `Gitter` (`#999999`), `Häkchen` (`#00A000`),
  `Dunkel` (`#5E5E5E` = floor `#BBBBBB` at 50 % over black, rounded up).
- Button `Farben zurücksetzen`.
- Button `Cache leeren` (map and player data, see 24 h cache).

### Logout

Dialog with two buttons:

- `Nur hier abmelden`: deletes all D.E.P.P. data in the browser.
- `Key auf dem Server löschen`: also sends `DELETE /api/key`. Warning text:
  `Achtung: Damit wird der Key ungültig. Alle Programme, die diesen Key benutzen – auch die Karopapier-App – sind danach abgemeldet.`

Both end on the login screen.

## Phase 2 output

Userscript on `https://www.karopapier.de/spiele/{id}`:

1. Read the game id from the URL.
2. Load the game (`getGame`, `getMap`, `checkUser`) with the user's login cookie.
3. Run [plan-check](plan-check.md).
4. Add the message as a second `<div>` inside the status block of the game page,
   after the server's own line. Example from game 151655:
   ```html
   <span id="statusinfo">
     <div>Du bist dran, bitte mach Deinen Zug bei 151655</div>
     <div class="depp-status depp-valid">Der D.E.P.P. hat deine Planung für gut befunden.</div>
   </span>
   ```
   - Class per result: `depp-valid` (checkmark green), `depp-error` (red, also
     for a jump), `depp-dark` (no colour, page text colour).
   - `#statusinfo` is not in the HTML the server sends (checked on the saved page of game 151655):
     the page's own script (`/app/app.js`) builds it later. So a
     MutationObserver on `document.body` stays active while the page is open and
     adds the div whenever `#statusinfo` appears or its content is replaced.
   - The page may switch games without a reload. When the game ID in the URL
     changes, the check runs again for the new game.
   - Only one D.E.P.P. div at a time.
   - User not logged in (`401`) or not a player in this game: no div.
   - Player without a saved plan: `Der D.E.P.P. kann den Plan nicht finden.`

No settings, no login, no list, no drawing, no storage.

## Colours

Only the colours above, the fixed checkpoint/start/finish colours and the red
error mark are set. Everything else (text, background, buttons, table) is left
to the browser with `color-scheme: light dark`.
