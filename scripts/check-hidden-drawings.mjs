// A hidden indicator draws nothing: not its lines, nor its labels, background, recolored candles or
// levels (a Pine script's drawings stayed on the chart when its eye was turned off, 2026-12-14).
//   pnpm dev, then: node scripts/check-hidden-drawings.mjs [baseUrl]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'test-results/hidden-drawings';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await page.goto(base);
await page.waitForFunction(() => window.chart && document.querySelector('canvas'), null, { timeout: 60000 });
await page.waitForTimeout(2000);
// Nothing else on it: the canvas as it is without the test indicator.
await page.evaluate(() => {
  for (const i of window.chart.getIndicators()) window.chart.removeIndicator(i.id);
  window.chart.setDrawingsHidden?.(true);
});
await page.mouse.move(2, 2);
await page.waitForTimeout(800);
const grab = () => page.locator('canvas').first().screenshot();
const plain = await grab();

// A made-up indicator with every kind of drawing a script makes (as a converted Pine script does).
const id = await page.evaluate(() => {
  const chart = window.chart;
  chart.indicators.registry.set('test-draw', {
    type: 'test-draw',
    name: { ko: '그림 시험', en: 'Draw test' },
    description: { ko: '', en: '' },
    overlay: true,
    params: [],
    defaults: {},
    title: () => '그림 시험',
    compute: (bars) => {
      const n = bars.length;
      const every = (k) => Uint8Array.from({ length: n }, (_, i) => (i % k === 0 ? 0 : 255));
      return {
        series: [{ key: 'p0', label: 'mid', values: bars.map((b) => (b.high + b.low) / 2), color: '#ff00ff', width: 3, visible: true }],
        precision: null,
        levels: [{ value: bars[n - 1].close, color: '#00ffff' }],
        barColors: { palette: ['#ffff00'], index: every(1) },
        graphics: {
          backgrounds: [{ colors: { palette: ['rgba(255,0,0,0.35)'], index: every(3) } }],
          labels: Array.from({ length: 12 }, (_, j) => ({ bar: n - 1 - j * 5, text: 'LBL', location: 'above', price: null, color: '#00ff00', textColor: '#000000', style: 'label_down', size: 'normal' })),
        },
      };
    },
  });
  return chart.addIndicator('test-draw');
});
await page.waitForTimeout(800);
const shown = await grab();
await page.evaluate((i) => window.chart.updateIndicator(i, { visible: false }), id);
await page.waitForTimeout(800);
const hidden = await grab();
await page.screenshot({ path: `${out}/hidden.png` });
await page.evaluate((i) => window.chart.updateIndicator(i, { visible: true }), id);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/shown.png` });

// Pixels in the test indicator's own colors (magenta line, yellow candles, green labels, cyan level, red background).
const count = (png) =>
  page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height);
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, img.width, img.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
      const magenta = r > 200 && g < 80 && b > 200, yellow = r > 220 && g > 220 && b < 80, green = r < 80 && g > 220 && b < 80, cyan = r < 80 && g > 220 && b > 220;
      const pinkBg = r > 230 && g > 140 && g < 200 && b > 140 && b < 200 && Math.abs(g - b) < 12;
      if (magenta || yellow || green || cyan || pinkBg) n++;
    }
    return n;
  }, png.toString('base64'));
const [inPlain, inShown, inHidden] = [await count(plain), await count(shown), await count(hidden)];
console.log(`test colors — plain: ${inPlain}, shown: ${inShown}, hidden: ${inHidden}`);
const ok = inShown > 2000 && inHidden <= inPlain + 20;
console.log(ok ? 'ok   hidden draws nothing' : 'FAIL hidden still draws');
console.log('errors', errors);
await browser.close();
process.exit(ok ? 0 : 1);
