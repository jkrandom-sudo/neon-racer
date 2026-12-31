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

test('rear lights stay visible in every steering frame for every car', async ({ page }) => {
  await page.goto('/?debug=1&mute=1&track=0');
  await waitForScene(page, 'RaceScene');
  const rows = await page.evaluate(() => {
    const assets = window.__neon.scene.worldRenderer.assets;
    return [0, 1, 2].map((model) => {
      const counts = Array.from({ length: 9 }, (_, yaw) => {
        const canvas = assets.carFrames(model, model, yaw) as HTMLCanvasElement;
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          // The solid red light core after its additive glow pass. This excludes
          // all three player paint colours and their pale neon outlines.
          if (data[i] === 255 && data[i + 1] >= 75 && data[i + 1] <= 110 && data[i + 2] >= 145 && data[i + 2] <= 190) count++;
        }
        return count;
      });
      return { model, counts };
    });
  });
  for (const { model, counts } of rows) {
    const straight = counts[4];
    for (let yaw = 0; yaw < counts.length; yaw++) {
      // Perspective may shrink the lights while steering, but must not hide one
      // of the pair (which roughly halves the lit area in the broken frames).
      expect(counts[yaw], `model ${model}, steering frame ${yaw}`).toBeGreaterThan(straight * 0.7);
    }
  }
});
