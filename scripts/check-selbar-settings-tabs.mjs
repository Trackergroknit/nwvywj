// The selected drawing's bar on a computer: 🖌 then T first (a Fib retracement too), 좌표 · 보임 as
// tabs of ⚙ (not buttons of their own on the bar), the bar ending 🔒 ⋯ ⚙ 🗑, ⋯ with 복제 · 복사 ·
// 순서 · 템플릿 (붙여넣기 once copied; Ctrl+C / Ctrl+V too), 🗑 red under the mouse. On a phone:
// 🔒 ⋯ ⚙ 🗑 as well.
//   pnpm dev, then: node scripts/check-selbar-settings-tabs.mjs [baseUrl]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/selbar-settings-tabs';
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

for (const type of ['trendline', 'horizontal', 'fibonacci']) {
  console.log(type);
  await page.evaluate((type) => {
    window.chart.clearDrawings();
    const b = window.chart.bars;
    const a = b[b.length - 50], z = b[b.length - 15];
    window.chart.selectDrawing(window.chart.addDrawing({ type, points: [{ time: a.time, price: a.low }, { time: z.time, price: z.high }] }));
  }, type);
  await page.waitForTimeout(300);
  const labels = await page.evaluate(() => [...document.querySelectorAll('.fnc-selbar > button, .fnc-selbar > .fnc-selbar-menu > button, .fnc-selbar > .fnc-palette-wrap > button')].map((b) => b.getAttribute('aria-label')));
  console.log('  bar:', labels.join(' | '));
  check(labels[1] === '색상' && labels[2] === '텍스트', '🖌 then T first');
  if (type === 'fibonacci') {
    // 🖌 on a Fib retracement colors every level.
    await page.click('.fnc-selbar-brush');
    await page.locator('.fnc-palette-cell[aria-label="#F04452"]').first().click();
    await page.waitForTimeout(200);
    const levels = await page.evaluate(() => (window.chart.selectedDrawing?.style?.levels ?? []).map((l) => l.color));
    check(levels.length > 0 && levels.every((c) => c === '#F04452'), `🖌 colors every level (${[...new Set(levels)].join(', ')})`);
    await page.screenshot({ path: `${out}/fibonacci-red.png` });
  }
  check(labels.slice(-4).join(' ') === '잠그기 더보기 도구 설정 삭제', 'the bar ends 🔒 ⋯ ⚙ 🗑');
  check(!labels.includes('복제') && !labels.includes('순서') && !labels.includes('템플릿'), 'no 복제 / 순서 / 템플릿 buttons on the bar');
  await page.hover('.fnc-selbar .fnc-selbar-delete');
  await page.waitForTimeout(250);
  const bin = await page.locator('.fnc-selbar .fnc-selbar-delete').evaluate((el) => getComputedStyle(el).backgroundColor);
  // Red: color-mix() reads back as color(srgb r g b / a) — the red channel well over the others.
  const [r, g, b2] = (bin.match(/[\d.]+/g) ?? []).map(Number).map((v) => (v <= 1 ? v * 255 : v));
  check(r > 200 && g < 120 && b2 < 120, `🗑 red under the mouse (${bin})`);
  await page.mouse.move(5, 5);
  check(!labels.includes('좌표') && !labels.includes('보임'), 'no 좌표 / 보임 buttons on the bar');
  const bar = await page.locator('.fnc-selbar').boundingBox();
  await page.screenshot({ path: `${out}/${type}-bar.png`, clip: { x: bar.x - 4, y: bar.y - 4, width: bar.width + 8, height: bar.height + 8 } });

  await page.click('.fnc-selbar [aria-label="도구 설정"]');
  await page.waitForTimeout(200);
  const tabs = await page.locator('.fnc-settings-pop [role="tab"]').allTextContents();
  console.log('  ⚙ tabs:', tabs.join(' | '));
  check(tabs.includes('좌표') && tabs.includes('보임'), '⚙ has 좌표 and 보임 tabs');
  await page.screenshot({ path: `${out}/${type}-settings.png` });
  await page.click('.fnc-settings-pop [role="tab"]:has-text("좌표")');
  await page.waitForTimeout(150);
  check((await page.locator('.fnc-settings-pop .fnc-coord-price').count()) >= 1, '좌표 tab: point price fields');
  await page.screenshot({ path: `${out}/${type}-coords.png` });
  await page.click('.fnc-settings-pop [role="tab"]:has-text("보임")');
  await page.waitForTimeout(150);
  check((await page.locator('.fnc-settings-pop .fnc-hint').count()) === 1, '보임 tab: the interval visibility editor');
  await page.screenshot({ path: `${out}/${type}-visibility.png` });
  await page.click('.fnc-selbar [aria-label="도구 설정"]');

  // ⋯: 복제 · 복사 · 순서; after 복사, 붙여넣기 adds one where it was.
  const count = () => page.evaluate(() => window.chart.getDrawings().length);
  await page.click('.fnc-selbar [aria-label="더보기"]');
  await page.waitForTimeout(150);
  const items = (await page.locator('.fnc-more-menu .fnc-menu-item, .fnc-more-menu .fnc-more-title').allTextContents()).map((x) => x.replace(/(Ctrl\+|⌘)[CV]$/, ''));
  console.log('  ⋯:', items.join(' | '));
  check(items[0] === '복제' && items[1] === '복사' && items.includes('순서') && items.includes('템플릿'), '⋯ has 복제, 복사, 순서, 템플릿');
  await page.screenshot({ path: `${out}/${type}-more.png` });
  await page.click('.fnc-more-menu .fnc-menu-item:has-text("복사")');
  await page.click('.fnc-selbar [aria-label="더보기"]');
  await page.waitForTimeout(150);
  const before = await count();
  await page.click('.fnc-more-menu .fnc-menu-item:has-text("붙여넣기")');
  await page.waitForTimeout(150);
  const pasted = await page.evaluate(() => { const all = window.chart.getDrawings(); return { n: all.length, same: JSON.stringify(all[0].points) === JSON.stringify(all.at(-1).points), selected: window.chart.selectedDrawing?.id === all.at(-1).id }; });
  check(pasted.n === before + 1 && pasted.same && pasted.selected, '붙여넣기 adds it where it was, selected');
  // Keyboard: Ctrl+C on the selection, Ctrl+V pastes.
  await page.keyboard.press('Control+C');
  await page.keyboard.press('Control+V');
  await page.waitForTimeout(150);
  check((await count()) === before + 2, 'Ctrl+C / Ctrl+V');
}

