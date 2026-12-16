# King Cobra · The Escape

A playable 3D browser game about a king cobra escaping venom collectors. Hunt mice for energy, cross a backyard and a house, jump into a volcano, and face a giant mouse with a club on the clouds.

**Play online: [King Cobra · The Escape](https://spencerlundgren.github.io/TuckerGame/)**

## Play locally

Requires **Node.js 20.19+ or 22.12+** and a modern browser with WebGL.

```sh
npm install
npm run dev
```

Open the local URL printed in the terminal (normally **http://127.0.0.1:5173**), then select **Enter the backyard**. Use a computer mouse and keyboard. Models, textures, fonts, and optional synthesized sound are served locally.

## Controls

| Input | Action |
| --- | --- |
| Single-click ground | Slither to that point; keep an enemy targeted but postpone attacks |
| Double-click a mouse | Chase and eat it; stop if it goes off-screen |
| Double-click a person / boss | Target it; wait and repeatedly attack when it comes into range |
| **1** | Venomous bite, no energy cost |
| **2** | Spit venom to blind / interrupt, no energy cost |
| **3** | Approach jumping range, then leap onto the target; costs 2 energy |
| Hold **Space** | Coil / squeeze the selected enemy in reach; keep holding to finish |
| Double-click an escape pole | Approach it to finish the backyard or house |
| Walk into the crater | Erupt into the cloud boss arena |
| **Esc** | Pause / resume |
| Camera button | Toggle angled overhead / behind-the-head view |
| Music button | Enable or mute the soundtrack independently of effects |
| Effects button | Enable or mute sound effects and wind ambience |

Selecting another mouse or enemy replaces the previous target. Off-screen enemies lose their target. A pound defeats an ordinary target and knocks down nearby people. Three mice fill the energy meter; squeezing and pounding each cost two segments. Squeezing spends one segment immediately and another over two seconds. If you let go or run out of energy before finishing, the target is released.

With **jumping pound** selected, double-click an enemy to slither only until it is within the range circle, then jump forward through the air to land on it. An enemy already within range is jumped at immediately. Energy is spent on takeoff. Clicking ground still postpones the attack while you reposition.

Each regular level now has a **ten-times-longer escape route**, **18 collectors** (15 more than before), and a **halfway checkpoint**. Scenery continues along the full route, the objective panel shows your progress, and food mice keep appearing near you. A successful human grab means game over; watch the reaching animation and move or interrupt it. Retry restores the start or the last checkpoint, with full energy.

The giant mouse has a telegraphed sideways club swing. You can take **20 boss hits**. A completed squeeze removes a third of its full health and protects you while squeezing. It falls down at the two health thresholds. Losing returns you to the volcano checkpoint. Defeating it wins the game.

## Music

An original, looping soundtrack starts when you enter the backyard. Each world has its own minor-key theme: quiet exploration in the backyard, a sparse house melody, a faster volcanic pulse, and driving drums for the giant mouse. Music pauses with the game, stops on game over, and returns on retry. Use **Music on/off** in the upper-right corner to mute it; **Effects on/off** controls the other sounds separately. Everything is synthesized locally with Web Audio, with no music downloads.

## Checks and production build

```sh
npm test
npx playwright install chromium  # once, for browser checks
npm run test:browser
npm run build
npm run preview
```

The first pass uses procedural 3D artwork, adjustable combat timing, and session-only checkpoints. The agreed rules and provisional tuning are in [docs/DESIGN.md](docs/DESIGN.md). Verification notes are in [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Publishing

Push to `main` to run the [GitHub Pages deployment](.github/workflows/deploy.yml). It installs the locked dependencies, checks gameplay, builds the site, and deploys it automatically. Vite uses relative asset URLs so the game works under `/TuckerGame/`.
