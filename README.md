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

## Phase 2: Userscript

`npm run build` erzeugt `dist/depp.user.js`. In Tampermonkey oder
Violentmonkey installieren; auf jeder Spielseite erscheint dann das Ergebnis
unter der Statuszeile.

## Entwicklung

- `npm test` – Tests auf gespeicherten Spielen, ohne Server
- `node scripts/mock-server.mjs` – Oberfläche mit Testdaten auf Port 8053
- Aufbau und Regeln: [manifests/README.md](manifests/README.md)
