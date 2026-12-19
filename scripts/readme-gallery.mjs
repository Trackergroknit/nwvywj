// README feature gallery: still shots of the real widget on the playground, in English
// (green up, English labels) and Korean (red up). Writes docs/media/gallery/<name>.<lang>.png
// and the hero GIF docs/media/hero.<lang>.gif.
//   pnpm dev (playground on :5173), then: node scripts/readme-gallery.mjs [base] [only]
// FN_EXTRA_DRAWINGS=<file.js>: a script that sets window.__extraDrawings (DrawingDefinition[]);
// the shots then use those as the widget's drawingDefinitions (a host app's own tool set).
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const only = process.argv[3];
const out = 'docs/media/gallery';
mkdirSync(out, { recursive: true });
const errors = [];
const browser = await chromium.launch();
const extraDrawings = process.env.FN_EXTRA_DRAWINGS ? readFileSync(process.env.FN_EXTRA_DRAWINGS, 'utf8') : null;

const LANGS = {
  en: { locale: 'en-US', ko: false, up: '#12b886', down: '#f04452' },
  ko: { locale: 'ko-KR', ko: true, up: '#f04452', down: '#3182f6' },
};

/** A page on the playground in one language, with the site-only Korean bars hidden for English. */
async function open(lang, { path = '/', query = '', viewport = { width: 1200, height: 800 }, dark = false, phone = false, video } = {}) {
  const L = LANGS[lang];
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: phone ? 3 : 2,
    locale: L.locale,
    colorScheme: dark ? 'dark' : 'light',
    ...(phone ? { isMobile: true, hasTouch: true } : {}),
    ...(video ? { recordVideo: video, deviceScaleFactor: 1 } : {}),
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${lang} pageerror: ${e.message}`));
  await page.addInitScript((lang) => {
    try {
      localStorage.clear();
      localStorage.setItem('funnest-app:locale', lang);
    } catch {} // about:blank
  }, lang);
  if (extraDrawings) {
    // Run the definitions first in the page's entry, then hand them to the widget.
    const splice = (file, edit) =>
      page.route(`**/src/${file}*`, async (route) => {
        const res = await route.fetch();
        await route.fulfill({ response: res, body: `${extraDrawings}\n${edit(await res.text())}` });
      });
    await splice('main.ts', (t) => t.replace('drawingDefinitions: [', 'drawingDefinitions: window.__extraDrawings ?? ['));
    await splice('multi.ts', (t) => t.replace(/createMultiChart\(([^,]+), \{/, 'createMultiChart($1, { drawingDefinitions: window.__extraDrawings,'));
  }
  // The demo account's order labels are Korean; English shots say "Limit".
  if (!L.ko) {
    await page.route('**/demo-account.ts*', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: (await res.text()).replaceAll('지정가', 'Limit') });
    });
  }
  await page.goto(`${base}${path}${query}`);
  if (path === '/') {
    await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 30_000 });
    await page.evaluate(
      ({ ko, up, down }) => {
        window.widget.setLocale(ko ? 'ko' : 'en');
        const s = document.documentElement.style;
        s.setProperty('--up', up);
        s.setProperty('--down', down);
        if (!ko) {
          const st = document.createElement('style');
          st.textContent = '.site-market,.site-status{display:none!important}';
          document.head.append(st);
        }
      },
      L,
    );
  }
  await page.waitForTimeout(700);
  return { page, context };
}

// English shots chart a US stock; Korean ones a KRX stock.
const STOCK = { en: 'DEMO:AAPL', ko: 'DEMO:005930' };

const shots = {
  // Positions, open orders and fills from a TradingAdapter.
  async orders(lang) {
    const { page, context } = await open(lang, { query: '?symbol=DEMO:BTCUSDT&resolution=60' });
    await page.click('#trading');
    await page.waitForTimeout(1200);
    await page.locator('#chart').screenshot({ path: `${out}/orders.${lang}.png` });
    await context.close();
  },
  // Volume footprint, dark.
  async footprint(lang) {
    const { page, context } = await open(lang, { query: '?symbol=DEMO:BTCUSDT&resolution=60', dark: true });
    await page.evaluate(() => {
      const c = window.chart;
      for (const i of c.getIndicators()) c.removeIndicator(i.id);
      c.setChartType('footprint');
      c.timeScale.barSpacing = 104;
      c.zoom(1);
    });
    await page.waitForTimeout(900);
    await page.locator('#chart').screenshot({ path: `${out}/footprint.${lang}.png` });
    await context.close();
  },
  // Indicators in their own panes, dark, Heikin Ashi.
  async indicators(lang) {
    const { page, context } = await open(lang, { query: `?symbol=${STOCK[lang]}&resolution=1D`, dark: true });
    await page.evaluate(() => {
      const c = window.chart;
      c.setChartType('heikin');
      c.addIndicator('bb');
      c.addIndicator('rsi');
      c.timeScale.barSpacing = 9;
      c.zoom(1);
    });
    await page.waitForTimeout(900);
    await page.locator('#chart').screenshot({ path: `${out}/indicators.${lang}.png` });
    await context.close();
  },
  // Bar replay from a past date.
  async replay(lang) {
    const { page, context } = await open(lang, { query: `?symbol=${STOCK[lang]}&resolution=1D` });
    await page.evaluate(async () => {
      const b = window.chart.bars;
      await window.chart.startReplayAt(b[b.length - 90].time);
    });
    await page.waitForTimeout(1200);
    await page.locator('#chart').screenshot({ path: `${out}/replay.${lang}.png` });
    await context.close();
  },
  // Split layouts with synced crosshair.
  async multi(lang) {
    const { page, context } = await open(lang, { path: '/multi.html', query: '?layout=4-grid', dark: true });
    await page.waitForFunction(() => window.multi?.charts.length === 4 && window.multi.charts.every((c) => c.bars.length > 0), null, { timeout: 30_000 });
    if (lang === 'en') {
      // Global symbols, English, with symbol sync off so each pane keeps its own.
      await page.evaluate(async () => {
        const m = window.multi;
        m.setLocale('en');
        m.setSync({ symbol: false });
        const panes = [['DEMO:AAPL', '1D'], ['DEMO:BTCUSDT', '1D'], ['DEMO:BTCUSDT', '60'], ['DEMO:ETHUSDT', '60']];
        for (const [i, [symbol, resolution]] of panes.entries()) {
          m.activate(i);
          await m.setSymbol(symbol, resolution);
        }
        m.activate(0);
      });
    }
    await page.waitForTimeout(2500);
    await page.locator('#chart').screenshot({ path: `${out}/multi.${lang}.png` });
    await context.close();
  },
  // Phone: touch toolbar and layout.
  async phone(lang) {
    const { page, context } = await open(lang, { query: `?symbol=${STOCK[lang]}&resolution=1D`, viewport: { width: 390, height: 620 }, phone: true });
    await page.waitForTimeout(600);
    await page.locator('#chart').screenshot({ path: `${out}/phone.${lang}.png` });
    await context.close();
  },
};

// Hero GIF: crosshair, interval, chart type and light/dark on the trading chart.
shots.hero = async (lang) => {
  const { execFileSync } = await import('node:child_process');
  const { readdirSync, renameSync, rmSync } = await import('node:fs');
  const dir = `test-results/readme-gallery/hero-${lang}`;
  rmSync(dir, { recursive: true, force: true });
  const size = { width: 1200, height: 720 };
  const t0 = Date.now();
  const { page, context } = await open(lang, { query: '?symbol=DEMO:BTCUSDT&resolution=60', viewport: size, video: { dir, size } });
  // The video starts with the page loading: cut it.
  const start = String((Date.now() - t0) / 1000 + 0.2);
  const box = await page.locator('#chart').boundingBox();
  const at = (fx, fy) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  const glide = async (from, to, steps = 40) => {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      await page.mouse.move(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
      await page.waitForTimeout(16);
    }
  };
  await page.click('#trading');
  await page.waitForTimeout(600);
  await glide(at(0.15, 0.55), at(0.8, 0.35), 50);
  await page.evaluate(() => window.chart.setResolution('240'));
  await page.waitForTimeout(900);
  await glide(at(0.8, 0.35), at(0.35, 0.6));
  await page.evaluate(() => window.chart.setChartType('heikin'));
  await page.waitForTimeout(700);
  await page.click('#theme');
  await page.waitForTimeout(900);
  await glide(at(0.35, 0.6), at(0.85, 0.45));
  await page.evaluate(() => window.chart.setChartType('candles'));
  await page.waitForTimeout(600);
  await page.click('#theme');
  await page.waitForTimeout(800);
  await context.close();
  const webm = `${dir}/${readdirSync(dir).find((f) => f.endsWith('.webm'))}`;
  const crop = `crop=${Math.round(box.width)}:${Math.round(box.height)}:${Math.round(box.x)}:${Math.round(box.y)},fps=10,scale=860:-1:flags=lanczos`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', start, '-i', webm, '-vf', `${crop},palettegen=max_colors=128:stats_mode=diff`, `${dir}/palette.png`]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', start, '-i', webm, '-i', `${dir}/palette.png`, '-lavfi', `${crop}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, `${dir}/out.gif`]);
  renameSync(`${dir}/out.gif`, `docs/media/hero.${lang}.gif`);
};

for (const [name, run] of Object.entries(shots)) {
  if (only && !only.split(',').includes(name)) continue;
  for (const lang of Object.keys(LANGS)) {
    await run(lang);
    console.log(`wrote ${name} (${lang})`);
  }
}
await browser.close();
if (errors.length) {
  console.log(`errors:\n${errors.join('\n')}`);
  process.exitCode = 1;
}
process.exit(); // the dev server's sockets can keep node alive
