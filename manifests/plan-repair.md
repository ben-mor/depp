# plan-repair

`src/planRepair.js` – detects and repairs one known bug of the Karopapier
planner: **the app eats plan moves that repeat moves already driven**, first
seen as an eaten respawn point (specified 2026-12-11, version 0.2.1), then in
general without a crash (issue #1, 2026-12-26). Bug report filed by Ben; the fix is expected in the app around
April 2027. Until then the D.E.P.P. handles it; this whole manifest can go when
the app is fixed.

## The bug

When the app saves a plan, it drops the moves played since the last save (see
"Numbering" in [plan-check](plan-check.md)). Whether that is intended even at
the start of the plan is unknown. It does this not only at the start of the
plan but at **every** plan entry on a field already driven, so also at every
planned crash restart. The full rule as known now is in "The app's save"
below; this section tells the first case.

The two kinds of `(0, 0)` entries are not the same thing. The Karopapier wiki
("Was zählt als Zug?"): placing the car on a start field is a move; a crash (the
automatic reset) is not. So the first `(0, 0)` entry of a game is a real move
and belongs in the plan; a restart entry only marks where the crash puts the
car. What the app does at a restart entry:

1. take a history entry at the position of the restart `R` (any visit),
2. drop every following plan entry that was driven from the field before it
   (position and vector),
3. keep the last dropped one as the new segment start, with vector `(0, 0)`.

The restart `R` and the re-driven stretch are gone; the plan now "restarts"
at a point on the old route. The result is a wrong restart for the D.E.P.P.
If nothing follows the re-driven stretch, the app drops the restart and the
stretch altogether: the plan then ends with the crash.

Confirmed live on the test game 152453 (Ben, 2026-12-14, since dropped; the
plans written and the games after the app's save are in `test/fixtures/live/`): re-driving to the
end of the history (a), stopping at the first difference (b), two eaten
restarts in one plan (c), the latest of two history entries at `R` counts
(d), nothing after the stretch drops it all (e), leaving the route at once is
kept (f). The app saves the plan it has in memory: a plan written by the
D.E.P.P. while the game is open in the app is overwritten by the next save
there, unless the app reloads the game first.

It only happens when the plan drives along the player's own earlier route
(same steps from field to field), after a crash restart or after any plan
entry on a field already driven (151226, 152508). It happens at the next save
in the app, also when the user only opens and saves without editing there.

| Fixture | Before the save | After the save |
|---|---|---|
| `152393-a` → `152393-b` | crash at 54,15, restart 20,3 `(0,0)`, then 21,3 … 25,3 `(1,0)` = history 8–12, then 26,4 | crash, 25,3 `(0,0)`, 26,4 |
| `151588-b` → `151588-a` | restart 140,53 `(0,0)` = history 3 (crash entry), 139,54 `(-1,1)` = history 4, then 137,55 | 139,54 `(0,0)`, 137,55 |

`151045` d → e showed the same (110,101 → 111,102 = history 120); those plans
are not kept as fixtures.

## Crash number N

Every affected crash is named by its number `N`: all crash entries counted from
the start of the game, played ones (history, admin relocations included) and
planned ones, starting at 1. Chosen because it is the most stable handle: it
does not change when moves are played (unlike the plan step) or when the
route is changed around a blocked spot (unlike game move numbers or the
distance to the end of the plan). Only adding or removing a crash before it
changes it.

`X,Y` is the correct respawn point `R` of that crash, as predicted by
[crash](crash.md).

## Note tag

```
#app-plan-respawn-point-eaten-N-X-Y
#app-plan-moves-eaten-X-Y
```

e.g. `#app-plan-respawn-point-eaten-3-20-3`. The second form is for the bug
without a crash; `X,Y` is the anchor `A` (e.g. `#app-plan-moves-eaten-95-14`);
it is stale when no eaten or risky spot has that anchor.

**With the route (Ben, 2026-12-26).** While the plan is still whole (at risk),
the tag gets the fields of the stretch the app will eat, but **only when the
history alone would not give it back** (two driven routes, or another one than
planned); otherwise it is too noisy:

```
#app-plan-moves-eaten-10-4: 11,4 12,4 13,3 14,3 16,3 19,3 22,3 25,3 28,3 31,3 34,3 36,3 37,4 37,5
```

Fields only, from the first eaten entry to the field that is left as `(0,0)`;
the vectors follow from the fields. The crash tag takes the same form
(`#app-plan-respawn-point-eaten-N-X-Y: …`, starting from standstill at `X,Y`).
When the app has eaten the stretch, the repair uses these fields instead of
searching the history, if they can be driven and end on the eaten field;
otherwise they are ignored. A tag whose fields are missing or no longer match
is replaced. A stretch that runs to the plan end gets no fields (the app drops
it, nothing to repair). One tag per affected crash, so the
note may hold several. The tags live in the game note (`notes`,
`PUT /api/notes/{id}`), the rest of the note is never touched.

## Detection

Run on the stored plan after `dropPlayed`, crash by crash, with the same
crash prediction as [plan-check](plan-check.md).

### The app's save, as far as known (issue #1, 2026-12-26)

Found on 152453 (a–f, live) and 151226 (Ben's plan as saved, `-a`, and as
meant, `-b`). The app treats any part of the plan that repeats moves already
driven as "played" and cuts it out:

- An **anchor** is a plan entry (index ≥ 1) whose **field** (vector ignored) is
  at some history visit `h[i]`, any visit, not only the latest.
- If the next plan entry equals `h[i+1]` (field and vector), a stretch starts.
  It goes on as long as each step from one plan entry's field to the next
  entry was driven, at **any** visit of that field, whatever the vector there
  (the step's own vector follows from the two fields). The app drops the
  stretch and keeps its last entry as a restart `(0, 0)`. Across visits:
  152508-c rode the second lap up to `28,3`, the end of the history, then on
  as in the first lap; the app ate all 14 entries at once (152508-d). Ben: the
  row-4 route (steps of `(2,0)`) would have been eaten the same way.
- A restart anchor `(0, 0)` is dropped too (the known case); an ordinary
  anchor stays (151226, entry 144: `95,14 (1,3)` kept, `96,16` and `96,17`
  dropped, `95,18 (0,0)`: a restart without a crash).
- A stretch that runs to the plan end is dropped altogether (152453-e).

`appSave()` in `scripts/lib/appSave.mjs` is this model; it reproduces all six
152453 saves, both places in 151226, and 152508 a→b and c→d (the rest of Ben's recreated `-b`
differs by one extra move, his own).

### Eaten (the bug already happened)

At a planned crash with reset point `R`, the next plan entry `E` has vector
`(0, 0)` but `E ≠ R`. Take **every** history entry at `R`, `h[i]` (151226: the
second of three visits). The route is followed through the driven steps as in
the save model, across visits; drivable (each vector within one of the one
before, from standstill at the restart), no state twice. It is the bug when there is
exactly one route `h[i+1] … h[i+m]` with:

- `h[i+m]` at the position of `E`, and the history entries
  `h[i+1] … h[i+m]` all exist (the route the app ate),
- the plan entry after `E` is **not** `h[i+m+1]` (the app would have eaten it too).

If there is none, it is not this bug: plain crash error as before. If there
is more than one, it probably is, but the D.E.P.P. can't tell which route was
meant: the plain error plus the unclear hint, unless the tag in the note
carries the fields (see "Note tag"). Also not when the route `h[i+1] … h[i+m]` holds a crash
entry, or when `h[i+1]` cannot be driven from standstill (vector beyond ±1):
the plan cannot have re-driven it from the restart (`151045-b`, found
2026-12-14).

**Without a crash** (151226, entry 144): the check fails with a vector or
jump error at a `(0, 0)` entry `E` right after an ordinary move `A`, and at
least one plan entry follows `E`. It is the bug when exactly one route
of driven steps (across visits, drivable from `A`'s vector, no state twice)
from `A`'s field ends on `E`'s field, holds
no crash, is not followed by the plan entry after `E`, and its first move can
be reached from `A`'s vector. Repair: replace `E` with that route (real
vectors). Two or more such routes: the D.E.P.P. can't tell which one was
meant, so no repair and no tag: the plain error plus the hint that moves were
eaten and which fields they ran between. 152508-d is such a case: from 10,4 to
37,5 Ben drove the row-3 route (`(3,0)` steps) and the row-4 route (`(2,0)`
steps), and either would have been eaten.

### At risk (the bug will happen at the next save)

Every anchor of the save model above (`riskSpots`): a plan entry whose field is
at a history visit `h[i]` and that is followed by `h[i+1]`. At a planned crash
restart it is that crash's risk (as before, now at any visit); anywhere else it
is a risk of the new kind. The plan itself is valid; the next save will break it.

Confirmed on 152508 (map 3, Ben, 2026-12-26): the plan entry `12,4 (1,1)`
(history `12,4 (0,-1)` and `12,4 (1,0)`) followed by 15 moves as driven after
the first visit: the app kept `12,4 (1,1)`, dropped 14 entries and kept
`37,5` as `(0,0)`, exactly as the model says. So an ordinary anchor with
another vector is enough, and 152454-a's risk at 14,2 is right.

ZZZ 0 restarts without a `(0, 0)` entry (see plan-check) are not at risk:
there is no segment start for the app to trim.

## What the D.E.P.P. does

It shows what it found and offers a button. **It writes only when the user
clicks** (Ben, 2026-12-14). Without the click nothing changes on the server.

| Case | Check result | Button writes | Plan | Note |
|---|---|---|---|---|
| At risk (at a crash, or moves) | as before (usually valid) + hint | `Notiz ergänzen` | unchanged | add tag |
| Eaten, at least one plan entry after `E` | the plan is checked **as repaired** + hint | `Plan reparieren` | repaired | add tag |
| Eaten, `E` is the last plan entry | the crash error as before + hint | – (no button) | unchanged | no tag |

The last row does not come from this bug as seen live (scenario e: the app
drops such a tail); it stays as a guard for plans saved otherwise.
| Tag without a matching crash | – | `Notiz aufräumen` | – | remove that tag |

One button per game view, not per crash: it does everything the table lists
for all crashes of the plan at once. Its label is the strongest case:
`Plan reparieren` if any plan is repaired (the note changes with it),
otherwise `Notiz ergänzen` or `Notiz aufräumen`. A `title` lists every change
(`Wiedereinstieg bei Crash 3 (20,3) wieder einsetzen`, `Notiz: #app-plan-… ergänzen`, …).

The check result shown before the click is already the one of the repaired
plan, so the user sees what the repair would give.

### Repair

Replace `E (0,0)` with `R (0,0)`, `h[i+1]`, …, `h[i+m]` (the real vectors from
the history). Then the normal check runs on the repaired plan. The entries
put back are real moves from the same state, so they are legal; any error is
in the part after them.

**Only with moves after the bug.** If `E` is the last entry, nothing in the
plan proves that the bug caused it, and a repair would be eaten again the next
time the plan is opened in the app. So only the error and the hint.

### Note format

A new tag goes on its own line at the end of the note. A removed tag is cut
out with its line if the line holds nothing else, otherwise only the tag. The
rest of the note stays byte for byte.

### Tag matching

A tag `N-X-Y` matches when planned crash N exists and its reset point is
`X,Y`. A tag whose crash is played, gone, or has another reset point (the
route changed) is removed. Several tags are handled independently. When the
check stops at an error, tags of crashes after the last one it reached stay:
the D.E.P.P. cannot know them.

## Writing

The first writes of the D.E.P.P. Both go through the [api-client](api-client.md):

| Function | Request (from `docs/karopapier_api.html`) |
|---|---|
| `savePlan(gameId, entries)` | `PUT /api/planned-moves/{id}`, JSON body `[{x, y, xv, yv}, …]` |
| `saveNote(gameId, text)` | `PUT /api/notes/{id}`, JSON body `{ "text": "…" }` |

The docs write the plan values as strings (`{x:"1",…}`); the D.E.P.P. sends
them the same way. The first real write is a manual test by Ben in a harmless game.

**Safety:** on the click, the D.E.P.P. loads the game again first. It writes
only if the stored plan and note are still exactly the ones it checked;
otherwise it writes nothing, checks the fresh state and shows it (the user may
have saved in the app meanwhile). Plan first, then note. If the note write
fails after the plan was written, the message says so; the next load offers
the note change again.

After writing, the D.E.P.P. loads the game again and checks anew.

Runs in the bookmarklet on the game page (switch on) and in the standalone UI.
The proxy of the standalone UI must forward `PUT` for these two paths.

Ben knows the repaired plan will be eaten again when he next saves in the app;
the tag tells him (and the D.E.P.P.) that this is the known bug.

### The public promise

The wiki page (updated by Ben, 2026-12-14; since 0.3.0 without "Er zieht
nicht", see the [README](README.md)) says: *Er plant nicht. (Abgesehen von einem Bug in der App, der Planungen kaputt macht. Dann
repariert der D.E.P.P. den Plan, so gut er eben kann.)* The install page and
the README say the same, plus that nothing changes before the click.
Draft of the wiki page: `docs/wiki/D.E.P.P..wiki`.

## Messages

Shown under the check result, in normal text colour, the button after them.

| Case | Hint |
|---|---|
| At risk | `Achtung: Die App wird beim nächsten Speichern den Wiedereinstieg bei Crash N (X,Y) verschlucken.` |
| Eaten, repaired | `Die App hat den Wiedereinstieg bei Crash N (X,Y) verschluckt. Der D.E.P.P. prüft den Plan so, wie du ihn gemeint hast.` |
| Eaten, last entry | `Die App hat vermutlich den Wiedereinstieg bei Crash N (X,Y) verschluckt.` |
| Stale tag | `In der Notiz steht #app-plan-respawn-point-eaten-N-X-Y, aber dazu gibt es keinen Crash mehr.` |
| Moves eaten (repaired) | `Die App hat nach Zug N (X,Y) Züge verschluckt, die schon gefahrene wiederholen. Der D.E.P.P. prüft den Plan so, wie du ihn gemeint hast.` |
| Moves at risk | `Achtung: Die App wird beim nächsten Speichern Züge nach Zug N (X,Y) verschlucken, weil sie dort schon gefahrene Züge wiederholen.` |
| Stale moves tag | `In der Notiz steht #app-plan-moves-eaten-X-Y, aber an der Stelle verschluckt die App nichts mehr.` |
| Unclear (moves) | `Die App hat nach Zug N (X,Y) vermutlich Züge verschluckt, die schon gefahrene wiederholen. Welche, weiß der D.E.P.P. nicht: Du bist mehr als einen Weg von X,Y nach U,V gefahren. Trag sie in der App wieder ein.` |
| Unclear (crash) | `Die App hat vermutlich den Wiedereinstieg bei Crash N (X,Y) verschluckt. Welche Züge danach, weiß der D.E.P.P. nicht: Du bist mehr als einen Weg von X,Y nach U,V gefahren.` |
| After writing | `Der D.E.P.P. hat Plan und Notiz angepasst. Ist das Spiel in der App offen, lade es dort neu, bevor du speicherst.` / `Der D.E.P.P. hat die Notiz angepasst.` |
| Changed meanwhile | `Plan oder Notiz haben sich inzwischen geändert. Der D.E.P.P. hat nichts geschrieben und neu geprüft.` |
| Write failed | `Speichern fehlgeschlagen (PUT /api/notes/{id}, Status N).` – names the failing request |

Past moves are numbered by `historyNumbers(moves)`: placing the car is move 1,
crash entries get `null`, as the app and the server's `moveCount` count them
(fixture `151672`); the map draws them ([render](render.md)).

Move numbers in all messages stay those of the **stored** plan (what the app
shows, see "Numbering" in [plan-check](plan-check.md)); the put-back entries
get no numbers of their own (in the stored plan they are one restart, no move). The map draws
the repaired plan, the put-back entries as a dotted line (see
[render](render.md)).

## Tests

| Fixture | Expected |
|---|---|
| `152393-a` | valid, at risk: `#app-plan-respawn-point-eaten-3-20-3` (2 played crashes, the crash at step 16 is the 3rd) |
| `152393-b` | eaten, 2 entries after `E`: repaired, valid, same tag |
| `152393-c` | eaten, 1 entry after `E`: repaired, valid, same tag |
| `151588-b` | at risk: `#app-plan-respawn-point-eaten-3-140-53` (1 played, planned crashes at steps 9 and 30) |
| `151588-a` | eaten, repaired, valid, same tag; replaces the start-field rule in plan-check |
| `151226-a` | eaten at crash 15 (second visit of 96,5) and moves eaten after 95,14: both repaired, back to `-b`, two tags |
| `152508-a` / `-b` | as meant (risk at 12,4) / saved in the app (moves eaten, repaired back to `-a`) |
| `152508-c` / `-d` | as meant, across both laps (risk at 10,4, the tag with the fields) / saved in the app (14 entries eaten; without the fields two driven routes, so hint only; with them repaired back to `-c`) |
| `151226-b` | as meant: two risks (crash 15, moves after 95,14); with both tags nothing to do |

Hand-made maps: eaten with `E` as the last entry (error, no tag, no repair);
two eaten crashes in one plan (two tags); a stale tag (removed); a crash
restart that leaves the old route at once (nothing).

Note editing: tag added at the end, removed with and without its own line,
rest unchanged. Writing (mock transport): no write without the click; nothing
written when plan or note changed meanwhile; plan before note; values sent as
strings.

## Open questions

- The app logic is inferred from 151226, 152393, 151588 and confirmed by the
  live scenarios 152453 a–f and 152508 a→b, c→d; untested: a plan that ends
  with a lone restart entry `R (0,0)`.
- Should the "eaten, last entry" case get the tag too, so it is repaired once
  moves are added after it? (Now: no tag, per Ben.)
