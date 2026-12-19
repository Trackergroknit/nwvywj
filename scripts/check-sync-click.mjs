// 시점 맞추기 (차트 설정 › 화면 분할 탭), a daily chart beside an hourly one:
//   끄기 — a click moves nothing else;
//   표시만 — a click marks the time on both (a dashed line), nothing moves; the same candle again clears it;
//   클릭 시 이동 — the hourly chart goes to the clicked day, at its own zoom;
//   같이 이동 — dragging the daily chart takes the hourly one along to the same middle time.
// Usage: node scripts/check-sync-click.mjs   (dev server on :5173)
import { chromium } from 'playwright';

const fails = [];
const errors = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails.push(name);
};
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 } })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
const loaded = (n) =>
  page.waitForFunction((n) => window.multi?.charts.length >= n && window.multi.charts.slice(0, n).every((c) => c.bars.length > 20), n, { timeout: 30000 });
const range = (i) => page.evaluate((i) => window.multi.charts[i].getVisibleTimeRange(), i);
const day = (t) => new Date(t).toISOString().slice(0, 10);
// The demo adds a bar every few seconds: "didn't move" allows a few bars' drift.
// (by the left edge: the price axis can change width, which moves only the right one).
const same = (a, b) => Math.abs(a.from - b.from) < 12 * 3_600_000;

await page.goto('http://localhost:5173/multi.html');
await page.evaluate(() => localStorage.clear());
await page.goto('http://localhost:5173/multi.html?layout=2-cols&panes=2');
await loaded(2);
await page.evaluate(() => window.multi.charts[1].setSymbol('DEMO:005930', '60'));
await page.waitForFunction(() => window.multi.charts[1].currentResolution === '60' && window.multi.charts[1].bars.length > 20, null, { timeout: 30000 });
await page.waitForTimeout(800);

const pane0 = await page.locator('.fnc-grid .fnc-pane').nth(0).locator('.fnc-stage').boundingBox();
const plotW = await page.evaluate(() => window.multi.charts[0].layout.plotWidth);
// For 표시만: about 90% across the daily chart (a day the hourly one shows). For 클릭 시 이동: about 55%
// (a day the hourly one has bars for, off its screen).
await page.evaluate(() => window.multi.charts[1].loadHistoryUntil(Date.now() - 60 * 86_400_000));
const inView = { x: pane0.x + plotW * 0.9, y: pane0.y + pane0.height * 0.4 };
const offView = { x: pane0.x + plotW * 0.55, y: pane0.y + pane0.height * 0.4 };
let clickAt = inView;
/** The time under the click on the daily chart (its visible range, the plot without the price axis). */
// The time the daily chart says was clicked.
await page.evaluate(() => window.multi.charts[0].on('barClick', (e) => (window.__clicked = e.time)));
const clickedTime = () => page.evaluate(() => window.__clicked);
/** Accent-blue pixels in a chart's screenshot: the mark (decoded in the page, no PNG library here). */
const markPixels = async (i) => {
  const png = (await page.locator('.fnc-grid .fnc-pane').nth(i).locator('.fnc-stage').screenshot()).toString('base64');
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    // The accent's blue as drawn (a 1.5 px dash on a dark ground: about 41, 103, 192).
    for (let k = 0; k < d.length; k += 4) if (d[k + 2] > 160 && d[k + 2] - d[k] > 110 && d[k + 1] > 80 && d[k + 1] < 150) n++;
    return n;
  }, png);
};
const pick = async (label) => {
  await page.click('.fnc-btn-tools');
  await page.click('.fnc-btn-settings');
  await page.waitForSelector('.fnc-settings-tabs');
  await page.locator('.fnc-settings-tabs .fnc-tab', { hasText: /화면 분할|Layout/ }).click();
  await page.locator('.fnc-timelink-seg button', { hasText: label }).click();
  await page.click('.fnc-action-primary');
  // Until the dialog has faded out (a click before lands on its backdrop).
  await page.waitForSelector('.fnc-backdrop', { state: 'detached' }).catch(() => {});
  await page.waitForTimeout(600);
};
const link = () => page.evaluate(() => window.multi.charts.map((c) => c.settings.timeLink).join(','));

// 끄기 (the default).
let before = await range(1);
await page.mouse.click(clickAt.x, clickAt.y);
await page.waitForTimeout(700);
check('끄기: a click leaves the other chart where it was', same(await range(1), before), await link());
const plain = await markPixels(1);

