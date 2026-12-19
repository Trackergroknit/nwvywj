// Price-axis badges near the last price: a horizontal line just above it, an alert and an order just
// below — each badge readable, none under the last price's badge (two rows with the countdown).
// Usage: node scripts/check-axis-badges-apart.mjs [tag]   (playground dev server on :5173)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const tag = process.argv[2] ?? 'now';
const browser = await chromium.launch();
for (const dpr of [1, 2]) {
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: dpr })).newPage();
  await page.goto('http://localhost:5173/?resolution=60');
  await page.waitForFunction(() => window.chart?.bars.length > 20, null, { timeout: 30000 });
  const info = await page.evaluate(async () => {
    const c = window.chart;
    for (const x of c.getIndicators()) c.removeIndicator(x.id);
    const last = c.bars[c.bars.length - 1];
    const s = c.mainScale;
    const px = (dy) => s.yToPrice(s.priceToY(last.close) + dy);
    c.addDrawing({ type: 'horizontal', points: [{ time: last.time, price: px(-8) }], style: { color: '#F59E0B' } });
    c.addAlertLine({ price: px(10), onMove: () => {}, onCancel: () => {} });
    c.addOrderLine({ price: px(14), quantity: 1, side: 'buy', label: '지정가', onMove: () => {}, onCancel: () => {} });
    await new Promise((r) => setTimeout(r, 500));
    const main = [...document.querySelectorAll('.fnc-stage canvas')][0];
    const r = main.getBoundingClientRect();
    return { at: { x: r.left, y: r.top, w: r.width }, y: s.priceToY(last.close) };
  });
  const clip = { x: info.at.x + info.at.w - 260, y: info.at.y + info.y - 70, width: 260, height: 140 };
  writeFileSync(`test-results/screens/axis-apart-${tag}-dpr${dpr}.png`, await page.screenshot({ clip }));
  console.log(`dpr${dpr} ok, last price y ${Math.round(info.y)}`);
  await page.context().close();
}
await browser.close();
