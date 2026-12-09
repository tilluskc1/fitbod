// (P0 review round 2, owner-approved defaults) Hero tap and partial sessions on Today:
// A. Fresh Today: tapping the hero opens the same Preview the dock button opens.
// B. Workout open: tapping the hero resumes it (the logger opens).
// C. Saved with 1 set (under half): the plan day stays on offer, the chip is not Done and the dock reads "Train more today".
// Checked at 390x844, 360x780 and 390x650 in Chromium and WebKit. Screenshots only when E2E_SHOTS is set.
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

const { chromium, webkit } = await loadPlaywright();
const server = await preview({ preview: { port: 4524, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^3\s*days$/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}
const toTop = (page) => page.evaluate(() => { const s = document.querySelector('.flow-screen'); if (s) s.scrollTop = 0; window.scrollTo(0, 0); });
const squash = (s) => s.replace(/\s+/g, ' ').trim();

/** Scrolls Today to its end; reports the dock, the chip and whether the last card clears the tab bar. */
async function todayAtEnd(page) {
  return page.evaluate(async () => {
    const screen = document.querySelector('.flow-screen');
    if (screen) screen.scrollTop = screen.scrollHeight;
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const dock = document.querySelector('.flow-dock');
    const bar = document.querySelector('nav.tabbar')?.getBoundingClientRect();
    const kids = [...(document.querySelector('.today')?.children ?? [])]
      .filter((el) => el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== 'hidden');
    const last = kids.at(-1)?.getBoundingClientRect();
    const hero = document.querySelector('.t7-hero')?.getBoundingClientRect();
    const chip = document.querySelector('.t7-state')?.getBoundingClientRect();
    return {
      dockShown: Boolean(dock && !dock.hidden && dock.getBoundingClientRect().height > 0),
      lastBottom: last ? Math.round(last.bottom) : null,
      barTop: bar ? Math.round(bar.top) : null,
      chipInHero: Boolean(hero && chip && chip.left >= hero.left - 0.5 && chip.right <= hero.right + 0.5 && chip.bottom <= hero.bottom + 0.5),
      sideways: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}
/** The chip's words, without the icon's ligature name. */
const chipText = async (page) => squash(await page.locator('.t7-state').evaluate((el) =>
  [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('')));

async function runOne(browserType, engine, width, height) {
  const where = `${width}x${height}`;
  const tag = `${engine} ${where}`;
  const browser = await browserType.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    const morning = new Date();
    morning.setHours(9, 0, 0, 0);
    await page.clock.install({ time: morning });
    await onboard(page);
    const heroTitle = squash(await page.locator('.t7-hero__title').innerText());

    // A. Hero tap = Preview.
    check(await page.locator('.t7-hero[role="button"]').count() === 1, `${tag} A: the hero is not a button`);
    await page.locator('.t7-hero').click();
    const start = page.getByRole('dialog').getByRole('button', { name: 'Start workout' });
    await start.waitFor({ timeout: 3000 }).catch(() => check(false, `${tag} A: hero tap did not open the preview`));
    if (shots) await page.screenshot({ path: join(shots, `hero-tap-preview-${where}-${engine}.png`) });
    await start.click();
    await page.waitForSelector('.lg-ex');

    // B. Open workout: hero tap resumes.
    await page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
    await page.getByRole('button', { name: 'Minimize workout' }).click();
    await page.waitForSelector('.t7-hero');
    await page.locator('.t7-hero').click();
    await page.waitForSelector('.lg-ex', { timeout: 3000 }).catch(() => check(false, `${tag} B: hero tap did not resume the workout`));

    // C. Save 1 set: partial, so Today offers the same day with "Train more today".
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await page.getByRole('button', { name: 'Save completed work' }).click();
    await page.waitForSelector('.t7-hero, .recap');
    const back = page.getByRole('button', { name: 'Back to Today' });
    if (await back.count()) await back.click();
    await page.waitForSelector('.t7-hero');
    check(await page.locator('.t7-state--done').count() === 0, `${tag} C: a partial session reads Done`);
    check(await page.locator('.flow-dock').getByRole('button', { name: 'Train more today' }).count() === 1, `${tag} C: the dock has no "Train more today"`);
    const after = squash(await page.locator('.t7-hero__title').innerText());
    check(after === heroTitle, `${tag} C: the plan day moved from "${heroTitle}" to "${after}"`);
    check(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), `${tag} C: Today scrolls sideways`);
    if (shots) await page.screenshot({ path: join(shots, `hero-tap-partial-${where}-${engine}.png`) });
  } finally {
    await browser.close();
  }
}

for (const [engine, type] of [['chromium', chromium], ['webkit', webkit]]) {
  for (const [w, h] of [[390, 844], [360, 780], [390, 650]]) await runOne(type, engine, w, h);
}
await server.close();
if (failures.length) {
  console.error(failures.map((f) => `FAIL ${f}`).join('\n'));
  process.exit(1);
}
console.log('hero-tap-partial: all checks passed');
