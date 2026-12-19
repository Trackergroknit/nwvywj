// Day-chart points (the last 30 days' bars, at their midnights) on minute charts (1 · 3 · 5 · 15 ·
// 30): inside the loaded bars each sits on that day's first bar; before them (minutes keep only a few
// days) each weekday is one full day of bars from the next (as many as a whole loaded day has), a
// weekend none. Usage: node scripts/check-day-points-minutes.mjs [baseUrl]
import { chromium } from 'playwright';
const base = process.argv[2] ?? 'http://localhost:5173';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { try { localStorage.clear(); } catch {} });
let fails = 0;
for (const sym of ['005930', 'AAPL', 'DEMO:BTCUSDT']) {
  await page.goto(`${base}/?symbol=${sym}&resolution=1D`);
  await page.waitForFunction(() => window.chart?.bars.length > 40);
  await page.waitForTimeout(300);
  const days = await page.evaluate(() => window.chart.bars.slice(-31, -1).map((b) => b.time));
  for (const res of ['1', '3', '5', '15', '30']) {
    await page.evaluate((r) => window.chart.setResolution(r), res);
    await page.waitForFunction((r) => window.chart.resolution === r && window.chart.bars.length > 0, res, { timeout: 15000 });
    await page.waitForTimeout(400);
    const r = await page.evaluate((days) => {
      const c = window.chart, b = c.bars;
      const tz = c.symbol.timezone;
      const dayOf = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(t);
      // Bars a whole loaded day has (the most of any day but the first and the last, which may be cut).
      const per = new Map();
      for (const x of b) per.set(dayOf(x.time), (per.get(dayOf(x.time)) ?? 0) + 1);
      const counts = [...per.values()].slice(1, -1);
      const full = counts.length ? Math.max(...counts) : null;
      const inside = [], before = [];
      for (const t of days) {
        const i = c.indexOfTimeFloat(t);
        if (!Number.isFinite(i)) { inside.push({ t, ok: false, why: 'NaN' }); continue; }
        if (t >= b[0].time && t <= b[b.length - 1].time) {
          const after = b.findIndex((x) => x.time >= t);
          let at = -1; for (let k = 0; k < b.length; k++) if (b[k].time <= t) at = k; else break;
          // The day's first bar; round the clock, the bar running through midnight.
          const ok = i === after || (Math.floor(i) === at && b[after].time - b[at].time <= c.barSpan());
          inside.push({ day: dayOf(t), i: +i.toFixed(3), ok });
        } else if (t < b[0].time) before.push({ day: dayOf(t), i });
      }
      // Before the loaded bars: one weekday's midnight to the next weekday's is one full day of bars.
      const steps = [];
      for (let k = 1; k < before.length; k++) steps.push(+(before[k].i - before[k - 1].i).toFixed(3));
      return { bars: b.length, full, inside, beforeN: before.length, steps };
    }, days);
    const insideBad = r.inside.filter((x) => !x.ok);
    const stepsBad = r.full === null ? [] : r.steps.filter((s) => Math.abs(s - r.full) > 1e-6);
    fails += insideBad.length + stepsBad.length;
    console.log(`${sym} ${res}: ${r.bars} bars, a full day ${r.full} | inside ${r.inside.length - insideBad.length}/${r.inside.length} | before ${r.beforeN}, day to day ${[...new Set(r.steps)].join('/') || '-'}${insideBad.length || stepsBad.length ? ' FAIL ' + JSON.stringify({ insideBad: insideBad.slice(0, 2), stepsBad: stepsBad.slice(0, 3) }) : ''}`);
  }
}
console.log(errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors', `| fails ${fails}`);
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
