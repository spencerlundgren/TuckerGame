# TuckerGame

A retro-style browser game built with Phaser 3, TypeScript, and Vite.

**Live:** https://spencerlundgren.github.io/TuckerGame/

---

## Quick Start

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build → dist/
```

---

## How the Project is Structured

```
src/
  main.ts           # Game config — resolution, physics, scene list
  scenes/
    Boot.ts         # Runs once at startup; transitions to Preload
    Preload.ts      # Loads every asset; shows loading bar; transitions to Game
    Game.ts         # Main gameplay loop

public/
  assets/
    sprites/        # PNG spritesheets and static images
    tilemaps/       # Tiled .json maps + tileset PNGs
    audio/          # Music and SFX (.ogg / .mp3)
```

The **logical resolution is 320×240** (NES-like). Phaser scales this up to fill the window while keeping pixels sharp (`pixelArt: true`). All coordinates in your code are in that 320×240 space.

---

## Scene Lifecycle

Every Phaser scene has these lifecycle methods — you only define the ones you need:

| Method | When it runs |
|--------|-------------|
| `init(data)` | First — receives data passed from the previous scene |
| `preload()` | Asset loading — don't use `this.add` here |
| `create()` | Once, after assets are ready — build the world |
| `update(time, delta)` | Every frame (~60fps) — game logic, input, movement |

Scenes transition with `this.scene.start('SceneName')`. You can pass data between them:

```ts
// in Game.ts
this.scene.start('GameOver', { score: this.score });

// in GameOver.ts
init(data: { score: number }) {
  this.finalScore = data.score;
}
```

---

## Step 1 — Getting Sprites Into the Game

### Preparing your sprites

For retro pixel art, a common workflow:
1. Draw your frames on paper, then digitize in **Aseprite** (paid, ~$20) or **Libresprite** (free fork)
2. Export as a **spritesheet** — all animation frames in one PNG, laid out on a fixed grid (e.g. 16×16 per frame)
3. Drop the PNG into `public/assets/sprites/`

### Loading sprites in Preload.ts

```ts
preload(): void {
  // Static image (no animation)
  this.load.image('background', 'assets/sprites/background.png');

  // Spritesheet (has animation frames)
  this.load.spritesheet('player', 'assets/sprites/player.png', {
    frameWidth: 16,
    frameHeight: 16,
  });
}
```

The string key (`'player'`, `'background'`) is how you reference the asset everywhere else.

### Using sprites in Game.ts

```ts
create(): void {
  // Static image at position x=0, y=0
  this.add.image(0, 0, 'background').setOrigin(0, 0);

  // Sprite with physics (can move, collide, fall with gravity)
  this.player = this.physics.add.sprite(80, 100, 'player');
}
```

---

## Step 2 — Animations

Define animations once in `create()`, then play them by name:

```ts
create(): void {
  // Define the animation
  this.anims.create({
    key: 'walk',          // name you'll use to play it
    frames: this.anims.generateFrameNumbers('player', {
      start: 0,           // first frame index in the spritesheet
      end: 3,             // last frame index
    }),
    frameRate: 8,         // frames per second
    repeat: -1,           // -1 = loop forever
  });

  this.anims.create({
    key: 'idle',
    frames: this.anims.generateFrameNumbers('player', { start: 4, end: 5 }),
    frameRate: 4,
    repeat: -1,
  });

  // Play an animation
  this.player.play('idle');
}
```

Switch animations in `update()` based on what the player is doing:

```ts
update(): void {
  if (this.cursors.left.isDown || this.cursors.right.isDown) {
    this.player.play('walk', true); // 'true' = don't restart if already playing
  } else {
    this.player.play('idle', true);
  }
}
```

---

## Step 3 — Player Movement

A complete example of a side-scrolling player in `Game.ts`:

```ts
import Phaser from 'phaser';

