// 폰에서 가격 알림 (as on TradingView's app): a long-press crosshair stays when the finger lifts, with
// the + at the price axis on its price; tapping the + opens its menu (the app's 이 가격에 알림, a
// horizontal line); the next tap on the chart takes the crosshair away and does nothing else.
// And 자석 with a drawing tool armed: the mouse's crosshair sits where the point will land (a bar's
// high within the weak magnet's reach) — it followed the raw pointer, so near a high the magnet looked
// off until the drawing was placed (user report, 2026-12-15).
//   pnpm dev, then: node scripts/check-touch-axis-plus.mjs [baseUrl]
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = (process.argv[2] ?? 'http://localhost:5173').replace(/\/$/, '');
const out = 'test-results/touch-axis-plus';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
let ok = true;
const check = (name, pass, detail = '') => {
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!pass) ok = false;
};

// ── 1. A phone ──────────────────────────────────────────────────────────
{
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${base}/?plus=1`);
  await page.waitForFunction(() => window.chart && document.querySelector('canvas'), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  const cdp = await context.newCDPSession(page);
  await page.evaluate(() => {
    window.__ch = null;
    window.chart.on('crosshairMove', (c) => (window.__ch = c));
  });
  const box = await page.locator('canvas').first().boundingBox();
  const x = Math.round(box.x + box.width * 0.5);
  const y = Math.round(box.y + box.height * 0.3);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(650);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ ch: !!window.__ch, plus: !!document.querySelector('.fnc-axis-plus.is-touch .fnc-axis-plus-btn') }));
  check('long-press, finger lifted: the crosshair stays', after.ch);
  check('… and the + shows on its price', after.plus);
  await page.screenshot({ path: `${out}/1-stuck.png` });

  // Tap the +: its menu.
  const btn = await page.locator('.fnc-axis-plus.is-touch .fnc-axis-plus-btn').boundingBox();
  if (btn) {
    await page.touchscreen.tap(btn.x + btn.width / 2, btn.y + btn.height / 2);
    await page.waitForTimeout(400);
    const items = await page.locator('.fnc-axis-plus-menu .fnc-menu-item').allInnerTexts();
    check('tapping the + opens its menu', items.some((t) => t.includes('알림')), JSON.stringify(items));
    await page.screenshot({ path: `${out}/2-menu.png` });
    // Close the menu (tap outside it, on the chart's left side): then a tap takes the crosshair away.
    await page.touchscreen.tap(box.x + 40, box.y + box.height * 0.6);
    await page.waitForTimeout(400);
  }
  await page.touchscreen.tap(box.x + 60, box.y + box.height * 0.5);
  await page.waitForTimeout(400);
  const gone = await page.evaluate(() => ({ ch: !!window.__ch, plus: !!document.querySelector('.fnc-axis-plus') }));
  check('the next tap takes the crosshair and the + away', !gone.ch && !gone.plus, JSON.stringify(gone));
  await page.screenshot({ path: `${out}/3-gone.png` });
  await context.close();
}

// ── 2. A mouse, a drawing tool armed, the weak magnet ───────────────────
{
  const context = await browser.newContext({ viewport: { width: 1200, height: 700 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(base);
  await page.waitForFunction(() => window.chart && document.querySelector('canvas'), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  // A bar in view and the pixel of its high (from the chart's own coordinate functions).
  const target = await page.evaluate(() => {
    const c = window.chart;
    window.__ch = null;
    c.on('crosshairMove', (info) => (window.__ch = info));
    c.setMagnetMode('weak');
    c.setDrawingTool('horizontal');
    const bars = c.bars;
    const bar = bars[bars.length - 20];
    return { time: bar.time, high: bar.high, x: c.timeScale.indexToX(c.store.indexOfTime(bar.time)), y: c.mainScale.priceToY(bar.high) };
  });
  const box = await page.locator('canvas').first().boundingBox();
  // 6 px above the high: inside the weak magnet's 14 px.
  await page.mouse.move(box.x + target.x, box.y + target.y - 6);
  await page.waitForTimeout(300);
  const ch = await page.evaluate(() => window.__ch && { y: window.__ch.y, value: window.__ch.value, snapped: window.__ch.snapped });
  check('weak magnet, tool armed: the crosshair sits on the high before any click', !!ch && ch.value === target.high && Math.abs(ch.y - target.y) < 1, JSON.stringify({ ch, high: target.high, highY: target.y }));
  await page.screenshot({ path: `${out}/4-magnet-hover.png` });
  // The click lands on the same price.
  await page.mouse.click(box.x + target.x, box.y + target.y - 6);
  await page.waitForTimeout(300);
  const placed = await page.evaluate(() => {
    const d = window.chart.getDrawings().at(-1);
    return d && d.points[0].price;
  });
  check('… and the click places the line on it', placed === target.high, `${placed} vs ${target.high}`);
  // Off (no tool): the crosshair follows the pointer.
  await page.evaluate(() => window.chart.setDrawingTool(null));
  await page.mouse.move(box.x + target.x + 1, box.y + target.y - 6);
  await page.waitForTimeout(300);
  const free = await page.evaluate(() => window.__ch && window.__ch.y);
  check('no tool armed: the crosshair follows the pointer', free !== null && Math.abs(free - (target.y - 6)) < 1, `${free} vs ${target.y - 6}`);
  await context.close();
}

console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
if (!ok) process.exit(1);
