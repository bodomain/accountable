# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- Read [docs/spec.md](docs/spec.md) first. It defines the current product. Update it with each change so it describes the product as it will work after merge.
- Each change has a folder at `docs/changes/<branch name>/` containing its `intent.md` and `plan.md`. Read only the folder for the current change.
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- Use the [brand skill](.agents/skills/brand/SKILL.md) for all Accountable UI work.

## Engineering conventions

Follow the conventions in [docs/STANDARDS.md](docs/STANDARDS.md).

Follow [TECH_STACK.md](docs/TECH_STACK.md). Keep the React, TypeScript and Vite frontend in the npm workspace and the FastAPI backend in `backend/`. Manage Python with uv at the repository root. Use SQLAlchemy Core without raw SQL. Prefer mature libraries for tables, charts and drag-and-drop.

Keep the root npm scripts cross-platform. Run tests against isolated databases. Document startup instructions and completed work in `docs/STATUS.md`. Leave the course README unchanged.

## Quality checks

After `npm ci` and `uv sync --locked`, run `npm run check` from the repository root. Install Gitleaks with the `git` and `dir` subcommands and put it on PATH. The full check also needs Chrome for Playwright. Set `CHROME_PATH` for a nonstandard installation.

- `npm run check` checks frontend formatting, recommended TypeScript, React Hooks and accessibility rules, backend formatting and lint, and types in both languages. ESLint and Ruff limit cyclomatic complexity to 15. Gitleaks scans Git history, staged changes and tracked or unignored working-tree files, so an ignored local `.env` stays out of the scan. The command then runs `npm test`.
- `npm run check:quick` runs the same checks and unit tests without Playwright. Both commands require at least 80% coverage in each language.
- `npm run format` fixes frontend and backend formatting.

## Deploy

- Follow [docs/IMPROVE.md](docs/IMPROVE.md) after the review fixes and before the merge.

## Hooks

- Run `npm exec -- lefthook install` after installing dependencies. Pre-commit formats and restages staged files, checks frontend and backend lint and types, and scans staged changes with Gitleaks.
- In local Codex, review the project hooks with `/hooks`. The Stop hook runs `npm run check:quick` and sends a failing run back for one repair attempt per turn.
- Leave `.env` edits to the user. The Codex hook protects direct patch targets and blocks shell commands that name `.env`. Tool hooks cannot enforce this policy for indirect filesystem writes.
