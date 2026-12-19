// Day-chart points (each of the last 15 days' midnight bars) seen on custom resolutions: on hours
// each lands on that day's first bar (or inside the bar holding it, round the clock); on 2 days
// and up inside the bar that holds the day; never past it. Usage: node scripts/check-day-points-custom.mjs [baseUrl]
import { chromium } from 'playwright';
const base = process.argv[2] ?? 'http://localhost:5173';
const syms = ['005930', 'AAPL', 'DEMO:BTCUSDT'];
const resolutions = ['1', '45', '60', '120', '180', '240', '1D', '2D', '3D', '1W', '1M', '10T'];
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
let fails = 0;
for (const sym of syms) {
  await page.goto(`${base}/?symbol=${sym}&resolution=1D`);
  await page.waitForFunction(() => window.chart?.bars.length > 20);
  await page.waitForTimeout(300);
  const days = await page.evaluate(() => window.chart.bars.slice(-16, -1).map((b) => b.time));
  for (const res of resolutions) {
    await page.evaluate((r) => window.chart.setResolution(r), res);
    try {
      await page.waitForFunction((r) => window.chart.resolution === r && window.chart.bars.length > 0, res, { timeout: 15000 });
    } catch { console.log(`${sym} ${res}: no bars`); continue; }
    await page.waitForTimeout(400);
    const r = await page.evaluate(({ days, res }) => {
      const c = window.chart, b = c.bars;
      const out = [];
      const multi = /^\d*[DWM]$/.test(res) && res !== '1D' && res !== 'D';
      for (const t of days) {
        if (t < b[0].time || t > b[b.length - 1].time) continue;
        const i = c.indexOfTimeFloat(t);
        // The bar holding t (last starting at or before), and the first starting at or after.
        let at = -1; for (let k = 0; k < b.length; k++) if (b[k].time <= t) at = k; else break;
        const after = b.findIndex((x) => x.time >= t);
        const ok = multi || res.endsWith('T')
          ? Math.floor(i + 1e-9) === at          // inside the bar that holds the day
          : at >= 0 && b[at].time === t ? i === at  // a bar starts right there
          : after >= 0 && (i === after || Math.floor(i) === at && b[after].time - b[at].time <= c.barSpan()); // the day's first bar, or inside a bar running through midnight
        out.push({ day: new Date(t).toISOString().slice(0, 10), i: +i.toFixed(3), at, after, ok });
        // Round trip: the time at that index maps back to the same index.
        const back = c.indexOfTimeFloat(c.indexToTime(i));
        if (Math.abs(back - i) > 1e-6) out.push({ roundTrip: [i, back], ok: false });
      }
      return out;
    }, { days, res });
    const bad = r.filter((x) => !x.ok);
    fails += bad.length;
    console.log(`${sym} ${res}: ${r.length - bad.length}/${r.length} ok${bad.length ? ' ' + JSON.stringify(bad.slice(0, 3)) : ''}`);
  }
}
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors', `| fails ${fails}`);
await browser.close();
