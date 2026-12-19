// A trend line drawn on the day chart (two days, at their highs), then the chart switched to 4 hours:
// on a session market each end sits on that day's first 4-hour bar (a whole index), not in the night
// before it. Usage: node scripts/check-day-points-on-hours.mjs [baseUrl] [symbol]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
mkdirSync('test-results/day-points-on-hours', { recursive: true });
const base = process.argv[2] ?? 'http://localhost:5173';
const sym = process.argv[3] ?? 'DEMO:BTCUSDT';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
await page.goto(`${base}/?symbol=${sym}&resolution=1D`);
await page.waitForFunction(() => window.chart?.bars.length > 20);
await page.waitForTimeout(500);
const day = await page.evaluate(() => {
  const c = window.chart, b = c.bars, n = b.length;
  const a = b[n - 20], z = b[n - 5];
  c.addDrawing({ type: 'trendline', points: [{ time: a.time, price: a.high }, { time: z.time, price: z.high }] });
  return { a: { time: a.time, high: a.high }, z: { time: z.time, high: z.high }, tz: c.symbol?.timezone };
});
await page.screenshot({ path: `test-results/day-points-on-hours/${sym.replace(':', '_')}-1D.png` });
await page.evaluate(() => window.chart.setResolution('240'));
await page.waitForFunction(() => window.chart?.resolution === '240' && window.chart.bars.length > 0);
await page.waitForTimeout(800);
const four = await page.evaluate((day) => {
  const c = window.chart, b = c.bars;
  const d = c.getDrawings().at(-1);
  const at = (t) => {
    const i = c.indexOfTimeFloat(t);
    const lo = b[Math.floor(i)], hi = b[Math.ceil(i)];
    return { index: +i.toFixed(2), between: [lo && new Date(lo.time).toISOString(), hi && new Date(hi.time).toISOString()] };
  };
  // That day's 4-hour bars: the highest high among them.
  const dayHigh = (t) => Math.max(...b.filter((x) => x.time >= t && x.time < t + 86400000).map((x) => x.high));
  return { points: d?.points, first: new Date(b[0].time).toISOString(), a: at(day.a.time), z: at(day.z.time), dayHighA: dayHigh(day.a.time), dayHighZ: dayHigh(day.z.time) };
}, day);
console.log(sym, 'tz', day.tz);
console.log(' day bars:', new Date(day.a.time).toISOString(), day.a.high, '→', new Date(day.z.time).toISOString(), day.z.high);
console.log(' 4h first bar', four.first);
console.log(' drawing points now:', JSON.stringify(four.points?.map((p) => [new Date(p.time).toISOString(), p.price])));
console.log(' a lands', JSON.stringify(four.a), '4h high that day', four.dayHighA);
console.log(' z lands', JSON.stringify(four.z), '4h high that day', four.dayHighZ);
await page.screenshot({ path: `test-results/day-points-on-hours/${sym.replace(':', '_')}-240.png` });
await browser.close();
