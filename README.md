# D.E.P.P. – Dein Ergebener Planungs Prüfer

Prüft deine gespeicherte Planung auf [Karopapier](https://www.karopapier.de):
erlaubte Vektoren, Wände und vor allem den Wiedereinstiegspunkt nach einem
Crash, so wie der Server ihn wirklich berechnet (siehe
[docs/zzz_bei_crash.html](docs/zzz_bei_crash.html)).

Der D.E.P.P. liest nur. Er ändert keine Planung und macht keine Züge.
Jede Anfrage ist als `D.E.P.P.` gekennzeichnet.

## Phase 1: eigene Seite über einen lokalen Proxy

Braucht Node 22.

```bash
npm install
npm run build
npm start
```

Dann `http://localhost:8052` öffnen und den API-Key eingeben (zu finden auf
karopapier.de unter `/api/key`, solange man dort angemeldet ist).

## Lesezeichen (für alle)

Die Installationsseite <https://ben-mor.github.io/depp/> hat ein Lesezeichen
zum Ziehen in die Lesezeichenleiste. Auf einer Spielseite angeklickt, lädt es
den D.E.P.P. in die Seite: neben *NA:WIEDAD?* erscheint ein Kästchen
**D.E.P.P.**; ist es an, ersetzt der D.E.P.P. die Karte. Kein Add-on, kein Key.

Die eigene Seite (Phase 1, oben) bleibt zum Testen und Debuggen.

## Entwicklung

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
`v0.2.0`). Der Push startet den Workflow `.github/workflows/release.yml`:
Tests, Build, ein GitHub-Release mit `depp-<version>.js` und die neue
GitHub-Pages-Seite. Das normale Lesezeichen lädt die neue Version spätestens
nach einer Stunde. Einmalig nötig: in den Repository-Einstellungen unter
*Pages* als Quelle „GitHub Actions“ wählen.
