// Usage: node scripts/shot.mjs <url> <out.png> [waitMs] [key:ms,...]
// Opens the page in headless Chrome, optionally holds keys, saves a screenshot and prints console errors.
import { chromium } from '@playwright/test';

const [url, out, waitMs = '3000', keys = ''] = process.argv.slice(2);
if (!url || !out) {
  console.error('usage: node scripts/shot.mjs <url> <out.png> [waitMs] [key:ms,...]');
  process.exit(1);
}
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  // The browser's automatic /favicon.ico request 404s; it is not an app error.
  if ((m.location()?.url ?? '').endsWith('/favicon.ico')) return;
  errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForTimeout(Number(waitMs));
for (const step of keys.split(',').filter(Boolean)) {
  const [key, ms] = step.split(':');
  await page.keyboard.down(key);
  await page.waitForTimeout(Number(ms));
  await page.keyboard.up(key);
}
const fps = await page.evaluate(() => window.__neon?.scene?.game?.loop?.actualFps ?? null);
await page.screenshot({ path: out });
console.log(JSON.stringify({ out, fps, errors }));
await browser.close();
