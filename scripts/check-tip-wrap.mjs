// Hover tips: a long hint (차트 설정 › 화면 분할 › 시점 연동's choices) wraps inside its bubble; a short
// label (the toolbar's) stays on one line. Korean and English, DPR 1 and 2 screenshots.
// Usage: node scripts/check-tip-wrap.mjs   (dev server on :5173)
import { chromium } from 'playwright';

const fails = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails.push(name);
};
const browser = await chromium.launch();
for (const [locale, dpr] of [['ko', 2], ['en', 1]]) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: dpr })).newPage();
  await page.goto('http://localhost:5173/multi.html');
  await page.evaluate(() => localStorage.clear());
  await page.goto('http://localhost:5173/multi.html?layout=2-cols&panes=2');
  await page.waitForFunction(() => window.multi?.charts.length >= 2 && window.multi.charts.every((c) => c.bars.length > 20), null, { timeout: 30000 });
  if (locale === 'ko') await page.evaluate(() => window.multi.setLocale?.('ko'));
  await page.waitForTimeout(300);
  /** The tip on now: does its text stay inside, and how many lines. */
  const tip = () =>
    page.evaluate(() => {
      const el = document.querySelector('.fnc-tip.is-on');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const lines = Math.round((el.clientHeight - 12) / 16.8);
      return { inside: el.scrollWidth <= el.clientWidth + 1 && r.right <= innerWidth && r.left >= 0, lines, w: Math.round(r.width), text: el.textContent };
    });
  // A toolbar label: one line.
  await page.locator('.fnc-btn-fullscreen').first().hover();
  await page.waitForTimeout(700);
  const short = await tip();
  check(`${locale}: a short label stays on one line`, short && short.inside && short.lines === 1, JSON.stringify(short));
  await page.mouse.move(5, 400);
  // The settings dialog's long hints.
  await page.locator('.fnc-btn-tools').first().click();
  await page.locator('.fnc-btn-settings').first().click();
  await page.waitForSelector('.fnc-settings-tabs');
  await page.locator('.fnc-settings-tabs .fnc-tab', { hasText: /화면 분할|Layout/ }).click();
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(5, 5);
    await page.waitForTimeout(150);
    await page.locator('.fnc-timelink-seg button').nth(i).hover();
    await page.waitForTimeout(700);
    const t = await tip();
    check(`${locale}: choice ${i + 1}'s hint stays inside its bubble`, t && t.inside, t ? `${t.w}px, ${t.lines} line(s): ${t.text}` : 'no tip');
    if (i === 1) await page.screenshot({ path: `test-results/screens/tip-wrap-${locale}.png` });
  }
  await page.context().close();
}
await browser.close();
console.log(fails.length ? `\nFAIL: ${fails.length}` : '\nok');
process.exit(fails.length ? 1 : 0);
