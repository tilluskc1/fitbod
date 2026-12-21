// Body weight and measurements (#520, S13), 390x844 and 360x780 under a fixed local-noon clock (lessons 35, 57).
// Seeds the mockup's seven weekly weigh-ins (Oct 20 to Dec 1, 185.0 to 182.4 lb) and walks: the Monday check-in,
// Skip this week, an lb/in entry saved from the check-in, the Progress trend, a typed entry that replaces today's,
// a kg/cm entry with an out-of-range measurement refused, the one-entry state and the no-entry state. Checks no
// sideways scroll. E2E_SHOTS=<dir> saves 520-<state>-<size>.png.
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { preview } from 'vite';

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    try {
      const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
      return createRequire(join(root, 'noop.js'))('playwright');
    } catch {
      console.error('Playwright is not installed. Install it (npm i -g playwright) and run again.');
      process.exit(2);
    }
  }
}

const { chromium } = await loadPlaywright();
const server = await preview({ preview: { port: 4190, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const KEY = 'fitbod-clone-v1';
const KG_PER_LB = 0.45359237;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

/** Monday Dec 7 2026, local noon: last week's weigh-in (Dec 1) is "Last week". */
const NOW = new Date(2026, 11, 7, 12, 0, 0, 0);
const WEEKS = [[10, 20, 185.0], [10, 27, 184.4], [11, 3, 183.8], [11, 10, 182.8], [11, 17, 183.4], [11, 24, 182.8], [12, 1, 182.4]];
const LOG = WEEKS.map(([m, d, lb], index) => ({
  id: `seed-${index}`, date: new Date(2026, m - 1, d, 8, 0, 0).toISOString(), weightKg: Math.round(lb * KG_PER_LB * 1000) / 1000,
}));

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: /^3\s*days$/ }).click();
  await page.getByRole('button', { name: '60 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'At a gym' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}

/** Replace the body log (undefined removes it), the skip marker and the unit, then reload under the fixed clock. */
async function seed(page, { log, unit }) {
  await page.evaluate(({ key, log, unit }) => {
    const saved = JSON.parse(localStorage.getItem(key));
    if (log) saved.state.bodyLog = log; else delete saved.state.bodyLog;
    delete saved.state.bodyPromptSkippedWeek;
    saved.state.profile.unit = unit;
    saved.state.current = null;
    localStorage.setItem(key, JSON.stringify(saved));
  }, { key: KEY, log, unit });
  await page.reload();
  await page.waitForSelector('.t7-hero');
}

const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).state, KEY);
const squash = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

async function sideways(page, at) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(wide <= 0, `${at}: the page scrolls sideways by ${wide}px`);
}

async function shot(page, name) {
  if (!shots) return;
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
    .map((animation) => animation.finished.catch(() => {}))));
  await page.screenshot({ path: join(shots, name) });
}

