// 확대·이동 버튼 (− + ‹ › ↻ 🔒 ✕): with the mouse over the middle of the chart they stay hidden (and
// take no clicks) so they don't sit over the lowest pane (an indicator); near the chart's bottom they
// show, as on TradingView. ✕ hides them (chart settings → navigationButtons off).
//   pnpm dev, then: node scripts/check-nav-near-bottom.mjs [baseUrl]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/nav-near-bottom';
mkdirSync(out, { recursive: true });
const errors = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
  console.log(ok ? '  ok  ' : '  FAIL', message);
};
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2, locale: 'ko-KR' })).newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.addInitScript(() => localStorage.clear());
await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 20_000 });
await page.evaluate(() => window.chart.addIndicator('rsi'));
await page.waitForTimeout(400);

const nav = page.locator('.fnc-nav').first();
const shown = () => nav.evaluate((el) => getComputedStyle(el).opacity === '1');
const canvas = await page.locator('.fnc-overlay').first().boundingBox();
const navBox = await nav.boundingBox();

await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height * 0.3);
await page.waitForTimeout(300);
check(!(await shown()), 'mouse over the middle of the chart: buttons hidden');
// Where the hidden buttons are, the chart under them takes the mouse (the crosshair follows).
const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, { x: navBox.x + navBox.width / 2, y: navBox.y + navBox.height / 2 });
check(hit === 'CANVAS', `hidden buttons take no clicks (under the mouse: ${hit})`);
await page.screenshot({ path: `${out}/0-middle.png` });

await page.mouse.move(canvas.x + canvas.width * 0.3, navBox.y + navBox.height / 2);
await page.waitForTimeout(300);
check(await shown(), 'mouse near the bottom: buttons shown');
await page.screenshot({ path: `${out}/1-near-bottom.png` });

await page.mouse.move(navBox.x + navBox.width / 2, navBox.y + navBox.height / 2);
await page.waitForTimeout(200);
check(await shown(), 'mouse on the buttons: still shown');

await page.click('.fnc-nav [aria-label^="확대·이동 버튼 숨기기"]');
await page.waitForTimeout(300);
check((await page.evaluate(() => window.chart.settings.navigationButtons)) === false, '✕ turns the setting off');
check((await page.locator('.fnc-nav').count()) === 0, '✕ hides the buttons');
await page.screenshot({ path: `${out}/2-hidden.png` });

console.log(errors.length ? `FAILED:\n${errors.join('\n')}` : 'all ok');
await browser.close();
if (errors.length) process.exit(1);
