# Plan: sign-in, search and a user menu

This plan turns the multi-user intent and the spec, already updated on this branch, into build work: which files change, in what order, what could go wrong and how we'll know it works. IDs such as U3, X2 and L2 are the spec's requirements. The intent wins over the spec and the spec wins over this plan. If the build shows the spec is wrong, fix `docs/spec.md` and the affected area file in `docs/specs/` and say so in `docs/STATUS.md`.

The work is in three features, built in the order the intent asks for: sign-in and the database first, then search, then the user menu. Deployment is finished last.

**New dependencies.** The intent allows a new dependency only where the plan makes the case. These are the only ones:

- **`@supabase/supabase-js`** (frontend): the official Supabase client for email and password sign-in, saving the session and refreshing its token. Hand-rolling those Auth calls and refresh handling would be more code and easier to get wrong. The browser receives only `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
- **`psycopg[binary]`** (backend): the Postgres driver SQLAlchemy Core uses for Supabase through `DATABASE_URL`. Tests keep Python's built-in `sqlite3`.
- **`PyJWT` and `cryptography`** (backend): verify a Supabase access token's signature, issuer, audience and expiry against the project's signing keys. Hand-rolling JWT signature checks is unsafe.
- **`httpx`** (backend runtime; already in `uv.lock` for tests): fetches and caches Supabase's signing keys. It is moved from the dev group to runtime dependencies.

Tailwind, Radix, lucide-react and the existing test tools already cover the UI and tests, so nothing else is added.

**Shared interfaces.** Each part below owns its files, and no file appears in two parts. Parts can be built by different agents if they keep to these interfaces:

- **Settings:** `backend/accountable/settings.py` reads `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the environment, filling missing values from the repo-root `.env` for local runs. In test mode (`ACCOUNTABLE_TEST_AUTH=1` or `ACCOUNTABLE_DB` set) it ignores `.env` and any exported Supabase settings, doesn't require the three settings, and skips their validation; `ACCOUNTABLE_DB` selects SQLite. The test scripts also remove `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the child environment for tests. Outside test mode, `DATABASE_URL` selects Postgres and all three settings are required.
- **Auth:** every `/api` route requires `Authorization: Bearer <Supabase access token>` and returns 401 for a missing, invalid or expired token. `GET /config.js` is outside `/api`, needs no token, and sets `window.AccountableConfig = { supabaseUrl, supabasePublishableKey, testAuth, testToken }`, where `testToken` is present only in test-only auth mode. In test mode `supabaseUrl` and `supabasePublishableKey` are empty strings and the frontend never constructs a Supabase client.
- **Test-only auth mode:** turned on only when `ACCOUNTABLE_TEST_AUTH=1` is in the server's environment; the test scripts also set `ACCOUNTABLE_TEST_TOKEN` to the fixed token. With it on, the backend accepts that fixed token as the fixed user `Test User <test@example.com>`, and `/config.js` sets `testAuth: true` with that token. With it off, production verifies Supabase tokens and refuses the fixed test token. On the frontend, `lib/auth.ts` skips Supabase Auth when `testAuth` is true: signing in accepts any non-empty email and password and stores that fixed test session under the key `accountable-test-auth`; sign-out clears it. The Playwright fixtures seed that same key for tests that start signed in.
- **Display name:** a verified token's `user_metadata.full_name` or `user_metadata.name`, whichever is a non-empty string, otherwise its `email` claim. The fixed test user's name is `Test User`.
- **Attribution fields:** replies for organizations, contacts, deals and activities include `created_by` and `updated_by`; timeline activity entries and dashboard follow-ups include `created_by`. The PATCH/POST requests never accept them. Sample rows use `"Sample data"`, and the migration backfills existing rows with `"Unknown"`.
- **Search reply:** `GET /api/search?q=` returns `{ organizations: [{ id, name }], contacts: [{ id, name, organization_name }], deals: [{ id, name, organization_name }] }`, with at most 10 of each kind. A blank `q` returns empty lists.
- **Frontend components:** `components/SearchBox.tsx` exports `SearchBox` with no props and is mounted by `Shell`. `components/UserMenu.tsx` exports `UserMenu` with no props, reading the signed-in user and `signOut` from `lib/auth.ts` and the theme from `lib/mode.ts`. `lib/mode.ts` exports the theme choice `"light" | "dark" | "system"`, `useTheme()` and the same resolution logic as the inline `index.html` script, and keeps the existing `accountable-mode` storage key.
- **Frontend auth wiring:** `lib/api.ts` is the only file that calls `fetch`, including loading `/config.js`. It never imports `lib/auth.ts`; instead `lib/auth.ts` registers a token getter and an unauthorized callback with `api.ts` after config loads. `App.tsx` subscribes to auth state and clears the query client when the session ends, so no module in `lib/` imports `App.tsx` and there's no import cycle.

## Files that change

No file appears in more than one part.

