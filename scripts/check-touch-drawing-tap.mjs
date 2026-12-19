// On a phone a drawing moves only once tapped (selected), as on TradingView: a finger dragged over
// a Fibonacci retracement that isn't selected pans the chart and leaves the drawing where it is; a
// tap selects it; then a drag moves it.
//   pnpm dev, then: node scripts/check-touch-drawing-tap.mjs [baseUrl]
import { chromium, devices } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/touch-drawing-tap';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['iPhone 13'] });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.goto(base);
await page.waitForFunction(() => window.chart && document.querySelector('canvas'), null, { timeout: 60000 });
await page.waitForTimeout(2500);
const cdp = await context.newCDPSession(page);

// A Fibonacci retracement across the middle of the plot, not selected.
const fib = await page.evaluate(() => {
  const chart = window.chart;
  chart.clearDrawings();
  const scale = chart.mainScale;
  const ts = chart.timeScale;
  const bars = chart.store.bars;
  const w = ts.width;
  const at = (fx) => bars[Math.max(0, Math.min(bars.length - 1, ts.xToIndex(w * fx)))].time;
  const id = chart.addDrawing({
    type: 'fibonacci',
    points: [
      { time: at(0.3), price: scale.yToPrice(scale.height * 0.3) },
      { time: at(0.7), price: scale.yToPrice(scale.height * 0.7) },
    ],
  });
  chart.selectDrawing(null);
  return { id };
});

const box = await page.locator('canvas').first().boundingBox();
let x = 0;
let y = 0;
/** Aim at the middle of the drawing's level-0 line, where it is on screen now. */
async function aim() {
  const p = await page.evaluate((id) => {
    const chart = window.chart;
    const [a, b] = chart.getDrawings().find((d) => d.id === id).points;
    const xOf = (time) => chart.timeScale.indexToX(chart.store.indexOfTime(time));
    return { x: (xOf(a.time) + xOf(b.time)) / 2, y: chart.mainScale.priceToY(a.price) };
  }, fib.id);
  x = Math.round(box.x + p.x);
  y = Math.round(box.y + p.y);
}
await aim();
const state = () =>
  page.evaluate((id) => ({
    points: JSON.stringify(window.chart.getDrawings().find((d) => d.id === id)?.points),
    selected: window.chart.selectedDrawing?.id ?? null,
    range: JSON.stringify(window.chart.getVisibleTimeRange()),
  }), fib.id);

async function drag(dx, dy) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(700); // let the pan's glide settle
}
async function tap() {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
}

const s0 = await state();
await page.screenshot({ path: `${out}/0-start.png` });
await drag(-90, 0);
const s1 = await state();
await page.screenshot({ path: `${out}/1-drag-unselected.png` });
// The pan moved the drawing on screen: tap it where it is now.
await aim();
await tap();
const s2 = await state();
await page.screenshot({ path: `${out}/2-tapped.png` });
await drag(0, 40);
const s3 = await state();
await page.screenshot({ path: `${out}/3-drag-selected.png` });

const checks = [
  ['drag over an unselected drawing pans the chart', s1.range !== s0.range],
  ['…and leaves the drawing where it was', s1.points === s0.points],
  ['…and does not select it', s1.selected === null],
  ['a tap selects it', s2.selected === fib.id && s2.points === s0.points],
  ['a drag on the selected drawing moves it', s3.points !== s2.points && s3.selected === fib.id],
];
for (const [label, ok] of checks) console.log(`${ok ? 'ok    ' : 'FAILED'} ${label}`);
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
if (checks.some(([, ok]) => !ok)) process.exit(1);
