// 리플레이 시작 방법 (TradingView's bar replay): 고르는 중 막대에 날짜 선택 · 무작위 봉, 무작위 봉은 누를
// 때마다 다른 봉(앞뒤로 봉을 남기고), 날짜 선택은 그 날짜부터(더 옛날이면 기록을 읽어 와서), Shift+→ 한 봉 ·
// Shift+↓ 재생/정지, 렌코 · 볼륨 풋프린트에선 리플레이가 끝나고 도구 메뉴에서 꺼짐(이유 한 줄).
// Screenshots in screenshots/replay-start/.
//   pnpm dev (playground on :5173), then: node scripts/check-replay-start.mjs [base]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'screenshots/replay-start';
mkdirSync(out, { recursive: true });
const errors = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
};
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 })).newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
await page.addInitScript(() => localStorage.clear());
await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60`);
await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 20_000 });
await page.waitForTimeout(600);
const status = () => page.evaluate(() => ({ ...window.chart.replay, last: window.chart.bars.at(-1)?.time, n: window.chart.bars.length }));

// Start picking from 도구.
await page.click('.fnc-btn-tools');
await page.waitForTimeout(150);
await page.click('.fnc-btn-replay');
await page.waitForTimeout(250);
const words = await page.locator('.fnc-replay-hint .fnc-replay-word').allInnerTexts();
check(words.join('|') === '날짜 선택|무작위 봉' || words.join('|') === 'Select date|Random bar', `picking bar offers ${words.join(' · ')}`);
await page.locator('.fnc-replay').first().screenshot({ path: `${out}/picking.png` });

// 무작위 봉, twice: different bars, each with bars before and after.
await page.locator('.fnc-replay-hint .fnc-replay-word').nth(1).click();
await page.waitForTimeout(800);
const a = await status();
check(a.active && a.remaining >= 1 && a.n >= 10, `random start: ${new Date(a.last).toISOString()} (${a.n} shown, ${a.remaining} to play)`);
const picks = new Set([a.last]);
for (let k = 0; k < 4; k++) {
  await page.evaluate(() => window.chart.startReplayRandom());
  await page.waitForTimeout(300);
  picks.add((await status()).last);
}
check(picks.size >= 3, `random again picks other bars (${picks.size} different of 5)`);
await page.locator('.fnc-stage').first().screenshot({ path: `${out}/random.png` });
await page.locator('.fnc-replay').first().screenshot({ path: `${out}/bar.png` });

// Shift+→ one bar; Shift+↓ plays, again stops.
const before = (await status()).n;
await page.locator('.fnc-stage').first().click({ position: { x: 300, y: 200 } }).catch(() => {});
await page.keyboard.press('Escape');
await page.keyboard.press('Shift+ArrowRight');
await page.waitForTimeout(150);
check((await status()).n === before + 1, 'Shift+→ shows one more bar');
await page.keyboard.press('Shift+ArrowDown');
await page.waitForTimeout(150);
check((await status()).playing, 'Shift+↓ plays');
await page.keyboard.press('Shift+ArrowDown');
await page.waitForTimeout(150);
check(!(await status()).playing, 'Shift+↓ again stops');

// 날짜 선택: the calendar in its replay form, a date long before what's loaded.
await page.locator('.fnc-replay .fnc-btn[aria-label="날짜 선택"], .fnc-replay .fnc-btn[aria-label="Select date"]').first().click();
await page.waitForTimeout(250);
const title = await page.locator('.fnc-goto-dialog .fnc-dialog-head b').innerText();
const go = await page.locator('.fnc-goto-go').innerText();
check(/리플레이 시작 날짜|Replay start date/.test(title) && /여기서 시작|Start here/.test(go), `date dialog: "${title}" / "${go}"`);
const first = await page.evaluate(() => window.chart.bars[0].time);
const target = first - 20 * 86_400_000;
const ymd = new Date(target).toISOString().slice(0, 10);
await page.locator('.fnc-goto-input').fill(ymd);
await page.screenshot({ path: `${out}/date.png` });
await page.locator('.fnc-goto-go').click();
await page.waitForTimeout(1500);
const d = await status();
check(d.active && Math.abs(d.last - target) <= 86_400_000, `date start: shown up to ${new Date(d.last).toISOString()} (wanted ${ymd})`);

// Renko: replay ends; 도구 › 리플레이 is off with a reason.
await page.evaluate(() => window.chart.setChartType('renko'));
await page.waitForTimeout(300);
const r = await status();
check(!r.active && !r.supported, 'renko ends the replay and says it can\'t');
await page.click('.fnc-btn-tools');
await page.waitForTimeout(150);
check(await page.locator('.fnc-btn-replay').isDisabled(), `tools › replay off: "${await page.locator('.fnc-tools-note').innerText().catch(() => '-')}"`);
await page.locator('.fnc-tools-menu').screenshot({ path: `${out}/tools-renko.png` });
await page.keyboard.press('Escape');
await page.evaluate(() => window.chart.setChartType('footprint'));
check(!(await status()).supported, 'footprint can\'t replay either');
await page.evaluate(() => window.chart.setChartType('candles'));
check((await status()).supported, 'candles can');
check(errors.length === 0, errors.length ? `no errors: ${errors.join(' | ')}` : 'no errors');
await browser.close();
