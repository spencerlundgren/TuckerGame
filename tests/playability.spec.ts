import { expect, test, type Page } from '@playwright/test';

const GAME_URL = '/?e2e=1&seed=snakearama';

interface DebugState {
  venom: number;
  bossHits: number;
  bossFightActive: boolean;
  playState: 'playing' | 'won' | 'lost';
  carryingItem: boolean;
  venomizedItems: number;
  activeHumans: number;
  playerX: number;
  playerY: number;
}

const gotoGame = async (page: Page): Promise<void> => {
  await page.goto(GAME_URL);
  await page.waitForFunction(() => Boolean(window.__snakearama));
  await page.click('canvas');
};

const getState = async (page: Page): Promise<DebugState> => {
  return page.evaluate(() => {
    if (!window.__snakearama) {
      throw new Error('Debug API unavailable.');
    }
    return window.__snakearama.getState();
  });
};

test('boots with deterministic debug state', async ({ page }) => {
  await gotoGame(page);

  const state = await getState(page);
  expect(state.playState).toBe('playing');
  expect(state.venom).toBe(100);
  expect(state.bossHits).toBe(0);
  expect(state.activeHumans).toBe(0);
});

test('player can coat and pick up an item', async ({ page }) => {
  await gotoGame(page);

  await page.evaluate(() => {
    window.__snakearama?.spawnItemNearPlayer(false);
  });

  await page.evaluate(() => {
    window.__snakearama?.interact();
  });

  await expect.poll(async () => (await getState(page)).venom).toBe(90);
  await expect.poll(async () => (await getState(page)).venomizedItems).toBeGreaterThan(0);

  await page.evaluate(() => {
    window.__snakearama?.interact();
  });
  await expect.poll(async () => (await getState(page)).carryingItem).toBe(true);
});

test('player can defeat boss by feeding venomized items', async ({ page }) => {
  await gotoGame(page);

  await page.evaluate(() => {
    window.__snakearama?.setHumansEnabled(false);
    window.__snakearama?.enterBossFight();
  });

  await expect.poll(async () => (await getState(page)).bossFightActive).toBe(true);

  for (let expectedHits = 1; expectedHits <= 8; expectedHits += 1) {
    await page.evaluate(() => {
      window.__snakearama?.spawnItemNearPlayer(true);
      window.__snakearama?.teleportPlayer(470, 262);
    });

    await page.evaluate(() => {
      window.__snakearama?.interact();
    });
    await expect.poll(async () => (await getState(page)).carryingItem).toBe(true);

    await page.evaluate(() => {
      window.__snakearama?.feedBossWithCarriedItem();
    });
    await expect.poll(async () => (await getState(page)).bossHits).toBe(expectedHits);
  }

  await expect.poll(async () => (await getState(page)).playState).toBe('won');
});
