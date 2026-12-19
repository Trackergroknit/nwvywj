// npm downloads of every @funnest/charts* package, added up day by day: a chart for the README
// (like the star history), light and dark. Run daily by .github/workflows/npm-downloads.yml.
//   node scripts/npm-downloads.mjs [outDir]   → npm-downloads.svg, npm-downloads-dark.svg,
//   and shields.io endpoint badges (the same sum): npm-downloads-month.json (last 30 days),
//   npm-downloads-total.json (since the first release).
// Only the public npm API (api.npmjs.org), no token.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2] ?? 'stats';
const PACKAGES = ['charts', 'charts-ui', 'charts-react', 'charts-viz', 'charts-cli', 'charts-mcp'].map((p) => `@funnest/${p}`);
// The first release: nothing before it.
const FROM = '2026-11-01';
const day = (d) => d.toISOString().slice(0, 10);
const yesterday = day(new Date(Date.now() - 86_400_000));

/** One package's downloads per day, from FROM to yesterday (the API gives at most 18 months a call). */
async function daily(pkg) {
  const out = new Map();
  let start = new Date(`${FROM}T00:00:00Z`);
  const end = new Date(`${yesterday}T00:00:00Z`);
  while (start <= end) {
    const stop = new Date(Math.min(end.getTime(), start.getTime() + 500 * 86_400_000));
    const url = `https://api.npmjs.org/downloads/range/${day(start)}:${day(stop)}/${pkg}`;
    let res;
    for (let tries = 0; tries < 4; tries++) {
      res = await fetch(url);
      if (res.status !== 429 && res.status < 500) break;
      await new Promise((r) => setTimeout(r, 2000 * 2 ** tries));
    }
    // A package not published yet answers 404: no downloads.
    if (res.status === 404) break;
    if (!res.ok) throw new Error(`${pkg}: ${res.status} ${await res.text()}`);
    for (const d of (await res.json()).downloads ?? []) out.set(d.day, (out.get(d.day) ?? 0) + d.downloads);
    start = new Date(stop.getTime() + 86_400_000);
  }
  return out;
}

const per = await Promise.all(PACKAGES.map(daily));
const days = [];
for (let t = new Date(`${FROM}T00:00:00Z`); day(t) <= yesterday; t = new Date(t.getTime() + 86_400_000)) days.push(day(t));
let sum = 0;
const points = days.map((d) => ({ day: d, total: (sum += per.reduce((a, m) => a + (m.get(d) ?? 0), 0)) }));
// From the first day anything was downloaded.
const first = points.findIndex((p) => p.total > 0);
const series = first < 0 ? points.slice(-2) : points.slice(Math.max(0, first - 1));

// ── the chart ─────────────────────────────────────────────────────────
const W = 800;
const H = 400;
const pad = { l: 64, r: 28, t: 76, b: 44 };
const pw = W - pad.l - pad.r;
const ph = H - pad.t - pad.b;
const max = Math.max(1, series.at(-1).total);
/** A round step: 1, 2 or 5 × 10ⁿ, about 5 lines. */
const stepOf = (m) => {
  const raw = m / 5;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw);
};
const yStep = stepOf(max);
const yMax = Math.ceil(max / yStep) * yStep;
const x = (i) => pad.l + (series.length < 2 ? pw : (i / (series.length - 1)) * pw);
const y = (v) => pad.t + ph - (v / yMax) * ph;
const short = (v) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : String(v));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Date labels: the 1st of each month, or every 7 days from the start while there's less than two
// months (evenly apart, so two never crowd each other).
const ticks = series
  .map((p, i) => ({ p, i, d: new Date(`${p.day}T00:00:00Z`) }))
  .filter(({ d, i }) => (series.length > 62 ? d.getUTCDate() === 1 : i % 7 === 0));
const line = series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.total).toFixed(1)}`).join('');
const area = `${line}L${x(series.length - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`;
const last = series.at(-1);

function svg(dark) {
  const c = dark
    ? { bg: '#14121F', text: '#ECEAF5', sub: '#9C98B3', grid: '#2A2738', line: '#8B6CFF' }
    : { bg: '#FAFAFC', text: '#14121F', sub: '#6B6880', grid: '#E6E4EF', line: '#6C4DFF' };
  const grid = [];
  for (let v = 0; v <= yMax; v += yStep)
    grid.push(`<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="${c.grid}"/><text x="${pad.l - 10}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`);
  const xs = ticks.map(({ i, d }) => `<text x="${x(i).toFixed(1)}" y="${H - pad.b + 22}" text-anchor="middle">${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="npm downloads of @funnest/charts packages: ${last.total} in total by ${last.day}">
<rect width="${W}" height="${H}" rx="12" fill="${c.bg}"/>
<defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.line}" stop-opacity="${dark ? 0.35 : 0.22}"/><stop offset="1" stop-color="${c.line}" stop-opacity="0"/></linearGradient></defs>
<g font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif">
<text x="${pad.l}" y="34" font-size="18" font-weight="700" fill="${c.text}">npm downloads</text>
<text x="${pad.l}" y="52" font-size="12" fill="${c.sub}">@funnest/charts · ui · react · viz · cli · mcp, added up</text>
<text x="${W - pad.r}" y="34" font-size="18" font-weight="700" fill="${c.text}" text-anchor="end">${last.total.toLocaleString('en-US')}</text>
<text x="${W - pad.r}" y="52" font-size="12" fill="${c.sub}" text-anchor="end">by ${last.day}</text>
<g font-size="11" fill="${c.sub}">${grid.join('')}${xs.join('')}</g>
<path d="${area}" fill="url(#fill)"/>
<path d="${line}" fill="none" stroke="${c.line}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
<circle cx="${x(series.length - 1).toFixed(1)}" cy="${y(last.total).toFixed(1)}" r="4.5" fill="#FFD43B" stroke="${c.bg}" stroke-width="2"/>
</g>
</svg>
`;
}

// ── the badges (https://shields.io/badges/endpoint-badge) ─────────────
const month = days.slice(-30).reduce((a, d) => a + per.reduce((b, m) => b + (m.get(d) ?? 0), 0), 0);
const badge = (message) => `${JSON.stringify({ schemaVersion: 1, label: 'downloads', message, color: '6C4DFF', cacheSeconds: 3600 })}\n`;

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'npm-downloads.svg'), svg(false));
writeFileSync(join(OUT, 'npm-downloads-dark.svg'), svg(true));
writeFileSync(join(OUT, 'npm-downloads-month.json'), badge(`${short(month)}/month`));
writeFileSync(join(OUT, 'npm-downloads-total.json'), badge(`${short(last.total)} total`));
console.log(`${last.total} downloads by ${last.day} (${series.length} days), ${month} in the last 30 → ${OUT}`);
