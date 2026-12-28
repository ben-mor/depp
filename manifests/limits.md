# limits

`src/limits.js` – what the game's creator allows the D.E.P.P. (0.4.0, Ben
2026-12-28).

## Tags

The creator writes them into the game's `comment` (the "Bemerkung" when the
game is created; `GET /api/games/{id}` returns it as `comment`, plain text:
in 152508 `für den Depp`, from the random map creator a JSON text). Matched
anywhere in the comment, case ignored, not as the start of a longer tag
(`#keine-deppen` doesn't match `#keine-deppenx`).

| Tag | Checker / planner | Pilot |
|---|---|---|
| `#keine-deppen` | none: on the game page no switch, no D.E.P.P. map, no status line; the page stays as it is. The local UI shows only the text. | stops (below) |
| `#keine-depp-piloten` | as usual, but no order menu on the map and no orange ring; under the checkpoints the text, and `Nimm dem D.E.P.P. das Steuer weg.` if an order is in the note anyway | stops (below) |
| `#keine-depp-plaene` | none: in place of the `D.E.P.P.` checkbox `D.E.P.P. Züge [n] Speichern` (n: the current order, else 0). Saving writes `#depp-fuer-n-zuege`; 0 removes it. The local UI shows the text and the same form. | drives blindly (below) |

`#keine-deppen` includes the other two. `deppLimits(game)` →
`{ none, noPilot, noPlans }`.

Tactical crashes (`crashallowed`) and the start direction stay social rules:
the D.E.P.P. doesn't enforce them, nor do Karopapier's own UIs (Ben).

## Texts

| Where | Text |
|---|---|
| `#keine-deppen` (local UI) | `In diesem Spiel will der Spielersteller keine D.E.P.P.en (#keine-deppen).` |
| `#keine-depp-piloten` | `In diesem Spiel darf der D.E.P.P. nicht ans Steuer (#keine-depp-piloten).` |
| `#keine-depp-plaene` | `In diesem Spiel will der Spielersteller keine D.E.P.P.-Pläne (#keine-depp-plaene). Der D.E.P.P. prüft hier nichts und fährt nur die Planung der App, bis der Server einen Zug ablehnt.` |
| the form | `D.E.P.P. Züge`, title `Wie viele Züge darf der D.E.P.P. fahren? 0 = gar keine.`, button `Speichern` |

After saving, the order texts of the [autopilot](autopilot.md) (game page: as
a note in the corner; local UI: above the text).

## Pilot

- `#keine-deppen`, `#keine-depp-piloten`: an order in the note (written by
  hand) stops at once, as an error: `Der Spielersteller will in diesem Spiel
  keinen D.E.P.P. am Steuer.`, stop tag kind `verboten`, list mark `Hier darf
  der D.E.P.P. nicht ans Steuer`, log code 22.
- `#keine-depp-plaene`: the pilot drives the app's plan as saved, without
  check or repair (Ben: "blindly send the next move until the server refuses
  the next one"). Where the car stands in the plan, the start, crashes, the
  Bordfunk and the countdown work as usual; a planned move the server doesn't
  offer ends the order like a lousy plan (`lausig`).

## Not covered

- The game lists can't see the comment (`games?mine=1` doesn't return it), so
  a game with these tags is marked like any other from its note.
