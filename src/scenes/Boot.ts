import Phaser from 'phaser';

/**
 * Boot scene: runs once at startup.
 * Use this for any global game settings before assets are loaded.
 */
export class Boot extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.scene.start('Preload');
  }
}
