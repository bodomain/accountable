# Accountable MVP implementation plan

Build a local, offline CRM for one salesperson. Start with a working browser-to-database path, then add complete workflows in dependency order. The [intent](intent.md) defines success, the [specification](../../spec.md) defines behavior and the [technology stack](../../TECH_STACK.md) defines runtime constraints. Keep accounts, hosting, integrations and ERP outside this release.

Milestones 1–7 are implemented. Linux verification is recorded in [STATUS.md](../../STATUS.md). macOS and Windows checks remain pending. Add automated checks with each milestone and record verified progress and startup instructions in [STATUS.md](../../STATUS.md). Leave the course README unchanged.

## 1. Establish the local runtime and test boundary

- [x] Create the root npm workspace with React, TypeScript and Vite in `frontend/`. Target Node.js 26 and support 24+. Set up FastAPI in `backend/` with Python 3.12, root `pyproject.toml`, `uv.lock` and uv for all Python commands.
- [x] Bind both services to loopback. Route frontend requests through `/api`. Implement cross-platform startup, readiness checks and shutdown. Have `npm run dev` print the URL and open `/` once both services respond.
- [x] Configure the database path and clock explicitly. Require a dedicated temporary database in test mode and reject fallback to the user file before opening a connection.
- [x] Wire `npm test` to run Vitest, `uv run pytest` and Playwright Test in `e2e/` with installed Chrome. Start isolated services automatically, suppress the normal browser launch and tear down even after failure.

**Exit check** — From a stopped system, load the dashboard shell and check API readiness. Verify all suites run, a failing suite produces a nonzero exit and test processes release their ports.

## 2. Build the record workspace

- [x] Define organizations, contacts, deals, activities and stage events with SQLAlchemy Core, stable IDs and foreign keys enabled on every SQLite connection. Use integer cents, decimal percentages, calendar dates and UTC event timestamps. Store activity ownership separately from the contact captured at logging.
- [x] Apply the [brand skill](../../../.agents/skills/brand/SKILL.md) to the five-section navigation, local fonts, light surfaces, focus indicators and US formatting. Choose maintained table, chart and drag-and-drop libraries.
- [x] Deliver organizations first, then contacts, through collection and item endpoints, tables, linked details and right drawers. Reuse these patterns for deals. Trim and validate on the server. Support industry suggestions, Lead defaults, status filtering and duplicate warnings with “Save anyway”.
- [x] Keep list state in the URL. Search displayed fields and linked names case-insensitively, sort with ID tie-breaks and paginate last. Return matching counts. Support 25, 50 and 100 rows, reset on filter changes and restore state on Back.
- [x] Share drawer focus handling, unsaved dismissal, inline errors, retry, success notices and distinct empty and filtered states. Refresh affected views after writes.

**Exit check** — Create, find and edit linked records. Verify duplicate handling, Escape with unsaved edits, Back navigation and persistence after refresh and restart.

## 3. Implement deals and stage history

