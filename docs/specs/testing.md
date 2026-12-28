## Testing

`npm test` runs the type checks, tsc on the frontend, because Vite doesn't check types, and ty on the backend, then all three layers, and uses databases of its own: temporary SQLite databases, never Supabase. The test setup turns on the test-only auth mode, ignores `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from `.env`, and never makes a request to Supabase, so `npm run check` passes with or without those settings. `scripts/checks.mjs` picks each test database path once and passes it down. Pytest and Playwright refuse to start without one, or with a path inside `data/`, so a test can never wipe the old local database file.

Every unit test, backend or frontend, finishes in under a second on this computer, because CI runs on a much slower machine.

**Backend (pytest)**, on a fresh temporary database each test:

- Every row of the stage rules, with today's date fixed, including hand-set probabilities and blank main contacts
- Delete outcomes and the counts in `delete-impact`
- Required fields, and the rules on blank links
- Dashboard figures against a small dataset with known answers, including month boundaries, an edited close date and a reopened deal
- The funnel, including skipped stages, a deal moved backwards, a lost deal and a deal added at Won
- All three timelines, with no duplicates
- Search finds organizations, contacts and deals by part of a name, in any case, matches names only, treats `%` and `_` as plain text, and runs the same query on SQLite and Postgres
- Sign-in refuses a missing, invalid or expired token on every route, accepts a valid token, takes the person from the token rather than the request, and uses the display name from metadata or email when there's no name; the fixed test token works only with test-only auth mode on
- Adding sets who added and last changed to the signed-in person, every save changes only last changed, sample rows show "Sample data", and a migration sets earlier rows to "Unknown"
- Sample data meets every line of M3 and M7, including when seeded on the 1st of a month
- An emptied database stays empty after a restart
- Migrations build the same tables as `tables.py`, including the attribution columns, and turn on row-level security in the Postgres migration
- Every route the app has gets the security and bad-input checks, taken from the app's own list of routes

**Frontend (Vitest):** money and date formatting, including dates near midnight, expected revenue and board totals using the same cases as the backend, the deal form's stage behavior, the tables' search and sort, and every page, chart and the pipeline board as a user sees them, with the API stood in for by `mockApi` in `src/test-utils.tsx`. The board's tests give jsdom a plain layout, because jsdom lays nothing out, and move cards with the keyboard and the pointer. Sign-in, session and 401 handling, the user menu's initials, theme choices and sign-out, System following the device setting, a saved choice that can't be read, the top-bar search box and its results, and added-by labels are tested too.

**Colors in one place:** `frontend/src/colors.test.ts` fails if any file in `frontend/src` other than `styles.css` names a color value, such as `#fff` or `rgba(...)`, so every color comes from a token and has a dark value. It also fails if the dark block sets a token that `@theme` doesn't have, so a misspelled one can't go unnoticed.

**Unit coverage:** `npm test` fails if the unit tests cover less than 80% of the app code. For `frontend/src` that's lines, statements, functions and branches, leaving out the tests and their helpers, `test-setup.ts` and `test-utils.tsx`. For `backend/accountable` it's lines and branches together. The end-to-end tests don't count towards it.

**Code checks:** `npm run check` runs these alongside the type checks and unit tests, then the browser tests, and fails if any of them fail. Warnings fail it too.

- Prettier on the code, settings and styles, 120 characters wide, as the code was already written. It leaves out Markdown, `docs/`, `course/`, `package-lock.json`, `.claude/` and `.mcp.json`, because their authors or their tools write them.
- ESLint on all the JavaScript and TypeScript, with the recommended rules from ESLint, `typescript-eslint`, React Hooks and `jsx-a11y`, the last two on `frontend/src` only.
- ruff format and ruff check on the backend, with ruff's default rules, 120 characters wide. Ruff also formats Python inside Markdown, so Markdown is left out.
- A complexity of at most 15 per function, through ESLint's `complexity` rule and ruff's C901.
- gitleaks on every commit and on the files as they are now, with gitleaks' own rules. `.gitleaks.toml` allows only `.env`, which git ignores. gitleaks is a program of its own, not an npm or Python package, so it has to be installed, and the check says how if it's missing. It names the file and line of anything it finds, with the secret itself hidden.

`npm run check:quick -- --failures-only` shows only the output of the checks that fail, then the summary.

**Hooks:**

- Before each commit, lefthook formats the staged files with Prettier and ruff and adds the changes to the commit. Then it runs ESLint and ruff check on those files, tsc and ty on the whole project, and gitleaks on what's staged. It leaves out the tests, so a commit takes a few seconds. `npm install` sets it up. If a staged file also has unstaged changes on the lines formatting touches, lefthook stops the commit and leaves both as they were, rather than mix them.
- When the coding agent finishes a turn, a hook in `.claude/settings.json` runs `npm run check:quick -- --failures-only` and sends what failed back to the agent to fix. It does that once a turn: the next time the agent stops, the hook lets it, so it can't loop. The check takes about 30 seconds, so every turn ends with that wait.
- Another hook stops the agent's file tools from changing any file called `.env`, and stops any shell command that names `.env`, because a command can change a file in too many ways to tell a read from a write. It guards against mistakes. It isn't a sandbox: a command could still reach the file without naming it. If the hook itself fails, the edit or command is stopped too.

