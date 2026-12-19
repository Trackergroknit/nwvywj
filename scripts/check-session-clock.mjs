// Bars counted past the loaded ones the way the market makes them (trading-time.ts): on a KRX
// chart the same time sits at the same place on an hour and a day chart, beyond the last bar and
// before the first. Usage: node scripts/check-session-clock.mjs [baseUrl]
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const errors = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
  console.log(ok ? '  ok ' : '  FAIL', message);
};
const H = 3_600_000, D = 24 * H;
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 } })).newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.addInitScript(() => { try { localStorage.clear(); } catch {} });

const at = async (resolution) => {
  await page.goto(`${base}/?symbol=${process.env.SYM ?? '005930'}&resolution=${resolution}`);
  await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 30_000 });
  await page.waitForTimeout(400);
};
const kstLabel = (t) => new Date(t + 9 * H).toISOString().slice(0, 16).replace('T', ' ') + ' KST';

await at('60');
const hour = await page.evaluate(() => {
  const c = window.chart, bars = c.bars, n = bars.length;
  return { first: bars[0].time, last: bars[n - 1].time, n, next: [1, 2, 3, 7, 8].map((k) => c.indexToTime(n - 1 + k)) };
});
console.log('hour bars', hour.n, kstLabel(hour.first), '→', kstLabel(hour.last));
console.log('next hour bars:', hour.next.map(kstLabel).join(', '));
for (const t of hour.next) {
  const k = new Date(t + 9 * H);
  const m = k.getUTCHours() * 60 + k.getUTCMinutes();
  check(k.getUTCDay() >= 1 && k.getUTCDay() <= 5 && m >= 540 && m < 930, `future bar ${kstLabel(t)} is in a weekday session`);
}
// A week after the last bar is 35 hour bars (5 days × 7), a week before the first is -35.
const week = await page.evaluate(([last, first, W]) => {
  const c = window.chart;
  return { after: c.indexOfTimeFloat(last + W) - (c.bars.length - 1), before: c.indexOfTimeFloat(first - W) };
}, [hour.last, hour.first, 7 * D]);
check(Math.abs(week.after - 35) < 1e-6, `a week after the last bar: ${week.after} hour bars (35)`);
check(Math.abs(week.before + 35) < 1e-6, `a week before the first bar: ${week.before} hour bars (-35)`);

// The same future time on a day chart: 7 hour bars to a day bar.
const target = hour.last + 10 * D + 3 * H;
const hourBars = await page.evaluate((t) => window.chart.indexOfTimeFloat(t) - (window.chart.bars.length - 1), target);
await at('1D');
const day = await page.evaluate((t) => {
  const c = window.chart, n = c.bars.length;
  return { last: c.bars[n - 1].time, bars: c.indexOfTimeFloat(t) - (n - 1), next: [1, 2, 3].map((k) => c.indexToTime(n - 1 + k)) };
}, target);
console.log('day last', kstLabel(day.last), 'next', day.next.map(kstLabel).join(', '));
for (const t of day.next) check([1, 2, 3, 4, 5].includes(new Date(t + 9 * H).getUTCDay()), `future day ${kstLabel(t)} is a weekday`);
console.log(`target ${kstLabel(target)}: ${hourBars.toFixed(2)} hour bars, ${day.bars.toFixed(2)} day bars`);
check(Math.abs(hourBars / 7 - day.bars) < 1, `hour bars / 7 ≈ day bars (${(hourBars / 7).toFixed(2)} vs ${day.bars.toFixed(2)})`);

// A 24x7 market keeps the calendar.
await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 30_000 });
const btc = await page.evaluate((W) => { const c = window.chart; const n = c.bars.length; return c.indexOfTimeFloat(c.bars[n - 1].time + W) - (n - 1); }, 7 * D);
check(Math.abs(btc - 168) < 1e-6, `24x7: a week is ${btc} hour bars (168)`);

await browser.close();
if (errors.length) {
  console.log(`\n${errors.length} failed`);
  process.exit(1);
}
console.log('\nall ok');
