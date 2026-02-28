import Phaser from 'phaser';

/**
 * Preload scene: load all game assets here before the game starts.
 * Shows a simple loading bar while assets download.
 *
 * Asset loading examples:
 *   this.load.image('key', 'assets/sprites/my-sprite.png');
 *   this.load.spritesheet('player', 'assets/sprites/player.png', { frameWidth: 16, frameHeight: 16 });
 *   this.load.tilemapTiledJSON('map', 'assets/tilemaps/level1.json');
 *   this.load.audio('bgm', 'assets/audio/theme.ogg');
 */
export class Preload extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload(): void {
    this.createLoadingBar();

    // --- Load your assets here ---
    // this.load.image('tiles', 'assets/tilemaps/tiles.png');
    // this.load.spritesheet('player', 'assets/sprites/player.png', {
    //   frameWidth: 16,
    //   frameHeight: 16,
    // });
  }

  create(): void {
    this.scene.start('Game');
  }

  private createLoadingBar(): void {
    const { width, height } = this.scale;
    const cx = width / 2;
    const cy = height / 2;

    const barBg = this.add.rectangle(cx, cy, 200, 16, 0x444466);
    const bar = this.add.rectangle(barBg.x - 100, cy, 0, 12, 0x88aaff);
    bar.setOrigin(0, 0.5);

    this.load.on('progress', (progress: number) => {
      bar.width = 196 * progress;
    });
  }
}
