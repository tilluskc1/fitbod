// Ad-hoc screenshot capture for #477 (not part of `npm run e2e` — the behaviour it shows is
// already covered by scripts/e2e/equipment-overlap-477.mjs, data-on-phone.mjs, end-workout.mjs and
// usage-events.mjs). Run after `npm run build`:
//
//   E2E_SHOTS=/tmp/477-shots node scripts/e2e/screens-477.mjs
//
// Captures, at 390x844 and 360x780:
//   477-backup-date-{where}.png     BackupSheet showing a real "Last backup: <date>" line
//   477-restore-splash-{where}.png  the splash restore confirm card
//   477-restore-settings-{where}.png  the Settings restore confirm card
import { execSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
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
const server = await preview({ preview: { port: 4197, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
if (!shots) {
  console.error('Set E2E_SHOTS=<dir> to capture screenshots.');
  process.exit(2);
}
const work = mkdtempSync(join(tmpdir(), 'e2e-477-shots-'));

// (#430) The centre button is Ask only: a workout starts from Preview workout -> Start workout.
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

/** One completed workout, back on Today. */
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
  await page.getByRole('button', { name: 'Back to Today' }).click();
  await page.waitForSelector('.t7-hero');
}

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^4\s*days$/ }).click();
  await page.getByRole('button', { name: '60 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'At a gym' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;

    // 1. BackupSheet with a real last-backup date (#477 fix 2).
    const ctx1 = await browser.newContext({ viewport: { width, height } });
    const page1 = await ctx1.newPage();
    await onboard(page1);
    await finishWorkout(page1);
    await page1.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('fitbod-clone-v1'));
      raw.state.lastBackupAt = '2026-11-02T08:00:00.000Z';
      localStorage.setItem('fitbod-clone-v1', JSON.stringify(raw));
    });
    await page1.reload();
    await page1.waitForSelector('.t7-hero');
    await page1.getByRole('button', { name: 'Progress' }).click();
    await page1.getByRole('button', { name: 'Back up workouts' }).click();
    await page1.getByRole('dialog', { name: 'Back up your workouts?' }).waitFor();
    await page1.waitForTimeout(400); // let the sheet's open transition settle before the shot
    await page1.screenshot({ path: join(shots, `477-backup-date-${where}.png`) });
    await ctx1.close();

    // 2. The splash restore confirm card (#477 fix 3, entry point A).
    const file = join(work, `backup-${where}.json`);
    const ctx2 = await browser.newContext({ viewport: { width, height } });
    const page2 = await ctx2.newPage();
    await onboard(page2);
    const [download] = await Promise.all([
      page2.waitForEvent('download'),
      page2.getByRole('button', { name: 'Open profile and settings' }).click().then(() =>
        page2.getByRole('button', { name: 'Back up now' }).click()),
    ]);
    await download.saveAs(file);
    await ctx2.close();

    const ctx3 = await browser.newContext({ viewport: { width, height } });
    await ctx3.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    const page3 = await ctx3.newPage();
    await page3.goto(url);
    await page3.getByText('Starting fresh? If you used the browser before, restore your backup here.').waitFor();
    await page3.locator('.splash__restore input[type=file]').setInputFiles(file);
    await page3.getByRole('dialog', { name: /^Restore/ }).waitFor();
    await page3.waitForTimeout(400); // let the sheet's open transition settle before the shot
    await page3.screenshot({ path: join(shots, `477-restore-splash-${where}.png`) });
    await ctx3.close();

    // 3. The Settings restore confirm card (#477 fix 3, entry point B).
    const ctx4 = await browser.newContext({ viewport: { width, height } });
    const page4 = await ctx4.newPage();
    await onboard(page4);
    await page4.getByRole('button', { name: 'Open profile and settings' }).click();
    await page4.locator('.settings-row input[type=file]').setInputFiles(file);
    await page4.getByRole('dialog', { name: /^Restore/ }).waitFor();
    await page4.waitForTimeout(400); // let the sheet's open transition settle before the shot
    await page4.screenshot({ path: join(shots, `477-restore-settings-${where}.png`) });
    await page4.getByRole('button', { name: 'Cancel' }).click();
    await ctx4.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(`477 screenshots saved to ${shots}`);