**CI:** `.github/workflows/ci.yml` runs on every push, to any branch, on GitHub's Ubuntu runner. It installs gitleaks and runs it on every commit first, so a leaked secret fails the run straight away. Then it installs Node 26 and the latest uv, and runs `npm run check`, with the Google Chrome the runner already has. If that fails, it uploads the Playwright report. It uses no secrets, because the tests use SQLite and test-only auth mode, and its token can only read the repo.

**End to end (Playwright Test)**, with the installed Chrome, in CI too:

- The tests and ui-check sign in through the test-only auth mode, with a fixed test token and user: never anyone's real password, and never Supabase.
- The tests run on several workers, chosen from the machine's cores and memory, and `ACCOUNTABLE_TEST_WORKERS` sets the number by hand. Each worker has its own servers in test-only auth mode, on ports from 5200 and 8800, and its own temporary database, with `reuseExistingServer` off. If they reused a server, they could attach to a running copy of the app and change real data. Tests that stop and restart the app start their own copy, on ports from 5300 and 8900.
- Signed out, every page shows the sign-in screen and every API route refuses. Signed in, the tests exercise search, the user menu and theme, who added each record as well as everything the app did before.
- Every test fails on any console error it didn't name in advance, and on any request to an address outside the computer. The second check proves the tests never touch Supabase and still run without an internet connection. Tests that expect a failed request, such as the 404 behind N4, name the exact message.
- Drags use `page.mouse` with several small moves, because dnd-kit needs to see the pointer travel.
- A stress run fills a test database to the limits in Q1 and checks the timings, taking the median of five readings. It runs last and alone, because timings need a quiet machine.
- Tests reach the app at 127.0.0.1, so a slow lookup of the name `localhost` can't stall them, and Chrome runs with `--disable-gpu`, because browsers compiling shaders side by side can hang on macOS.
- Each run leaves an HTML report, with a screenshot of each failure, in `playwright-report/main` and `playwright-report/speed`.

| Area | Requirements | Tests |
|---|---|---|
| Start and land on the dashboard | C1, N1 to N5, M1 to M5 | `e2e/start.spec.ts` |
| Tables, forms, delete, reset, empty | T1 to T11, F1 to F13, D1 to D3, C3 to C6 | `e2e/records.spec.ts`, `e2e/data.spec.ts` |
| Filter and record pages | T6, R1 to R6 | `e2e/records.spec.ts` |
| Pipeline | P1 to P9, S1 to S6 | `e2e/pipeline.spec.ts` |
| Activities and timelines | A1 to A7, S2, H6 | `e2e/activities.spec.ts` |
| Dashboard figures | H1 to H8, S1 | `e2e/dashboard.spec.ts` |
| Five answers, two clicks | H9 | `e2e/problem.spec.ts`, then by hand, below |
| Sign-in, signed out, user menu and theme | U1 to U8, L1 to L5, N7 | `e2e/accounts.spec.ts`, `e2e/mode.spec.ts` |
| Who added and changed records | U9 to U11, T11, F13, R6, A7, M7 | `e2e/accounts.spec.ts`, `backend/tests/test_auth.py` |
| Search | X1 to X7 | `e2e/search.spec.ts`, `backend/tests/test_search.py` |
| Look and brand | Visual design, L5 | By hand, against the design reference and the dark mode screenshots |
| Layout, console, keyboard, Chrome | N3, Q2, Q3, Q4 | `e2e/quality.spec.ts` |
| Speed at the limits | Q1 | `e2e/stress.spec.ts` |
| Security and sign-in | Security, U1 to U3 | `e2e/security.spec.ts`, `backend/tests/test_every_route.py`, `backend/tests/test_security.py`, `backend/tests/test_auth.py` |
| Deployment to Render | C8 to C10 | By hand, signed in against Supabase, below |
| When things go wrong | N4, N6, F10, F11, D1, P4 | `e2e/failures.spec.ts`, `frontend/src/crm/forms/forms.test.tsx`, `frontend/src/crm/queries.test.tsx` |
| Layout rules | Layout rules | `backend/tests/test_layout.py`, `frontend/src/layout.test.ts` |

**By hand:** tests can't settle everything. The app is also used in Chrome at 1440 by 900 and 1280 by 720 the way a salesperson would, including with an emptied database, after a restart and with the server stopped to see the connection message, and each screen is compared with the design reference, in light mode and dark mode. The project owner also runs the built app on this computer the way Render runs it, signed in against Supabase (C10), and checks that someone with no instructions can answer the five questions from the dashboard (H9), and has the final say, including on how it looks. Passing tests is necessary, but it isn't enough.