### Part 1: Backend, database, auth, attribution and search

One agent owns the backend. It builds attribution and sign-in first, then adds search in Phase 2.

| File | Change |
|---|---|
| `backend/accountable/settings.py` (new) | Loads and validates the three settings outside test mode, `.env` fallback for local runs; in test mode ignores `.env` and exported Supabase settings, allows missing settings and returns blank public Supabase values |
| `backend/accountable/auth.py` (new) | Fetch and cache Supabase signing keys with `httpx`; verify signature, issuer, audience and expiry with PyJWT; derive the display name; `current_user` dependency; test-only fixed token when `ACCOUNTABLE_TEST_AUTH=1` |
| `backend/accountable/db.py` | Choose Postgres through `DATABASE_URL` or SQLite through `ACCOUNTABLE_DB`; Postgres engine options; new-database detection through migration history; no default `data/accountable.db`; tests still build fresh SQLite files |
| `backend/accountable/main.py` | Apply auth to every `/api` router; include the search router; allow `localhost`, `127.0.0.1` and the Render host (`RENDER_EXTERNAL_HOSTNAME`); serve `/config.js`; serve only `frontend/dist` with SPA fallback, JSON 404 for unknown `/api`, and no path traversal; keep JSON-only and error handling |
| `backend/accountable/cli.py` | Seed and empty against the configured database; fill sample attribution through `sample_data` |
| `backend/accountable/migrations/env.py` | Keep batch mode for SQLite; run normally on Postgres |
| `backend/accountable/migrations/versions/0003_multi_user.py` (new) | Add `created_by` and `updated_by` to organizations, contacts, deals and activities, null-safe backfill `"Unknown"`, and turn on row-level security with no policies on all five app tables when running on Postgres; skipped on SQLite |
| `backend/accountable/crm/tables.py` | Add `created_by` and `updated_by` columns to the four attributed tables |
| `backend/accountable/crm/schemas.py` | Add attribution and search reply models; keep attribution out of request models; add `created_by` to timeline entries and follow-ups |
| `backend/accountable/crm/rules.py` | Pass attribution through `add_deal` and `change_stage`: adding sets both on the deal, a stage move updates the deal's `updated_by`, a move to Won also sets the main contact's `updated_by` with their status; `place_deal` renumbering inside a column leaves `updated_at` and `updated_by` unchanged |
| `backend/accountable/crm/sample_data.py` | Set `created_by` and `updated_by` to `"Sample data"` on every sample row |
| `backend/accountable/crm/timeline.py` | Return `created_by` on activity entries and `null` or omitted on stage changes; include follow-up attribution |
| `backend/accountable/crm/routers/organizations.py` | Authenticated user; set `created_by`/`updated_by` on add and `updated_by` on edit; replies include both |
| `backend/accountable/crm/routers/contacts.py` | Same as organizations |
| `backend/accountable/crm/routers/deals.py` | Same, including moves and edit paths |
| `backend/accountable/crm/routers/activities.py` | Set attribution on add, edit and follow-up tick; replies include it |
| `backend/accountable/crm/routers/dashboard.py` | Include who added follow-ups and recent activities |
| `backend/accountable/crm/routers/search.py` (new) | `GET /search?q=`; per-kind queries using `lower(name) LIKE` with `%` and `_` escaped, up to 10 each, grouped reply |
| `backend/tests/conftest.py` | Test-only auth token setup, signed-in `api` fixture, configurable test user for attribution tests, defaults for direct rows, database guard |
| `backend/tests/test_auth.py` (new) | Token verification with fake keys (no network): valid, wrong signature, wrong issuer/audience, expired, malformed; display name metadata and email fallback; fixed test token accepted only in test mode; attribution on create/edit/follow-up tick/sample/legacy backfill |
| `backend/tests/test_search.py` (new) | Partial names in any case for all three kinds, names only, `%` and `_` literal, limit 10, blank query, grouping; checks the SQLAlchemy query shape and lower-cased parameters emitted for both SQLite and Postgres dialects |
| `backend/tests/test_every_route.py` | Every route refuses signed-out requests with 401; existing security and bad-input checks run signed in; `/config.js` is outside `/api` |
| `backend/tests/test_security.py` | Signed-in trusted hosts (localhost, 127.0.0.1, `RENDER_EXTERNAL_HOSTNAME`), wrong host refused, no CORS, JSON-only, website-script checks, config script exposes only public values, production rejects the test token |
| `backend/tests/test_static.py` (new) | Built-frontend serving: SPA fallback for client routes, only files inside `frontend/dist` served, `../` and repo files like `.env` refused, unknown `/api` paths return JSON 404, `/config.js` comes from settings not from `dist` |
| `backend/tests/test_migrations.py` | Upgraded older database keeps rows and gets `"Unknown"`; new columns match `tables.py`; RLS SQL is emitted only for Postgres |
| `backend/tests/test_layout.py` | Keep the layout rules; tighten raw-SQL detection to catch `op.execute`/`text` too, allowing only the specific RLS statement in the migration and testing that other raw SQL is still refused |
| `backend/tests/test_records_api.py` | Replies include attribution; request bodies can't set it; existing rules still pass |
| `backend/tests/test_move.py` | A stage move updates the deal's `updated_by`; a Won move also updates the main contact's `updated_by` when their status changes; moving a card within its column leaves both `updated_at` and `updated_by` unchanged |
| `backend/tests/test_dashboard.py`, `test_timeline.py`, `test_sample_data.py`, `test_cli.py` | Follow-ups and recent entries include `created_by`; timeline activity has it and stage changes don't; sample data shows `"Sample data"` (M7); seed and empty still pass |
| `backend/tests/test_db.py`, `test_rules.py`, `test_delete.py`, `test_funnel.py`, `test_expected_revenue.py`, `test_limits.py`, `limits_data.py` | Only fixture/helper updates for attribution columns and signed-in API calls; existing assertions stay |

