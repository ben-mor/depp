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

## Userscript (für alle)

Auf jeder Spielseite (`karopapier.de/spiele/…`) erscheint das Ergebnis
unter der Statuszeile.

1. [Violentmonkey](https://addons.mozilla.org/firefox/addon/violentmonkey/)
   (oder Tampermonkey) im Browser installieren.
2. Diesen Link öffnen und im Dialog des Add-ons auf „Installieren“ klicken:
   **<https://github.com/ben-mor/depp/releases/latest/download/depp.user.js>**
3. Eine Spielseite öffnen: Unter der Statuszeile steht jetzt die Meldung des
   D.E.P.P.

Neue Versionen holt sich das Add-on selbst.

### Selbst gebaut

`npm run build` erzeugt `dist/depp.user.js`. Firefox-Add-ons können meist
nicht direkt aus einer lokalen Datei installieren: Im Dashboard mit „+“ ein
neues Skript anlegen, den Vorlagentext durch den Inhalt der Datei ersetzen und
speichern.

## Entwicklung

- `npm test` – Tests auf gespeicherten Spielen, ohne Server
- `node scripts/mock-server.mjs` – Oberfläche mit Testdaten auf Port 8053
- Aufbau und Regeln: [manifests/README.md](manifests/README.md)

## Neue Version veröffentlichen

```bash
npm version minor
git push --follow-tags
```

`npm version` erhöht die Version in `package.json` und legt den Tag an (z. B.
`v0.2.0`). Der Push startet den Workflow `.github/workflows/release.yml`:
Tests, Build und ein GitHub-Release mit `depp.user.js`. Danach erhalten alle
Installationen das Update automatisch.