// 표시만.
await pick(/표시만|Mark/);
check('표시만: set on both charts', (await link()) === 'mark,mark');
before = await range(1);
await page.mouse.click(clickAt.x, clickAt.y);
await page.waitForTimeout(700);
const afterMark = await range(1);
check('표시만: nothing moves', same(afterMark, before), `${day((before.from + before.to) / 2)} → ${day((afterMark.from + afterMark.to) / 2)}`);
const marked = await markPixels(1);
check('표시만: the time is marked on the other chart', marked > plain + 20, `${plain} → ${marked} px`);
await page.screenshot({ path: 'test-results/screens/timelink-mark.png' });
// A candle clicked twice in a row clears its mark (both clicks at once: the demo slides the view a
// bar every few seconds, so a later click at the same spot can be the next candle).
await page.mouse.click(clickAt.x - 40, clickAt.y);
await page.mouse.click(clickAt.x - 40, clickAt.y);
await page.waitForTimeout(500);
check('표시만: the same candle again clears it', (await markPixels(1)) < marked - 20);

// 클릭 시 이동: a day off the hourly chart's screen.
await pick(/클릭 시 이동|Jump/);
clickAt = offView;
const spanBefore = (await range(1)).to - (await range(1)).from;
await page.mouse.click(clickAt.x, clickAt.y);
await page.waitForTimeout(1500);
const target = await clickedTime();
let r1 = await range(1);
check('클릭 시 이동: the hourly chart goes to the clicked day', Math.abs((r1.from + r1.to) / 2 - target) < 2 * 86_400_000, `clicked ${day(target)}, hourly on ${day((r1.from + r1.to) / 2)}`);
check('…at its own zoom', Math.abs(r1.to - r1.from - spanBefore) / spanBefore < 0.08);

// 같이 이동: drag the daily chart.
await pick(/같이 이동|Move together/);
const from = await range(1);
// Into the past (the future end stops at the last bar).
await page.mouse.move(pane0.x + pane0.width * 0.2, pane0.y + pane0.height * 0.5);
await page.mouse.down();
await page.mouse.move(pane0.x + pane0.width * 0.6, pane0.y + pane0.height * 0.5, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(1200);
const r0 = await range(0);
r1 = await range(1);
const mid0 = (r0.from + r0.to) / 2;
const mid1 = (r1.from + r1.to) / 2;
check('같이 이동: the hourly chart moved along', !same(r1, from), `${day((from.from + from.to) / 2)} → ${day(mid1)}`);
check('…to the daily chart’s middle time', Math.abs(mid1 - mid0) < 2 * 86_400_000, `daily ${day(mid0)}, hourly ${day(mid1)}`);
await page.screenshot({ path: 'test-results/screens/timelink-follow.png' });
// One place: 차트 설정 › 화면 분할 (a tab of its own) has the layout, the three sync switches and 시점 맞추기; the 화면 분할 menu
// keeps the three switches (no 시간 범위 — that's 같이 이동 now), and the old API still works.
await page.click('.fnc-btn-tools');
await page.click('.fnc-btn-settings');
await page.waitForSelector('.fnc-settings-tabs');
await page.locator('.fnc-settings-tabs .fnc-tab', { hasText: /화면 분할|Layout/ }).click();
const split = await page.locator('.fnc-toggle-row', { hasText: /같이 보기|같이 바꾸기|on every chart/ }).count();
check('분할 화면: the three sync switches in 차트 설정', split === 3, String(split));
check('화면 분할 tab: the layouts too', (await page.locator('.fnc-settings-layouts .fnc-layout-opt').count()) > 5);
await page.screenshot({ path: 'test-results/screens/split-settings.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
await page.click('.fnc-btn-tools');
const items = await page.locator('.fnc-sync-item').allInnerTexts();
check('화면 분할 menu: crosshair, symbol, interval', items.length === 3 && !items.some((x) => /시간|Time/.test(x)), JSON.stringify(items));
await page.keyboard.press('Escape');
await page.evaluate(() => {
  for (const c of window.multi.charts) c.setSettings({ timeLink: 'off' });
  window.multi.setSync({ time: true });
});
check('old setSync({ time: true }) is 같이 이동', (await link()) === 'follow,follow', await link());
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(fails.length ? `\nFAIL: ${fails.length}` : '\nok');
process.exit(fails.length ? 1 : 0);
