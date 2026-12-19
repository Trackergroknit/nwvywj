// 터치할 때 십자선을 종가에 붙이기 (settings.touchCrosshairSnap, off by default): off, a long press on
// a phone leaves the price line at the finger's height; turned on, it sits on the bar's close (with
// the dot).
//   pnpm dev, then: node scripts/check-touch-crosshair-snap.mjs [baseUrl]
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/touch-crosshair-snap';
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

/** Long-press at (x, y) in the chart canvas, then report the crosshair and lift the finger. */
async function press(label) {
  const box = await page.locator('canvas').first().boundingBox();
  const x = Math.round(box.x + box.width * 0.6);
  const y = Math.round(box.y + box.height * 0.25);
  await page.evaluate(() => {
    window.__ch = null;
    window.__off?.();
    window.__off = window.chart.on('crosshairMove', (c) => (window.__ch = c));
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(650);
  const ch = await page.evaluate(() => {
    const c = window.__ch;
    return c && { source: c.source, snapped: c.snapped, y: Math.round(c.y), value: c.value, close: c.bar.close };
  });
  await page.screenshot({ path: `${out}/${label}.png` });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  const fingerY = Math.round(y - box.y);
  console.log(`${label}: finger y ${fingerY} →`, JSON.stringify(ch), ch ? (ch.value === ch.close ? '(on the close)' : '(not the close)') : '');
  return { ch, fingerY };
}

console.log('default:', await page.evaluate(() => window.chart.settings.touchCrosshairSnap));
const off = await press('snap-off');
await page.evaluate(() => window.chart.setSettings({ touchCrosshairSnap: true }));
const on = await press('snap-on');
await page.evaluate(() => window.chart.setSettings({ touchCrosshairSnap: false }));

const ok = on.ch?.snapped === true && on.ch.value === on.ch.close && off.ch?.snapped === false && Math.abs(off.ch.y - off.fingerY) <= 2;
console.log(ok ? 'snap on/off: ok' : 'snap on/off: FAILED');
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
if (!ok) process.exit(1);
