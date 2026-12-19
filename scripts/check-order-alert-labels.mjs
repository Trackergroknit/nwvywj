// 주문선의 × 와 알림 라벨: lines at nearly the same price — every label whole and on top of the
// lines (the last price's dotted line, the alert's dashes), the order's × clickable. Canvas at DPR 1 and 2.
// Usage: node scripts/check-order-alert-labels.mjs [tag]   (playground dev server on :5173)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const tag = process.argv[2] ?? 'now';
const browser = await chromium.launch();
for (const dpr of [1, 2]) {
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: dpr })).newPage();
  await page.goto('http://localhost:5173/');
  await page.waitForFunction(() => window.chart?.bars.length > 20, null, { timeout: 30000 });
  const info = await page.evaluate(async () => {
    const c = window.chart;
    for (const x of c.getIndicators()) c.removeIndicator(x.id);
    const last = c.bars[c.bars.length - 1].close;
    window.canceled = 0;
    window.alertCanceled = 0;
    c.addOrderLine({ price: last * 1.0004, quantity: 5, side: 'sell', label: '지정가', onMove: () => {}, onCancel: () => (window.canceled += 1) });
    c.addAlertLine({ price: last * 1.0006, label: '알림 ▲', onMove: () => {}, onCancel: () => (window.alertCanceled += 1) });
    c.addOrderLine({ price: last * 0.9996, quantity: 2, side: 'buy', label: '지정가', onMove: () => {}, onCancel: () => (window.canceled += 1) });
    await new Promise((r) => setTimeout(r, 400));
    const main = [...document.querySelectorAll('.fnc-stage canvas')][0];
    const r = main.getBoundingClientRect();
    return { png: main.toDataURL('image/png'), rects: [...c.trading.labelRects.values()], at: { x: r.left, y: r.top } };
  });
  writeFileSync(`test-results/screens/order-alert-${tag}-dpr${dpr}.png`, Buffer.from(info.png.split(',')[1], 'base64'));
  // Click every × once: two orders, one alert.
  for (const r of info.rects) if (r.cancel) await page.mouse.click(info.at.x + r.cancel.x + r.cancel.w / 2, info.at.y + r.cancel.y + r.cancel.h / 2);
  const counts = await page.evaluate(() => [window.canceled, window.alertCanceled]);
  console.log(`dpr${dpr}`, JSON.stringify(info.rects.map((r) => r.label)), 'canceled', counts);
  await page.context().close();
}
await browser.close();
