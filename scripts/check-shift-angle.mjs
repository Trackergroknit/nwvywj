// Shift (TradingView's): a trend line drawn with Shift held goes level, upright or at 45° on screen,
// follows Shift pressed or let go without moving the mouse, and a drawing dragged with Shift moves
// only sideways or up and down. Usage: node scripts/check-shift-angle.mjs [baseUrl] [outDir]
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? 'test-results/shift-angle';
const errors = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
  console.log(ok ? '  ok ' : '  FAIL', message);
};
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 })).newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.addInitScript(() => localStorage.clear());
await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 30_000 });
await page.waitForTimeout(500);
const stage = await page.locator('.fnc-stage').first().boundingBox();
const at = (fx, fy) => ({ x: stage.x + stage.width * fx, y: stage.y + stage.height * fy });
// 1) Click-click with Shift held, nearly flat: level.
await page.evaluate(() => window.chart.setDrawingTool('trendline'));
let a = at(0.3, 0.5);
let b = at(0.6, 0.46);
await page.mouse.click(a.x, a.y);
await page.keyboard.down('Shift');
await page.mouse.move(b.x, b.y, { steps: 5 });
await page.mouse.click(b.x, b.y);
await page.keyboard.up('Shift');
let d = await page.evaluate(() => window.chart.getDrawings().at(-1).points);
check(d[0].price === d[1].price && d[0].time !== d[1].time, `nearly flat with Shift: level (${d[0].price} → ${d[1].price})`);

// 2) Nearly upright with Shift: the same time.
await page.evaluate(() => window.chart.setDrawingTool('trendline'));
a = at(0.4, 0.3);
b = at(0.41, 0.6);
await page.mouse.click(a.x, a.y);
await page.keyboard.down('Shift');
await page.mouse.move(b.x, b.y, { steps: 5 });
await page.mouse.click(b.x, b.y);
await page.keyboard.up('Shift');
d = await page.evaluate(() => window.chart.getDrawings().at(-1).points);
check(d[0].time === d[1].time && d[0].price !== d[1].price, `nearly upright with Shift: upright`);

// 3) Near 45° with Shift: 45° on screen (within a px of rounding).
await page.evaluate(() => window.chart.setDrawingTool('trendline'));
a = at(0.15, 0.7);
b = { x: a.x + 182, y: a.y - 170 };
await page.mouse.click(a.x, a.y);
await page.keyboard.down('Shift');
await page.mouse.move(b.x, b.y, { steps: 5 });
await page.mouse.click(b.x, b.y);
await page.keyboard.up('Shift');
const slope = await page.evaluate(() => {
  const c = window.chart;
  const [p, q] = c.getDrawings().at(-1).points;
  const x = (t) => c.timeScale.indexToX(c.timeToIndex(t));
  const y = (v) => c.mainScale.priceToY(v);
  return { dx: x(q.time) - x(p.time), dy: y(q.price) - y(p.price) };
});
check(Math.abs(Math.abs(slope.dx) - Math.abs(slope.dy)) <= 1.5 && slope.dy < 0, `near 45° with Shift: 45° on screen (dx ${slope.dx.toFixed(1)}, dy ${slope.dy.toFixed(1)})`);

// 4) Shift pressed while hovering, without moving: the preview turns at once; let go, free again.
await page.evaluate(() => window.chart.setDrawingTool('trendline'));
a = at(0.5, 0.8);
b = at(0.75, 0.74);
await page.mouse.click(a.x, a.y);
await page.mouse.move(b.x, b.y, { steps: 5 });
const draft = () => page.evaluate(() => window.chart.drawings.draft.drawing.points.map((p) => p.price));
const free = await draft();
await page.keyboard.down('Shift');
const held = await draft();
await page.screenshot({ path: `${out}/drawing-with-shift.png` });
await page.keyboard.up('Shift');
const again = await draft();
check(free[0] !== free[1] && held[0] === held[1] && again[0] !== again[1], 'Shift down / up while hovering levels the preview and frees it again');
await page.mouse.click(b.x, b.y);

// 5) The first line dragged whole with Shift: mostly sideways → every price stays.
const first = await page.evaluate(() => window.chart.getDrawings()[0]);
await page.evaluate((id) => window.chart.selectDrawing(id), first.id);
const mid = await page.evaluate((id) => {
  const c = window.chart;
  const [p, q] = c.getDrawings().find((d) => d.id === id).points;
  const x = (t) => c.timeScale.indexToX(c.timeToIndex(t));
  return { x: (x(p.time) + x(q.time)) / 2, y: c.mainScale.priceToY(p.price) };
}, first.id);
const sx = stage.x + mid.x;
const sy = stage.y + mid.y;
await page.mouse.move(sx, sy);
await page.mouse.down();
await page.keyboard.down('Shift');
await page.mouse.move(sx + 80, sy - 25, { steps: 8 });
await page.mouse.up();
await page.keyboard.up('Shift');
let moved = await page.evaluate((id) => window.chart.getDrawings().find((d) => d.id === id).points, first.id);
check(moved[0].price === first.points[0].price && moved[1].price === first.points[1].price && moved[0].time !== first.points[0].time, 'dragged with Shift, mostly sideways: prices kept, times moved');
// …mostly up: every time stays.
const before = moved;
const mid2 = await page.evaluate((id) => {
  const c = window.chart;
  const [p, q] = c.getDrawings().find((d) => d.id === id).points;
  const x = (t) => c.timeScale.indexToX(c.timeToIndex(t));
  return { x: (x(p.time) + x(q.time)) / 2, y: c.mainScale.priceToY(p.price) };
}, first.id);
await page.mouse.move(stage.x + mid2.x, stage.y + mid2.y);
await page.mouse.down();
await page.keyboard.down('Shift');
await page.mouse.move(stage.x + mid2.x + 20, stage.y + mid2.y - 90, { steps: 8 });
await page.mouse.up();
await page.keyboard.up('Shift');
moved = await page.evaluate((id) => window.chart.getDrawings().find((d) => d.id === id).points, first.id);
check(moved[0].time === before[0].time && moved[1].time === before[1].time && moved[0].price !== before[0].price, 'dragged with Shift, mostly up: times kept, prices moved');
await page.screenshot({ path: `${out}/after.png` });

console.log(errors.length ? `FAILED\n${errors.join('\n')}` : 'all ok');
await browser.close();
process.exit(errors.length ? 1 : 0);