### Part 2: Frontend sign-in, session and app shell

One agent owns the app shell and session. It mounts the search box in Phase 2 and the user menu in Phase 3.

| File | Change |
|---|---|
| `frontend/src/lib/api.ts` | Load `/config.js` through the one allowed fetch helper; attach the token from the getter registered by `lib/auth.ts`; 401 notifies the registered unauthorized callback and surfaces as signed out; config failure becomes the N5 connection error, not a blank page; keep existing error handling and `networkMode: "always"`; never import `lib/auth.ts` or `App.tsx` |
| `frontend/src/lib/auth.ts` (new) | Supabase client from config, created only outside test mode; email/password sign-in; saved session and refresh; subscribe to auth changes; display name, email and initials; registers token getter and unauthorized callback with `lib/api.ts`; sign-out clears Supabase session; test-only auth path skips Supabase and uses the fixed session key without constructing a client |
| `frontend/src/components/SignIn.tsx` (new) | Sign-in panel: Email, Password, Sign in; validation and plain errors in Raspberry text; no sign-up, Google, magic link or reset links |
| `frontend/src/components/Shell.tsx` | Keeps `ModeButton` through Phases 1 and 2; adds `<SearchBox />` in Phase 2; in Phase 3 replaces `ModeButton` with `<UserMenu />`; keeps sections, wordmark and date |
| `frontend/src/App.tsx` | Auth gate: signed out shows the sign-in screen on every address and doesn't mount pages or request `/api/meta`; after sign-in opens the requested address or Dashboard; subscribes to auth state, clears `queryClient` and cancels queries when the session ends, without `lib/` importing `App.tsx` |
| `frontend/src/main.tsx` | Load config/auth before rendering; if config fails, still render the shell/connection message so N5 holds; keep the existing entry point behavior |
| `frontend/src/test-utils.tsx` | Default signed-in test session for existing tests, `mockApi` supports headers/401, config and auth helpers for signed-out and test-user cases |
| `frontend/src/test-setup.ts` | Clear `localStorage` (auth and theme) and `<html>` mode attributes after each test |
| `frontend/src/lib/api.test.ts` | Config fetch via `/config.js`, bearer header from registered getter, 401 calls unauthorized callback, config fetch failure is a connection error, existing errors unchanged |
| `frontend/src/lib/auth.test.ts` (new) | Sign in/out, saved session, display name from metadata or email, initials, test-only auth skips Supabase, constructs no client and makes no network call, storage failures |
| `frontend/src/components/SignIn.test.tsx` (new) | Fields, validation, submit, Supabase error message in plain words, no sign-up/reset links |
| `frontend/src/App.test.tsx`, `main.test.tsx`, `Shell.test.tsx` | Signed-out addresses show sign-in and make no API requests; signed-in app works as before; config failure shows the connection message; shell keeps the mode button until Phase 3 then shows SearchBox and UserMenu and no mode button |
| `e2e/accounts.spec.ts` (new) | Signed out: every section, record and unknown address shows sign-in and no `/api` request; sign in through test-only mode returns to the requested address; session survives reload; sign out returns to sign-in; initials and account menu label. Its attribution checks land after Part 5's display work: Added by and Last changed by on records, timelines, follow-ups and recent activity |

### Part 3: Frontend search

One agent owns top-bar search and its tests.

| File | Change |
|---|---|
| `frontend/src/components/SearchBox.tsx` (new) | Top-bar input and raised results panel; calls `/api/search` as you type, ignores older replies, groups results, shows up to 10 per kind, "No matches.", arrow keys, Enter, Escape, outside click, accessible combobox/listbox |
| `frontend/src/components/SearchBox.test.tsx` (new) | Typing, mixed-case query sent as written, stale reply ignored, grouped results, clicking and keyboard opening records, Escape/outside close, no matches, blank makes no request |
| `e2e/search.spec.ts` (new) | Finds an organization, contact and deal by part of a name in any case; opens the record; keyboard and no-matches behavior; search box absent on the sign-in screen |

