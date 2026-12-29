## Running and keeping data

- **C1.** `npm run dev` is the one documented command, the same on Mac, Linux and Windows. With Node and uv installed and the three Supabase settings in `.env`, it fetches what's missing, starts the app and prints its address. It has only been run on a Mac so far: the build avoids anything platform-specific, but Windows and Linux are unproven until someone tries them.
- **C2.** Accountable needs an internet connection to reach Supabase, for both the Postgres database and sign-in. It loads nothing else from outside the app, including fonts. The tests run without an internet connection and never touch Supabase.
- **C3.** Every change survives a browser refresh and a restart, because it's stored in Supabase Postgres.
- **C4.** `npm run seed` resets to the sample data. `npm run empty` removes every record. Both work on the database in `DATABASE_URL`, show how many of each record will be lost and go ahead only if `yes` is typed.
- **C5.** After `npm run empty`, every screen still works and invites the first record.
- **C6.** Both commands are safe to run while the app is running. A refresh shows the result.
- **C7.** There are no backups and no export in Accountable. Everything lives in the Supabase Postgres database, so deleting the Supabase project or losing access to it loses it all. The old local `data/accountable.db` file isn't used or moved to Supabase. `docs/STATUS.md` explains that the Supabase dashboard is where the database lives.

## Deployment

- **C8.** Accountable deploys to Render's free plan as one web service described by `render.yaml`: it builds the frontend, starts FastAPI, which serves the built frontend, the API and the config script, and answers at its `onrender.com` address. Migrations run when the service starts. A custom domain is added in Render's Custom Domains settings and its hostnames are listed in `ACCOUNTABLE_ALLOWED_HOSTS`.
- **C9.** The three settings `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are entered in Render, not written in `render.yaml`. The browser only receives the Supabase URL and publishable key, never `DATABASE_URL`.
- **C10.** The built app can run on this computer the way Render runs it: one FastAPI service serves the built frontend and the API, after migrations run, signed in against Supabase.

## Commands and first run

| Command | What it does |
|---|---|
| `npm run dev` | Sets up if needed, starts the app, prints its address |
| `npm test` | Sets up if needed, runs the type checks and all tests, fails if any fail or unit coverage is under 80% |
| `npm run check` | Runs the code checks below, then everything `npm test` runs, and fails if any of them fail |
| `npm run check:quick` | The same, without the end-to-end and speed tests |
| `npm run format` | Fixes the formatting with Prettier and ruff |
| `npm run seed` | Resets to the sample data, after asking |
| `npm run empty` | Empties the database, after asking |

`npm run dev` can't depend on any npm package, because on the first run none are installed. So `scripts/dev.mjs` uses only what comes with Node:

1. Check that Node is version 24 or later and that uv is installed. If not, say which is missing and how to get it, then stop. Also check that `.env` has `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, and say which is missing if one is.
2. Run `npm install` if `node_modules` is missing, or if `package-lock.json` is more than 2 seconds newer than `node_modules/.package-lock.json`. Compare that file and not the folder, because the folder's date doesn't reliably change and a needless install would slow a start. npm writes the two files less than a millisecond apart, hence the margin. If an install fails with `node_modules` already there, warn and carry on.
3. Run `uv sync --frozen` on every start, with no date check. With nothing to do it takes about a millisecond and reaches no network. uv fetches Python 3.12 if needed.
4. Start the backend and frontend with concurrently, using `uv run --no-sync`, so it doesn't reach for packages on every start.
5. When both answer, print `Accountable is running at http://localhost:5173` and to keep the window open while using it.
6. Ctrl+C stops both servers on every platform.

If a port is taken, stop and say "Port 5173 is in use. Is Accountable already running?". Scripts run through Node, with no shell-specific syntax, so they behave the same on all three platforms. Windows can't run `npm.cmd` directly with Node's `spawn`, so every process starts through one helper in `scripts/setup.mjs`.

`npm run seed` and `npm run empty` run the same setup first, so they work before the first `npm run dev`. They accept `--yes` for tests. Without it, they ask, and if there's no one at the keyboard to answer, they stop without wiping anything.

The app's database is the Postgres database at `DATABASE_URL`. Tests use their own temporary SQLite databases: `ACCOUNTABLE_DB` names the test database, and `scripts/test-plan.mjs` gives each worker its own. The test setup turns on the test-only auth mode and ignores `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` even when they're in `.env`, so `npm run check` passes with or without those settings and never touches Supabase.

The large packages are listed in Vite's `optimizeDeps.include`, because finding a new package during a first visit makes Vite reload the page.

`docs/STATUS.md` is where the run instructions live, because `README.md` is the course's own guide. Written for someone non-technical, it covers installing Node and uv, setting up Supabase and the `.env` lines, running `npm run dev`, keeping the window open, stopping with Ctrl+C, the seed and empty commands, and deploying to Render.