- [x] Add deal CRUD, list and detail pages and organization links. Require a name, organization and nonnegative USD value with at most two fractional digits. Restrict the main contact to that organization. Preview affected links and require confirmation before incompatible reassignment from either side.
- [x] Use one transaction for creation, drawer changes and board moves. Validate links, persist both column orders and capture the saved entry value on creation and each transition. Insert new deals and drawer stage changes at the top. Same-stage moves preserve overrides and add no event.
- [x] Apply the [stage defaults](../../spec.md#stage-changes) on entry, including direct creation in Won or Lost. Allow subsequent overrides. Keep expected and editable actual close dates separate. Preserve closure history on reopening and retain Customer status after a win.
- [x] Share close-date display and overdue rules across table and cards. Expose ordered pipeline data and calculate amounts from all records. Round each displayed weighted aggregate once, half up. Won contributes full value and Lost zero regardless of overrides.

**Exit check** — Test skipped and backward transitions, direct closure, reopening, simultaneous value and stage edits and cancelled reassignment. Inject a write failure and verify order, events, dates and contact status roll back together.

## 4. Connect histories, follow-ups and deletion

- [x] Implement Note, Call and Email CRUD from contacts and deals. Merge manual entries and read-only stage events in applicable timelines, newest first with ID tie-breaks. Display times locally. Edit a shared entry once and retain its original contact association.
- [x] Add completion and reopening to the API and UI. Store the local completion date. Refresh due groups at local midnight and on focus. Keep later items visible in history.
- [x] Show counts and consequences before each deletion. Recheck constraints inside the transaction. Block organization deletion with any deals, otherwise detach contacts. Contact deletion clears references and removes only contact-owned activities. Deal deletion removes its events and activities everywhere. Remove follow-ups with their activities.

**Exit check** — Log a call with A, switch to B and edit the call. Verify only A and the deal show the edit. Exercise cancellation, blocked deletion and every cascade, including shared timeline entries.

## 5. Populate and reset the workspace

- [x] Initialize a new database once in a transaction. Track initialization independently of row counts. Use the same lifecycle rules for sample records and manual writes.
- [x] Generate 20 organizations, 50 contacts, 40 deals and 100 manual activities plus separate stage events. Cover the [sample data scenarios](../../spec.md#sample-data) relative to the local initialization or reset date.
- [x] Make `npm run seed` warn before replacing data and require explicit terminal confirmation. Cancel without writing. Replace data atomically on confirmation.

**Exit check** — Test first launch, cancelled reset, restart after edits and restart after deleting everything. Advance the clock, confirm reset and verify counts, relationships, histories and relative dates.

## 6. Deliver the interactive pipeline

- [x] Follow the [Focus pipeline](../../mockups/focus-pipeline.html). Show open totals and distribution, six ordered columns with counts and amounts, independent Won and Lost collapse controls and stage-specific Add actions.
- [x] Give dragging and keyboard Move the same destinations, including empty columns. Show insertion feedback. Calculate the final zero-based index after removing the moving card.
- [x] Preview card fields, order and all affected totals immediately. On failure restore the previous snapshot and retain the destination for Retry. After an ambiguous response, fetch saved state before replaying. Refresh details, lists, histories and dashboard on success.

**Exit check** — Reorder a card with a 33% override and reload. Fail a cross-column move, retry and simulate a lost response after commit. Verify exact order, correct totals, destination default and one transition.

## 7. Complete the dashboard

- [x] Follow the [Focus dashboard](../../mockups/focus-dashboard.html). At 1280 × 800 keep Overdue and Today visible without page scrolling. Sort each independently scrollable group earliest first. Link to sources and support Mark done.
- [x] Reuse open totals and link the four distribution segments to board columns. Plot revenue and wins for twelve aligned months including zeros, using current Won deals and actual close dates. Provide exact values on focus and hover and text equivalents.
- [x] Aggregate the earliest event per deal and stage for the historical funnel. Scale bars to the largest value and separate Won and Lost. Show recent manual activities and transitions once each with source links.

**Exit check** — Compare the dashboard against controlled records independently of the reporting queries and list pagination.

| Fixture | Expected result |
| --- | --- |
| New $10,000 → Proposal $15,000 → New → Won $12,000 with a 20% override | Funnel retains $10,000 New, $0 Qualified, $15,000 Proposal and $12,000 Won. Monthly revenue is $12,000. |
| Reopen in Negotiation, then win in another month | Reopening removes the old win and yields $9,000 expected. Customer status and historical win remain. Only the new month counts the next win. |
| Follow-ups yesterday, today, +7 and +8 days | Three groups show one each. Tomorrow the last item enters Upcoming. Completion and reopening update history and dashboard. |

## 8. Release checks

- [x] Run `npm test` from the root with services stopped. Verify isolation for normal runs, restart and reset tests. Check startup and reset on Linux.
- [ ] Verify startup, tests and reset on macOS and Windows.
- [x] In real Chrome, use every section and action in the [acceptance checks](../../spec.md#acceptance-checks). Inspect each screen against the brand and Focus references at laptop and desktop sizes. Check keyboard access, offline assets, loading, empty and error states and a clean console.
- [x] Record tested platforms, commands, results, visual findings and any outstanding gaps in [STATUS.md](../../STATUS.md).
- [ ] Mark the MVP complete only after automated and manual checks pass on the remaining platforms.
