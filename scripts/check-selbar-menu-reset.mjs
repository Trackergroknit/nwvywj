// The selected drawing's bar opens nothing by itself: ⚙ 도구 설정 opened on one drawing stays shut
// when another is picked (the bar stays mounted between selections and kept the last menu open).
// Also 수평 맞추기 (Chart.levelDrawing) on a selected trend line.
//   pnpm dev, then: node scripts/check-selbar-menu-reset.mjs [baseUrl]
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const errors = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
  console.log(ok ? '  ok  ' : '  FAIL', message);
};
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 }, locale: 'ko-KR' })).newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.addInitScript(() => localStorage.clear());
await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 20_000 });
const ids = await page.evaluate(() => {
  const b = window.chart.bars;
  const add = (i, j) => window.chart.addDrawing({ type: 'trendline', points: [{ time: b[b.length - i].time, price: b[b.length - i].low }, { time: b[b.length - j].time, price: b[b.length - j].high }] });
  return [add(60, 40), add(30, 10)];
});
await page.evaluate((id) => window.chart.selectDrawing(id), ids[0]);
await page.waitForTimeout(200);
await page.click('.fnc-selbar [aria-label="도구 설정"]');
await page.waitForTimeout(150);
check((await page.locator('.fnc-settings-pop').count()) === 1, '⚙ opens 도구 설정');
await page.evaluate(() => window.chart.selectDrawing(null));
await page.waitForTimeout(150);
await page.evaluate((id) => window.chart.selectDrawing(id), ids[1]);
await page.waitForTimeout(200);
check((await page.locator('.fnc-settings-pop').count()) === 0, 'another drawing picked: 도구 설정 stays shut');
await page.evaluate((id) => window.chart.selectDrawing(id), ids[0]);
await page.waitForTimeout(200);
check((await page.locator('.fnc-selbar-pop').count()) === 0, 'back to the first: nothing open either');
const leveled = await page.evaluate((id) => {
  window.chart.selectDrawing(id);
  const ok = window.chart.levelDrawing();
  const d = window.chart.getDrawings().find((x) => x.id === id);
  return { ok, same: d.points[0].price === d.points[1].price };
}, ids[1]);
check(leveled.ok && leveled.same, '수평 맞추기 levels the selected trend line');
console.log(errors.length ? `FAILED:\n${errors.join('\n')}` : 'all ok');
await browser.close();
if (errors.length) process.exit(1);