### Part 4: Frontend user menu and theme

One agent owns the menu, theme storage and theme tests. It may only use existing color tokens.

| File | Change |
|---|---|
| `frontend/src/lib/mode.ts` | Theme choice `light`, `dark` or `system`; default `system`; keep `accountable-mode` key; resolve via `matchMedia("(prefers-color-scheme: dark)")`; live listener while on system; `useTheme`; apply `data-mode` and `color-scheme`; invalid or unreadable storage falls back to system; same resolution logic the inline script duplicates |
| `frontend/src/lib/mode.test.ts` | Default system, saved light/dark/system, system follows media changes, old saved light/dark still honored, invalid/unreadable fallback, index script applies system or saved choice before draw, and the inline script and `lib/mode.ts` resolve the same saved/system choices under the same key |
| `frontend/index.html` | Inline script resolves saved choice or system before anything draws, sets `data-mode` and `color-scheme`, updates for system as the device changes |
| `frontend/src/components/UserMenu.tsx` (new) | Initials button in Sea Green with Midnight initials, "Account menu" label with name; raised menu with name, email, Light/Dark/System current mark and Sign out; keyboard, Escape, outside click; Sign out calls auth sign-out |
| `frontend/src/components/UserMenu.test.tsx` (new) | Initials from display name or email, accessible label, name/email, choosing each theme saves and closes, current choice marked, System follows media, Sign out clears session, keyboard and outside click |
| `frontend/src/components/ModeButton.tsx`, `frontend/src/components/ModeButton.test.tsx` | Delete after `Shell.tsx` has swapped to `UserMenu` in Phase 3 |
| `e2e/mode.spec.ts` | Rewrite for the menu: default System, choosing Light/Dark/System, remembered after reload, System follows `emulateMedia` changes live, no flash, sign-in screen follows theme, existing contrast sweep and color checks on all screens and new surfaces |

### Part 5: Frontend attribution display

One agent owns showing who added and changed records. It updates the shared record types and the tests that construct record fixtures.

| File | Change |
|---|---|
| `frontend/src/crm/queries.ts` | Add attribution fields to record, activity, timeline entry and follow-up types |
| `frontend/src/crm/Timeline.tsx` | Show who added each activity entry; stage-change entries show no person |
| `frontend/src/crm/pages/Organizations.tsx`, `Contacts.tsx`, `Deals.tsx` | Add the Added by column to each table |
| `frontend/src/crm/pages/Organization.tsx`, `Contact.tsx`, `Deal.tsx` | Show Added by and Last changed by in the details in muted ink |
| `frontend/src/crm/pages/Dashboard.tsx` | Follow-ups and Recent activity show who added each activity |
| `frontend/src/crm/Timeline.test.tsx` | Activity entries show who added them; stage changes don't |
| `frontend/src/crm/pages/Organizations.test.tsx`, `Contacts.test.tsx`, `Deals.test.tsx` | Added by column shown and sortable; existing table behavior unchanged |
| `frontend/src/crm/pages/Organization.test.tsx`, `Contact.test.tsx`, `Deal.test.tsx` | Added by and Last changed by on record pages |
| `frontend/src/crm/pages/Dashboard.test.tsx` | Follow-ups and recent activity show who added them |
| `frontend/src/crm/queries.test.tsx`, `deals.test.ts`, `board/Board.test.tsx`, `pages/Pipeline.test.tsx`, `forms/DealForm.test.tsx`, `forms/forms.test.tsx` | Fixture-only updates for the new required attribution fields |

### Part 6: Build, scripts, test harness, deployment and status

One agent owns dependencies, scripts, the Playwright harness and Render settings. It does not edit any of the feature test files in Parts 2 to 5.

