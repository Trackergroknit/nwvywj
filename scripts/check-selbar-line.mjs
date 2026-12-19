// 선 모양 and 선 굵기 are one button on the selected drawing's bar (computers and phones): it opens
// both rows; picking in them restyles the drawing and the button shows the line as it is.
//   pnpm dev, then: node scripts/check-selbar-line.mjs [baseUrl]
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const errors = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
  console.log(ok ? '  ok  ' : '  FAIL', message);
};
const browser = await chromium.launch();
for (const [name, viewport, mobile] of [['desktop', { width: 1280, height: 760 }, false], ['phone', { width: 390, height: 844 }, true]]) {
  const page = await (await browser.newContext({ viewport, locale: 'ko-KR', isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 2 })).newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.addInitScript(() => localStorage.clear());
  await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
  await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 20_000 });
  const id = await page.evaluate(() => {
    const b = window.chart.bars;
    return window.chart.addDrawing({ type: 'trendline', points: [{ time: b[b.length - 40].time, price: b[b.length - 40].low }, { time: b[b.length - 10].time, price: b[b.length - 10].high }] });
  });
  await page.evaluate((id) => window.chart.selectDrawing(id), id);
  await page.waitForTimeout(250);
  const button = page.locator('.fnc-selbar [aria-label="선 모양 · 선 굵기"]');
  check((await button.count()) === 1, `${name}: one 선 모양 · 선 굵기 button`);
  check((await page.locator('.fnc-selbar [aria-label="선 굵기"]').count()) === 0, `${name}: no separate 선 굵기 button`);
  await button.click();
  await page.waitForTimeout(200);
  check((await page.locator('.fnc-line-pop [role=radiogroup]').count()) === 2, `${name}: both rows in one popover`);
  await page.click('.fnc-line-pop [aria-label="점선"]');
  await page.click('.fnc-line-pop [aria-label="4px"]');
  await page.waitForTimeout(150);
  const style = await page.evaluate((id) => window.chart.getDrawings().find((d) => d.id === id).style, id);
  check(style.dash === 'dotted' && style.width === 4, `${name}: picked 점선 · 4px → ${style.dash} ${style.width}`);
  check((await page.locator('.fnc-line-pop').count()) === 1, `${name}: stays open to pick both`);
  await page.screenshot({ path: `C:/Users/user/AppData/Local/Temp/tabler-shots/line-${name}.png` });
}
console.log(errors.length ? `FAILED:\n${errors.join('\n')}` : 'all ok');
await browser.close();
if (errors.length) process.exit(1);
