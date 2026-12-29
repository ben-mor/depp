# autopilot

**Dramatisch Energischer Planungs Pilot** (also D.E.P.P.). Built 2026-12-15
(version 0.3.0). `src/autopilot.js` (logic, no DOM, no network: tags, menu
entries, Bordfunk check, the decision), `src/pilot.js` (orders and one round,
through the client), `src/ui/pilotButton.js` (the button and the run),
`src/ui/orderMarks.js` (the marks in the game lists, 0.3.3), `src/pilotLog.js` (the log, 0.3.4), the menu
and ring in `src/ui/gameView.js` / `src/render.js`.

The D.E.P.P. hands in Ben's planned moves on his behalf, one move at a time,
up to a move the user chose. It does not look ahead for other cars: when one is
in the way, it gives the wheel back. It comes with the same bookmark as the
planner ([bookmarklet](bookmarklet.md)) and runs only while a list page with
the pressed button is open.

First design with Ben 2026-12-10 (stash `autopilot manifests`, replaced by this
one), reworked 2026-12-14.

## Two places

| Page | What the D.E.P.P. does there |
|---|---|
| game page `/spiele/{id}` | the user picks how far the D.E.P.P. may drive (menu on the map), sees and removes the current order |
| `/spiele/`, `/spiele/?…`, `/dran/` | button `Lass den D.E.P.P. ans Steuer`: the run that hands in moves |
| local UI (phase 1), every screen | the same button in the header, see "The local UI moves too" |

Saved pages: `references/spiele/_` (`/spiele/`, heading `<h1>Spiele</h1>` in
`.karoborder`) and `references/dran` (`/dran/`, `<h1 class="karoborder …">KaroBART</h1>`),
both by Ben on 2026-12-14. Both live in `section#swup`: the page changes pages
without reload (swup), see "The run" below.

## Note tag

In the game note (`notes` in the game data, `PUT /api/notes/{gameId}`; one
note per game). Every tag of the D.E.P.P. starts with `#depp-` (Ben). Found
anywhere in the note; the rest of the note is left alone.

`#depp-fuer-N-zuege`: the D.E.P.P. may hand in the next N moves of the plan
(N ≥ 1). It counts down after each move. Without it the D.E.P.P. does nothing
in this game.

Why a countdown and not a target move (`#depp-bis-zug-57`, Ben): the app numbers
the plan from the current position, without the moves already driven. With the
countdown, the number in the note is the move number the app shows for the
last move the D.E.P.P. will make, at any time.

Moves are counted as in the app ([plan-check](plan-check.md), `moveNumbers`).
Crash restarts are done by the server, never sent by a client (Ben): they are
not moves and do not count down. Before the first move of the game, choosing
the start field is move 1.

`#depp-fuer-0-zuege` or a second `#depp-fuer-…` tag: not corrected, the game is
skipped and the log says why.

`#depp-gestoppt-<kind>: <reason>`: written by the pilot in place of the order
tag when it stops for an error (see "Stop"); the rest of its line is the
reason, as in the log. A new order on the map, or a new stop, removes it.
Written by hand without a kind (`#depp-gestoppt: …`) it is read too; the game
lists then show the text after the colon.

No look-ahead for other players (`#depp-frei-N` of the first design): dropped
as too much smartness (Ben, 2026-12-14). See "The server refuses the move".

## Game page: the order

### Menu on the map

On the D.E.P.P. map (switch on, [bookmarklet](bookmarklet.md)):

- **left click** on a field of the plan: the D.E.P.P. menu at the mouse. It
  stays open until an entry is clicked, Esc, or a click elsewhere. Since 0.4.0
  it is one menu with the [planner](planner.md): planning entries first, the
  pilot's last (Ben; a click on a next field plans at once, unless a plan point is there and nothing is unsaved); while the plan has unsaved changes the pilot's entries
  are one disabled line `Erst die Planung speichern, dann darf der D.E.P.P.
  ans Steuer.`
- **right click:** the browser's menu as always, nothing of ours (Ben: a page
  cannot add to the browser's menu, so no mix).
- **hover:** nothing.
- Click on a field the plan does not reach, on played moves or on the current
  position: no menu.

Entries, for the plan moves that end on the clicked field, in move order:

