// Right-aligned order · alert labels and the price axis's +: the + (crosshair on a label's price, at
// the plot's right edge) never covers a label's ×. Canvas + DOM screenshot at DPR 1 and 2.
// Usage: node scripts/check-label-axis-plus.mjs [tag]   (playground dev server on :5173)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const tag = process.argv[2] ?? 'now';
const browser = await chromium.launch();
for (const dpr of [1, 2]) {
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: dpr })).newPage();
  await page.goto('http://localhost:5173/?plus=1');
  await page.waitForFunction(() => window.chart?.bars.length > 20, null, { timeout: 30000 });
  const info = await page.evaluate(async () => {
    const c = window.chart;
    for (const x of c.getIndicators()) c.removeIndicator(x.id);
    c.setTradingLabels({ align: 'right' });
    const last = c.bars[c.bars.length - 1].close;
    window.canceled = 0;
    c.addOrderLine({ price: last * 1.01, quantity: 5, side: 'sell', label: '대기', onMove: () => {}, onCancel: () => (window.canceled += 1) });
    c.addAlertLine({ price: last * 0.99, label: '알림 ▼', onMove: () => {}, onCancel: () => (window.canceled += 1) });
    await new Promise((r) => setTimeout(r, 400));
    const main = [...document.querySelectorAll('.fnc-stage canvas')][0];
    const r = main.getBoundingClientRect();
    return { rects: [...c.trading.labelRects.values()], at: { x: r.left, y: r.top } };
  });
  // The crosshair on the first label's price, near the axis: the + shows there.
  const L = info.rects[0];
  await page.mouse.move(info.at.x + L.label.x + L.label.w - 40, info.at.y + L.label.y + L.label.h / 2);
  await page.waitForTimeout(300);
  const plus = await page.locator('.fnc-axis-plus-btn').boundingBox();
  const x = info.at.x + L.cancel.x;
  const overlap = plus ? plus.x < x + L.cancel.w && plus.x + plus.width > x && plus.y < info.at.y + L.cancel.y + L.cancel.h && plus.y + plus.height > info.at.y + L.cancel.y : null;
  const clip = { x: info.at.x + L.label.x - 20, y: info.at.y + L.label.y - 20, width: L.label.w + 120, height: 60 };
  writeFileSync(`test-results/screens/label-plus-${tag}-dpr${dpr}.png`, await page.screenshot({ clip }));
  // × still cancels (the + gone: pointer moved onto the ×).
  for (const r of info.rects) await page.mouse.click(info.at.x + r.cancel.x + r.cancel.w / 2, info.at.y + r.cancel.y + r.cancel.h / 2);
  console.log(`dpr${dpr}`, 'plus', plus && Math.round(plus.x - info.at.x), '× right edge', Math.round(L.cancel.x + L.cancel.w), 'overlap', overlap, 'canceled', await page.evaluate(() => window.canceled));
  await page.context().close();
}
await browser.close();