const tab = (page, name) => page.getByRole('button', { name, exact: true }).click();
const sheet = (page) => page.getByRole('dialog', { name: "This week's numbers" });

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.clock.setFixedTime(NOW);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await onboard(page);

    // 1. The Monday check-in, below the week cards, with last week's weight.
    await seed(page, { log: LOG, unit: 'lb' });
    const card = page.getByRole('region', { name: 'Weekly check-in' });
    check(await card.count() === 1, `${where}: no Weekly check-in on Monday`);
    const copy = squash(await card.textContent());
    check(copy.includes('Add your weight. Waist, chest and arm are optional. Last week: 182.4 lb.'), `${where}: check-in copy "${copy}"`);
    await sideways(page, `${where} today-prompt`);
    await card.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot(page, `520-today-prompt-${where}.png`);

    // 2. Skip this week: gone, and still gone after a reload; nothing is logged.
    await card.getByRole('button', { name: 'Skip this week' }).click();
    check(await card.count() === 0, `${where}: the check-in stays after Skip`);
    await page.reload();
    await page.waitForSelector('.t7-hero');
    check(await card.count() === 0, `${where}: the check-in comes back after a reload in a skipped week`);
    const skipped = await stored(page);
    check(skipped.bodyPromptSkippedWeek === '2026-12-07', `${where}: skip marker ${skipped.bodyPromptSkippedWeek}`);
    check(skipped.bodyLog.length === 7, `${where}: Skip changed the log`);

    // 3. lb / in entry from the check-in: prefilled 182.4, step up once (0.2 lb), a waist, save.
    await seed(page, { log: LOG, unit: 'lb' });
    await card.getByRole('button', { name: "Add this week's numbers" }).click();
    const dialog = sheet(page);
    await dialog.waitFor();
    const value = dialog.locator('.body-stp__v');
    check(squash(await value.textContent()).startsWith('182.4'), `${where}: weight not prefilled with 182.4 (${await value.textContent()})`);
    check(squash(await dialog.textContent()).includes('Last week 182.4 lb'), `${where}: no last-week line in the sheet`);
    // (design P1) Empty measurement boxes show only the unit, no dash placeholder.
    check(await dialog.locator('.body-inp input').count() === 3 && (await dialog.locator('.body-inp input').evaluateAll((els) => els.every((i) => i.value === '' && i.placeholder === ''))), `${where}: measurements not empty`);
    check(squash(await dialog.locator('.body-grp').textContent()).includes('in'), `${where}: measurements not in inches`);
    await sideways(page, `${where} entry-lb-in`);
    await dialog.getByRole('button', { name: 'Weight up 0.2 lb' }).click();
    check(squash(await value.textContent()).startsWith('182.6'), `${where}: + did not step 0.2 lb`);
    await dialog.getByLabel(/^Waist/).fill('33.5');
    await shot(page, `520-entry-lb-in-${where}.png`);
    await dialog.getByRole('button', { name: 'Save' }).click();
    check(await dialog.count() === 0, `${where}: the sheet stays open after Save`);
    check(await card.count() === 0, `${where}: the check-in stays after a weigh-in this week`);
    let state = await stored(page);
    const saved = state.bodyLog.at(-1);
    check(state.bodyLog.length === 8 && Math.abs(saved.weightKg - 182.6 * KG_PER_LB) < 0.001, `${where}: saved ${JSON.stringify(saved)}`);
    check(saved.waistCm === 85.09 && !('chestCm' in saved) && !('armCm' in saved), `${where}: measurements stored ${JSON.stringify(saved)}`);

    // 4. Progress trend.
    await tab(page, 'Progress');
    const trend = page.getByRole('region', { name: 'Body trend' });
    await trend.waitFor();
    const trendText = squash(await trend.textContent());
    check(trendText.includes('182.6') && trendText.includes('lb · Dec 7'), `${where}: trend latest "${trendText}"`);
    check(trendText.includes('2.4 lb lower than Oct 20 · 8 weigh-ins'), `${where}: trend change "${trendText}"`);
    const chartLabel = await trend.getByRole('img').getAttribute('aria-label');
    check(chartLabel === 'Weight, 8 weigh-ins from Oct 20 to Dec 7: 185.0 to 182.6 pounds, range 182.4 to 185.0', `${where}: chart label "${chartLabel}"`);
    check(await trend.locator('circle').count() === 8, `${where}: chart dots`);
    check(await trend.getByRole('button', { name: 'Chest' }).isDisabled(), `${where}: Chest enabled with no chest data`);
    await trend.getByRole('button', { name: 'Waist' }).click();
    check(squash(await trend.textContent()).includes('Log a second measurement to see a trend.'), `${where}: one waist entry copy`);
    check(squash(await trend.locator('.body-tr__hero').textContent()).includes('33.5'), `${where}: waist latest`);
    await trend.getByRole('button', { name: 'Weight' }).click();
    await sideways(page, `${where} progress-trend`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, `520-progress-trend-${where}.png`);

    // 5. Typed entry from Progress replaces today's entry: 181.8 via the number pad.
    await page.getByRole('button', { name: "Add this week's numbers" }).click();
    await dialog.waitFor();
    check(squash(await value.textContent()).startsWith('182.6'), `${where}: same-day entry not prefilled`);
    check(await dialog.getByLabel(/^Waist/).inputValue() === '33.5', `${where}: same-day waist not prefilled`);
    await value.click();
    const pad = dialog.getByRole('group', { name: 'Number pad' });
    for (const key of ['1', '8', '1', 'Decimal point', '8']) await pad.getByRole('button', { name: key, exact: true }).click();
    const typed = dialog.getByRole('textbox', { name: 'Body weight in lb, typing' });
    check(await typed.getAttribute('inputmode') === 'decimal', `${where}: typing box has no decimal inputmode`);
    check(squash(await typed.textContent()) === '181.8lb', `${where}: typed "${await typed.textContent()}"`);
    check(squash(await dialog.textContent()).includes('Last week 182.4 lb · 0.6 lb lower'), `${where}: typed diff line`);
    await sideways(page, `${where} entry-typing`);
    await shot(page, `520-entry-typing-${where}.png`);
    // Out of range is refused with a plain message.
    await typed.focus();
    for (const key of ['Backspace', 'Backspace', 'Backspace', 'Backspace', 'Backspace', '5', '0']) await page.keyboard.press(key);
    await dialog.getByRole('button', { name: 'Done' }).click();
    check(squash(await dialog.getByRole('alert').textContent()) === 'Enter a weight between 66.2 and 661.3 lb.', `${where}: low weight message`);
    await typed.focus();
    for (const key of ['Backspace', 'Backspace', '1', '8', '1', '.', '8']) await page.keyboard.press(key);
    await dialog.getByRole('button', { name: 'Done' }).click();
    check(squash(await value.textContent()).startsWith('181.8'), `${where}: Done did not set 181.8`);
    await dialog.getByRole('button', { name: 'Save' }).click();
    state = await stored(page);
    check(state.bodyLog.length === 8, `${where}: same-day save added an entry (${state.bodyLog.length})`);
    check(Math.abs(state.bodyLog.at(-1).weightKg - 181.8 * KG_PER_LB) < 0.001, `${where}: typed weight stored ${state.bodyLog.at(-1).weightKg}`);
    check(squash(await trend.textContent()).includes('181.8'), `${where}: trend not updated to 181.8`);

    // 6. kg / cm: the same stored entries read in kg; 0.1 kg step; a chest out of range is refused.
    await seed(page, { log: LOG, unit: 'kg' });
    await tab(page, 'Progress');
    check(squash(await trend.textContent()).includes('82.7') && squash(await trend.textContent()).includes('kg · Dec 1'), `${where}: kg trend`);
    await page.getByRole('button', { name: "Add this week's numbers" }).click();
    await dialog.waitFor();
    check(squash(await value.textContent()).startsWith('82.7'), `${where}: kg prefill`);
    await dialog.getByRole('button', { name: 'Weight down 0.1 kg' }).click();
    check(squash(await value.textContent()).startsWith('82.6'), `${where}: - did not step 0.1 kg`);
    check(squash(await dialog.locator('.body-grp').textContent()).includes('cm'), `${where}: measurements not in cm`);
    await dialog.getByLabel(/^Waist/).fill('85');
    await dialog.getByLabel(/^Chest/).fill('102');
    await dialog.getByLabel(/^Upper arm/).fill('37.5');
    await sideways(page, `${where} entry-kg-cm`);
    await shot(page, `520-entry-kg-cm-${where}.png`);
    await dialog.getByLabel(/^Chest/).fill('300');
    await dialog.getByRole('button', { name: 'Save' }).click();
    check(squash(await dialog.getByRole('alert').textContent()) === 'Enter a chest between 10 and 250 cm, or leave it empty.', `${where}: chest bounds message`);
    check((await stored(page)).bodyLog.length === 7, `${where}: an out-of-range entry was saved`);
    await dialog.getByLabel(/^Chest/).fill('102');
    await dialog.getByRole('button', { name: 'Save' }).click();
    const kgEntry = (await stored(page)).bodyLog.at(-1);
    check(kgEntry.weightKg === 82.6 && kgEntry.waistCm === 85 && kgEntry.chestCm === 102 && kgEntry.armCm === 37.5, `${where}: kg entry ${JSON.stringify(kgEntry)}`);

    // 7. One entry: the value and the plain line, no chart.
    await seed(page, { log: [LOG.at(-1)], unit: 'lb' });
    await tab(page, 'Progress');
    const one = squash(await trend.textContent());
    check(one.includes('182.4') && one.includes('Log a second weigh-in to see a trend. One a week is enough.'), `${where}: one-entry copy "${one}"`);
    check(await trend.locator('svg[role="img"]').count() === 0, `${where}: a chart with one entry`);
    await sideways(page, `${where} progress-empty`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, `520-progress-empty-${where}.png`);

    // 8. No entry: no trend card, only the quiet Add button.
    await seed(page, { log: undefined, unit: 'lb' });
    await tab(page, 'Progress');
    check(await trend.count() === 0, `${where}: a trend card with no entries`);
    check(await page.getByRole('button', { name: "Add this week's numbers" }).count() === 1, `${where}: no Add button with no entries`);
    await sideways(page, `${where} progress-none`);
    await shot(page, `520-progress-none-${where}.png`);
    await tab(page, 'Today');
    check(await card.count() === 1, `${where}: no check-in with no entries`);
    check(!squash(await card.textContent()).includes('Last week'), `${where}: a last-week line with no entries`);

    await context.close();
  }
} finally {
  await browser.close();
  await server.httpServer.close();
}

if (failures.length) {
  console.error(`measurements-520: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('measurements-520: ok');
