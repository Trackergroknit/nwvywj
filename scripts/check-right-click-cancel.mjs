// Right-click while a drawing is being placed calls it off (as Esc does), with no menu: a trend line's
// first point down, then a right-click — no drawing, no tool, no context menu. Without a drawing in
// progress a right-click still opens the menu.
//   pnpm dev, then: node scripts/check-right-click-cancel.mjs [baseUrl]
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.goto(base);
await page.waitForFunction(() => window.chart && document.querySelector('canvas'), null, { timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => {
  window.menus = 0;
  window.chart.on('contextMenu', () => window.menus++);
  window.chart.clearDrawings();
});
const box = await page.locator('canvas').first().boundingBox();
const at = (fx, fy) => ({ x: Math.round(box.x + box.width * fx), y: Math.round(box.y + box.height * fy) });
const out = {};

// 1) Trend line: one point, then right-click.
await page.evaluate(() => window.chart.setDrawingTool('trendline'));
let p = at(0.35, 0.4);
await page.mouse.click(p.x, p.y);
p = at(0.55, 0.5);
await page.mouse.move(p.x, p.y);
await page.evaluate(() => {
  window.prevented = null;
  document.addEventListener('contextmenu', (e) => setTimeout(() => (window.prevented = e.defaultPrevented)), { once: true });
});
await page.mouse.click(p.x, p.y, { button: 'right' });
await page.waitForTimeout(200);
out.prevented = await page.evaluate(() => window.prevented);
out.afterCancel = await page.evaluate(() => ({ drawings: window.chart.getDrawings().length, tool: window.chart.drawingTool, menus: window.menus }));

// 2) A finished line is still drawn with two clicks afterwards.
await page.evaluate(() => window.chart.setDrawingTool('trendline'));
p = at(0.35, 0.4);
await page.mouse.click(p.x, p.y);
p = at(0.55, 0.5);
await page.mouse.click(p.x, p.y);
out.twoClicks = await page.evaluate(() => window.chart.getDrawings().length);

// 3) No drawing in progress: the menu opens as before.
await page.mouse.click(at(0.7, 0.3).x, at(0.7, 0.3).y, { button: 'right' });
out.menusAfterPlainRightClick = await page.evaluate(() => window.menus);

console.log(JSON.stringify({ ...out, errors }, null, 2));
await browser.close();
