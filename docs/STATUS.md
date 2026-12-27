# Project status

The [product intent and interview requirements](intent.md) and [implementation specification](spec.md) are ready. The [sample data section](spec.md#sample-data) defines record counts, date rules and reset behavior. Implementation has not started. The commands below are planned and are not executable yet.

## Running Accountable

Follow the [technology stack](TECH_STACK.md). Use Node.js 26 (24 or later supported), npm, Python 3.12 and uv. Browser tests require installed Google Chrome. Run these commands from the repository root on macOS, Linux or Windows.

| Command | Expected behavior |
| --- | --- |
| `npm run dev` | Start FastAPI and Vite together, print the local URL and open the dashboard once both services are ready. A new SQLite file receives sample data automatically. |
| `npm test` | Run Vitest, pytest and Playwright Test. Browser tests start the app automatically. Tests use separate databases and any failure returns a nonzero exit code. |
| `npm run seed` | Warn before replacing local data. Require explicit terminal confirmation to restore sample data. |

Codex and Claude Code share the [brand skill](../.agents/skills/brand/SKILL.md) through the relative symlink at `.claude/skills/brand`.

## Design previews

**Selected dashboard** — [Focus](mockups/focus-dashboard.html) · [Screenshot](mockups/focus-dashboard.png).

**Selected pipeline** — [Focus](mockups/focus-pipeline.html) · [Screenshot](mockups/focus-pipeline.png).

Open the local HTML files with the shared stylesheet and fonts in place. Each view has a PNG alongside it. The previews use illustrative records and temporary interactions. They do not connect to a database.

| Design | Dashboard | Pipeline |
| --- | --- | --- |
| Harbor | [HTML](mockups/harbor-dashboard.html) · [PNG](mockups/harbor-dashboard.png) | [HTML](mockups/harbor-pipeline.html) · [PNG](mockups/harbor-pipeline.png) |
| Focus | [HTML](mockups/focus-dashboard.html) · [PNG](mockups/focus-dashboard.png) | [HTML](mockups/focus-pipeline.html) · [PNG](mockups/focus-pipeline.png) |
| Spectrum | [HTML](mockups/spectrum-dashboard.html) · [PNG](mockups/spectrum-dashboard.png) | [HTML](mockups/spectrum-pipeline.html) · [PNG](mockups/spectrum-pipeline.png) |
