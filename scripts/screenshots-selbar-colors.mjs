// The selected drawing's colors: 🖌 on the bar opens the color board right away (phone and computer),
// the board is never cut off, and the T menu's text color opens in full with no scroll bar.
//   pnpm dev, then: node scripts/screenshots-selbar-colors.mjs [baseUrl] [outDir]
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'test-results/selbar-colors';
mkdirSync(out, { recursive: true });
const errors = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
  console.log(ok ? '  ok  ' : '  FAIL', message);
};

/** The box is wholly inside the viewport and nothing between it and the page clips it. */
const unclipped = (el) => {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return false;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const q = p.getBoundingClientRect();
    if (r.left < q.left - 0.5 || r.top < q.top - 0.5 || r.right > q.right + 0.5 || r.bottom > q.bottom + 0.5) return false;
  }
  return true;
};

const browser = await chromium.launch();
for (const [name, options] of [
  ['phone', { ...devices['iPhone 13'] }],
  ['phone-landscape', { ...devices['iPhone 13 landscape'] }],
  ['desktop', { viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 }],
]) {
  console.log(name);
  const context = await browser.newContext({ ...options, locale: 'ko-KR' });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${name} pageerror: ${e.message}`));
  await page.addInitScript(() => localStorage.clear());
  await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
  await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 20_000 });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const b = window.chart.bars;
    const a = b[b.length - 40], z = b[b.length - 10];
    window.chart.selectDrawing(window.chart.addDrawing({ type: 'trendline', points: [{ time: a.time, price: a.low }, { time: z.time, price: z.high }] }));
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}-0-bar.png` });

  // 🖌 → the board itself (no row of swatches with a + to open it).
  const brush = page.locator('.fnc-selbar .fnc-selbar-brush');
  check((await page.locator('.fnc-selbar > .fnc-swatch').count()) === 0, 'no swatches on the bar itself');
  await brush.click();
  await page.waitForTimeout(300);
  const board = page.locator('.fnc-palette-board').first();
  check(await board.isVisible(), '🖌 opens the color board');
  check((await page.locator('.fnc-swatch-add').count()) === 0, 'no + to open a second board');
  check(await board.evaluate(unclipped), 'the board is not cut off');
  await page.screenshot({ path: `${out}/${name}-1-brush.png` });
  // A color picked: the line takes it.
  const cell = board.locator('.fnc-palette-cell').nth(40);
  const picked = await cell.getAttribute('aria-label');
  await cell.click();
  await page.waitForTimeout(200);
  const color = await page.evaluate(() => window.chart.selectedDrawing?.color);
  check(color?.toLowerCase() === picked?.toLowerCase(), `a cell colors the line (${picked} → ${color})`);
  if (await board.isVisible()) await brush.click();
  await page.waitForTimeout(200);

  // T (phones): the note's text color opens in full, with no scroll bar in the menu.
  if (name.startsWith('phone')) {
    await page.click('.fnc-selbar [aria-label="텍스트"]');
    await page.waitForTimeout(300);
    const menu = page.locator('.fnc-note-menu');
    const scroll = await menu.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }));
    check(scroll.sh <= scroll.ch + 1, `T menu has no scroll (${scroll.sh} / ${scroll.ch})`);
    await page.screenshot({ path: `${out}/${name}-2-note.png` });
    await menu.locator('.fnc-color-btn').click();
    await page.waitForTimeout(300);
    const textBoard = page.locator('.fnc-palette').last();
    check(await textBoard.isVisible(), 'text color opens its board');
    check(await textBoard.evaluate(unclipped), 'the text color board is not cut off');
    await page.screenshot({ path: `${out}/${name}-3-note-color.png` });
  }
  await context.close();
}
await browser.close();
console.log(errors.length ? `FAILED:\n${errors.join('\n')}` : 'all ok');
if (errors.length) process.exit(1);
