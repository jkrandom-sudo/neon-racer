import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __neon: any; // set by ?debug=1: { game, scene?, race? }
  }
}

const activeScenes = (page: Page): Promise<string[]> =>
  page.evaluate(() => window.__neon.game.scene.getScenes(true).map((s: { scene: { key: string } }) => s.scene.key));

async function waitForScene(page: Page, key: string): Promise<void> {
  await expect.poll(() => activeScenes(page), { timeout: 60_000 }).toContain(key);
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

test('boots to the title menu without errors', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug=1');
  await waitForScene(page, 'MenuScene');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test('walks from the menu into a race and the car accelerates', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug=1&mute=1');
  await waitForScene(page, 'MenuScene');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'GarageScene');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'TrackSelectScene');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'RaceScene');
  await expect.poll(() => page.evaluate(() => window.__neon.race.state.phase), { timeout: 10_000 }).toBe('racing');
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => page.evaluate(() => window.__neon.race.state.cars[0].speed), { timeout: 10_000 }).toBeGreaterThan(10);
  await page.keyboard.up('ArrowUp');
  expect(errors).toEqual([]);
});

test('an autopilot race reaches the results and the record is saved', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug=1&mute=1&track=0&autopilot=1&timescale=8&laps=1');
  await waitForScene(page, 'ResultScene');
  const board = await page.evaluate(() => JSON.parse(localStorage.getItem('neon-racer.records.v1') ?? '{}'));
  expect(board.sunset.board).toHaveLength(1);
  expect(board.sunset.bestLap).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await waitForScene(page, 'RaceScene');
  expect(errors).toEqual([]);
});

test('records and settings survive a reload', async ({ page }) => {
  await page.goto('/?debug=1&mute=1&track=1&autopilot=1&timescale=8&laps=1');
  await waitForScene(page, 'ResultScene');
  await page.goto('/?debug=1&mute=1');
  await waitForScene(page, 'MenuScene');
  const board = await page.evaluate(() => JSON.parse(localStorage.getItem('neon-racer.records.v1') ?? '{}'));
  expect(board.city.board).toHaveLength(1);
});

test('switching language in the settings is stored', async ({ page }) => {
  await page.goto('/?debug=1&mute=1&lang=zh');
  await waitForScene(page, 'MenuScene');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('neon-racer.settings.v1') ?? '{}').lang)).toBe('en');
  await waitForScene(page, 'MenuScene');
});

test('boots when local storage is blocked', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    });
  });
  await page.goto('/?debug=1&mute=1');
  await waitForScene(page, 'MenuScene');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'GarageScene');
  expect(errors).toEqual([]);
});
