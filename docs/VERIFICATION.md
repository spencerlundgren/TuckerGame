# First-playable verification

Date: December 16, 2026. Fresh implementation over repository baseline `eb17b01`, including the pound-range correction, soundtrack, and extended levels.

## Automated results

- **26 / 26 gameplay checks** — `npm test`.
- **8 / 8 Chromium browser checks** — `npm run test:browser`.
- **Production build passes** — `npm run build`.
- **Production-browser smoke passes** — WebGL startup, locally bundled fonts, camera toggle, sound, and pause; no external requests, runtime errors, or development hooks.
- Dependency installation audit: **0 vulnerabilities**.

The gameplay checks exercise navigable routes through every level, click-order semantics, off-screen target cancellation, eating and energy, free attacks at zero energy, held/released/incomplete squeezes, pound damage and collateral knockdown, dodgeable human grabs, checkpoint snapshots, pole progression, volcano eruption, boss squeeze protection and thresholds, exactly 20 boss hits, retry routing, and victory.

Browser checks use real canvas mouse clicks/double-clicks and keyboard input for movement, hunting, human targeting, squeezing, jumping pounds, camera switching, and pause/resume. They also exercise world transitions, boss UI, game over, checkpoint retry, victory, and a 700-pixel-wide menu. Scenario positioning and boss health changes use development-only test hooks to avoid repeating full-length fights; these hooks are excluded from production builds.

The pound regression checks verify approaching a distant stationary or moving target, taking off at jumping range, horizontal travel while airborne, energy spending only on takeoff, and interruption by repositioning, attack switching, holding Space, or losing sight of the target. A real-browser regression confirms takeoff at the range boundary rather than over the target.

Music checks use a real Web Audio analyser to measure non-silent output from all four themes and silence when music is muted, even with sound effects enabled. They also verify Play activation, independent toggles, pause/resume, level changes, game over/retry, window blur, and audio-context/scheduler cleanup.

Extended-level checks verify 530-unit escape routes and 18 correctly placed collectors per level, midpoint checkpoint restoration, food spawning near both ends of the map, scenery coverage, and complete simulated traversal of all three routes. Browser checks exercise movement and rendered collectors/scenery near the midpoint and finish of each world, then use the relocated poles and crater to finish the game.

## Visual inspection

Inspected rendered screenshots of the title screen, backyard, house, volcano, cloud arena, and behind-the-head camera. Adjusted cloud-scene HUD contrast and boss camera framing. Artwork is procedural first-pass 3D geometry, with local scale/floor textures, shadows, fog, lights, and optional synthesized sound. Fonts are bundled locally.

## First-pass tuning

Combat timing, enemy speed, boss health, and level geometry are intentionally easy to change in `src/game.js` and `src/scene.js`. Checkpoints are session-only. The production bundle includes Three.js and currently triggers Vite's advisory size warning (about 578 kB JavaScript, 155 kB gzip); the build succeeds.

Playtest priorities: mouse-targeting feel, camera preference, level difficulty, and whether the boss's attack windows feel right.