// A phone: ⋯ left of the bin too.
const phone = await (await browser.newContext({ ...(await import('playwright')).devices['iPhone 13'], locale: 'ko-KR' })).newPage();
await phone.addInitScript(() => localStorage.clear());
await phone.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
await phone.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 20_000 });
for (const type of ['trendline', 'fibonacci']) {
  await phone.evaluate((type) => {
    window.chart.clearDrawings();
    const b = window.chart.bars;
    const a = b[b.length - 50], z = b[b.length - 15];
    window.chart.selectDrawing(window.chart.addDrawing({ type, points: [{ time: a.time, price: a.low }, { time: z.time, price: z.high }] }));
  }, type);
  await phone.waitForTimeout(300);
  const labels = await phone.evaluate(() => [...document.querySelectorAll('.fnc-selbar > button, .fnc-selbar > .fnc-selbar-menu > button, .fnc-selbar > .fnc-palette-wrap > button')].map((b) => b.getAttribute('aria-label')));
  console.log(`phone ${type}:`, labels.join(' | '));
  check(labels[1] === '색상' && labels[2] === '텍스트', `phone ${type}: 🖌 then T first`);
  check(labels.slice(-4).join(' ') === '잠그기 더보기 스타일 삭제', `phone ${type}: the bar ends 🔒 ⋯ ⚙ 🗑`);
  await phone.click('.fnc-selbar [aria-label="더보기"]');
  await phone.waitForTimeout(200);
  await phone.screenshot({ path: `${out}/phone-${type}-more.png` });
  await phone.click('.fnc-selbar [aria-label="더보기"]');
}
console.log(errors.length ? `FAILED:\n${errors.join('\n')}` : 'all ok');
await browser.close();
if (errors.length) process.exit(1);
