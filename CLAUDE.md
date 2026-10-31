# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install        # Install dependencies (first time)
npm run dev        # Start dev server at http://localhost:3000
npm run build      # Type-check + build to dist/
npm run preview    # Preview the production build locally
npm run typecheck  # Type-check without building
```

## Architecture

This is a Phaser 3 retro-style browser game written in TypeScript, bundled with Vite, and deployed to GitHub Pages via GitHub Actions.

**Logical resolution:** 320×240 (NES-like), scaled up with `Phaser.Scale.FIT` and pixel-perfect rendering (`pixelArt: true`).

**Scene flow:** `Boot` → `Preload` → `Game`

- `src/main.ts` — Phaser `GameConfig`, global constants (`GAME_WIDTH`, `GAME_HEIGHT`), scene registration
- `src/scenes/Boot.ts` — one-time global setup before asset loading
- `src/scenes/Preload.ts` — all `this.load.*` calls go here; shows a loading bar
- `src/scenes/Game.ts` — main gameplay scene; split into sub-scenes (HUD, Pause, etc.) as the game grows

The project is currently a blank scaffold. `Game.create()` is the starting point for new gameplay; the browser test only verifies startup.

**Static assets** live in `public/assets/` and are organized by type:
- `public/assets/sprites/` — spritesheets and images
- `public/assets/tilemaps/` — Tiled JSON maps and tileset PNGs
- `public/assets/audio/` — music and SFX

Assets are referenced by path from the project root (e.g., `'assets/sprites/player.png'`). Phaser's loaders are called in `Preload.preload()`.

**Physics:** Arcade physics with zero gravity by default. Debug overlay is shown automatically in `dev` mode (`import.meta.env.DEV`).

## Deployment

Pushing to `main` triggers the GitHub Actions workflow (`.github/workflows/deploy.yml`) which builds and deploys to GitHub Pages. The `base` URL in `vite.config.ts` is automatically set to `/TuckerGame/` for production builds and `/` for local dev.

To enable GitHub Pages on the repo: **Settings → Pages → Source → GitHub Actions**.
