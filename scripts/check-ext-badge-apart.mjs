// The after-hours (or pre-market) badge next to the last price's: an after-hours price a hair above,
// then one a hair below the close — the badge steps beside the last price's, both readable.
// Usage: node scripts/check-ext-badge-apart.mjs [tag]   (playground dev server on :5173)
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const tag = process.argv[2] ?? 'now';
const browser = await chromium.launch();
for (const dpr of [1, 2]) {
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: dpr })).newPage();
  await page.goto('http://localhost:5173/?resolution=60');
  await page.waitForFunction(() => window.chart?.bars.length > 20, null, { timeout: 30000 });
  for (const [name, dy] of [['above', -4], ['below', 5]]) {
    const info = await page.evaluate(async (dy) => {
      const c = window.chart;
      for (const x of c.getIndicators()) c.removeIndicator(x.id);
      const s = c.mainScale;
      const last = c.bars[c.bars.length - 1];
      c.latestQuote = { ...(c.latestQuote ?? {}), extended: { price: s.yToPrice(s.priceToY(last.close) + dy), session: 'post' } };
      c.invalidate();
      await new Promise((r) => setTimeout(r, 400));
      const main = [...document.querySelectorAll('.fnc-stage canvas')][0];
      const r = main.getBoundingClientRect();
      return { at: { x: r.left, y: r.top, w: r.width }, y: s.priceToY(last.close) };
    }, dy);
    const clip = { x: info.at.x + info.at.w - 200, y: info.at.y + info.y - 50, width: 200, height: 100 };
    writeFileSync(`test-results/screens/ext-apart-${tag}-${name}-dpr${dpr}.png`, await page.screenshot({ clip }));
  }
  console.log(`dpr${dpr} done`);
  await page.context().close();
}
await browser.close();
