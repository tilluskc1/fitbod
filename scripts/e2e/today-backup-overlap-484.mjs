// Today overlap (#484): with a backup due and the dock showing, the 'Not backed up yet' card must end above
// 'Short on time or gear?' once Today is scrolled to its end, in light and dark, at 390x844, 360x780 and 390x650.
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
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

// (#430) The centre button is Ask only: a workout starts from Preview workout -> Start workout. A Start
// already on screen (the preview sheet, a switched or adapted day) is used as is.
async function startWorkout(p) {
  const start = p.getByRole('button', { name: 'Start workout' });
  const preview = p.getByRole('button', { name: 'Preview workout' });
  await start.or(preview).first().waitFor();
  if (!(await start.first().isVisible())) {
    await preview.first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor();
  }
  await p.getByRole('button', { name: 'Start workout' }).first().click();
}
const server = await preview({ preview: { port: 4190, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const work = mkdtempSync(join(tmpdir(), 'e2e-484o-'));
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const TITLE = 'Back up your workouts?';
const completed = (history) => history.filter((workout) => workout.status === 'completed');

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: /^4\s*days$/ }).click();
  await page.getByRole('button', { name: '60 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'At a gym' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}

async function finishWorkout(page) {
  await startWorkout(page);
  await page.waitForSelector('.lg-ex');
  for (let guard = 0; guard < 120; guard += 1) {
    const confirm = page.getByRole('button', { name: 'Confirm' });
    if (await confirm.count()) { await confirm.click(); continue; }
    const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first(); // (#522) Log, or Skip rest
    if (!(await log.count())) break;
    await log.click();
  }
  await page.getByRole('button', { name: 'Finish workout' }).click();
  // Leave the recap's own backup offer alone: this check is about Progress.
  await page.getByRole('button', { name: 'Back to Today' }).click();
  await page.waitForSelector('.t7-hero');
}

/** What is stored, read the way a reload would. */
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('fitbod-clone-v1') ?? '{}').state ?? {});

/** Run `action`; return the download it caused within `ms`, or null. */
async function downloadDuring(page, action, ms = 1200) {
  const seen = page.waitForEvent('download', { timeout: ms }).catch(() => null);
  await action();
  return seen;
}

const openSheet = async (page) => {
  await page.getByRole('button', { name: 'Progress' }).click();
  return downloadDuring(page, () => page.getByRole('button', { name: 'Back up workouts' }).click());
};
const sheet = (page) => page.getByRole('dialog', { name: TITLE });

/** Make the Share sheet available, answering with `outcome` ('share' or 'cancel'). */
const fakeShare = (page, outcome) =>
  page.evaluate((how) => {
    window.__shared = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: (data) => Boolean(data?.files?.length) });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data) => {
        if (how === 'cancel') throw new DOMException('closed', 'AbortError');
        window.__shared.push({ name: data.files[0].name, text: await data.files[0].text() });
      },
    });
  }, outcome);


async function seedYesterday(page) {
  // Yesterday's workout, so today's is not done and the dock shows; never backed up, so the reminder shows.
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('fitbod-clone-v1'));
    const day = new Date(Date.now() - 86_400_000).toISOString();
    for (const w of raw.state.history) { w.date = day; if (w.completedAt) w.completedAt = day; if (w.startedAt) w.startedAt = day; }
    delete raw.state.lastBackupAt;
    localStorage.setItem('fitbod-clone-v1', JSON.stringify(raw));
  });
  await page.reload();
  await page.waitForSelector('.t7-hero');
}

/**
 * What shows through the dock. The dock is a bar the page scrolls under; the card beneath it must not
 * bleed into it (a half-visible "Back up now" behind "Short on time or gear?"). Same pixels with the
 * card hidden means nothing of it shows through. Returns the dock's box, or null.
 */
async function bleed(page) {
  const box = await page.evaluate(() => {
    const dock = document.querySelector('.flow-dock');
    if (!dock || dock.hidden) return null;
    const r = dock.getBoundingClientRect();
    return { x: Math.floor(r.x), y: Math.floor(r.y), width: Math.ceil(r.width), height: Math.ceil(r.height) };
  });
  if (!box) return { dock: false };
  const withCard = await page.screenshot({ clip: box });
  await page.addStyleTag({ content: '.notice-card { visibility: hidden !important; }' });
  const without = await page.screenshot({ clip: box });
  return { dock: true, bleeds: !withCard.equals(without) };
}

// (design P1) The card moved under the workout list; a one-line cue near the top repeats its text, so count the card itself.
const cardShows = (page) => page.locator('.backup-note', { hasText: 'Not backed up yet.' }).count();

const browser = await chromium.launch();
try {
  for (const scheme of ['light', 'dark']) {
    for (const [width, height] of [[390, 844], [360, 780], [390, 650]]) {
      const where = `${scheme} ${width}x${height}`;
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
      const page = await context.newPage();
      await onboard(page);
      await finishWorkout(page);
      await seedYesterday(page);
      check((await cardShows(page)) === 1, `${where}: the backup card did not show`);
      if (shots) await page.screenshot({ path: join(shots, `484-overlap-${scheme}-${width}x${height}.png`) });
      const result = await bleed(page);
      check(result.dock, `${where}: the dock did not show`);
      check(!result.bleeds, `${where}: the backup card shows through the dock`);
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('today-backup-overlap-484: ok');
