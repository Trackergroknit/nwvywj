// 지표 설정 창의 탭(인풋 · 모습 · 보임): far enough apart to read and tap, on a phone and on a desktop.
//   pnpm dev, then: node scripts/check-settings-tabs-gap.mjs [baseUrl]
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/settings-tabs-gap';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
let ok = true;
for (const [name, opts] of [['phone', devices['iPhone 13']], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
  const page = await (await browser.newContext({ ...opts, locale: 'ko-KR' })).newPage();
  await page.goto(base);
  await page.waitForFunction(() => window.chart && document.querySelector('canvas'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const id = await page.evaluate(() => window.chart.getIndicators().find((i) => i.type === 'ma')?.id ?? window.chart.addIndicator('ma'));
  // As the legend's ⚙ does.
  await page.evaluate(() => document.querySelector('.fnc-legend .fnc-ind-actions [aria-label$="지표 설정"]')?.click());
  await page.waitForTimeout(600);
  const gaps = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('.fnc-dialog [role="tab"]')].map((e) => e.getBoundingClientRect());
    return tabs.slice(1).map((r, i) => Math.round(r.left - tabs[i].right));
  });
  await page.screenshot({ path: `${out}/${name}.png` });
  const good = gaps.length === 2 && gaps.every((g) => g >= 16);
  ok &&= good;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${name}: gaps between tabs ${JSON.stringify(gaps)} (indicator ${id})`);
}
await browser.close();
process.exit(ok ? 0 : 1);
