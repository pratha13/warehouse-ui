# AI usage

**Tool:** Claude (Anthropic) in a chat session with a sandboxed Linux shell, used for the whole build: reading the brief and drafting the design decisions, writing the Django API, React UI, Playwright tests and these documents.

**How outputs were checked**
- Ran the API test suite (`manage.py test`, 11 tests) after writing it. Two failures were *test* mistakes (a wrong fixture attribute; a token that was correctly revoked after a password reset) and were fixed in the tests, not by loosening the code.
- Ran the Playwright suite against a real running API + UI on a freshly migrated/seeded SQLite DB. First run: 10 passed, 1 failed, because two success toasts matched one locator (a test bug, fixed with a text filter). A later run failed 11/11 because my dev servers had exited between shell calls, not because of the app; I restarted them and re-ran. Final run: 11/11 passed.
- Ran `seed_demo` twice to confirm idempotency (no duplicate users or pallets); `tsc --noEmit` and `vite build` pass.
- Looked at desktop, dashboard and 375 px screenshots; fixed the chart legend swatch that did not match the bars.
- Browser download was blocked in the sandbox, so the tests ran on an npm-bundled Chromium through the `CHROMIUM_PATH` override. They have not been run on a stock `playwright install chromium` browser, on Windows/macOS, or on a real phone.

**Remaining uncertainty:** Hosted deployment (Render/Neon/Vercel or equivalent), Postgres behaviour, and concurrency under real parallel load have **not** been exercised by me in the sandbox. Row locking and constraints are designed for Postgres but only tested on SQLite.

**Candidate note:** the submitter is responsible for understanding and being able to explain every part of this code. Before submitting, review `DESIGN.md` against the code, and add here anything you changed or verified yourself.
