# Project status

The local CRM implements [milestones 1–7 of the MVP plan](changes/mvp/plan.md) and is described in the [product specification](spec.md). The dashboard, pipeline, record tables, detail pages and timelines share one SQLite database. Cross-platform release verification remains open.

## Dark mode

The [theme button and reload persistence](changes/dark-mode/plan.md) apply across the workspace, including navigation, record pages, the Pipeline, editors, dialogs and dashboard charts. The button names the mode it switches to and works during loading and workspace failures. Dark panels and cards are slightly lighter than the page background.

Playwright checks cross-route switching, dark surfaces, chart labels and tooltips, and contrast for workspace and Pipeline errors and the Pipeline's keyboard move controls. These browser assertions run in `npm run check`.

The original checks passed before review found the loading and contrast regressions. The full check now includes browser coverage for those cases.

Verified both themes in Chrome at 1280 × 800. The light Dashboard, Pipeline and deal detail match the layout and palette of the saved baseline. Overdue and Today remain visible without scrolling. `npm run check` passed 12 frontend, 9 backend and 15 browser tests.

## Branch review · December 27, 2026

All seven findings were fixed and covered by regression tests on Linux.

| Finding                                                    | Resolution                                                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Deleted IDs could identify unrelated records               | Persistent counters start at each table’s highest existing ID and survive restarts and resets.                                        |
| Stale deletion previews could omit new follow-ups          | DELETE requires the revision returned by the impact preview. Changed records trigger a fresh preview and confirmation.                |
| Switching organizations and back cleared the main contact  | Returning to the original organization restores the saved contact.                                                                    |
| Returning to the initial board stage invalidated new deals | New deals reapply the stage probability and applicable close date.                                                                    |
| Description edits truncated activity timestamps            | Unchanged occurrence times retain the exact UTC timestamp.                                                                            |
| Vite allowed access to the database directory              | File serving is restricted to the frontend and dependencies. A disposable SQLite fixture outside those directories returned HTTP 403. |
| Dashboard ring segments lacked links                       | Each segment opens its pipeline column by pointer or keyboard.                                                                        |

## Running Accountable

Install Node.js 26 (24+ supported), npm, Python 3.12 and uv. Run `npm ci` and `uv sync --frozen` once from the repository root. After setup the app uses local assets and needs no internet connection.

| Command               | Behavior                                                                                                                                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | Start FastAPI on loopback port 8000 and Vite on 5173. Open the dashboard at http://127.0.0.1:5173 when ready. Stop with Ctrl+C.                                                                          |
| `npm run seed`        | Type `RESET` to replace all records with new sample data. Any other input cancels. Refresh the browser after a reset.                                                                                    |
| `npm test`            | Run coverage-gated Vitest and pytest suites, followed by Playwright in Google Chrome. The runner starts isolated services on ports 8198 and 5198. Set `CHROME_PATH` for a nonstandard Chrome executable. |
| `npm run check`       | Run formatting, lint, type, and Gitleaks checks, then run all test suites. See [quality checks](../AGENTS.md#quality-checks) for prerequisites.                                                          |
| `npm run check:quick` | Run the same checks with coverage-gated unit tests.                                                                                                                                                      |
| `npm run format`      | Apply Prettier in the frontend and Ruff formatting in the backend.                                                                                                                                       |
| `npm run build`       | Type-check the frontend and build it in `frontend/dist/`.                                                                                                                                                |

GitHub Actions runs the `check` job on every branch push. It scans Git history for secrets first, then runs `npm run check:quick`.

FastAPI initializes `accountable.sqlite3` in the repository root once with 20 organizations, 50 contacts, 40 deals and 100 manual activities. Dates are relative to initialization or reset. Restarting preserves edits and deletions, even after deleting every record. The API uses integer cents for dollar amounts. Tables search, sort and paginate locally over complete collections.

## Verification · December 27, 2026

- Linux with Node.js 26, Python 3.12 and Google Chrome 159. Verified startup, automatic browser launch, service shutdown, cancelled and confirmed reset using a dedicated test file. No user database was created or opened during verification.
- `npm test` passed 3 frontend, 9 backend and 10 browser tests. Controlled fixtures cover funnel and monthly amounts, rounding, closed deals, reassignment, deletion, history, restart and seed behavior. Browser workflows include pointer and keyboard moves, rollback, retry after a lost response, duplicate warnings, navigation, linked records, follow-ups and service failures.
- Inspected all five sections and the three detail page types in Chrome at 1280 × 800 and 1600 × 960. Overdue and Today fit in the initial viewport. Local fonts loaded. No unexpected console errors appeared. The failure tests intentionally abort requests.
- `npm run build` and `uv run ruff check backend` passed. Vite reports a large bundle and dependency directive warnings. The Python test client reports an HTTPX deprecation warning.
- Release checks pending on macOS and Windows. Verify installation, startup, browser opening, shutdown, automated tests and both reset paths there before release.

Codex and Claude Code share the [brand skill](../.agents/skills/brand/SKILL.md) through the relative symlink at `.claude/skills/brand`.

## Design previews

**Selected dashboard** — [Focus](mockups/focus-dashboard.html) · [Screenshot](mockups/focus-dashboard.png).

**Selected pipeline** — [Focus](mockups/focus-pipeline.html) · [Screenshot](mockups/focus-pipeline.png).

Open the local HTML files with the shared stylesheet and fonts in place. Each view has a PNG alongside it. The previews use illustrative records and temporary interactions. They do not connect to a database.

| Design   | Dashboard                                                                       | Pipeline                                                                      |
| -------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Harbor   | [HTML](mockups/harbor-dashboard.html) · [PNG](mockups/harbor-dashboard.png)     | [HTML](mockups/harbor-pipeline.html) · [PNG](mockups/harbor-pipeline.png)     |
| Focus    | [HTML](mockups/focus-dashboard.html) · [PNG](mockups/focus-dashboard.png)       | [HTML](mockups/focus-pipeline.html) · [PNG](mockups/focus-pipeline.png)       |
| Spectrum | [HTML](mockups/spectrum-dashboard.html) · [PNG](mockups/spectrum-dashboard.png) | [HTML](mockups/spectrum-pipeline.html) · [PNG](mockups/spectrum-pipeline.png) |
