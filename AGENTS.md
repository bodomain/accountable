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
