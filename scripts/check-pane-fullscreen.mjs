// 지표 칸 전체 화면: double-click (or double-tap) an indicator pane, again to close; the right-click
// menu's item; the price pane's double-click still resets the view; not saved with the state.
// Usage: node scripts/check-pane-fullscreen.mjs [baseUrl]  (screenshots in test-results/pane-fullscreen)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/pane-fullscreen';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const layout = (page) => page.evaluate(() => window.chart.layout.panes.map((p) => `${p.id}:${p.height}@${p.top}`).join(' '));
for (const mobile of [false, true]) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 760 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await page.goto(`${base}/?symbol=DEMO:005930&resolution=1D`);
  await page.waitForFunction(() => window.chart?.bars.length > 20);
  await page.evaluate(() => { window.chart.addIndicator('rsi'); window.chart.addIndicator('macd'); });
  await page.waitForTimeout(500);
  const tag = mobile ? 'mobile' : 'desktop';
  console.log(tag, 'before   ', await layout(page));
  await page.screenshot({ path: `${out}/${tag}-0-before.png` });
  const box = await page.locator('.fnc-chart canvas').first().boundingBox();
  const rsi = await page.evaluate(() => window.chart.layout.panes.find((p) => p.kind !== 'main' && p.id !== 'volume' && p.id !== 'main'));
  const at = (p) => ({ x: box.x + 200, y: box.y + p.top + p.height / 2 });
  const view0 = await page.evaluate(() => JSON.stringify(window.chart.getVisibleTimeRange()));
  if (!mobile) { await page.getByText('매매 데모').click(); await page.waitForTimeout(800); }
  // Double-click (or double-tap) inside the RSI pane.
  const pt = at(rsi);
  if (mobile) { await page.touchscreen.tap(pt.x, pt.y); await page.waitForTimeout(80); await page.touchscreen.tap(pt.x, pt.y); }
  else await page.mouse.dblclick(pt.x, pt.y);
  await page.waitForTimeout(400);
  console.log(tag, 'dblclick ', await layout(page), '| maximized', await page.evaluate(() => window.chart.maximizedPane));
  await page.screenshot({ path: `${out}/${tag}-1-max.png` });
  // Back: double-click again in the (now big) RSI pane.
  const big = await page.evaluate((id) => window.chart.layout.panes.find((p) => p.id === id), rsi.id);
  const pt2 = at(big);
  if (mobile) { await page.touchscreen.tap(pt2.x, pt2.y); await page.waitForTimeout(80); await page.touchscreen.tap(pt2.x, pt2.y); }
  else await page.mouse.dblclick(pt2.x, pt2.y);
  await page.waitForTimeout(400);

  console.log(tag, 'again    ', await layout(page), '| maximized', await page.evaluate(() => window.chart.maximizedPane));
  // The price pane's double-click is still 리셋 (view range back), not a size change.
  const main = await page.evaluate(() => window.chart.layout.panes[0]);
  await page.mouse.wheel(0, 0);
  if (!mobile) {
    await page.evaluate(() => window.chart.scrollBars(-30));
    await page.mouse.dblclick(box.x + 200, box.y + main.top + main.height / 2);
    await page.waitForTimeout(400);
    console.log(tag, 'main dbl ', await layout(page), '| maximized', await page.evaluate(() => window.chart.maximizedPane), '| view reset', (await page.evaluate(() => JSON.stringify(window.chart.getVisibleTimeRange()))) === view0);
    // Right-click menu on the MACD pane.
    const macd = await page.evaluate(() => window.chart.layout.panes.at(-1));
    await page.mouse.click(box.x + 300, box.y + macd.top + macd.height / 2, { button: 'right' });
    await page.waitForTimeout(200);
    const labels = await page.locator('.fnc-ctx-menu .fnc-menu-label').allTextContents();
    console.log(tag, 'menu     ', labels.join(' / '));
    await page.screenshot({ path: `${out}/${tag}-2-menu.png` });
    await page.locator('.fnc-ctx-menu .fnc-menu-item', { hasText: 'Full screen this pane' }).click();
    await page.waitForTimeout(400);
    console.log(tag, 'menu max ', await layout(page), '| maximized', await page.evaluate(() => window.chart.maximizedPane));
    await page.screenshot({ path: `${out}/${tag}-3-menu-max.png` });
    // Right-click on the thin price pane offers the way back.
    const m2 = await page.evaluate(() => window.chart.layout.panes.find((p) => p.height > 0 && p.kind !== 'main'));
    await page.mouse.click(box.x + 300, box.y + m2.top + m2.height / 2, { button: 'right' });
    await page.waitForTimeout(200);
    console.log(tag, 'menu main', (await page.locator('.fnc-ctx-menu .fnc-menu-label').allTextContents()).join(' / '));
    await page.locator('.fnc-ctx-menu .fnc-menu-item', { hasText: 'Exit pane full screen' }).click();
    await page.waitForTimeout(300);
    console.log(tag, 'restored ', await layout(page), '| maximized', await page.evaluate(() => window.chart.maximizedPane));
    // Removing the big pane's indicator: the layout comes back by itself.
    await page.evaluate((id) => window.chart.maximizePane(id), macd.id);
    await page.evaluate(() => { const c = window.chart; const ind = c.getIndicators().at(-1); c.removeIndicator(ind.id); });
    await page.waitForTimeout(300);
    console.log(tag, 'removed  ', await layout(page), '| maximized', await page.evaluate(() => window.chart.maximizedPane));
    // State: not saved.
    await page.evaluate((id) => window.chart.maximizePane(id), rsi.id);
    console.log(tag, 'state has maximized?', await page.evaluate(() => JSON.stringify(window.chart.save()).includes('maxim')));
  }
  await ctx.close();
}
console.log(errors.length ? 'page errors: ' + errors.join(' | ') : 'no page errors');
await browser.close();
