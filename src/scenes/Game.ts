import Phaser from 'phaser';

/**
 * Game scene: main gameplay loop.
 * Split into additional scenes (e.g. HUD, Pause, GameOver) as the game grows.
 */
export class Game extends Phaser.Scene {
  // Add typed properties here as the game grows, e.g.:
  // private player!: Phaser.Physics.Arcade.Sprite;
  // private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;

  constructor() {
    super('Game');
  }

  create(): void {
    // this.cursors = this.input.keyboard!.createCursorKeys();

    // Placeholder: draw a background color until real assets are added
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x1a1a2e).setOrigin(0, 0);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2, 'Tucker Game\n\nAssets coming soon...', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#88aaff',
        align: 'center',
      })
      .setOrigin(0.5);
  }

  update(): void {
    // Main game loop — runs every frame
  }
}
