# TuckerGame

A blank browser-game scaffold using Phaser 3, TypeScript, and Vite.

## Getting started

```bash
npm install
npm run dev       # http://localhost:3000
```

The app opens to an empty 320×240 canvas, scaled to fit the window with crisp pixel rendering.

## Project structure

- `src/main.ts`: game configuration, resolution, physics, and scene registration.
- `src/scenes/Boot.ts`: startup setup and transition to Preload.
- `src/scenes/Preload.ts`: asset loading and transition to Game.
- `src/scenes/Game.ts`: blank scene, ready for the next game.
- `tests/playability.spec.ts`: browser startup smoke test.

Add future assets under `public/assets/` and load them in `Preload.preload()`.
Arcade physics is configured with zero gravity; adjust it in `src/main.ts` as needed.

## Verification

```bash
npm run typecheck
npm run build
npx playwright install chromium  # First-time browser setup
npm run test:playability
```

`npm run test:e2e` runs the full browser test suite. `npm run preview` serves the production build locally.

## Deployment

Pushes to `main` build and deploy to GitHub Pages through `.github/workflows/deploy.yml`.
Production builds use the `/TuckerGame/` base path.

**Live:** https://spencerlundgren.github.io/TuckerGame/
