# D.E.P.P. – Dein Ergebener Planungs Prüfer

Prüft deine gespeicherte Planung auf [Karopapier](https://www.karopapier.de):
erlaubte Vektoren, Wände und vor allem den Wiedereinstiegspunkt nach einem
Crash, so wie der Server ihn wirklich berechnet (siehe
[docs/zzz_bei_crash.html](docs/zzz_bei_crash.html)).

Seit 0.4.0 kann man auf seiner Karte auch planen: Er zeigt die nächsten
Felder (weiß möglich, rot danach unvermeidlich ein Crash, grau unbekannt), setzt
nach einem geplanten Crash den Wiedereinstiegspunkt selbst und speichert die
Planung erst auf *Planung speichern*. Wenn ein Fehler der App eine Planung
kaputt gemacht hat, bietet er eine Reparatur an; auch die schreibt er erst,
wenn man auf seinen Knopf klickt.

Er zieht nicht von sich aus. Seit 0.3.0 fährt er die Planung nur, wenn man ihn
auf der Karte ans Steuer lässt (`#depp-fuer-N-zuege` in der Notiz) und auf der
Spieleliste den Knopf *Lass den D.E.P.P. ans Steuer* drückt, höchstens die
erlaubten Züge. Schreibt jemand anderes im Bordfunk, gibt er das Steuer zurück;
er selbst schreibt dort nie etwas. Hört er wegen eines Fehlers auf, steht der Grund in der Notiz. Die Spieleliste
markiert die Spiele, in denen er einen Auftrag hat, und rot die, in denen er
wegen eines Fehlers aufgehört hat.
Wer ein Spiel erstellt, kann ihn in der Bemerkung verbieten: `#keine-deppen`
(gar nicht), `#keine-depp-piloten` (nicht ans Steuer), `#keine-depp-plaene`
(nicht prüfen, nur die Planung der App fahren).
Jede Anfrage ist als `D.E.P.P.` gekennzeichnet.

## Installationsanleitung

Die Installationsseite <https://ben-mor.github.io/depp/> hat ein Lesezeichen
zum Ziehen in die Lesezeichenleiste. Auf einer Spielseite angeklickt, lädt es
den D.E.P.P. in die Seite: neben *NA:WIEDAD?* erscheint ein Kästchen
**D.E.P.P.**; ist es an, ersetzt der D.E.P.P. die Karte. Kein Add-on, kein Key.

## Entwicklung

- `npm install && npm run build && npm start` – die eigene Seite zum Testen
  und Debuggen auf `http://localhost:8052` (braucht Node 22 und den API-Key)
- `npm test` – Tests auf gespeicherten Spielen, ohne Server
- `node scripts/mock-server.mjs` – Oberfläche mit Testdaten auf Port 8053;
  `/spiele/<id>` zeigt eine gespeicherte Spielseite zum Ausprobieren des Lesezeichens
- Aufbau und Regeln: [manifests/README.md](manifests/README.md)

## Neue Version veröffentlichen

```bash
npm version minor
git push --follow-tags
```

`npm version` erhöht die Version in `package.json` und legt den Tag an (z. B.
`v0.2.0`). Vorher die [Checkliste vor dem Release](docs/release-checklist.md)
durchgehen. Der Push startet den Workflow `.github/workflows/release.yml`:
Tests, Build, ein GitHub-Release mit `depp-<version>.js` und die neue
GitHub-Pages-Seite. Das normale Lesezeichen lädt die neue Version spätestens
nach einer Stunde. Einmalig nötig: in den Repository-Einstellungen unter
*Pages* als Quelle „GitHub Actions“ wählen.

Die Seite lässt sich auch ohne neue Version neu veröffentlichen: unter
*Actions → Release → Run workflow* (von `main`). Ein schon veröffentlichtes
`depp-<version>.js` ändert sich dabei nie; weicht der Build davon ab, bricht
der Workflow ab und die Version muss erhöht werden.
