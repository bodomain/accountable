# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: product intent and interview requirements
- `docs/spec.md`: implementation and acceptance checks
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far
- Use the [brand skill](.agents/skills/brand/SKILL.md) for all Accountable UI work.

## Engineering conventions

Follow [TECH_STACK.md](docs/TECH_STACK.md). Keep the React, TypeScript and Vite frontend in the npm workspace and the FastAPI backend in `backend/`. Manage Python with uv at the repository root. Use SQLAlchemy Core without raw SQL. Prefer mature libraries for tables, charts and drag-and-drop.

Keep the root npm scripts cross-platform. Run tests against isolated databases. Document startup instructions and completed work in `docs/STATUS.md`. Leave the course README unchanged.
