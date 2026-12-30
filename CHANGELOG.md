# Changelog

What changed in each release, newest first. Before a release, see
[docs/release-checklist.md](docs/release-checklist.md).

## 0.4.2 (2026-12-30)

### Changed

- The pilot sends no Bordfunk any more: no "… hat den D.E.P.P. ans Steuer
  gelassen.", no "… das Steuer zurückgegeben.", no lousy-plan text on its last
  move. Other players found the messages a nuisance. Why it stopped still goes
  into the note and the log. The texts older versions wrote are still
  recognised, so another player's D.E.P.P. never stops yours.

## 0.4.1 (2026-12-29)

### Fixed

- The D.E.P.P. filled the browser's storage on karopapier.de: it kept a copy of
  the map for every game it loaded and never removed it (1.3 MB after a few
  weeks). Maps are no longer stored; the old copies are removed at the next
  start. The pilot's load after a move leaves the map out, it never needs it.
- The pilot's log uses UTC days, so a change of time zone neither splits nor
  repeats a day, and the daily memory check runs once per UTC day. Times are
  still shown in local time; entries of the last days before the update show
  shifted by the zone's offset until they are pruned.

### Changed

- Old storage is tidied: a game's view settings go after 30 days unseen (all
  at once when the site's storage is 75 % full), and once a month the pilot
  drops its state for games without an order any more (e.g. the order was
  deleted in the app, or the game ended).
- Local UI: no "Cache leeren" any more, there is no cache.

## 0.4.0 (2026-12-29)

### Fixed

- The pilot's move into the finish stopped the order with "Der Zug ist nicht wie
  geplant angekommen" (the server parks the car after the finish). It now ends
  quietly, without a Bordfunk, and the log says `Beendet: Der D.E.P.P. ist dann
  mal ins Ziel gefahren.`
- The move numbers of past moves on the map now match the app: the start is
  move 1 and a crash is no move (before, every crash added one).

### Added

- The planner: the D.E.P.P. map is a plan editor, on the game page and in the
  local UI. Next fields after the plan's end (white possible, red crash
  unavoidable after it, gray unknown at night; fields behind a wall or under
  another car are hidden but can still be planned; 20 % transparent), one click
  plans the move (the map menu with `Hierhin planen` only where the plan has a
  point), a red diamond where braking from the plan's end would stop, illegal
  moves (through a wall) planned on without a crash and the plan drawn on
  after its first error, the restart after a planned crash set automatically (ZZZ 0
  included), `Rückgängig` / `Wiederholen` (Ctrl+Z / Ctrl+Y; with no change left,
  `Rückgängig` takes steps off the end of the plan), `Planung löschen`
  and `Planung speichern`. Nothing is written before that click; unsaved
  changes are warned about.
- Games with checkpoints off: a move that touches a finish field after a
  start field is no longer allowed, the same as on the server (#3). The plan
  check reports it as a vector error, and the pilot stops before sending it.
- A changelog, and a step for it in the release checklist.
- The font size of the move numbers on the map can be set: "Zugnummern" next
  to the D.E.P.P. checkbox on the game page; in the local UI above the map.
- The game's creator can switch the D.E.P.P. off in the comment ("Bemerkung"):
  `#keine-deppen` (not at all), `#keine-depp-piloten` (no pilot),
  `#keine-depp-plaene` (no checker; only the number of moves for the pilot,
  which then drives the app's plan unchecked until the server refuses a move).

### Changed

- Local UI: no settings screen any more. "Zugnummern" and "Vereinfachte
  Kartendarstellung" sit above the map, "Anzahl Spiele in der Liste" at the
  top of the game list, "Cache leeren" next to "Abmelden".

## 0.3.4 (2026-12-28)

- The pilot handles ZZZ 0 crashes that the plan doesn't store as a (0,0)
  move (151452).
- Stop reasons go into the note as `#depp-gestoppt-<kind>: <reason>`. A new
  order replaces the stop tag.
- In the game lists, stopped games get a short red label, and the tooltip
  shows the full reason.
- Error lines in the pilot log start with a red ✖.
- A new "Loganzeige" button switches the log between three views: the short
  view, the whole log in a scrolling panel, and the status line only.
- The pilot log now keeps 7 days and stores each day under its own key in a
  short coded form. Each day it also writes a line saying how much storage
  is in use, marked with ✖ from 50%. From 75%, the oldest days are dropped.

## 0.3.3 (2026-12-27)

- Game lists (`/spiele/`, `/dran/` and the local UI) show a mark on every
  game that has a D.E.P.P. order, with the moves it has left.

## 0.3.2 (2026-12-27)

- When the pilot stops because of an error, it writes the reason into the
  game's note, where the order was.

## 0.3.1 (2026-12-26)

- ZZZ 0: crash moves the plan leaves out no longer throw off the position.

## 0.3.0 (2026-12-26)

- The autopilot, "der andere D.E.P.P." (Dramatisch Energischer Planungs
  Pilot): it drives your plan up to the move you choose on the map.
  - You start it with the button on the list page.
  - It wakes up on Karopapier's push and polls 2 minutes after the last
    round.
  - It hands the wheel back on a Bordfunk message from someone else.
- Plan repair also covers moves the app eats from stretches already driven,
  not only restarts (#1).
- Games without checkpoints: their checkpoint fields count as floor, and
  only the finish counts (#2).
- The footer shows the version.
- The install page shows the bookmark addresses as copyable code blocks.

## 0.2.2 (2026-12-14)

- Move numbers are counted the same way as in the app.
- New setting "Vereinfachte Kartendarstellung", which draws every wall
  green.

## 0.2.1 (2026-12-14)

- Plan repair: one click repairs the respawn point the app ate from the
  plan.
- Wiki page draft and hints on the install page.

## 0.2.0 (2026-12-14)

- The bookmarklet: the D.E.P.P. for everyone, right on the game page.
- A plan may start at the reset point of a crash the server hasn't
  recorded yet.
- Checkpoints and the finish don't count if you touch another checkpoint or
  the finish afterwards. The finish can only ever be reached last.
- ZZZ 0 is handled properly.
- The map always has the same size, there are move numbers like in the
  app, and a refresh button.
- `P` fields count as walls, and a ring shows where the actual re-entry
  point will be.

## 0.1.0 (2026-12-06)

- First release: the plan checker in the local UI (through the proxy), and
  the release workflow.
