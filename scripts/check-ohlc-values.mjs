// 시·고·저·종 값 (settings.ohlcValues): the legend's OHLC row always, only with the crosshair, or never;
// changed from 차트 설정 › 표시.
//   pnpm dev, then: node scripts/check-ohlc-values.mjs [baseUrl]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/ohlc-values';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.goto(base);
await page.waitForFunction(() => window.chart && document.querySelector('canvas'), null, { timeout: 60000 });
await page.waitForTimeout(2000);
const row = () => page.locator('.fnc-legend-values').count();
const shot = (n) => page.screenshot({ path: `${out}/${n}.png`, clip: { x: 0, y: 0, width: 760, height: 160 } });
console.log('auto', await row());
await shot('auto');
// 차트 설정 › 표시 › 시·고·저·종 값 → 숨기기
const c0 = await page.locator('canvas').first().boundingBox();
await page.mouse.click(c0.x + c0.width * 0.5, c0.y + c0.height * 0.5, { button: 'right' });
await page.getByText('차트 설정…').first().click();
await page.waitForTimeout(500);
await page.locator('.fnc-dialog button:text-is("표시"), [role="dialog"] button:text-is("표시")').first().click();
const sel = page.locator('select[aria-label="시·고·저·종 값"]');
await page.screenshot({ path: `${out}/dialog.png` });
await sel.selectOption('off');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
const canvas = await page.locator('canvas').first().boundingBox();
await page.mouse.move(canvas.x + canvas.width * 0.5, canvas.y + canvas.height * 0.5);
await page.waitForTimeout(300);
console.log('off (hovering)', await row(), 'saved', await page.evaluate(() => window.chart.settings.ohlcValues));
await shot('off');
await page.evaluate(() => window.chart.setSettings({ ohlcValues: 'crosshair' }));
await page.mouse.move(5, 5); await page.waitForTimeout(300);
console.log('crosshair, away', await row());
await page.mouse.move(canvas.x + canvas.width * 0.5, canvas.y + canvas.height * 0.5); await page.waitForTimeout(300);
console.log('crosshair, on', await row());
await shot('crosshair');
await page.evaluate(() => window.chart.setSettings({ ohlcValues: 'auto' }));
console.log('errors', errors);
await browser.close();
