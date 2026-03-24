import Phaser from 'phaser';

interface WorldItem extends Phaser.Physics.Arcade.Sprite {
  venomized: boolean;
  carried: boolean;
}

interface SnakearamaDebugState {
  venom: number;
  bossHits: number;
  bossFightActive: boolean;
  playState: PlayState;
  carryingItem: boolean;
  venomizedItems: number;
  activeHumans: number;
  playerX: number;
  playerY: number;
}

interface SnakearamaDebugApi {
  getState: () => SnakearamaDebugState;
  spawnItemNearPlayer: (venomized?: boolean) => void;
  setVenom: (value: number) => void;
  setHumansEnabled: (enabled: boolean) => void;
  enterBossFight: () => void;
  teleportPlayer: (x: number, y: number) => void;
  interact: () => void;
  action: () => void;
  feedBossWithCarriedItem: () => void;
  restart: () => void;
}

declare global {
  interface Window {
    __snakearama?: SnakearamaDebugApi;
  }
}

const WORLD_WIDTH = 640;
const WORLD_HEIGHT = 480;
const PLAYER_SPEED = 120;
const HUMAN_SPEED = 75;
const VENOM_START = 100;
const VENOM_COAT_COST = 10;
const HUMAN_VENOM_STEAL = 15;
const BOSS_HITS_TO_WIN = 8;
const MAX_HUMANS = 3;

type PlayState = 'playing' | 'won' | 'lost';