| File | Change |
|---|---|
| `pyproject.toml`, `uv.lock` | `psycopg[binary]`, `PyJWT`, `cryptography`; `httpx` in runtime dependencies |
| `package.json`, `frontend/package.json`, `package-lock.json` | Add `@supabase/supabase-js`; add root `build` and frontend `build` scripts so Render and local checks can build `frontend/dist` |
| `frontend/vite.config.ts` | Proxy `/config.js` to the backend; include `@supabase/supabase-js` in `optimizeDeps.include` |
| `render.yaml` (new) | Free-plan web service: install and build frontend and backend, start FastAPI on `$PORT`, migrations run on start, no secrets in the file; `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` marked `sync: false` so Render asks for them |
| `scripts/setup.mjs`, `scripts/setup.test.mjs` | Helpers to read and check the three `.env` settings for `npm run dev` (no new dependency); update comments that assumed offline starts |
| `scripts/dev.mjs` | Check the three settings before starting, unless test-only auth mode is on; wait for `/config.js` instead of signed-out `/api/meta` |
| `scripts/checks.mjs` | Add `ACCOUNTABLE_TEST_AUTH=1` and `ACCOUNTABLE_TEST_TOKEN` to the environment for all test layers, and remove `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the child environment; tests keep SQLite databases and ignore Supabase settings |
| `scripts/test-servers.mjs` | Start each worker's servers in test-only auth mode with the fixed token; wait for `/config.js` |
| `scripts/test-plan.mjs`, `scripts/test-plan.test.mjs` | Export the fixed test token/user contract used by scripts and end-to-end helpers |
| `e2e/fixtures.ts` | Signed-in by default via the test-only session key; authenticated `request` fixture with the bearer token; export a signed-out test variant; keep console-error and outside-request checks |
| `e2e/helpers.ts` | Send authenticated test requests, add test-only auth env to copies and data commands, keep start/stop and seed helpers working |
| `e2e/quality.spec.ts`, `e2e/dashboard.spec.ts`, `e2e/stress.spec.ts` | Use authenticated requests where they used `page.request` or raw `fetch`; existing checks stay |
| `e2e/security.spec.ts` | Update for auth on the Vite dev server: signed-out `/api` refusal, authenticated CORS/host checks, `/config.js` public and limited, Vite file rules unchanged; built-server rules are covered by `test_static.py` and the by-hand built-app check |
| `docs/TECH_STACK.md` | Update the stack to Supabase Postgres, Supabase Auth and Render, the new libraries, and the build commands |
| `docs/STATUS.md` | Rewrite the run and backup instructions for Supabase, `.env` and Render, and record what each phase added and any spec corrections |

The spec files in `docs/spec.md` and `docs/specs/` are already updated on this branch. They change only if the build finds an error, and then only with one owner for the edit.

## Order of work

Build in phases. Each phase ends with `npm run check:quick` passing, plus the end-to-end specs it affects. Phase 4 ends with `npm run check`. Tests for a phase are written during that phase, not at the end. Don't commit; the project owner commits.

### Phase 1: database, sign-in and attribution

1. **Part 6 foundation:** add the dependencies and build scripts; update Vite's `/config.js` proxy; make `checks.mjs` and `test-servers.mjs` pass the test-only auth variables and remove Supabase env vars from test children; change readiness to `/config.js`; update `fixtures.ts` and `helpers.ts` so existing tests start signed in and make authenticated API calls. Keep existing e2e tests passing before auth is turned on.
2. **Part 1 database:** add settings with the test-mode bypass (missing Supabase settings allowed, `.env` and exported Supabase variables ignored), Postgres/SQLite engine selection, migration `0003` with attribution columns and Postgres RLS, tightened RLS exception in `test_layout.py`, updated `conftest.py`, migration tests, and sample data attribution.
3. **Part 1 auth:** build `auth.py` with JWKS caching, JWT checks, display name derivation and test-only fixed user; apply auth to every `/api` router in `main.py`; add `/config.js` with blank Supabase values and test token in test mode; add `test_auth.py`, signed-out route checks and security tests. Keep all existing backend tests green through the signed-in fixture.
4. **Part 1 attribution routes:** update the four CRM routers, timeline and dashboard to set and return `created_by`/`updated_by`; update `rules.py` so stage moves update attribution, Won updates the main contact's `updated_by`, and reorder leaves attribution alone; add sample/legacy checks; update API, timeline, dashboard, sample data and CLI tests.
5. **Part 2 sign-in:** build config loading in `lib/api.ts`, `lib/auth.ts`, `SignIn`, auth gating in `App.tsx`, the shell's signed-in state, test helpers and unit tests. Existing frontend page tests stay signed in by default. Keep `ModeButton` in the shell until Phase 3. Add `/config.js`, signed-out behavior and the config-failure N5 path.
6. **Part 5 attribution display:** extend the frontend types and pages, update fixture tests in Part 5's list, and keep every page test passing.
7. **Static serving:** in `main.py`, serve only `frontend/dist` with SPA fallback, keeping `/api` and `/config.js` first, with path-traversal refusal and JSON 404 for unknown `/api`; add `test_static.py`; a missing build still runs in dev through Vite.
8. **E2E:** write `e2e/accounts.spec.ts` for signed-out behavior, sign-in/out, session and attribution (after Part 5's display work). Update `e2e/security.spec.ts` for auth on Vite.

Done when signed-out pages show sign-in, signed-in pages behave as before, every record and activity shows who added it, and existing tests pass in test-only auth mode.

### Phase 2: search

1. **Part 1:** add `crm/routers/search.py`, schema models and `test_search.py`; register the router in `main.py` (Part 1 owns it).
2. **Part 3:** build `SearchBox.tsx` against `/api/search`, then its Vitest cases.
3. **Part 2:** mount `<SearchBox />` in `Shell.tsx` while keeping `ModeButton` until Phase 3, and update shell tests for the new control.
4. **Part 6:** raise the Tab-stop counts in `e2e/quality.spec.ts` for the new search box, keeping every keyboard check.
5. **Part 3:** add `e2e/search.spec.ts`; check typing speed at the Q1 limits through the existing stress run or a focused timing check.

Done when the top-bar box finds an organization, contact and deal by part of a name in any case, ignores older replies and works by keyboard.

### Phase 3: user menu and theme

1. **Part 4:** rewrite `lib/mode.ts` for light/dark/system with system default and live media listener; update `index.html` inline script; write mode tests proving the script and `lib/mode.ts` resolve the same choices.
2. **Part 4:** build `UserMenu.tsx` and tests.
3. **Part 2:** replace `ModeButton` with `<UserMenu />` in `Shell.tsx` and update shell tests.
4. **Part 4:** delete `ModeButton.tsx` and `ModeButton.test.tsx` now that the shell no longer imports them.
5. **Part 4:** rewrite `e2e/mode.spec.ts` for the menu choices, System default and live changes, remembered choice, no flash, sign-in screen theme and the existing contrast sweep.

Done when the menu's theme choice is remembered, System follows the device's setting, and the old mode button is gone.

### Phase 4: deployment and finish

1. **Part 6:** write `render.yaml` with the free web service, build and start commands and `sync: false` settings; add the local build command. Check that Render's Python build environment has Node and uv for the combined build; adjust the build command or documented prerequisite if not.
2. **Part 1:** verify migration-on-start and static serving with the built frontend.
3. Run the built app on this computer the way Render runs it: `npm run build`, then start FastAPI serving `frontend/dist` with the real `.env` settings, sign in against Supabase and walk the screens (C10). Include a search against the live Postgres database to confirm case-insensitive parity, and check the built server refuses repo files and path traversal, returns JSON 404 for unknown `/api`, and serves `/config.js` from settings.
4. Run `npm run check` until it passes, both with the developer's `.env` present and in the CI-style environment with no Supabase settings; confirm no Supabase requests occur.
5. Run `ui-check` against a test-only auth server; check the live Supabase database through MCP that migrations ran and every app table has RLS enabled with no policies.
6. Update `docs/TECH_STACK.md` and rewrite the run and backup instructions in `docs/STATUS.md` for Supabase, `.env` and Render, then record what each phase added and any spec corrections.

## Risks

Most damaging first.

1. **Tests or local commands reach the real Supabase database or read `.env` secrets.** The test scripts must override the database with temporary SQLite files, turn test-only auth on, and remove `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the child environment; `settings.py` must ignore `.env` and exported Supabase settings whenever `ACCOUNTABLE_TEST_AUTH` or `ACCOUNTABLE_DB` is set, and allow them to be missing in test mode. `npm run check` is proved both with `.env` present and without it. No agent edits `.env`; it stays user-owned and git-ignored. `gitleaks` already allows only `.env`.
2. **The publishable key can read or write tables through Supabase's Data API.** Row-level security must be enabled, with no policies, on every app table including `stage_changes`; otherwise anyone holding the publishable key could bypass the backend. Supabase's SQL migrations must run the RLS statement only on Postgres, and the live database is checked through MCP. This is the one allowed raw SQL case; `test_layout.py` catches `op.execute`/`text` and allows only that specific RLS statement in the migration, so other raw SQL is still refused.
3. **The test-only auth bypass could become reachable in production.** It is gated only by a server environment variable, never by a request header or `/config.js` input; production sets neither variable, so the fixed token is rejected by normal JWT verification. Unit and end-to-end tests cover test mode off. Render has no test auth variable. The fixed test token is not a real secret, but `/config.js` exposes it only when test mode is on.
4. **Supabase token details may differ from memory.** Check the project's actual token algorithm, issuer, audience and JWKS URL against Supabase's current documentation before coding, and verify a real token in Phase 4. Cache signing keys, handle key rotation and a missing key, and never fetch JWKS during unit tests (inject or monkeypatch keys). Metadata keys vary; read `full_name` or `name`, falling back to email, and check this against the real test user.
5. **Unit tests get slower than one second.** The intent requires every unit test, old and new, under a second on this machine because CI is much slower. No unit test may call Supabase or the network, wait on real timers, or run a real JWT key fetch. Use fake keys, fake timers and the test-only auth path; measure per-test durations in each phase.
6. **Render's build may not have both Node and Python in one native runtime.** The free service must build the frontend with npm and sync/run the backend with uv. Confirm the build command on Render (or add a small build step that installs a missing tool) and test the exact start command locally with the built frontend. Free services also spin down; the first request after idle can be slow, which is acceptable but should be expected.
7. **Static serving breaks API routes or SPA deep links, or exposes repo files.** The catch-all route for the built frontend must come after `/api` and `/config.js`, serve only files inside `frontend/dist`, refuse `../` and repo paths such as `.env`, return JSON 404 for unknown `/api` paths, and return `index.html` for client routes like `/deals/5`. Vite remains the only frontend server in dev. A missing `frontend/dist` must not stop local dev or tests. `test_static.py` and the built-app walk cover these rules.
8. **Signing out, a 401 or a missing config leaves stale data or a blank page.** TanStack Query caches records across users. `lib/api.ts` must not import `lib/auth.ts` or `App.tsx`; auth registers handlers with `api.ts` and `App.tsx` subscribes to auth state to clear the query client and cancel reads on sign-out/401. Signed-out deep links must show sign-in without a request loop or a `/api/meta` request. If `/config.js` fails to load, the app must still render the N5 connection message rather than a blank screen. Test 401, signed-out no-request and config-failure paths in `api.test.ts`, `auth.test.ts`, `App.test.tsx` and `main.test.tsx`.
9. **Attribution fields break many fixtures or leak user input.** The new columns are required on replies, so TypeScript will flag many test fixtures; update them with explicit `"Test User"`, `"Sample data"` or `"Unknown"` values. Direct inserts in backend fixtures need defaults. Never accept attribution from request bodies; test that sending them is ignored or rejected. Stage-change entries must not show a person, sample/legacy labels must match U11 and M7, a Won move updates the main contact's `updated_by` with their status, and within-column reordering changes neither `updated_at` nor `updated_by`.
10. **System theme and no-flash handling regress.** Defaulting to System changes old tests that expect light and `ModeButton`. The inline `index.html` script must resolve both a saved choice and `matchMedia` before drawing, and `lib/mode.ts` must listen for device changes only while System is selected. Existing saved `light`/`dark` values stay honored; unreadable storage falls back to System. The sign-in screen follows the saved/System theme although it has no menu. Keep `ModeButton` in `Shell` until `UserMenu` replaces it in Phase 3, and test that the inline script and `lib/mode.ts` resolve the same stored/system cases under the same key.
11. **Case-insensitive search differs between SQLite and Postgres.** Use SQLAlchemy `lower()` on both column and pattern, escape `%` and `_`, and test the same cases on SQLite plus the live Postgres check. Search must match names only, cap 10 per kind, ignore stale replies and never run raw SQL.
12. **Postgres migration and new-database detection could wipe or reseed data.** The app must detect a new database by missing migration history, not an empty table, so `npm run empty` stays empty after restart. Migration `0003` must preserve existing rows and backfill `"Unknown"`, work on SQLite tests and Postgres, and run in one transaction on start. `cli.py` seed/empty must still work with data in Postgres.

