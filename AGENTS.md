# AGENTS.md

Practical guidance for coding agents working in this repository.

## Project Snapshot

- Stack: Phaser 3 + TypeScript + Vite
- Runtime: browser game bundled for static hosting
- Deploy target: GitHub Pages, production base path `/TuckerGame/`
- CI Node version: 20 (see `.github/workflows/deploy.yml`)
- Current scene flow: `Boot` -> `Preload` -> `Game`
- Current state: blank scaffold; no gameplay, controls, or game assets

## Source Layout

- `src/main.ts`: Phaser `GameConfig`, globals, scene registration
- `src/scenes/Boot.ts`: startup scene
- `src/scenes/Preload.ts`: all asset loading
- `src/scenes/Game.ts`: main gameplay loop
- `public/assets/`: sprites, tilemaps, audio
- `.github/workflows/deploy.yml`: build + Pages deploy

## Build, Lint, and Test Commands

Run all commands from repository root.

```bash
npm install
npm run dev
npm run typecheck
npm run build
npm run preview
npm run test:e2e
npm run test:playability
```

Command details:

- `npm install`: install dependencies
- `npm run dev`: Vite dev server on `http://localhost:3000`
- `npm run typecheck`: TypeScript check only (`tsc --noEmit`)
- `npm run build`: type-check then production build to `dist/`
- `npm run preview`: locally serve production build
- `npm run test:e2e`: run full Playwright end-to-end suite
- `npm run test:playability`: run the startup smoke test (extend it as gameplay is added)

## Current Lint/Test Reality

At the moment:

- No lint script is defined
- Test framework is Playwright (`@playwright/test`)
- E2E tests live in `tests/`

Required quality gates for now:

- Static correctness: `npm run typecheck`
- Build/integration correctness: `npm run build`
- Startup/playability regression: `npm run test:playability`
- Runtime smoke check (manual): `npm run dev`

## Running a Single Test

Single-test execution is available via Playwright file targeting.

Examples:

- Single file: `npm run test:e2e -- tests/playability.spec.ts`
- Single test by title: `npm run test:e2e -- -g "blank scaffold starts without runtime errors"`

Agent rule: when gameplay changes, run at least `npm run test:playability` plus typecheck/build.

## TypeScript Constraints

`tsconfig.json` currently enforces:

- `strict: true`
- `noUnusedLocals: true`
- `noUnusedParameters: true`
- `noFallthroughCasesInSwitch: true`

Implications:

- Avoid `any` unless truly unavoidable
- Keep null/undefined handling explicit
- Remove unused locals/imports/params immediately
- Keep signatures narrow and intentional

## Style Guidelines

Imports:

- ES module imports only
- External imports first, then local imports
- Follow existing relative import style in touched files
- Path aliases exist (`@scenes/*`, `@sprites/*`, `@utils/*`) but use consistently if introduced

Formatting:

- 2-space indentation
- Semicolons required
- Single quotes
- Trailing commas in multiline literals
- Keep lines readable and wrap long structures
- Add comments only where code intent is non-obvious

Naming:

- Scene classes: `PascalCase` (example: `Game`)
- Variables/functions: `camelCase`
- Global/exported constants: `UPPER_SNAKE_CASE`
- Asset keys: lowercase stable ids (example: `'player'`, `'tiles'`)
- Scene filenames: `PascalCase.ts`

## Phaser Conventions

- Load assets in `Preload.preload()`
- Trigger scene transitions in `create()` (not `preload()`)
- Keep per-frame gameplay in `update()`
- Preserve pixel-art defaults and logical resolution behavior
- Prefer Arcade physics APIs already in use

## Error Handling and Safety

- Fail early if required assets/objects are missing
- Do not hide runtime issues with silent fallbacks
- Guard nullable Phaser APIs where strict typing requires it
- Keep side effects inside scene lifecycle methods
- Prefer clear in-game feedback for user-visible failures

## Architecture and Scope Rules

- Keep scenes focused and cohesive
- Do not move asset-loading responsibility into `Game.ts`
- Avoid global mutable state unless there is a clear reason
- Ship simple playable slices before polishing
- Keep diffs narrow and reviewable

## Verification Checklist (Agents)

Before finishing non-trivial work:

1. Run `npm run typecheck`
2. Run `npm run build`
3. If gameplay changed, run `npm run dev` and do a quick manual smoke test
4. Ensure no unused imports/locals/params remain
5. Confirm asset paths align with `public/assets/` usage

## CI/CD Notes

- Pushes to `main` trigger Pages deployment
- CI build job runs `npm ci` then `npm run build`
- Deployed artifact comes from `dist/`

## Cursor and Copilot Rules

Checked for additional agent instructions in:

- `.cursor/rules/`
- `.cursorrules`
- `.github/copilot-instructions.md`

Current status in this repo:

- No Cursor rules found
- No Copilot instructions file found

If these files are added later, treat them as high-priority repo-specific instructions and update this document.

## Practical Workflow for Agents

- Read `CLAUDE.md` for architecture intent before editing
- Reuse existing scene and project patterns
- Implement minimal vertical slices first
- Keep game state explicit and typed
- Validate with typecheck/build before handoff