| Plan hits the field | Entries |
|---|---|
| once | `Lass den D.E.P.P. bis hier ans Steuer!` |
| 2 – 5 times | `Lass den D.E.P.P. bis Zug X ans Steuer!`, one per hit |
| more than 5 | the first five as above, then a greyed, unclickable `Der D.E.P.P. ist überfordert und versteht nicht, bis zu welchem Zug du ihn ans Steuer lassen wollen würdest.` |
| always, when an order exists | `Nimm dem D.E.P.P. das Steuer weg.` |

A crash restart is not a move, so it has no entry; the move that leaves the
restart does.

Clicking an entry reads the note fresh, replaces a `#depp-fuer-…` tag (or
appends one on a new line) and saves it. It also notes the game's move count
in `depp.pilot.{gameId}` (Bordfunk check, below). If the plan has a check error
before move X, the entry still works; the run stops at the error.

After the click, the game view (bookmarklet and local UI alike,
`orderWithText` in `src/pilot.js`) loads the game again and shows above the
status line:

| Outcome | Text |
|---|---|
| order given | `Der D.E.P.P. darf einen Zug fahren.` / `… N Züge fahren.`, then `Starte ihn in der Spieleliste mit „Lass den D.E.P.P. ans Steuer“.` |
| order taken back | `Der D.E.P.P. hat das Steuer abgegeben.` |
| saving failed | `Speichern fehlgeschlagen (PUT /api/notes/{id}, Status N).` |

### Shown on the game page

- An **orange ring** (`#ff6601`, Ben) around the field of the last move the
  D.E.P.P. will make ([render](render.md)).
- Under the checkpoint boxes: `Der D.E.P.P. darf noch N Züge fahren.` and
  the same button `Nimm dem D.E.P.P. das Steuer weg.` (Ben).
- No order: nothing.

## List pages: the run

### Button

`Lass den D.E.P.P. ans Steuer` at the top right, next to the page heading (Ben).
A toggle: pressed while the run is active; a second click stops it.

On a click:

1. Load my games (`GET /api/games?mine=1`, all, no limit) and the note of each
   (`notes` comes with the game).
2. No game has a `#depp-fuer-…` tag: the button pops out and says
   `Du hast den D.E.P.P. nirgendwo ans Steuer gelassen und jetzt geht er schmollen.`
   No further searches until the next click (Ben).
3. Otherwise the run starts (button pressed), with a round at once.

### A round

While the button is pressed: one round at once, then the next one 2 minutes
after the last round ended, whatever started it (Ben, 2026-12-26). A push from
Karopapier starts rounds earlier (see "Push (turted)"); the 2-minute poll
stays anyway.

1. Load the game list again. Games with a `#depp-fuer-…` tag where I am `next`.
   None: the status under the button says
   `Der D.E.P.P. hat grad nix zu tun und steht pfeifend in der Ecke.` (Ben),
   and the run waits for the next round. If no game has a tag any more, the
   run ends as in step 2 above.
2. For each of them, load the game fresh, with its map. The load after an
   action (did the move arrive, the crash, whose turn, the note) leaves the map
   out: it never looks at it (Ben, 2026-12-29).
3. **Bordfunk check** (below). A message from another player: stop.
4. **Position check.** The plan must go on from exactly where I stand: the
   plan entry the [plan-check](plan-check.md) anchors on must have my current
   position **and** my current vector. Exception: the app saves the plan's first
   entry (where I stand) with vector (0, 0) (152502-b, 151806-b); its vector
   comes from the history, as in the plan check, so only the field counts
   there. The first version of the pilot compared that vector too and stopped
   on 152502 wrongly (Ben, 2026-12-26). Crash entries in the history that the
   plan leaves out (ZZZ 0) are skipped when matching, as in the plan check;
   without that the pilot said "Das Auto steht nicht da, wo der Plan
   weitergeht." on 151457 (Ben, 2026-12-26). Otherwise stop: the game went
   elsewhere (I moved by hand, a crash I did not plan, the plan was changed to
   something else). The next move is the plan entry after the anchor.