## Proof

`npm run check` runs the checks, type checks, unit tests and end-to-end tests below. It must pass with and without the three settings in `.env`; CI has no secrets and still passes. Unit tests stay under one second each on this computer.

### Backend unit tests (pytest)

| File | What it proves | Requirements |
|---|---|---|
| `test_auth.py` | Valid token accepted; missing, malformed, expired, wrong issuer/audience/signature rejected with 401; display name from metadata or email; fixed test token accepted only when test-only mode is on; attribution on create, edit, follow-up tick, sample data and legacy backfill | U1, U3, U7, U9, U10, U11 |
| `test_search.py` | Organizations, contacts and deals found by part of a name in any case; names only; `%` and `_` treated literally; at most 10 each; blank query empty; SQLAlchemy query shape and lower-cased pattern for SQLite and Postgres dialects; live Postgres parity checked in Phase 4 by hand | X1 to X5 |
| `test_every_route.py` | Every `/api` route refuses signed-out requests; existing security, bad-input and cross-origin checks still pass when signed in; `/config.js` is public | U3, Security |
| `test_security.py` | Trusted hosts (`RENDER_EXTERNAL_HOSTNAME` included), no CORS, JSON-only, website checks, config script exposes only public values, production rejects the test token | Security, U1 |
| `test_static.py` | Built frontend serves SPA routes from `frontend/dist` only, refuses traversal and repo files, returns JSON 404 for unknown `/api`, and serves `/config.js` from settings | C8, Security |
| `test_migrations.py` | Upgrade fills `"Unknown"` and keeps data; schema matches `tables.py`; RLS SQL only on Postgres | U11, Security |
| `test_layout.py` | Raw SQL detection covers `op.execute`/`text` and allows only the specific RLS migration statement; database-specific code stays in `db.py`; top-level rules hold | Layout rules |
| `test_records_api.py` | Record replies include `created_by`/`updated_by`; request bodies can't set attribution; old rules unchanged | U9, U10, F13 |
| `test_move.py` | Stage moves update deal attribution; Won updates main contact attribution; within-column reorder changes neither timestamp nor attribution | U9, S3 |
| `test_dashboard.py`, `test_timeline.py`, `test_sample_data.py`, `test_cli.py` | Follow-ups, recent activity and activity timeline entries show who added them; stage changes don't; sample shows `"Sample data"`; seed and empty work | A4, A7, H6, H7, M7, C4 |
| Existing backend tests | Rules, deletes, funnel, expected revenue, limits and move behavior all still pass with auth and attribution | Existing requirements |

