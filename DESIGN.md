# Design

## Interpretation
A single-site, single-shuttle WMS. 25 locations (A–E × 1–5); **A1 is the transfer point** and never stores stock, leaving 24 storage cells, each holding at most one pallet. Operations are instantaneous. *Unload* returns the pallet to A1 and ends its stock life; there is no tray-clear step.

## Architecture
```
React SPA (Vite, TS) ──HTTPS/JSON, Token auth──▶ Django REST Framework ──▶ SQLite (local) / Postgres (hosted)
   polling every 3 s (map), 5 s (dashboard), 10 s (shuttle)
```
Data model (`warehouse` app): `Location(code, is_transfer_point)` 1—0..1 `Pallet(number, barcode, product_name, quantity, status, loaded_by, timestamps)`; `StockEvent` (append-only audit log with snapshot fields); `Shuttle` (single row); `OccupancySnapshot(date, occupied, capacity, is_sample)`. `accounts.User` has one `role`.

Business rules live in `warehouse/services.py`; views are thin. Auth is DRF `TokenAuthentication`: simple, revocable server-side (delete token) and enough for an SPA without cookie/CSRF plumbing.

## Permissions (enforced in the API, mirrored in the UI)
| | map, pallet details, shuttle | load / unload | dashboard | user admin |
|---|---|---|---|---|
| admin | ✓ | ✓ | ✓ | ✓ |
| auditor | ✓ | ✗ (403) | ✓ | ✗ |
| technician | ✓ | ✓ | ✗ (403) | ✗ |

The UI hides unavailable controls and redirects forbidden routes, but the tests also call the API directly to prove the 403s.

## Validation and failure handling
- **Load:** number (≤32, letters/digits/`._-`, upper-cased), barcode (≤64, same charset), product name (≤120), quantity integer 1–1,000,000 (rejects 0, text, booleans), destination `A–E`×`1–5`. A1 is rejected. Occupied destination → 409. Pallet number or barcode already **in stock** → 409 with the field named. Both may be reused after the pallet is unloaded (partial unique indexes on `status='in_stock'`).
- **Unload:** empty location → 409; A1 → 400. Unknown location → 404.
- **Concurrency:** each operation is one transaction that locks the location row (`select_for_update`; a no-op on SQLite, which serialises writers anyway). DB constraints (OneToOne location, partial unique indexes, check constraints tying `status` to `location`) are the final backstop; an `IntegrityError` becomes a 409 "refresh and retry". The UI refreshes the map when it receives such a conflict.
- **Shuttle safeguard:** if the shuttle is `fault` or `offline`, load/unload return 503. Seeded status is `idle`.
- **Network:** the UI keeps the last known map and shows a banner while the API is unreachable; stale poll responses never overwrite a newer mutation result.
- **Auth:** login is rate-limited per IP; inactive users cannot sign in; removing a user or resetting a password deletes their token immediately.
- **Users:** "remove access" deactivates (audit trail keeps the username) and is reversible ("Restore access"). Admins can create/modify only auditors and technicians. Other admins are immutable via the API, an admin cannot remove themselves, so the last admin cannot lock the system out. An admin may reset their own password only. Passwords: ≥10 chars, not common/numeric, no whitespace.

## Accessibility and responsive
Occupancy is shown with colour **and** text (`□ Free`, `■ Occupied`, `⇄ Transfer`), a hatched pattern for occupied and a dashed border for A1. Cells are buttons with descriptive labels; dialogs use `<dialog>`; focus rings are visible. Below 860 px the details panel stacks under the grid; at 375 px the grid still fits without scrolling.

## Historical chart: what a day means
Each of the last 7 local dates (`WAREHOUSE_TIME_ZONE`, default UTC) shows the **closing occupancy**: the occupied-storage count after that date's last load/unload; free = capacity − occupied. Every load/unload upserts today's `OccupancySnapshot`, so a day's row ends as its closing state. A day with no operations repeats the previous day (`carried_forward`). **Today is computed live** from current stock. The 6 days before today in the demo database are **fixed sample values** (`7, 10, 9, 12, 13, 11`, flagged `is_sample`), not derived from events, and `seed_demo` creates them only if missing. Today's bar matches the current map. The table under the chart labels every bar's source (Live / Sample / Recorded / No activity). `manage.py snapshot_occupancy` can be cron'd but is not required.

## Trade-offs and deferred work
Polling rather than SSE/websockets; `localStorage` token rather than httpOnly cookie; no pagination or search; no password self-service, token expiry or audit-log UI beyond "recent activity"; no shuttle editing; no optimistic UI (the server's response is the source of truth); custom SVG chart instead of a charting library to keep the bundle small (191 kB JS).
