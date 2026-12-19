// 리플레이 날짜 (date range): 📅로 열면 달력 카드 — 날짜를 누르면 점, 더 뒤 날짜를 누르면 구간 띠와 '{n}일'
// 칩, 시작을 다시 누르면 지움, 끌어서도 고름; ‹ › 달 · « » 해 (오늘 뒤로는 못 감); '이 구간 재생'이면 그
// 날짜부터 시작해 끝 날짜에서 저절로 멈춤. Frames mid-animation too. Screenshots in screenshots/replay-date/.
//   pnpm dev (playground on :5173), then: node scripts/check-replay-date.mjs [base]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = 'screenshots/replay-date';
mkdirSync(out, { recursive: true });
const errors = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
};
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2, locale: 'ko-KR' })).newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
await page.addInitScript(() => localStorage.clear());
await page.goto(`${base}/?symbol=DEMO:BTCUSDT&resolution=60&locale=ko`);
await page.waitForFunction(() => window.chart?.bars.length > 0, null, { timeout: 20_000 });
await page.waitForTimeout(600);
await page.evaluate(() => window.chart.setReplaySelecting(true));
await page.waitForTimeout(200);
await page.locator('.fnc-replay-hint .fnc-replay-word').first().click();
const card = page.locator('.fnc-rd-dialog');
await card.waitFor();
await page.waitForTimeout(500);
const title = () => page.locator('.fnc-rd-title span').evaluateAll((els) => els.find((e) => e.style.visibility !== 'hidden' && Number(e.style.opacity || 1) > 0.5)?.textContent ?? '');
const sum = () => page.locator('.fnc-rd-sum span').evaluateAll((els) => els.find((e) => Number(e.style.opacity || 1) > 0.5)?.textContent ?? '');
const chip = () => page.locator('.fnc-rd-chip span span').evaluateAll((els) => els.find((e) => Number(e.style.opacity || 1) > 0.5)?.textContent ?? '');
console.log('opens on', await title(), '|', await sum());
await card.screenshot({ path: `${out}/0-open.png` });
const day = (n) => page.locator('.fnc-rd-month').last().locator('.fnc-rd-day', { hasText: new RegExp(`^${n}$`) }).first();

// Back a month (so every day can be picked), then 5 → 18.
await page.locator('.fnc-rd-arrow').nth(1).click();
await page.waitForTimeout(80);
await card.screenshot({ path: `${out}/1-month-sliding.png` });
await page.waitForTimeout(700);
await day(5).click();
await page.waitForTimeout(60);
await card.screenshot({ path: `${out}/2-dot-opening.png` });
await page.waitForTimeout(400);
console.log('after start:', await sum());
await day(18).hover();
await page.waitForTimeout(200);
await card.screenshot({ path: `${out}/3-preview.png` });
await day(18).click();
await page.waitForTimeout(80);
await card.screenshot({ path: `${out}/4-band-fading-in.png` });
await page.waitForTimeout(500);
console.log('range:', await sum(), '| chip', await chip(), '| go:', await page.locator('.fnc-rd-go').innerText());
check(/14/.test(await chip()), `chip counts 14 days (${await chip()})`);
await card.screenshot({ path: `${out}/5-range.png` });
// Tap the start again: cleared.
await day(5).click();
await page.waitForTimeout(500);
check((await page.locator('.fnc-rd-go').isDisabled()) && (await chip()) !== null, `start again clears (${await sum()})`);
// Drag 3 → 12.
const b3 = await day(3).boundingBox();
const b12 = await day(12).boundingBox();
await page.mouse.move(b3.x + b3.width / 2, b3.y + b3.height / 2);
await page.mouse.down();
await page.mouse.move(b12.x + b12.width / 2, b12.y + b12.height / 2, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(500);
check(/10/.test(await chip()), `drag picks 3 → 12 (${await sum()} · ${await chip()})`);
// Years: « goes a year back, » can't pass today.
const before = await title();
await page.locator('.fnc-rd-arrow').nth(0).click();
await page.waitForTimeout(700);
const yearBack = await title();
check(yearBack !== before && /\d{4}/.test(yearBack), `« a year back: ${before} → ${yearBack}`);
await page.locator('.fnc-rd-arrow').nth(3).click();
await page.waitForTimeout(700);
await page.locator('.fnc-rd-arrow').nth(3).click();
await page.waitForTimeout(700);
check(await page.locator('.fnc-rd-arrow').nth(2).isDisabled(), `can't go past this month (${await title()}, › off)`);
await card.screenshot({ path: `${out}/6-years.png` });
// Back to the range's month and play it.
await page.locator('.fnc-rd-arrow').nth(1).click();
await page.waitForTimeout(700);
const picked = await page.evaluate(() => null);
await page.locator('.fnc-rd-go').click();
await page.waitForTimeout(1200);
const st = await page.evaluate(() => ({ ...window.chart.replay, last: window.chart.bars.at(-1)?.time }));
check(st.active && st.until !== null, `replay from ${new Date(st.last).toISOString().slice(0, 16)} until ${st.until ? new Date(st.until).toISOString().slice(0, 16) : '-'}`);
// Play fast to the end of the range: stops by itself there.
await page.evaluate(() => window.chart.replayPlay(16));
await page.waitForTimeout(8000);
const end = await page.evaluate(() => ({ ...window.chart.replay, last: window.chart.bars.at(-1)?.time }));
check(!end.playing && end.atEnd && end.remaining > 0 && end.last <= end.until && end.last > end.until - 86_400_000, `stopped at the range's last bar (${new Date(end.last).toISOString().slice(0, 16)}, ${end.remaining} bars still hidden)`);
void picked;
check(errors.length === 0, errors.length ? `no errors: ${errors.join(' | ')}` : 'no errors');
await browser.close();