export class Game extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;

  constructor() { super('Game'); }

  create(): void {
    this.cursors = this.input.keyboard!.createCursorKeys();

    this.player = this.physics.add.sprite(80, 100, 'player');
    this.player.setCollideWorldBounds(true); // can't walk off screen
  }

  update(): void {
    const speed = 80;
    const { left, right, up } = this.cursors;

    this.player.setVelocityX(0); // stop horizontal movement each frame

    if (left.isDown) {
      this.player.setVelocityX(-speed);
      this.player.setFlipX(true);   // face left
      this.player.play('walk', true);
    } else if (right.isDown) {
      this.player.setVelocityX(speed);
      this.player.setFlipX(false);  // face right
      this.player.play('walk', true);
    } else {
      this.player.play('idle', true);
    }

    // Jump (only when on the ground)
    if (up.isDown && this.player.body!.blocked.down) {
      this.player.setVelocityY(-200);
    }
  }
}
```

Gravity is already set in `main.ts` (`gravity.y: 300`) so the player will fall automatically. `blocked.down` is true when the player is standing on solid ground.

---

## Step 4 — Tilemaps (Level Design)

Tilemaps let you design levels visually. The standard tool is **Tiled** (free: https://www.mapeditor.org/).

### Tiled workflow

1. Create a new map in Tiled — set tile size to match your sprites (e.g. 16×16), map size in tiles
2. Create a tileset from your tileset PNG
3. Paint your level
4. **File → Export As → JSON** → save to `public/assets/tilemaps/level1.json`
5. Copy your tileset PNG to `public/assets/tilemaps/`

### Loading and using a tilemap

In **Preload.ts**:
```ts
this.load.tilemapTiledJSON('level1', 'assets/tilemaps/level1.json');
this.load.image('tiles', 'assets/tilemaps/tiles.png');
```

In **Game.ts**:
```ts
create(): void {
  const map = this.make.tilemap({ key: 'level1' });

  // 'tiles' matches the load key; 'Tileset Name' matches the name in Tiled
  const tileset = map.addTilesetImage('Tileset Name', 'tiles')!;

  // Create layers (layer names come from Tiled)
  const ground = map.createLayer('Ground', tileset, 0, 0)!;
  const decorations = map.createLayer('Decorations', tileset, 0, 0)!;

  // Make the Ground layer solid
  ground.setCollisionByExclusion([-1]); // -1 = empty tile

  // Player vs ground collision
  this.physics.add.collider(this.player, ground);
}
```

---

## Step 5 — Camera

For larger levels, follow the player with the camera:

```ts
create(): void {
  // Tell the camera the total world size (match your map dimensions)
  this.physics.world.setBounds(0, 0, 1280, 240);
  this.cameras.main.setBounds(0, 0, 1280, 240);

  // Follow the player
  this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
  //                                                 ^^^  smoothing (0=instant, 1=no movement)
}
```

---

## Step 6 — Adding More Scenes

As the game grows, split responsibilities into separate scenes:

| Scene | Purpose |
|-------|---------|
| `Game` | Core gameplay |
| `HUD` | Score, health, lives — runs in parallel with Game |
| `Pause` | Overlay on top of Game |
| `GameOver` | Final score screen |
| `MainMenu` | Title screen |

Run a scene in parallel (overlay) rather than replacing the current one:

```ts
// In Game.ts — launch HUD alongside the gameplay
create(): void {
  this.scene.launch('HUD');
}

// Pause: stop Game, show Pause overlay
pauseGame(): void {
  this.scene.pause('Game');
  this.scene.launch('Pause');
}
```

Register every scene in `main.ts`:

```ts
scene: [Boot, Preload, MainMenu, Game, HUD, Pause, GameOver],
```

---

## Step 7 — Audio

```ts
// Preload.ts
this.load.audio('bgm', 'assets/audio/theme.ogg');
this.load.audio('jump', 'assets/audio/jump.ogg');

// Game.ts
create(): void {
  this.sound.play('bgm', { loop: true, volume: 0.4 });
}

update(): void {
  if (jumped) {
    this.sound.play('jump');
  }
}
```

Use `.ogg` as your primary format — it's well supported and smaller than `.mp3`.

---

## Coordinate System

- Origin `(0, 0)` is the **top-left** corner
- X increases to the **right**, Y increases **downward**
- `setOrigin(0.5)` centers an object on its position point (Phaser's default for sprites)
- `setOrigin(0, 0)` anchors to the top-left (useful for backgrounds and tilemaps)

---

## Useful Phaser Docs

- **API reference:** https://newdocs.phaser.io/docs/3.87.0
- **Official examples:** https://phaser.io/examples
- **Arcade physics:** https://newdocs.phaser.io/docs/3.87.0/Phaser.Physics.Arcade
- **Scene API:** https://newdocs.phaser.io/docs/3.87.0/Phaser.Scene
