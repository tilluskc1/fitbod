// (#512, D3, owner-approved; changes #430) Today's dock (Preview workout / Short on time or gear?) steps aside
// whenever it would point the wrong way:
// (batch1-1: the dock is always on: Start workout, Resume workout or Train more today.)
// A. A workout is open: the dock reads Resume workout; the resume row also resumes and the hero chip reads
//    In progress. The last card clears the tab bar.
// B. Today's workout is saved: the dock reads Train more today and the hero reads "<name> done" with
//    "N sets logged. Next: …" (design P1: no Done chip). That line stays inside the hero, and the last card on Today clears the tab bar at scroll end.
// C. Next morning: the dock is back with Start workout, and the hero no longer reads done.
// Checked at 360x780, 390x844, 390x650 and 430x932 in Chromium and WebKit. Screenshots only when E2E_SHOTS is set.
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
const server = await preview({ preview: { port: 4512, strictPort: false }, logLevel: 'silent' });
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
    const meta = document.querySelector('.t7-hero__meta')?.getBoundingClientRect();
    return {
      dockShown: Boolean(dock && !dock.hidden && dock.getBoundingClientRect().height > 0),
      lastBottom: last ? Math.round(last.bottom) : null,
      barTop: bar ? Math.round(bar.top) : null,
      chipInHero: Boolean(hero && chip && chip.left >= hero.left - 0.5 && chip.right <= hero.right + 0.5 && chip.bottom <= hero.bottom + 0.5),
      metaInHero: Boolean(hero && meta && meta.left >= hero.left - 0.5 && meta.right <= hero.right + 0.5 && meta.bottom <= hero.bottom + 0.5),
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
    let got = await todayAtEnd(page);
    check(got.dockShown, `${tag}: no dock on a fresh Today`);

    // A. Open workout: the dock reads Resume workout, the row resumes, the chip says In progress.
    await page.locator('.flow-dock').getByRole('button', { name: 'Start workout' }).click();
    await page.waitForSelector('.lg-ex');
    await page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
    await page.getByRole('button', { name: 'Minimize workout' }).click();
    await page.waitForSelector('.t7-hero');
    got = await todayAtEnd(page);
    check(got.dockShown && await page.locator('.flow-dock').getByRole('button', { name: 'Resume workout' }).count() === 1, `${tag} A: the dock does not read Resume workout while a workout is open`);
    check(await page.locator('.rrow__go').count() === 1, `${tag} A: no Resume on the open-workout row`);
    check(/^In progress/.test(await chipText(page)), `${tag} A: chip reads "${await chipText(page)}"`);
    check(got.lastBottom !== null && got.barTop !== null && got.lastBottom <= got.barTop, `${tag} A: last card ends at ${got.lastBottom}, tab bar starts at ${got.barTop}`);
    check(!got.sideways, `${tag} A: Today scrolls sideways`);
    if (shots) {
      await page.screenshot({ path: join(shots, `512-open-end-${where}-${engine}.png`) });
      await toTop(page);
      await page.screenshot({ path: join(shots, `512-open-${where}-${engine}.png`) });
    }

    // B. Finish and save: the done line inside the hero, the last card clear of the tab bar.
    await page.locator('.rrow__go').click();
    await page.waitForSelector('.lg-ex');
    // (P0-3) A session under half its sets is partial and does not read Done: log them all first.
    for (let i = 0; i < 160 && await page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').count(); i += 1) {
      await page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first().click();
      await page.waitForTimeout(30);
    }
    await page.locator('.lg-header .finish-btn, button.lg-go--finish').first().click();
    await page.getByRole('button', { name: 'Save completed work' }).click({ timeout: 2000 }).catch(() => {});
    await page.waitForSelector('.t7-hero, .recap');
    const back = page.getByRole('button', { name: 'Back to Today' });
    if (await back.count()) await back.click();
    await page.waitForSelector('.t7-hero');
    await page.locator('.t7-hero__title', { hasText: / done$/ }).waitFor({ timeout: 3000 }).catch(() => {});
    // (design P1) The Done chip moved into the hero text: "Today", "<Day> done", "N sets logged. Next: <Day> on <Weekday>".
    const heroText = async (part) => squash(await page.locator(`.t7-hero__${part}`).innerText().catch(() => ''));
    const done = `${await heroText('eyebrow')} | ${await heroText('title')} | ${await heroText('meta')}`;
    check(/^Today \| .+ done \| \d+ sets? logged\. Next: \S.*$/.test(done), `${tag} B: hero reads "${done}"`);
    check(await page.locator('.t7-state--done').count() === 0, `${tag} B: the removed Done chip is back`);
    got = await todayAtEnd(page);
    check(got.dockShown && await page.locator('.flow-dock').getByRole('button', { name: 'Train more today' }).count() === 1, `${tag} B: the dock does not read Train more today after today's workout is done`);
    check(got.metaInHero, `${tag} B: the done line spills out of the hero`);
    check(got.lastBottom !== null && got.barTop !== null && got.lastBottom <= got.barTop, `${tag} B: last card ends at ${got.lastBottom}, tab bar starts at ${got.barTop}`);
    check(!got.sideways, `${tag} B: Today scrolls sideways`);
    if (shots) {
      await page.screenshot({ path: join(shots, `512-done-end-${where}-${engine}.png`) });
      await toTop(page);
      await page.screenshot({ path: join(shots, `512-done-${where}-${engine}.png`) });
    }

    // C. Next morning the dock is back and the hero is no longer done.
    await page.clock.setSystemTime(new Date(morning.getTime() + 24 * 3600e3));
    await page.reload();
    await page.waitForSelector('.t7-hero');
    got = await todayAtEnd(page);
    check(got.dockShown, `${tag} C: no dock the next morning`);
    check(await page.locator('.t7-hero__title', { hasText: / done$/ }).count() === 0, `${tag} C: the hero still reads done the next morning`);
    check(await page.locator('.flow-dock').getByRole('button', { name: 'Start workout' }).count() === 1, `${tag} C: the dock has no Start workout`);
    console.log(`${tag}: ok (${done})`);
  } finally {
    await browser.close();
  }
}

try {
  for (const [browserType, engine] of [[chromium, 'chromium'], [webkit, 'webkit']]) {
    for (const [width, height] of [[360, 780], [390, 844], [390, 650], [430, 932]]) await runOne(browserType, engine, width, height);
  }
} finally {
  await server.close();
}
if (failures.length) {
  console.error(`today-done-512: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('today-done-512: pass');
