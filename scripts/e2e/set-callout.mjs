// (S9) The set callout: no line on a first-ever exercise; a week later, logging set 1 shows one line under
// Log that compares it with last time (or a new best), and typing a heavier load reads as a new best.
// E2E_SHOTS=<dir> saves the card at each size.
//
//   npm run e2e        (builds, then runs this against the built app at 390x844 and 360x780)
//
// Uses an installed Playwright (local, global, or NODE_PATH); it is not a project dependency.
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
const SHOTS = process.env.E2E_SHOTS;

// (#430) The centre button is Ask only: a workout starts from Preview workout -> Start workout. A Start
// already on screen (the preview sheet, a switched or adapted day) is used as is.
async function startWorkout(p) {
  const start = p.getByRole('button', { name: 'Start workout' });
  const preview = p.getByRole('button', { name: 'Preview workout' });
  // (#512, D3) Once today's workout is done Today has no dock. A new day shows once the app comes back
  // (it re-reads the clock then); extra work the same day is a described day ("Plan today with me").
  await start.or(preview).or(p.locator('.t7-state--done')).first().waitFor();
  if (!(await start.or(preview).count())) {
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await start.or(preview).first().waitFor({ timeout: 2000 }).catch(() => {});
  }
  if (!(await start.or(preview).count())) {
    // Still done today: the next planned workout is tomorrow's, so come back the next morning.
    const now = await p.evaluate(() => Date.now());
    await p.clock.setFixedTime(new Date(now + 864e5));
    await p.reload();
    await p.waitForSelector('.t7-hero');
    await start.or(preview).first().waitFor();
  }
  if (!(await start.first().isVisible())) {
    await preview.first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor();
  }
  await p.getByRole('button', { name: 'Start workout' }).first().click();
}
const server = await preview({ preview: { port: 4191, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const MONDAY = new Date('2026-11-02T08:00:00');
const day = (n) => new Date(MONDAY.getTime() + n * 864e5);
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: 'lb', exact: true }).click();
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

/** One whole workout: log every set at its prefilled weight (#309), finish, back to Today. */
async function finishWorkout(page) {
  await startWorkout(page);
  await page.waitForSelector('.lg-ex');
  for (let guard = 0; guard < 120; guard += 1) {
    const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first(); // (#522) Log, or Skip rest
    if (!(await log.count())) break;
    await log.click();
  }
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('button', { name: 'Back to Today' }).click();
  await page.waitForSelector('.t7-hero');
}


for (const [engineName, engine] of [['chromium', chromium], ['webkit', webkit]]) {
  let browser;
  try { browser = await engine.launch(); } catch { if (engineName === 'webkit') { console.log('webkit not installed, skipped'); continue; } throw new Error('chromium missing'); }
  try {
    for (const [width, height] of [[390, 844], [360, 780]]) {
      const where = `${engineName} ${width}x${height}`;
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.clock.setFixedTime(day(0));
      await onboard(page);
      // First-ever session: set 1 logged, no callout.
      await startWorkout(page);
      await page.waitForSelector('.lg-ex');
      await page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
      await page.waitForTimeout(300);
      check(await page.locator('.lg-callout').count() === 0, `${where}: no callout on a first-ever exercise`);
      for (let guard = 0; guard < 120; guard += 1) {
        const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first(); // (#522) Log, or Skip rest
        if (!(await log.count())) break;
        await log.click();
      }
      await page.getByRole('button', { name: 'Finish workout' }).click();
      await page.getByRole('button', { name: 'Back to Today' }).click();
      await page.waitForSelector('.t7-hero');
      for (const offset of [1, 3, 4]) {
        await page.clock.setFixedTime(day(offset));
        await finishWorkout(page);
      }
      // Six days after day 0's same workout: its weekday reads.
      await page.clock.setFixedTime(day(6));
      await page.reload();
      await page.waitForSelector('.t7-hero');
      await startWorkout(page);
      await page.waitForSelector('.lg-ex');
      await page.getByRole('button', { name: 'Log set 1' }).first().click();
      const callout = page.locator('.lg-callout');
      await callout.waitFor({ timeout: 300 }).catch(() => {});
      const text = (await callout.count()) ? (await callout.innerText()).trim() : '';
      check(/^New best · |· last (Mon|Tue|Wed|Thu|Fri|Sat|Sun|time) |· same as last /.test(text), `${where}: callout after set 1 (${text})`);
      check(await callout.getAttribute('role') === 'status', `${where}: callout is a status line`);
      const box = await callout.boundingBox();
      check(box !== null && box.x >= 0 && box.x + box.width <= width, `${where}: callout inside the screen`);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      check(!sideways, `${where}: no sideways scroll`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/s9-${engineName}-${width}x${height}.png` });
      // (#522) The callout sits on the rest panel, which holds the card's place: Skip rest brings set 2 back.
      check(await page.locator('.lg-restview .lg-callout').count() === 1, `${where}: the callout is not on the rest panel`);
      await page.locator('button.lg-go').click();
      // Set 2 at the same load is no longer a best: it compares with last time's set 2.
      await page.getByRole('button', { name: 'Log set 2' }).first().click();
      const delta = (await callout.innerText()).trim();
      check(/ · (last|same as last) (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(delta), `${where}: set 2 compares with last time (${delta})`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/s9-delta-${engineName}-${width}x${height}.png` });
      // A heavier set 3 is a new best.
      await page.locator('button.lg-go').click();
      const weight = page.locator('.lg-focus input.lg-cell').first();
      await weight.fill('300');
      await page.locator('.lg-focus input.lg-cell').nth(1).click();
      await page.getByRole('button', { name: 'Log set 3' }).first().click();
      const best = (await callout.innerText()).trim();
      check(/^New best · 300 × \d+$/.test(best), `${where}: heavier set reads as a new best (${best})`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/s9-best-${engineName}-${width}x${height}.png` });
      check(errors.length === 0, `${where}: no page errors (${errors.join('; ')})`);
      console.log(`${where}: "${text}" / "${delta}" / "${best}"`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
server.httpServer.close();

if (failures.length > 0) {
  console.error(`FAIL\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('PASS: set callout compares with last time, none on a first-ever exercise');