5. **Stop** if the plan has no next move (plan end).
   **A wrong plan is driven as far as the server lets it** (Ben, 2026-12-26;
   the first version stopped on any check error at the next move): the check
   never stops a move, `possibles` does (step 6). The check only tells which
   move is the last one still possible: the one right before the step where it
   fails (vector out of reach, a wall in the way, a crash the plan gets wrong;
   not `dark`). That move carries the text `Der D.E.P.P. wollte tun was der Plan
   ihm gesagt hat, aber der Plan war lausig. Darum bleibt der D.E.P.P. hier
   stehen.` as its Bordfunk (instead of the usual one) and ends the order; the
   tag is replaced by the same text in the note (see "Stop"). Where the check
   misses the error and the server refuses, the text goes into the note too
   (step 6).
   **Planned crash:** the next plan entry is a crash restart and the game has
   no `possibles` (the server leaves the field out when a crash is due): see
   "Crash" below. No `possibles` but no crash planned: stop, the lousy-plan
   text into the note.
6. **Move check.** The next move (target field **and** vector) must be in the
   game's `possibles`. If not: "The server refuses the move".
7. Hand in the move (below).
8. Load the game again: one move more, at the planned field with the planned
   vector. Else log it and stop. After the move into the finish the server
   adds one more entry, the car parked off the track at `(0, rank - 1)` with
   `(0, 0)` (`151045-c`); that counts as arrived, and the order ends quietly.
