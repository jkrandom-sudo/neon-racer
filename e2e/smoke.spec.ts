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

test('rear lights move continuously during real acceleration and steering', async ({ page }) => {
  await page.goto('/?debug=1&mute=1&track=0&car=0&bloom=0');
  await waitForScene(page, 'RaceScene');
  await expect.poll(() => page.evaluate(() => window.__neon.race.state.phase)).toBe('racing');
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => page.evaluate(() => window.__neon.race.state.cars[0].speed)).toBeGreaterThan(35);
  await page.evaluate(() => {
    const scene = window.__neon.scene;
    const assets = scene.worldRenderer.assets;
    const samples: { yaw: number; count: number; cx: number; cy: number }[] = [];
    const sample = (): void => {
      const car = window.__neon.race.state.cars[0];
      const yaw = car.drift.angle + Math.max(-0.2, Math.min(0.2, Math.atan2(car.vx, Math.max(car.speed, 10)) * 1.2));
      // The fallback lets this regression run against the pre-fix implementation.
      const canvas = assets.carFrame
        ? assets.carFrame(car.model, car.color, yaw)
        : assets.carFrames(car.model, car.color, Math.round(Math.max(-1, Math.min(1, yaw / (28 * Math.PI / 180))) * 4) + 4);
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === 255 && data[i + 1] >= 75 && data[i + 1] <= 110 && data[i + 2] >= 145 && data[i + 2] <= 190) {
          count++;
          sx += (i / 4) % canvas.width;
          sy += Math.floor(i / 4 / canvas.width);
        }
      }
      samples.push({ yaw, count, cx: count ? sx / count : 0, cy: count ? sy / count : 0 });
    };
    window.__neon.game.events.on('postrender', sample);
    window.__neon.tailDynamicSamples = samples;
    window.__neon.stopTailDynamicSamples = () => window.__neon.game.events.off('postrender', sample);
  });
  for (const [key, ms] of [['ArrowLeft', 900], [null, 250], ['ArrowRight', 1300], [null, 250], ['ArrowLeft', 700]] as const) {
    if (key) await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    if (key) await page.keyboard.up(key);
  }
  await page.keyboard.up('ArrowUp');
  const samples = await page.evaluate(() => {
    window.__neon.stopTailDynamicSamples();
    return window.__neon.tailDynamicSamples;
  });
  expect(samples.length).toBeGreaterThan(60);
  expect(Math.min(...samples.map((s: { yaw: number }) => s.yaw))).toBeLessThan(-0.06);
  expect(Math.max(...samples.map((s: { yaw: number }) => s.yaw))).toBeGreaterThan(0.06);
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    expect(a.count, `frame ${i - 1} has both light cores`).toBeGreaterThan(100);
    expect(b.count, `frame ${i} has both light cores`).toBeGreaterThan(100);
    const jump = Math.hypot(b.cx - a.cx, b.cy - a.cy);
    // At 69 px/m the rear moves by at most about 145 px/rad. Allow 3 px for
    // rasterised light edges, but not a 7-degree sprite swap at a boundary.
    expect(jump, `light centroid jump at frame ${i}, yaw ${a.yaw} -> ${b.yaw}`).toBeLessThan(3 + Math.abs(b.yaw - a.yaw) * 220);
    const areaRatio = b.count / a.count;
    expect(areaRatio, `light core area ratio at frame ${i}`).toBeGreaterThan(0.65);
    expect(areaRatio, `light core area ratio at frame ${i}`).toBeLessThan(1.55);
  }
});

test('rear lights do not pop at yaw frame boundaries in the RaceScene render path', async ({ page }) => {
  await page.goto('/?debug=1&mute=1&track=0&car=0&bloom=0');
  await waitForScene(page, 'RaceScene');
  const result = await page.evaluate(() => {
    const scene = window.__neon.scene;
    scene.paused = true;
    const car = window.__neon.race.state.cars[0];
    car.vx = 0;
    car.speed = 0;
    scene.fx.speed = 0;
    scene.fx.nitro = false;
    scene.fx.drifting = false;
    scene.fx.flash = 0;
    const samples: { yaw: number; count: number; cx: number; cy: number }[] = [];
    const maxYaw = 28 * Math.PI / 180;
    // Reverse the sweep too: hysteresis or one-way state bugs must not pass.
    const yaws = Array.from({ length: 489 }, (_, i) => -maxYaw + i * (2 * maxYaw / 488));
    yaws.push(...yaws.slice(0, -1).reverse());
    for (const yaw of yaws) {
      car.drift.angle = yaw;
      scene.draw();
      const source = scene.texture.getSourceImage();
      const { data } = source.getContext('2d').getImageData(500, 500, 340, 120);
      let count = 0;
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === 255 && data[i + 1] >= 75 && data[i + 1] <= 110 && data[i + 2] >= 145 && data[i + 2] <= 190) {
          count++;
          sx += 500 + (i / 4) % 340;
          sy += 500 + Math.floor(i / 4 / 340);
        }
      }
      samples.push({ yaw, count, cx: count ? sx / count : 0, cy: count ? sy / count : 0 });
    }
    let maxJump = 0;
    let maxJumpYaw = 0;
    let minAreaRatio = Infinity;
    let maxAreaRatio = 0;
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      const jump = Math.hypot(b.cx - a.cx, b.cy - a.cy);
      if (jump > maxJump) {
        maxJump = jump;
        maxJumpYaw = b.yaw;
      }
      minAreaRatio = Math.min(minAreaRatio, b.count / a.count);
      maxAreaRatio = Math.max(maxAreaRatio, b.count / a.count);
    }
    return { frames: samples.length, minCount: Math.min(...samples.map((s) => s.count)), maxJump, maxJumpYaw, minAreaRatio, maxAreaRatio };
  });
  expect(result.frames).toBe(977);
  expect(result.minCount).toBeGreaterThan(100);
  // A 0.002-rad step moves the rear by about 0.3 px. Canvas antialiasing can
  // redistribute thresholded edge pixels; a multi-pixel pose swap cannot pass.
  expect(result.maxJump, `maximum centroid jump near yaw ${result.maxJumpYaw}`).toBeLessThan(3);
  expect(result.minAreaRatio).toBeGreaterThan(0.85);
  expect(result.maxAreaRatio).toBeLessThan(1.18);
});

