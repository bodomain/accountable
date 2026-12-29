This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API and signs people in with Supabase Auth. The backend keeps the data in Supabase Postgres through SQLAlchemy Core with no raw SQL, and fills a new database with the sample data when its migrations first run. Alembic migrations update the tables when they change, so later features don't wipe real data, and they run by themselves when the backend starts.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

The app also runs on Supabase's free Postgres, Supabase Auth for email and password sign-in, and Render's free web service, where FastAPI serves the built frontend and the API. The browser holds only the Supabase URL and publishable key. `@supabase/supabase-js` handles sign-in and session refresh, `psycopg` connects SQLAlchemy to Postgres, and `PyJWT` with `cryptography` verifies Supabase tokens against the project's signing keys, fetched with `httpx`.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` checks the three Supabase settings, fetches whatever is missing on the first run, then starts the backend and the frontend together and prints the app's address
- `npm run build` builds `frontend/dist` for the backend to serve
- `npm test` runs all the tests and fails if any test fails
- `npm run check` runs the formatting, lint, complexity, type and secrets checks and all the tests, and fails if any of them fail. `npm run check:quick` leaves out the end-to-end tests
- `npm run format` fixes the formatting
- A git pre-commit hook, through lefthook, formats the staged files, then runs the lint, type and secrets checks
- GitHub Actions runs gitleaks and then `npm run check` on every push, to any branch
- `npm run seed` resets the database in `DATABASE_URL` to the sample data, after asking
- `npm run empty` empties the database in `DATABASE_URL`, after asking

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. In CI they use the Google Chrome on GitHub's runner. They start the app themselves, so `npm test` needs nothing else running.

The tests use temporary SQLite databases and the test-only auth mode, so running them never changes your data and never reaches Supabase.
