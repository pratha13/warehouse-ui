# Warehouse Management System: UI

React 18 + TypeScript (Vite) front end for a 5×5 warehouse floor, with Playwright end-to-end tests.

| | |
|---|---|
| UI repo | <UI_REPO_URL> |
| API repo (setup README inside) | <API_REPO_URL> → [`README.md`](<API_REPO_URL>#readme) |
| Hosted UI / API | <HOSTED_UI_URL> / <HOSTED_API_URL> |
| Docs | [DESIGN.md](DESIGN.md) · [AI_USAGE.md](AI_USAGE.md) |

**Runtimes:** Node.js ≥ 20 (developed on 22) · Python 3.12 for the API.
**Demo users (hosted):** `demo_admin`, `demo_auditor`, `demo_technician`. Passwords are supplied only in the submission form.

## Run locally

```bash
# 1. API (see the API README for details)
cd ../warehouse-api && . .venv/bin/activate
export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...   # disposable
export CORS_ALLOWED_ORIGINS=http://127.0.0.1:3000
python manage.py migrate --noinput && python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload

# 2. UI
npm install
API_BASE_URL=http://127.0.0.1:8000 HOST=127.0.0.1 PORT=3000 npm start
```
Open http://127.0.0.1:3000 and sign in as one of the demo users.

## Environment variables
| Var | Use |
|---|---|
| `API_BASE_URL` / `VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` | API origin baked in at start/build (first one set wins; default `http://127.0.0.1:8000`) |
| `HOST`, `PORT` | dev/preview server bind (default `127.0.0.1:3000`) |
| `UI_BASE_URL` / `BASE_URL` | Playwright target (default `http://127.0.0.1:3000`) |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_PASSWORD` (+ optional `_USERNAME`) | credentials the tests log in with; never committed |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | JSON report path (default `test-results/results.json`) |

## Tests
UI and API must already be running (the config has no `webServer`, by design).
```bash
npx playwright install chromium      # once (npm run test:install)
export API_BASE_URL=http://127.0.0.1:8000 UI_BASE_URL=http://127.0.0.1:3000 EVAL_*_PASSWORD=...
npm test                              # list + full JSON report
```
**Recorded result** (final run on the submitted commit, Chromium, fresh seeded SQLite DB): **11 passed, 0 failed, 0 skipped, ~32 s.**
Covered: technician load→map→details→unload; occupied-destination, duplicate-number and quantity validation; a "stale map" 409 race; cross-session update ≤ 5 s; auditor read-only in UI *and* 403 from the API; technician blocked from dashboard/users in UI and API; unauthenticated 401 / bad password; dashboard numbers equal map numbers + 7-day chart/table; shuttle page; admin creates user → user signs in → role change → weak-password refusal → remove access revokes the session; 375 px mobile layout.
Tests use unique pallet ids, pick a free cell dynamically and unload in `finally`, so they can be re-run on a non-empty warehouse. The backend has 11 Django tests (`python manage.py test` in the API repo).
*Note on my environment:* the sandbox I developed in blocked Playwright's browser CDN, so I ran with an npm-bundled Chromium through the optional `CHROMIUM_PATH` override (unset normally). `npx playwright install chromium` is the normal route.

## Known limitations
- Polling (3 s), not websockets. Tab must be visible to poll.
- Token auth keeps the token in `localStorage` (XSS-exposed, no expiry; revoked on logout/password reset/removal). Hosted free tiers cold-start (first request may take ~30–60 s).
- Shuttle status/battery are read-only DB values (edit via Django shell/`manage.py shell`).
- No pagination on the pallet table (24 rows max by design). No self-service password change. Admin accounts are created only by `seed_demo`.
- Historical days before deployment are seeded sample data (see DESIGN.md).
- Visual design not verified on real mobile devices, only a 375 px Chromium viewport.