test('player rear lights stay visible in the world canvas while driving and steering', async ({ page }) => {
  await page.goto('/?debug=1&mute=1&track=0&bloom=0');
  await waitForScene(page, 'RaceScene');
  await expect.poll(() => page.evaluate(() => window.__neon.race.state.phase), { timeout: 10_000 }).toBe('racing');
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => page.evaluate(() => window.__neon.race.state.cars[0].speed), { timeout: 10_000 }).toBeGreaterThan(35);
  await page.evaluate(() => {
    const samples: { count: number; yaw: number; steer: number }[] = [];
    const capture = { samples, stop: false };
    window.__neon.tailCapture = capture;
    const clamp = (value: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, value));
    const tick = (): void => {
      const scene = window.__neon.scene;
      const car = window.__neon.race.state.cars[0];
      // Follow the player's projected ground point. A fixed crop would confuse
      // ordinary lateral motion with a light disappearing from the world canvas.
      const track = scene.track;
      const n = track.segments.length;
      const carSegment = ((Math.floor(car.z / 5) % n) + n) % n;
      const renderer = scene.worldRenderer;
      const segment = renderer.segs[(carSegment - renderer.segs[0].index + n) % n];
      const segmentT = car.z / 5 - Math.floor(car.z / 5);
      const scale = (scene.cam.depth * 360) / (car.z - scene.cam.z);
      const road = track.segments[carSegment];
      const px = 640 + scale * (segment.o1 + (segment.o2 - segment.o1) * segmentT + car.x);
      const py = 324 - scale * (road.y1 + (road.y2 - road.y1) * segmentT - scene.cam.y);
      const world = scene.texture.getSourceImage() as HTMLCanvasElement;
      const x = clamp(Math.round(px - 160), 0, world.width - 1);
      const y = clamp(Math.round(py - 20), 0, world.height - 1);
      const right = clamp(Math.round(px + 160), x + 1, world.width);
      const bottom = clamp(Math.round(py + 100), y + 1, world.height);
      const { data } = world.getContext('2d')!.getImageData(x, y, right - x, bottom - y);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        // Red tail-light cores after world-canvas resampling. This excludes the
        // cyan player paint and the dark road beneath the car.
        if (data[i] >= 180 && data[i + 1] >= 40 && data[i + 1] <= 140 && data[i + 2] >= 100 && data[i + 2] <= 210 && data[i] > data[i + 1] + 100) count++;
      }
      const yaw = car.drift.angle + clamp(Math.atan2(car.vx, Math.max(car.speed, 10)) * 1.2, -0.2, 0.2);
      samples.push({ count, yaw, steer: car.steer });
      if (!capture.stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const drive = async (key: 'ArrowLeft' | 'ArrowRight' | null, ms: number): Promise<void> => {
    if (key) await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    if (key) await page.keyboard.up(key);
  };
  await drive('ArrowRight', 650);
  await drive(null, 220);
  await drive('ArrowLeft', 1050);
  await drive(null, 220);
  await drive('ArrowRight', 1050);
  await drive(null, 220);
  await drive('ArrowLeft', 650);
  await drive(null, 400);
  await page.keyboard.up('ArrowUp');
  const samples: { count: number; yaw: number; steer: number }[] = await page.evaluate(() => {
    window.__neon.tailCapture.stop = true;
    return window.__neon.tailCapture.samples;
  });
  expect(samples.length).toBeGreaterThan(60);
  expect(samples.some((s) => s.yaw > 0.15)).toBe(true);
  expect(samples.some((s) => s.yaw < -0.15)).toBe(true);
  const minCount = Math.min(...samples.map((s) => s.count));
  const maxDrop = Math.max(0, ...samples.slice(1).map((s, i) => samples[i].count - s.count));
  // Every cached yaw sprite contains both lights, so a zero/near-zero world
  // count isolates dynamic world clipping rather than sprite painter ordering.
  // Bloom is disabled because Phaser applies it after this Canvas2D world pass.
  expect(minCount, `minimum tail-light pixels over ${samples.length} driven frames`).toBeGreaterThan(300);
  expect(maxDrop, 'largest single-frame tail-light pixel drop').toBeLessThan(500);
});