export class Game extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private items!: Phaser.Physics.Arcade.Group;
  private humans!: Phaser.Physics.Arcade.Group;
  private bossMouth!: Phaser.Physics.Arcade.Sprite;
  private bossSprite!: Phaser.Physics.Arcade.Sprite;
  private bossGate!: Phaser.GameObjects.Rectangle;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };
  private interactKey!: Phaser.Input.Keyboard.Key;
  private actionKey!: Phaser.Input.Keyboard.Key;
  private restartKey!: Phaser.Input.Keyboard.Key;

  private hudText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private stateText!: Phaser.GameObjects.Text;

  private humanSpawnTimer?: Phaser.Time.TimerEvent;
  private itemSpawnTimer?: Phaser.Time.TimerEvent;

  private venom = VENOM_START;
  private bossHits = 0;
  private bossFightActive = false;
  private playState: PlayState = 'playing';
  private carriedItem: WorldItem | null = null;
  private random = new Phaser.Math.RandomDataGenerator();
  private humansEnabled = true;
  private e2eMode = false;

  constructor() {
    super('Game');
  }

  create(): void {
    this.configureRuntimeMode();
    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    this.createTextures();
    this.createWorld();
    this.createControls();
    this.createUi();
    this.createGroupsAndActors();
    if (!this.e2eMode) {
      this.spawnInitialItems();
    }
    this.createTimers();
    this.createOverlaps();
    this.installDebugApi();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.uninstallDebugApi();
    });

    this.updateHud();
  }

  private configureRuntimeMode(): void {
    const query = new URLSearchParams(window.location.search);
    const seed = query.get('seed');
    this.e2eMode = query.get('e2e') === '1';

    if (seed) {
      this.random = new Phaser.Math.RandomDataGenerator([seed]);
    }

    if (this.e2eMode) {
      this.humansEnabled = false;
    }
  }

  update(): void {
    if (this.playState !== 'playing') {
      this.handleRestart();
      return;
    }

    this.handleMovement();
    this.updateCarriedItemPosition();
    this.updateHumans();
    this.handleActions();
    this.updatePrompt();
  }

  private createTextures(): void {
    const graphics = this.make.graphics({ x: 0, y: 0 });

    graphics.fillStyle(0x63d053);
    graphics.fillRect(0, 0, 14, 10);
    graphics.fillStyle(0x2f8f2b);
    graphics.fillRect(10, 2, 4, 6);
    graphics.generateTexture('snake-player', 14, 10);
    graphics.clear();

    graphics.fillStyle(0xc9b98f);
    graphics.fillCircle(4, 4, 4);
    graphics.generateTexture('ground-item', 8, 8);
    graphics.clear();

    graphics.fillStyle(0x70e06f);
    graphics.fillCircle(4, 4, 4);
    graphics.fillStyle(0x2f8f2b);
    graphics.fillCircle(3, 3, 1);
    graphics.fillCircle(5, 5, 1);
    graphics.generateTexture('venom-item', 8, 8);
    graphics.clear();

    graphics.fillStyle(0xe6d9bf);
    graphics.fillRect(0, 0, 10, 14);
    graphics.fillStyle(0x8ab7ff);
    graphics.fillRect(2, 3, 6, 5);
    graphics.generateTexture('human', 10, 14);
    graphics.clear();

    graphics.fillStyle(0x7f8a95);
    graphics.fillEllipse(52, 30, 104, 60);
    graphics.fillStyle(0xb4bec8);
    graphics.fillCircle(20, 20, 10);
    graphics.fillCircle(84, 20, 10);
    graphics.generateTexture('mouse-boss', 104, 60);
    graphics.clear();

    graphics.fillStyle(0xc35f4f);
    graphics.fillCircle(8, 8, 8);
    graphics.generateTexture('mouth', 16, 16);
    graphics.destroy();
  }

  private createWorld(): void {
    this.add.rectangle(0, 0, WORLD_WIDTH, WORLD_HEIGHT, 0x243b26).setOrigin(0, 0);

    this.add.rectangle(80, 70, 120, 90, 0x2d4a2f).setStrokeStyle(2, 0x3b623d);
    this.add.rectangle(260, 220, 160, 120, 0x2b462d).setStrokeStyle(2, 0x3d5f3f);
    this.add.rectangle(500, 370, 180, 80, 0x2f4e31).setStrokeStyle(2, 0x3f6941);

    this.bossGate = this.add.rectangle(560, 72, 64, 28, 0x4a3232, 1);
    this.bossGate.setStrokeStyle(2, 0x8e5959);
    this.add.text(530, 54, 'Mouse Lair', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#ffe8b5',
    });
  }

  private createControls(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) {
      throw new Error('Keyboard input is required for Snakearama.');
    }

    this.cursors = keyboard.createCursorKeys();
    this.wasd = keyboard.addKeys('W,S,A,D') as {
      up: Phaser.Input.Keyboard.Key;
      down: Phaser.Input.Keyboard.Key;
      left: Phaser.Input.Keyboard.Key;
      right: Phaser.Input.Keyboard.Key;
    };
    this.interactKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.actionKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.restartKey = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
  }

  private createUi(): void {
    this.hudText = this.add.text(8, 8, '', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#f4f4dc',
      lineSpacing: 3,
    });
    this.hudText.setScrollFactor(0);

    this.promptText = this.add.text(8, 214, '', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#fff1bf',
    });
    this.promptText.setScrollFactor(0);

    this.stateText = this.add.text(160, 120, '', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: '#ffffff',
      align: 'center',
      backgroundColor: '#000000',
      padding: { x: 8, y: 6 },
    });
    this.stateText.setOrigin(0.5);
    this.stateText.setScrollFactor(0);
    this.stateText.setVisible(false);
  }

  private createGroupsAndActors(): void {
    this.items = this.physics.add.group({
      allowGravity: false,
      immovable: false,
      maxSize: 60,
    });

    this.humans = this.physics.add.group({
      allowGravity: false,
      immovable: false,
      maxSize: 10,
    });

    this.player = this.physics.add.sprite(72, 72, 'snake-player');
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(10);

    this.bossSprite = this.physics.add.sprite(530, 250, 'mouse-boss');
    this.bossSprite.setImmovable(true);
    this.setBodyEnabled(this.bossSprite, false);
    this.bossSprite.setVisible(false);

    this.bossMouth = this.physics.add.sprite(500, 262, 'mouth');
    this.bossMouth.setImmovable(true);
    this.setBodyEnabled(this.bossMouth, false);
    this.bossMouth.setVisible(false);

    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
  }

  private spawnInitialItems(): void {
    for (let index = 0; index < 16; index += 1) {
      this.spawnGroundItem();
    }
  }

  private createTimers(): void {
    if (this.e2eMode) {
      return;
    }

    this.humanSpawnTimer = this.time.addEvent({
      delay: 4200,
      loop: true,
      callback: () => {
        if (this.playState !== 'playing' || this.bossFightActive) {
          return;
        }
        if (!this.humansEnabled) {
          return;
        }
        if (this.humans.countActive(true) >= MAX_HUMANS) {
          return;
        }
        if (this.random.frac() < 0.65) {
          this.spawnHuman();
        }
      },
    });

    this.itemSpawnTimer = this.time.addEvent({
      delay: 5000,
      loop: true,
      callback: () => {
        if (this.playState !== 'playing') {
          return;
        }
        if (this.items.countActive(true) < 24) {
          this.spawnGroundItem();
        }
      },
    });
  }

  private createOverlaps(): void {
    this.physics.add.overlap(this.player, this.humans, (_, humanGameObject) => {
      const human = humanGameObject as Phaser.Physics.Arcade.Sprite;
      this.handleHumanCapture(human);
    });

    this.physics.add.overlap(this.items, this.bossMouth, (itemGameObject) => {
      if (!this.bossFightActive || this.playState !== 'playing') {
        return;
      }

      const item = itemGameObject as WorldItem;
      if (!item.active || !item.venomized || item.carried) {
        return;
      }

      item.destroy();
      this.registerBossHit();
    });
  }

  private handleMovement(): void {
    const leftDown = this.cursors.left.isDown || this.wasd.left.isDown;
    const rightDown = this.cursors.right.isDown || this.wasd.right.isDown;
    const upDown = this.cursors.up.isDown || this.wasd.up.isDown;
    const downDown = this.cursors.down.isDown || this.wasd.down.isDown;

    let velocityX = 0;
    let velocityY = 0;

    if (leftDown) {
      velocityX -= 1;
    }
    if (rightDown) {
      velocityX += 1;
    }
    if (upDown) {
      velocityY -= 1;
    }
    if (downDown) {
      velocityY += 1;
    }

    const vector = new Phaser.Math.Vector2(velocityX, velocityY);
    if (vector.lengthSq() > 0) {
      vector.normalize().scale(PLAYER_SPEED);
      this.player.setVelocity(vector.x, vector.y);
    } else {
      this.player.setVelocity(0, 0);
    }
  }

  private updateCarriedItemPosition(): void {
    if (!this.carriedItem || !this.carriedItem.active) {
      return;
    }

    this.carriedItem.setPosition(this.player.x + 10, this.player.y - 6);
    this.carriedItem.setVelocity(0, 0);
  }

  private updateHumans(): void {
    this.humans.getChildren().forEach((humanGameObject) => {
      const human = humanGameObject as Phaser.Physics.Arcade.Sprite;
      if (!human.active) {
        return;
      }

      const direction = new Phaser.Math.Vector2(this.player.x - human.x, this.player.y - human.y);
      if (direction.lengthSq() <= 1) {
        human.setVelocity(0, 0);
        return;
      }

      direction.normalize().scale(HUMAN_SPEED);
      human.setVelocity(direction.x, direction.y);
    });
  }

  private handleActions(): void {
    if (Phaser.Input.Keyboard.JustDown(this.interactKey)) {
      this.handleInteract();
    }

    if (Phaser.Input.Keyboard.JustDown(this.actionKey)) {
      this.handleAction();
    }
  }

  private handleInteract(): void {
    const nearestItem = this.getNearestItem(22);
    if (nearestItem) {
      if (!nearestItem.venomized) {
        if (this.venom < VENOM_COAT_COST) {
          this.flashPrompt('Not enough venom to coat this item.');
          return;
        }

        this.venom -= VENOM_COAT_COST;
        nearestItem.venomized = true;
        nearestItem.setTexture('venom-item');
        this.flashPrompt('Item coated with venom.');
        this.updateHud();
        this.checkForSoftlockLoss();
        return;
      }

      if (!this.carriedItem) {
        this.pickUpItem(nearestItem);
      } else {
        this.flashPrompt('You are already carrying one item.');
      }
      return;
    }

    if (!this.bossFightActive && Phaser.Math.Distance.Between(this.player.x, this.player.y, 560, 72) < 56) {
      this.enterBossFight();
      return;
    }

    this.flashPrompt('Nothing to interact with.');
  }

  private handleAction(): void {
    if (!this.carriedItem) {
      this.flashPrompt('Carry a venomized item first.');
      return;
    }

    if (!this.bossFightActive) {
      this.flashPrompt('Find the Mouse Lair to feed the boss.');
      return;
    }

    const direction = new Phaser.Math.Vector2(this.bossMouth.x - this.player.x, this.bossMouth.y - this.player.y);
    if (direction.lengthSq() < 1) {
      direction.set(1, 0);
    }
    direction.normalize().scale(200);

    this.carriedItem.carried = false;
    this.carriedItem.setDepth(5);
    this.carriedItem.setVelocity(direction.x, direction.y);
    this.carriedItem.setCollideWorldBounds(true);
    this.carriedItem.setBounce(0.4, 0.4);

    const thrownItem = this.carriedItem;
    this.carriedItem = null;

    this.time.delayedCall(3500, () => {
      if (thrownItem.active && !thrownItem.carried) {
        thrownItem.setVelocity(0, 0);
      }
    });
  }

  private pickUpItem(item: WorldItem): void {
    item.carried = true;
    item.setDepth(12);
    item.setVelocity(0, 0);
    item.setCollideWorldBounds(false);
    this.carriedItem = item;
    this.flashPrompt('Carrying venomized item. Press SPACE to shove it.');
  }

  private enterBossFight(): void {
    this.bossFightActive = true;
    this.player.setPosition(440, 260);

    this.bossSprite.setVisible(true);
    this.setBodyEnabled(this.bossSprite, true);

    this.bossMouth.setVisible(true);
    this.setBodyEnabled(this.bossMouth, true);

    this.humans.clear(true, true);
    this.flashPrompt('Boss fight started! Feed venomized items to the mouse.');
    this.updateHud();
  }

  private handleHumanCapture(human: Phaser.Physics.Arcade.Sprite): void {
    if (!human.active || this.playState !== 'playing') {
      return;
    }

    human.destroy();
    this.venom = Math.max(0, this.venom - HUMAN_VENOM_STEAL);
    this.flashPrompt('A human stole venom with a glass cup!');
    this.updateHud();
    this.checkForSoftlockLoss();
  }

  private spawnGroundItem(): void {
    const x = this.random.integerInRange(30, WORLD_WIDTH - 30);
    const y = this.random.integerInRange(30, WORLD_HEIGHT - 30);
    this.createItemAt(x, y, false);
  }

  private createItemAt(x: number, y: number, venomized: boolean): WorldItem | null {
    const item = this.items.create(x, y, venomized ? 'venom-item' : 'ground-item') as WorldItem | null;

    if (!item) {
      return null;
    }

    item.venomized = venomized;
    item.carried = false;
    item.setCollideWorldBounds(true);
    item.setBounce(0.25, 0.25);
    item.setDrag(90, 90);
    return item;
  }

  private spawnHuman(): void {
    if (!this.humansEnabled) {
      return;
    }

    const spawnSide = this.random.integerInRange(0, 3);
    let x = 0;
    let y = 0;

    if (spawnSide === 0) {
      x = 8;
      y = this.random.integerInRange(10, WORLD_HEIGHT - 10);
    } else if (spawnSide === 1) {
      x = WORLD_WIDTH - 8;
      y = this.random.integerInRange(10, WORLD_HEIGHT - 10);
    } else if (spawnSide === 2) {
      x = this.random.integerInRange(10, WORLD_WIDTH - 10);
      y = 8;
    } else {
      x = this.random.integerInRange(10, WORLD_WIDTH - 10);
      y = WORLD_HEIGHT - 8;
    }

    const human = this.humans.create(x, y, 'human') as Phaser.Physics.Arcade.Sprite | null;
    if (!human) {
      return;
    }

    human.setCollideWorldBounds(true);
  }

  private getNearestItem(maxDistance: number): WorldItem | null {
    let nearest: WorldItem | null = null;
    let bestDistance = maxDistance;

    this.items.getChildren().forEach((itemGameObject) => {
      const item = itemGameObject as WorldItem;
      if (!item.active || item.carried) {
        return;
      }

      const distance = Phaser.Math.Distance.Between(this.player.x, this.player.y, item.x, item.y);
      if (distance <= bestDistance) {
        bestDistance = distance;
        nearest = item;
      }
    });

    return nearest;
  }

  private updatePrompt(): void {
    if (this.bossFightActive) {
      if (this.carriedItem) {
        this.promptText.setText('SPACE: shove item at mouse mouth');
      } else {
        this.promptText.setText('E near green item to carry it');
      }
      return;
    }

    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, 560, 72) < 56) {
      this.promptText.setText('E: enter Mouse Lair (boss fight)');
      return;
    }

    this.promptText.setText('E: coat/pick item | SPACE: action | Avoid humans');
  }

  private flashPrompt(message: string): void {
    this.promptText.setText(message);
  }

  private updateHud(): void {
    const venomizedAvailable = this.countVenomizedItems();
    const mode = this.bossFightActive ? 'BOSS' : 'EXPLORE';
    this.hudText.setText([
      'Snakearama',
      `Mode: ${mode}`,
      `Venom: ${this.venom}/${VENOM_START}`,
      `Boss fed: ${this.bossHits}/${BOSS_HITS_TO_WIN}`,
      `Venomized items: ${venomizedAvailable}`,
    ]);
  }

  private countVenomizedItems(): number {
    let count = 0;
    this.items.getChildren().forEach((itemGameObject) => {
      const item = itemGameObject as WorldItem;
      if (item.active && item.venomized) {
        count += 1;
      }
    });
    return count;
  }

  private checkForSoftlockLoss(): void {
    if (this.bossHits >= BOSS_HITS_TO_WIN || this.playState !== 'playing') {
      return;
    }

    const possibleFutureCoats = Math.floor(this.venom / VENOM_COAT_COST);
    const coatedNow = this.countVenomizedItems();
    const remainingRequired = BOSS_HITS_TO_WIN - this.bossHits;

    if (possibleFutureCoats + coatedNow < remainingRequired) {
      this.handleLoss('You ran out of venom options.\nThe mouse wins this round.');
    }
  }

  private handleWin(): void {
    this.playState = 'won';
    this.stopGameplayTimers();
    this.player.setVelocity(0, 0);
    this.humans.clear(true, true);
    this.stateText.setText('YOU WIN!\nThe giant mouse is defeated.\nPress R to restart.');
    this.stateText.setVisible(true);
  }

  private handleLoss(message: string): void {
    this.playState = 'lost';
    this.stopGameplayTimers();
    this.player.setVelocity(0, 0);
    this.humans.clear(true, true);
    this.stateText.setText(`${message}\nPress R to restart.`);
    this.stateText.setVisible(true);
  }

  private stopGameplayTimers(): void {
    this.humanSpawnTimer?.remove(false);
    this.itemSpawnTimer?.remove(false);
  }

  private installDebugApi(): void {
    window.__snakearama = {
      getState: () => this.getDebugState(),
      spawnItemNearPlayer: (venomized = false) => {
        const spawnX = Phaser.Math.Clamp(this.player.x + 14, 20, WORLD_WIDTH - 20);
        const spawnY = Phaser.Math.Clamp(this.player.y, 20, WORLD_HEIGHT - 20);
        this.createItemAt(spawnX, spawnY, venomized);
        this.updateHud();
      },
      setVenom: (value: number) => {
        this.venom = Phaser.Math.Clamp(Math.round(value), 0, VENOM_START);
        this.updateHud();
      },
      setHumansEnabled: (enabled: boolean) => {
        this.humansEnabled = enabled;
        if (!enabled) {
          this.humans.clear(true, true);
        }
      },
      enterBossFight: () => {
        if (!this.bossFightActive && this.playState === 'playing') {
          this.enterBossFight();
        }
      },
      teleportPlayer: (x: number, y: number) => {
        this.player.setPosition(Phaser.Math.Clamp(x, 12, WORLD_WIDTH - 12), Phaser.Math.Clamp(y, 12, WORLD_HEIGHT - 12));
      },
      interact: () => {
        if (this.playState === 'playing') {
          this.handleInteract();
        }
      },
      action: () => {
        if (this.playState === 'playing') {
          this.handleAction();
        }
      },
      feedBossWithCarriedItem: () => {
        if (this.playState !== 'playing' || !this.bossFightActive || !this.carriedItem) {
          return;
        }

        this.carriedItem.destroy();
        this.carriedItem = null;
        this.registerBossHit();
      },
      restart: () => {
        this.scene.restart();
      },
    };
  }

  private uninstallDebugApi(): void {
    delete window.__snakearama;
  }

  private getDebugState(): SnakearamaDebugState {
    return {
      venom: this.venom,
      bossHits: this.bossHits,
      bossFightActive: this.bossFightActive,
      playState: this.playState,
      carryingItem: this.carriedItem !== null,
      venomizedItems: this.countVenomizedItems(),
      activeHumans: this.humans.countActive(true),
      playerX: this.player.x,
      playerY: this.player.y,
    };
  }

  private setBodyEnabled(sprite: Phaser.Physics.Arcade.Sprite, enabled: boolean): void {
    const body = sprite.body as Phaser.Physics.Arcade.Body | null;
    if (!body) {
      return;
    }
    body.enable = enabled;
  }

  private handleRestart(): void {
    if (Phaser.Input.Keyboard.JustDown(this.restartKey)) {
      this.scene.restart();
    }
  }

  private registerBossHit(): void {
    this.bossHits += 1;
    this.flashPrompt('The mouse swallowed poison!');
    this.updateHud();

    if (this.bossHits >= BOSS_HITS_TO_WIN) {
      this.handleWin();
    } else {
      this.checkForSoftlockLoss();
    }
  }
}
