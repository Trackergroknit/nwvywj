// 볼륨 풋프린트 (chart type 'footprint') on the playground's made-up footprints: zoomed in (판 × 산
// numbers, POC, imbalances, delta under each bar), mid zoom (cells), zoomed out (candles), at DPR
// 1 and 2; and the picker lists it. Screenshots in screenshots/footprint/.
//   pnpm dev (playground on :5173), then: node scripts/screenshots-footprint.mjs [base]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'screenshots/footprint';
mkdirSync(out, { recursive: true });
const errors = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
};
const browser = await chromium.launch();
for (const dpr of [1, 2]) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: dpr })).newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  await page.addInitScript(() => localStorage.clear());
  await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
  await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 20_000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.chart.setChartType('footprint'));
  for (const [name, spacing] of [
    ['numbers', 110],
    ['cells', 14],
    ['candles', 3],
  ]) {
    await page.evaluate((s) => {
      const c = window.chart;
      c.timeScale.barSpacing = s;
      c.zoom(1);
    }, spacing);
    await page.waitForTimeout(500);
    await page.locator('.fnc-stage').first().screenshot({ path: `${out}/${name}-dpr${dpr}.png` });
  }
  if (dpr === 2) {
    check((await page.evaluate(() => window.chart.type)) === 'footprint', 'setChartType(footprint)');
    await page.click('.fnc-btn-tools');
    await page.waitForTimeout(200);
    // 차트 종류 is folded: open it.
    if (!(await page.locator('.fnc-tools-seg[role="radiogroup"]').count())) await page.locator('.fnc-tools-menu button[aria-expanded]').first().click();
    await page.waitForTimeout(200);
    const types = await page.locator('.fnc-tools-seg [data-type]').evaluateAll((els) => els.map((e) => e.dataset.type));
    check(types.includes('footprint'), `the picker lists it (${types.join(' ')})`);
    await page.locator('.fnc-tools-menu').screenshot({ path: `${out}/picker.png` });
  }
}
check(errors.length === 0, errors.length ? `no errors: ${errors.join(' | ')}` : 'no errors');
await browser.close();
