// 폰에서 길게 누른 십자선을 오른쪽 끝(마지막 봉 너머 빈 공간)까지 끌 수 있는지. Off the snap (the
// default) the line follows the finger past the last bar and the time axis shows that empty slot's
// time; a finger over the price axis keeps it at the plot's edge. Snapped to the close it stays on
// the last bar.
//   pnpm dev, then: node scripts/check-touch-crosshair-beyond.mjs [baseUrl]
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/touch-crosshair-beyond';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.goto(base);
await page.waitForFunction(() => window.chart && document.querySelector('canvas'), null, { timeout: 60000 });
await page.waitForTimeout(2500);
const cdp = await context.newCDPSession(page);
await page.evaluate(() => {
  window.__ch = null;
  window.chart.on('crosshairMove', (c) => (window.__ch = c));
});
const box = await page.locator('canvas').first().boundingBox();
const y = Math.round(box.y + box.height * 0.35);

/** Long-press in the middle, slide the finger to `toX` (page px), report the crosshair. */
async function drag(label, toX) {
  const x0 = Math.round(box.x + box.width * 0.4);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  await page.waitForTimeout(650);
  for (let k = 1; k <= 12; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((toX - x0) * k) / 12, y }] });
  await page.waitForTimeout(250);
  const r = await page.evaluate(() => {
    const c = window.__ch;
    const bars = window.chart.getBars?.() ?? [];
    const last = bars[bars.length - 1];
    return c && { x: Math.round(c.x), time: c.time, barTime: c.bar.time, lastTime: last?.time ?? null, snapped: c.snapped };
  });
  await page.screenshot({ path: `${out}/${label}.png` });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  console.log(`${label}:`, JSON.stringify(r), r && r.time > r.barTime ? '(past the last bar)' : '(on a bar)');
  return r;
}

const plotRight = await page.evaluate(() => {
  const c = document.querySelector('canvas').getBoundingClientRect();
  return c.right;
});
// Just left of the price axis (the empty space right of the last bar), then over the price axis.
const axisW = 70;
const empty = await drag('off-empty-space', plotRight - axisW - 12);
const overAxis = await drag('off-over-axis', plotRight - 10);
await page.evaluate(() => window.chart.setSettings({ touchCrosshairSnap: true }));
const snapped = await drag('on-empty-space', plotRight - axisW - 12);
await page.evaluate(() => window.chart.setSettings({ touchCrosshairSnap: false }));

const ok = empty && empty.time > empty.barTime && overAxis && overAxis.time >= empty.time && snapped && snapped.time === snapped.barTime;
console.log(ok ? 'beyond: ok' : 'beyond: FAILED');
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
if (!ok) process.exit(1);