9. Rewrite the note: `#depp-fuer-N-zuege` → `#depp-fuer-(N-1)-zuege`. At 0: stop.
10. **My turn again?** If the reloaded game says I am `next` (last in one
    turn, first in the next), go back to step 3 for this game in the same
    round, everything checked again (Ben, 2026-12-26). The same after a
    planned crash. In a game where I am alone, that drives the whole order in
    one round. The pilot counts the moves the order still allows itself, so a
    note read back stale never makes it drive more than ordered; on the last
    one it sends the last Bordfunk. The move reply ("Danke. **X** kommt als
    nächstes dran") names the next player too, but `next` in the game data is
    an id and needs no HTML.

**Where in the plan am I?** The saved plan keeps the moves played since it was
saved ([plan-check](plan-check.md), `dropPlayed`), and the D.E.P.P. must find
the entry the car stands on. When the plan repeats moves already driven (most
often: a crash puts the car back onto the plan's first field), more than one
entry fits (`planPositions`). The pilot remembers after each action the saved
plan, the entry reached and my move count (`depp.pilot.{gameId}`); while plan
and move count are unchanged, that entry counts. Without that memory and with
more than one fitting entry: stop, `Der Plan wiederholt schon gefahrene Züge;
der D.E.P.P. weiß nicht, wo im Plan er steht.` Found on 152454: the start
field is also the reset point there.

Ben's case (2026-12-14), last in round N and first in round N+1: the plan says
50,50 → 50,52 (vector 0,2). By hand Ben drives 50,50 → 50,51. In round N+1,
50,52 and 50,53 are both possible from 50,51, but neither is planned from
there: the position check (4) finds no plan entry at 50,51 with vector 0,1 and
stops. Steps 4 and 6 together mean: start and target exactly as planned.

What is left: Ben moves by hand in the second between step 2 and step 7, and
it is his turn again at once. `move.php` names no start, so the server would
take the D.E.P.P.'s move from the new position if it is possible there. Step 8
finds it afterwards and stops; the move is made. Accepted.

### The run and the page

- It runs in the page's script, so it ends with a reload or when the tab closes.
- It ends when the user goes to a page that is not a list page (swup page
  change, checked on every round and on each page change). Back on a list
  page, the button is not pressed: one click starts it again.
- **One tab:** the run holds a browser lock (Web Locks API,
  `navigator.locks.request('depp-pilot', { ifAvailable: true }, …)`). The
  browser gives it to one tab of karopapier.de at a time and frees it by
  itself when that tab closes or reloads; nothing is stored. A second tab's
  button says `Der D.E.P.P. fährt schon in einem anderen Tab.` This works only
  within one browser profile: a run on another computer or in another browser
  is not seen. Then the position check (step 4) is what stops a double move,
  with the same one-second gap as above.
- Status line under the button: the state (`Der D.E.P.P. schaut nach …` at the
  start, `Letzte Runde 14:03.`, the whistling, the sulking, the other tab, or
  an error of the run: `Fehler: …`, `Melde dich bei Karopapier an, dann klick
  nochmal.`) and log entries, e.g. `14:03 Spielname: Zug nach 57,60 (noch 11).`,
  `14:05 Spielname: Beendet: Die Planung ist zu Ende.` (also after the run
  stopped). A line about an error (a stop for an error, an order the run
  skips, a failed game) starts with a red ✖ (Ben, 2026-12-28). The log keeps
  7 days (see "The log").
- Button `Loganzeige`, left of the pilot button, cycles through three views
  (Ben, 2026-12-28; kept in `depp.pilot.logView`, [storage](storage.md)):
  1. status line and the last 10 entries (the view before),
  2. the whole kept log in a floating panel under the buttons, with scrollbars,
  3. the status line only; with the run off and nothing to say it reads
     `Der D.E.P.P. ist in diesem Tab nicht am Steuer.`
- My games with an order come from `GET /api/notes` (all my notes at once); if
  that fails, every game where I am next is loaded and its note read.

### Marks in the game list

On the list pages, every game whose note holds a `#depp-fuer-N-zuege` order
gets a mark after its name: `D.E.P.P. fährt noch N Züge` (`… 1 Zug`). So the
games without an order can be checked without waiting for my turn there (Ben,
2026-12-27; the idea of the first draft, 2026-12-09). Shown whether the run is
on or not.

Errors get a red mark with a short text (Ben, 2026-12-28); the long text stays
in the note and the log and is the mark's tooltip:

| Note | Kind | Mark |
|---|---|---|
| two `#depp-fuer-…` tags, or `#depp-fuer-0-zuege` | | `Was soll der D.E.P.P. machen?` |
| stop: Bordfunk of another player | `funk` | `Hat wer dem D.E.P.P. dazwischengefunkt` |
| stop: the plan repeats driven moves | `verloren` | `Der D.E.P.P. kennt sich nimmer aus` |
| stop: the plan must be repaired first | `angefressen` | `Die App hat den Plan angefressen` |
| stop: the car is not where the plan goes on | `auto` | `Der D.E.P.P. steht nicht beim Auto` |
| stop: lousy plan, or a crash due that is not planned | `lausig` | `Der Plan ist lausig` |
| stop: another car on the target | `weg` | `Da ist wer dem D.E.P.P. im Weg` |
| stop: the server refused the move | `regeln` | `Da haben sich wohl die Regeln geändert` |
| stop: the move or crash did not arrive as planned | `konfus` | `Der Server macht den D.E.P.P. konfus` |
| stop: the creator forbids the pilot ([limits](limits.md)) | `verboten` | `Hier darf der D.E.P.P. nicht ans Steuer` |
| `#depp-gestoppt` with an unknown kind or none | | the text after the colon, else `Der D.E.P.P. ist gestoppt` |

An order in the note wins over an old stop tag.

- The notes come from `GET /api/notes` (all at once), loaded when a list page
  is shown and again after every round of the run; in between the marks are
  set from what was loaded, so a page change by swup gets them at once.
- Only the name links in the page's tables (`a[href="/spiele/{id}"]` without an
  image), the same on `/spiele/` and `/dran/`.
- `src/ui/orderMarks.js`; the page is changed only where a mark is missing,
  wrong or gone, so the bookmarklet's MutationObserver does not loop.
- The local UI's game list shows the same marks after the name ([ui](ui.md)).

### The log

`src/pilotLog.js`. One localStorage key per day ([storage](storage.md)): a line
is `[seconds since midnight, game id, code, data]`, the game names once per day.
The German text is made from the code when the log is shown (Ben, 2026-12-28:
a week of a very busy player, ~16 000 moves a day, has to fit next to the
page's own data; the texts of 0.3.3 took ~135–200 characters a line, the codes
~30). A code never changes its meaning; if a text changes, the last 7 days
read with the new text. `-1`: a text stored as it is (anything the catalogue
does not know, and the log of 0.3.3).

| Code | Line | Data | ✖ |
|---|---|---|---|
| 1 / 2 | `Zug nach x,y (noch n).` / `Startfeld x,y (noch n).`, with a 4th part the stop it ended with: `… Beendet: <stop>` | `x,y,n[,stop code]` | if the stop is an error |
| 3 | `Crash wie geplant, weiter bei x,y.` | `x,y` | |
| 4 | `Fehler: <message>` (a game failed in the round) | the message | yes |
| 5 / 6 | `Speicher: D.E.P.P. N K, die ganze Seite N K von etwa 5000 K.` (the daily check), with ` N alte Tage gelöscht.` when days had to go | `deppChars,allChars[,droppedDays]` | 6, from 50 % on |
| 10–22 | `Beendet: <stop>`: 10 Bordfunk (data: name), 11 repeats driven moves, 12 repair first, 13 car not where the plan goes on, 14 plan end, 15 crash not planned, 16 another car, 17 lousy plan, 18 all moves driven, 19 move not arrived, 20 crash elsewhere, 21 refused (data: status), 22 forbidden by the creator, 23 in the finish | | not 14, 18, 23 |
| 30–32 | orders the run skips: 30 two tags, 31 `#depp-fuer-0-zuege` (data: the tag), 32 not my game | | yes |
| -1 | the text as stored | the text | |

**Daily check** (at the first write of a UTC day, Ben 2026-12-28 / 2026-12-29): the days before
the 7 are removed, and so are game settings not seen for 30 days ([storage](storage.md), `tidy`). From 75 % of the space on, all game settings go at once, then the oldest days before today
too, one by one, until the site is below 75 %. Then the first line of the day
says how many characters the D.E.P.P. (`depp.*`) and the whole site use in
localStorage, against about 5 million (browsers allow about that per site; on
karopapier.de the page's own data counts too), and how many days had to go.
From 50 % on the line gets the ✖. The site's own keys are only counted, never
touched; today's log is never dropped by the check (only if a write fails).

**Monthly check** (Ben, 2026-12-29): at the start of the first round in a new
UTC month (`depp.pilot.checked`), every `depp.pilot.{gameId}` entry is checked
with one load of its game, without the map. It goes when the game is finished,
I am not in it, its note has no order tag any more (deleted in the app), or the
game is gone (404). On another error (network) it stays until the next month.
Nothing is logged.

## Bordfunk check

The automatic moves stop when a Bordfunk appears that is not from a D.E.P.P.
(Ben). Bordfunk = `msg` on a move in the game data.

Looked at: every `msg` of another player on a move made after the order was
given (the move count saved in `depp.pilot.{gameId}` at the menu click; if
missing, e.g. the order was given in another browser: after my last move).
Ignored: my own messages, the D.E.P.P. texts below with any login in them
(all four, the lousy-plan text included: another player's D.E.P.P. starting,
stopping or giving up never stops mine), and
the server's crash messages (`-:K…K:-`, e.g. `-:KIch werde 4 Züge zurückgesetztK:-`).

On such a message: stop; the log names the player.

## The server refuses the move

The next move (or the start field) is not in `possibles`. The D.E.P.P. stops
and tells which of two cases it is (Ben, 2026-12-26):

| Case | Text |
|---|---|
| a car of another player in the race (status `ok`) stands on the target: Karopapier does not let a car land on another | `Der D.E.P.P. hat das andere Auto nicht kommen sehen.` |
| no car there: the plan asks for a move the server does not allow, although the D.E.P.P.'s rules let it pass | `Der D.E.P.P. wollte tun was der Plan ihm gesagt hat, aber der Plan war lausig. Darum bleibt der D.E.P.P. hier stehen.` |

Found on 152503 (map 1, checkpoints off): from the start field 13,4, the plan
went onto the finish column (12,3). Without checkpoints the server does not
allow that (KaroWiki "Ziel"), the D.E.P.P. did not know the rule yet (issue #3),
and the first version of the pilot blamed a car that wasn't there. Since the next release
the rule is in [rules](rules.md) ("Finish after a start field"), so the plan
check already fails there and the pilot stops with the plan error.

A Bordfunk needs a move, and here there is none, so the text goes into the note
in place of the `#depp-fuer-…` tag (it shows in the app) and into the log on
the list page (Ben, 2026-12-14).

## Crash

Tried on test game 152454 (map 1, ZZZ 10, Ben alone, 2026-12-15; fixtures
`test/fixtures/live/152454-*`):

- When no move is left, `possibles` is missing in the game data (not `[]`).
- `GET /showmap.php?GID={id}` makes the server do the crash, as in KaroRAUPE:
  reply `AUAAAA! Es quietscht und du knatterst ins Gras... Dafür wirst Du um 4
  Züge zurückgesetzt und startest wieder von 0.` (status 200, no
  `Zum Spiel zurück` link).
- The game then has a new move at the reset point with vector 0,0, `crash: 1`
  and a Bordfunk the server writes itself: `-:KIch werde 4 Züge zurückgesetztK:-`.
  It is my turn again, from the reset point.
- The reset point was the one [crash](crash.md) works out (13,1, the start field).

So for a planned crash the D.E.P.P.:

1. calls `GET /showmap.php?GID={id}` (counts as its move of this round),
2. loads the game again: the last move must be a crash entry on the plan's
   restart field. Else stop (the server put the car elsewhere, the plan is wrong),
3. leaves the countdown as it is (a restart is not a move); the move after the
   restart is handed in next round as usual.

No Bordfunk text of the D.E.P.P. on a crash; the server writes its own.

**Crash without a restart entry** (151452, ZZZ 0; Ben, 2026-12-28): when the
reset point is the field the car stands on (always with ZZZ 0), the app stores
no `(0, 0)` entry; the plan goes on with the first move away from that field,
from vector `(0, 0)` (as in the [plan check](plan-check.md)). No move left,
the next plan entry is no restart, and the reset point is where the car
stands: the D.E.P.P. crashes (`showmap.php`), and the restart counts as the
car standing on the plan's entry. After the crash, a crash entry on the
field of the plan's entry counts as "the car is where the plan goes on".
Before, the pilot stopped there with "a crash is due that is not planned".

## Stop

Removes the `#depp-fuer-…` tag from the note (the rest stays) and logs the
cause. The order is gone until the user gives a new one.

On every stop that is an error, the cause goes into the note in place of the
tag, as the tag `#depp-gestoppt-<kind>: <cause>` (0.3.4; 0.3.2/0.3.3 wrote the
bare text, which no list can mark). The log on the list page is seen only
while it is open; a game left standing over night has to show why in the note,
or it looks as if it had no plan yet (Ben, 2026-12-27), and the game lists
mark it (see "Marks in the game list"). Only the normal ends leave no text:
countdown reached 0, plan end, the finish, the order taken back. A new order replaces the
stop tag.

- the creator forbids it, `#keine-deppen` / `#keine-depp-piloten` ([limits](limits.md); no move),
- Bordfunk from another player (no move),
- position not as planned (no move),
- crash due but not planned (no move),
- the crash put the car somewhere else than planned (after the crash),
- plan end (no move),
- the server refuses the move: another car, or a lousy plan (no move),
- countdown reached 0 (after the move),
- the move went into the finish (after the move; a normal end, no stop tag):
  `Der D.E.P.P. ist dann mal ins Ziel gefahren.`,
- the move did not arrive as planned (after the move),
- `Nimm dem D.E.P.P. das Steuer weg.` on the game page.

## Handing in a move

As in KaroRAUPE (`KaroAPI4J`, `KaroAPI.move` and `selectStartPosition`, read
2026-12-14 from github.com/ultimate/KaroToolsCollection):

| What | Request |
|---|---|
| move | `GET /move.php?GID={id}&xpos={x}&ypos={y}&xvec={xv}&yvec={yv}` |
| start field | `GET /move.php?GID={id}&startx={x}&starty={y}` |
| Bordfunk | `&movemessage={text}` on either |

Same origin with the login cookie, like every other call of the bookmarklet.

Tried on 152454 (2026-12-15, `scripts/move-test.mjs`, replies in `samples/move-test/`):

| Case | Reply |
|---|---|
| start field chosen | 200, `Gut, es geht um Deine Startposition Danke. … kommt als nächstes dran`, link `Zum Spiel zurück` |
| move | 200, `Danke. … kommt als nächstes dran`, link `Zum Spiel zurück` (plus e.g. `Du hast gerade Checkpoint 7 überfahren!`) |
| move refused (vector 0,0 on the own field) | **400**, `Nenene, Du Schummler!!!!!!!!!!! Du bist schon gestartet! Lass den Quatsch!!`, no link |

- The status tells success from refusal; the D.E.P.P. does not read the HTML.
  It still loads the game again afterwards (round step 8).
- `movemessage` arrives as `msg` on the move.
- A move with vector 0,0 is taken as a start request. The D.E.P.P. never sends
  one: restarts come from the server.
- `possibles` entries carry an extra `num`; not used.

## Bordfunk texts

A Bordfunk can only ride on a move (`movemessage`). The D.E.P.P. sends these
texts and nothing else, never a chat or a direct message:

| When | Text |
|---|---|
| first move while the wheel is not with the D.E.P.P. | `{login} hat den D.E.P.P. ans Steuer gelassen.` |
| last move of an order (countdown to 0, or the plan's last move) | `Der D.E.P.P. hat {login} das Steuer zurückgegeben.` |
| first and last at once (e.g. an order of one move) | `Der D.E.P.P. darf auch mal einen Zug machen.` (Ben) |
| the last move a wrong plan still allows | `Der D.E.P.P. wollte tun was der Plan ihm gesagt hat, aber der Plan war lausig. Darum bleibt der D.E.P.P. hier stehen.` |

**"First" comes from the Bordfunk, not from memory** (Ben, 2026-12-26): the
wheel is with the D.E.P.P. when the latest of my own messages in the game is
`… hat den D.E.P.P. ans Steuer gelassen.`; it is back with me after one of the
three texts that give it back, after anything I wrote myself, or when there is
none (the server's `-:K…K:-` does not count). So a new order while it still
holds the wheel, or after a stop without a move, sends no second start text,
and karopapier.de and the local UI agree. (The first version took it from
`depp.pilot.{gameId}.moved`, reset by every order.)

A stop without a move sends no Bordfunk (there is no move to carry it). The
move into the finish sends none either: it ends the order quietly (Ben,
2026-12-28; `finishes` tells it before the move).

## Server writes

| Request | Used for |
|---|---|
| `GET /move.php?…` | hand in one move |
| `PUT /api/notes/{gameId}` `{text}` | give an order, count down, stop |

Before writing the note, the D.E.P.P. reads it again and only replaces the tag,
so an edit made in the meantime is kept (unless in the same second).

## The local UI moves too

So it can be tried before anything changes on karopapier.de (Ben, 2026-12-26):
the standalone UI (phase 1, [proxy](proxy.md) with the key) has the same button
at the right end of its header, while logged in. Same run, same rounds; the
proxy forwards `GET /move.php` and `GET /showmap.php` with `X-Auth-Key` (as
KaroAPI4J and `scripts/move-test.mjs` do). The game view's menu gives orders
there as well.

- Its run, lock and memory (`depp.pilot.*`) live on `localhost`, apart from
  karopapier.de: the Web Lock does not see a run in a karopapier.de tab. Do
  not run both at once; the position check still stops a double move except in
  the same second.
- A note written through the API took a moment to show in the app (Ben, 2026-12-26).

The [mock server](tests.md) answers `/move.php` and `/showmap.php`, so both
frames can be tried without the real server.

## Tests

- `test/autopilot.test.mjs`: tag parsing and rewriting, menu entries for a
  field (one, several, more than five, restarts), the Bordfunk check, the
  position check, the decision move / crash / stop, on the 152454 fixtures.
- `test/pilot.test.mjs`: whole orders on a simulated 152454
  (`scripts/lib/simGame.mjs`: moves only from `possibles`, the crash through
  `showmap.php`): moves with the Bordfunk texts, the planned crash back onto
  the plan's first field, plan end, countdown, a refused move, taking the order
  back, a repeating plan without memory.
- `test/orderMarks.test.mjs`: which notes give which mark.
- Mock server: `GET /mock/live/152454-16-stand?plan=x,y,xv,yv;…` loads that
  state with a plan; `/spiele/`, `/dran/`, `/move.php`, `/showmap.php`,
  `/api/notes` answer from memory. Tried there 2026-12-15: menu, ring, order
  line, a whole run with crash, sulking.
- Live: only by hand. Ben tries it in harmless games first.

## Open questions


`move.php` and the crash were tried on 152454 (2026-12-15), see above.

## Push (turted)

Goal (Ben, 2026-12-26): when Karopapier says it is my turn in a game, start a
round at once instead of waiting for the next poll. The 2-minute poll after the
last round stays regardless. Listen to the push itself, never to the page's UI
(`.game-notifications-wrapper` was tried and dropped: a UI feature, not the
source).

### What the page does (read from its code)

Saved by Ben in `samples/page/` (not in git): `app/Karo.js` (the connection and
the events), `app/305.js` (the TURTED wrapper, webpack module 8977, and
socket.io-client), `app/GameApp.js` and `Karo.js` (what the payload is used
for), `spiele/152503` (`appOptions`).

- **Transport:** socket.io client, 2.x generation (parser protocol 4, so
  Engine.IO 3), to `appOptions.turtedHost` = `https://papa.karopapier.de/`,
  path `/socket.io`. Transports `polling` then `websocket`; once a WebSocket
  worked, `sessionStorage.WS = "ok"` and later only `websocket`.
- **Identification:** `emit("IDENT", { username: <login> })`, sent again after
  every reconnect. **No token, no key, no cookie check visible**: the login
  name is all. Then `emit("JOIN", { channel: "karochat" })` and
  `{ channel: "livelog" }`.
- **Incoming:** `emit("EVENT", { event, payload })`. Events:
  - `otherMoved`: a move in a game of the identified user. The app marks it
    `related`; `payload.nextId === my id` → "user:dran" (my turn),
    `payload.movedId === my id` → "user:moved".
  - `anyOtherMoved`: a move in any game (channel `livelog`), not related.
  - `CHAT:MESSAGE`, `msg`: chat and messages.
- **Payload of a move** (fields the app reads): `gid`, `name` (game name),
  `movedId`, `nextId`, `nextLogin`, `moveX`, `moveY`, `cps` (checkpoints passed).
- The page also refetches its "dran" list every 120 s, push or not: the same
  safety net as our poll.
- The old 2016 client (KaroBackbone, SockJS to `ape.karopapier.de`, `ident`
  with `{id, username, token}`) is outdated.

### Confirmed by the probe (Ben, 2026-12-26)

`scripts/turted-probe.mjs "Ben Mor" 10`, frames in
`test/fixtures/turted/152503-probe.jsonl` (game 152503, three bots):
- A plain WebSocket from Node (no `Origin`, no cookie) to
  `wss://papa.karopapier.de/socket.io/?EIO=3&transport=websocket` works without
  polling first. Engine.IO 3: open frame `0{sid, upgrades: [], pingInterval:
  25000, pingTimeout: 5000}`, then `40`; the client pings `2`, the server
  answers `3`.
- `IDENT {username}` and `JOIN {channel}` are answered with
  `42["OK", <the same data>]`. The login name is all it takes; the server
  checks nothing else. Not a secret (Ben, 2026-12-26): the moves are public
anyway, polling all games gives the same. The one event that may be personal
is `msg`: the app only counts it as an unread message (`uc + 1`) and ignores
its payload; whether that payload holds sender or text is unknown (not seen).
- Events seen: `otherMoved` `{gid, name, movedId, movedLogin, moveX, moveY,
  nextId, nextLogin}` for every move in my game, my own included; `yourTurn`
  `{gid, name}` right before the `otherMoved` that names me as next;
  `youMoved` `{gid, name}` after my own move.
- Not seen yet: a game where I am alone (152454 was finished).

### How the D.E.P.P. uses it (0.3.0)

- `src/push.js`: `listenForTurns({ login, myId, onTurn })`, a plain WebSocket
  with the Engine.IO 3 frames above, no socket.io library. Sends only
  `IDENT {username: login}`, joins no channel (never `livelog` or `karochat`).
  "My turn" = `yourTurn`, or `otherMoved` with `nextId` = my id (both come; one
  round covers them). Reconnects after 1 s, 5 s, 15 s, then every 60 s; an
  `OK` resets that.
- `src/ui/pilotButton.js`: the listener starts with the first round (when the
  login is known) and closes when the run stops. A "my turn" → a round 2 s
  later; during a round, right after it. The round checks everything from the
  server's data as before; the push only decides *when*.
- The poll 2 minutes after the last round stays; the push failing changes
  nothing but the speed. It also covers what sends no push: an order given
  without a move, e.g. a `#depp-fuer-…` tag typed into a note by hand (Ben).
- Seen working by Ben in the local UI (localhost:8052) on 152502, in real
  time (2026-12-26): the server takes a browser on `localhost` too.
- Both frames (bookmarklet and local UI) use it.
- `localStorage['depp.push'] = 'off'`: no push, polling only. Used for the mock
  run, so nothing connects to Karopapier from there.
- Tests: `test/push.test.mjs` replays the probe frames through a fake
  WebSocket (IDENT only, four "my turn" for the two turns, ping, reconnect,
  garbage).
