// 차트 설정 › 화면 분할 on a phone and on a computer: the tab row scrolls sideways to 화면 분할; its
// layouts, switches and the 시점 연동 choices fit the width; its i opens what each choice does under
// the title (tap again to close), and on a computer each choice's own tip shows on hover. Screenshots in test-results.
// Usage: node scripts/check-split-tab.mjs   (dev server on :5173)
import { chromium, devices } from 'playwright';

const fails = [];
const errors = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) fails.push(name);
};
const browser = await chromium.launch();
const open = async (page) => {
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:5173/multi.html');
  await page.evaluate(() => localStorage.clear());
  await page.goto('http://localhost:5173/multi.html?layout=2-cols&panes=2');
  await page.waitForFunction(() => window.multi?.charts.length >= 2 && window.multi.charts.every((c) => c.bars.length > 20), null, { timeout: 30000 });
  await page.locator('.fnc-btn-tools').first().click();
  await page.locator('.fnc-btn-settings').first().click();
  await page.waitForSelector('.fnc-settings-tabs');
};

for (const [name, opts] of [['iphone13', devices['iPhone 13']], ['iphoneSE', devices['iPhone SE']]]) {
  const page = await (await browser.newContext({ ...opts })).newPage();
  await open(page);
  const tab = page.locator('.fnc-settings-tabs .fnc-tab', { hasText: /화면 분할|Layout/ });
  const tabs = page.locator('.fnc-settings-tabs');
  const scrolls = await tabs.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX !== 'visible');
  check(`${name}: the tab row scrolls sideways`, scrolls);
  await tab.scrollIntoViewIfNeeded();
  await tab.tap();
  await page.waitForTimeout(300);
  check(`${name}: 화면 분할 tab open`, (await tab.getAttribute('aria-selected')) === 'true');
  const vw = page.viewportSize().width;
  const seg = await page.locator('.fnc-timelink-seg').boundingBox();
  await page.locator('.fnc-timelink-seg').scrollIntoViewIfNeeded();
  check(`${name}: the four choices fit the width`, seg && seg.x >= 0 && seg.x + seg.width <= vw + 1, seg ? `${Math.round(seg.x)}–${Math.round(seg.x + seg.width)} of ${vw}` : 'none');
  const clipped = await page.locator('.fnc-timelink-seg button').evaluateAll((bs) => bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
  check(`${name}: no choice cut off`, clipped.length === 0, JSON.stringify(clipped));
  check(`${name}: no note text under the choices`, (await page.locator('.fnc-timelink-note').count()) === 0);
  await page.screenshot({ path: `test-results/screens/split-tab-${name}.png` });
  // The i by 시점 연동, tapped: what each choice does opens right under the title.
  await page.locator('.fnc-section-info .fnc-info-btn').tap();
  await page.waitForTimeout(300);
  const help = page.locator('.fnc-help');
  await help.scrollIntoViewIfNeeded();
  const helpBox = await help.boundingBox();
  check(`${name}: tapping i opens what each choice does`, (await help.locator('dt').count()) === 4, `${await help.locator('dt').count()} choices`);
  check(`${name}: …inside the screen`, helpBox && helpBox.x >= 0 && helpBox.x + helpBox.width <= vw + 1, helpBox ? `${Math.round(helpBox.x)}–${Math.round(helpBox.x + helpBox.width)} of ${vw}` : 'none');
  await page.screenshot({ path: `test-results/screens/split-tab-${name}-info.png` });
  await page.locator('.fnc-section-info .fnc-info-btn').tap();
  check(`${name}: tapping i again closes it`, (await page.locator('.fnc-help').count()) === 0);
  await page.context().close();
}

// A computer: hovering a choice shows its own tip.
const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 } })).newPage();
await open(page);
await page.locator('.fnc-settings-tabs .fnc-tab', { hasText: /화면 분할|Layout/ }).click();
await page.locator('.fnc-timelink-seg button').nth(2).hover();
await page.waitForTimeout(900);
const tipText = await page.locator('.fnc-tip.is-on').innerText().catch(() => '');
check('computer: hovering a choice shows its tip', tipText.length > 5, tipText);
await page.screenshot({ path: 'test-results/screens/split-tab-hover.png' });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(fails.length ? `\nFAIL: ${fails.length}` : '\nok');
process.exit(fails.length ? 1 : 0);