### Frontend unit tests (Vitest)

| File | What it proves | Requirements |
|---|---|---|
| `lib/auth.test.ts` | Email/password sign-in and sign-out; session remembered; display name/email/initials; 401 signs out; test-only mode skips Supabase, constructs no client and makes no network call; config loading; auth registers handlers with api without import cycles | U1, U4 to U8 |
| `lib/api.test.ts` | `/config.js` loaded through `lib/api.ts`; bearer token from registered getter on every request; 401 calls unauthorized callback; config fetch failure is a connection error; existing error kinds remain | U3, U6, U7, N5 |
| `components/SignIn.test.tsx` | Email and Password fields, validation and plain errors, submit success/failure, no sign-up/reset links | U2, U4 |
| `components/SearchBox.test.tsx` | Typing queries `/api/search`, stale replies ignored, groups and 10-per-kind display, click/Enter opens record, arrows/Escape/outside close, no matches, blank no request | X1 to X7 |
| `lib/mode.test.ts` | Default System; saved light/dark/system; System follows matchMedia; invalid/unreadable falls back to System; index script sets mode before draw; old saved choices work; inline script and `lib/mode.ts` resolve the same cases | L1, L2 |
| `components/UserMenu.test.tsx` | Initials button label; name/email; theme choices and current mark; choice saves and closes; System live behavior; Sign out clears auth; keyboard and outside click | U6, U8, L1, L2, N7 |
| `Timeline.test.tsx`, pages tests, `Dashboard.test.tsx`, `queries.test.tsx` and updated fixture tests | Added by column, Added by/Last changed by on record pages, activity/timeline/follow-up/recent attribution, sample/Unknown labels; all existing page behavior unchanged | U10, U11, T11, R6, A4, A7, H6, H7 |
| `App.test.tsx`, `main.test.tsx`, `Shell.test.tsx` | Signed out shows sign-in on any address without mounting pages or requesting `/api/meta`; signed in returns to requested page; config failure shows the connection message; shell keeps the mode button until Phase 3 then shows SearchBox and UserMenu; existing routes still work | U3, U5, N1, N5, N7 |
| Existing Vitest tests | All page, chart, board, form, table, mode-color and layout tests still pass; no file outside `styles.css` names a color | Existing requirements, L5 |

