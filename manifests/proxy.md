# proxy (phase 1 only)

`server/proxy.mjs` – a small Node server on Ben's machine. No dependencies.

## Job

1. `GET /` → serves `dist/depp.html`.
2. `/api/*` (GET, DELETE) → forwards to `https://www.karopapier.de/api/*`.
   `PUT` only for `/api/planned-moves/{id}` and `/api/notes/{id}` ([plan-repair](plan-repair.md)), with the request body.
   - passes on: path, query, `X-Auth-Key`, `Content-Type`, the body of a `PUT`
   - sets: `User-Agent: D.E.P.P.`
   - drops: cookies and all other request headers
   - returns status and body unchanged
3. Anything else → `404`.

## Limits

- Listens on `127.0.0.1` only, port `8052` (env `DEPP_PORT`).
- Forwards only to `www.karopapier.de`, only paths starting with `/api/`.
- No logging of keys. Logs method, path, status.

## Run

```bash
node server/proxy.mjs
```

Then open `http://localhost:8052`.

Not used by the bookmarklet (phase 2); kept for the standalone UI.
