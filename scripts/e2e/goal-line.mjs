// (S8) The goal line: Today and the Coach tab read "Working toward: build muscle · week N", week 1 before any
// workout and week 3 two weeks after the first. E2E_SHOTS=<dir> saves Today (390x844, 360x780, 390x650) and Coach.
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
  await start.or(preview).first().waitFor();
  if (!(await start.first().isVisible())) {
    await preview.first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor();
  }
  await p.getByRole('button', { name: 'Start workout' }).first().click();
}
const server = await preview({ preview: { port: 4193, strictPort: false }, logLevel: 'silent' });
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


const LINE = /^Working toward: build muscle · week (\d+)$/;
for (const [engineName, engine] of [['chromium', chromium], ['webkit', webkit]]) {
  let browser;
  try { browser = await engine.launch(); } catch { if (engineName === 'webkit') { console.log('webkit not installed, skipped'); continue; } throw new Error('chromium missing'); }
  try {
    for (const [width, height] of [[390, 844], [360, 780], [390, 650]]) {
      const where = `${engineName} ${width}x${height}`;
      const page = await browser.newPage({ viewport: { width, height } });
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await page.clock.setFixedTime(day(0));
      await onboard(page);
      const first = (await page.locator('.today__goal').innerText()).trim();
      check(first === 'Working toward: build muscle · week 1', `${where}: week 1 before any workout (${first})`);
      await finishWorkout(page);
      await page.clock.setFixedTime(day(14));
      await page.reload();
      await page.waitForSelector('.t7-hero');
      const today = (await page.locator('.today__goal').innerText()).trim();
      check(today.match(LINE)?.[1] === '3', `${where}: week 3 two weeks on (${today})`);
      const box = await page.locator('.today__goal').boundingBox();
      check(box !== null && box.x >= 0 && box.x + box.width <= width, `${where}: goal line inside the screen`);
      check(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), `${where}: no sideways scroll on Today`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/s8-today-${engineName}-${width}x${height}.png` });
      await page.getByRole('button', { name: 'Coach' }).click();
      const coach = (await page.locator('.page-sub').first().innerText()).trim();
      check(coach === today, `${where}: Coach reads the same line (${coach})`);
      check(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), `${where}: no sideways scroll on Coach`);
      if (SHOTS && height !== 650) await page.screenshot({ path: `${SHOTS}/s8-coach-${engineName}-${width}x${height}.png` });
      check(errors.length === 0, `${where}: no page errors (${errors.join('; ')})`);
      console.log(`${where}: "${first}" then "${today}"; Coach "${coach}"`);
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
console.log('PASS: goal line on Today and Coach, week 1 then week 3');