### End-to-end tests (Playwright Test)

All use test-only auth with the fixed token and user, never Supabase; the existing outside-request check proves no network leaves the computer. Existing suites run signed in through the fixture and must still pass.

| File | What it proves | Requirements |
|---|---|---|
| `e2e/accounts.spec.ts` | Signed out every page, record and unknown address shows sign-in; sign in returns to requested page; session survives reload; sign out works; user menu initials and account label; Added by and Last changed by visible on tables, record pages, timelines, follow-ups and recent activity; sample data shows "Sample data" | U1 to U11, T11, R6, A7, H6, H7, M7 |
| `e2e/search.spec.ts` | Search finds an organization, contact and deal by part of a name in any case; opens records; arrow/Enter/Escape; no matches; hidden while signed out | X1 to X7 |
| `e2e/mode.spec.ts` | Default System follows device; menu picks Light, Dark or System; choice remembered; System updates live; no flash; theme applies to sign-in screen; all screens and new surfaces follow tokens and contrast | L1 to L5, N7, Design |
| `e2e/security.spec.ts` | Signed-out `/api` refusal, authenticated CORS/host checks, public config script, Vite file rules, no secrets | Security, U3 |
| Existing e2e suites | `start`, `records`, `data`, `pipeline`, `activities`, `dashboard`, `problem`, `failures`, `quality`, `stress` all still pass signed in with test-only auth; tests still run with no internet and make no Supabase request | C1, C3 to C6, Q1 to Q4, existing requirements |

### ui-check and by hand

- **ui-check:** run against a test-only auth server; sign in through the sign-in screen with `test@example.com` and any password; check the sign-in screen, top-bar search, user menu in each theme, and that no page is off-brand or broken.
- **By hand (C10):** build the frontend, start FastAPI serving it and the API with the real `.env` settings, sign in against Supabase, and walk the dashboard, tables, record pages, pipeline, search, user menu and sign-out. Search against live Postgres confirms case-insensitive parity; try repo paths, `../` traversal, unknown `/api` paths and `/config.js` on the built server. Then check the deployed Render address, migrations, RLS on every app table and that sign-ups are off in Supabase.
- **Success criteria:** (1) `npm run check` passes with and without `.env` and touches no Supabase; (2) signed-out screens and API refusal are covered by `accounts.spec.ts`, `test_auth.py` and `test_every_route.py`; (3) attribution by the unit and e2e tests above; (4) search by `test_search.py`, `search.spec.ts` and the live Postgres walk; (5) theme by `mode.test.ts`, `UserMenu.test.tsx` and `mode.spec.ts`; (6) the built app against Supabase by hand.
