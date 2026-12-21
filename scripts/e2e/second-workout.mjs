// The second-workout check (#245): finish a real week through the UI, come back a week later, and
// start the same day with last week's loads and the progressed target already there.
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
const server = await preview({ preview: { port: 4179, strictPort: false }, logLevel: 'silent' });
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

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.clock.setFixedTime(day(0));
    await onboard(page);
    const firstDay = await page.locator('.t7-hero__title').innerText();
    // Week 1: the four days of the plan, one a day.
    // (#512) Each new day is a fresh open: Today hides its dock once today's workout is done, and only
    // re-reads the clock when the app comes back to the screen.
    for (const offset of [0, 1, 3, 4]) {
      await page.clock.setFixedTime(day(offset));
      if (offset) {
        await page.reload();
        await page.waitForSelector('.t7-hero');
      }
      await finishWorkout(page);
    }
    const lastWeek = await page.evaluate(() => {
      const { state } = JSON.parse(localStorage.getItem('fitbod-clone-v1'));
      const workout = state.history.find((item) => item.dayIndex === 0) ?? state.history.at(-1);
      const lead = workout.exercises[0];
      return { name: lead.name, done: lead.performed.filter((set) => set.done).length, kg: lead.performed[0].weight };
    });

    // A week later, a cold open.
    await page.clock.setFixedTime(day(7));
    await page.reload();
    await page.waitForSelector('.t7-hero');
    check(await page.locator('.t7-hero__title').innerText() === firstDay, `${where}: the week's first day is up again`);
    const card = (await page.locator('.t7-workout .compare-block').first().innerText()).replace(/\s+/g, ' ');
    // (design P1) "5 sets of 6 at 45 lb total" when every set matches; mixed sets keep "6 · 6 · 5 @ 45 lb total". [, reps, load].
    const load = (label) => ((m) => m && [m[0], m[1] ?? m[2], m[3]])(card.match(new RegExp(`${label} (?:\\d+ sets? of (\\d+)|(\\d+)[\\d · ]*) (?:at|@) ([\\d.]+) lb (?:total|each)`)));
    const last = load('Last session');
    const target = load('Today’s target');
    check(Boolean(last), `${where}: Last session shows the load (${card})`);
    check(Boolean(target), `${where}: the target carries its load (${card})`);

    // Two taps and nothing in between: Start, then set 1's check, with no step and no typing.
    await startWorkout(page);
    await page.waitForSelector('.lg-ex');
    check(await page.getByText(/Suggested start/).count() === 0, `${where}: no suggested start the second time`);
    // (#380) The focus card holds set 1: its "Previous" (S15: the ghost line's "Last time") and its weight input.
    const ghost = (await page.locator('.lg-focus .lg-ghost').first().innerText()).replace(/\s+/g, ' ').trim();
    const row = ghost.match(/Last time (\S+ × \S+)/)?.[1] ?? ghost;
    const weight = (await page.locator('.lg-focus input.lg-cell').first().inputValue()).trim();
    if (last) check(row === `${last[2]} × ${last[1]}`, `${where}: previous is last week's ${last[2]} × ${last[1]} (${row})`);
    if (target) check(weight === target[2], `${where}: set 1 is prefilled with the target's ${target[2]} (${weight})`);
    const log = page.getByRole('button', { name: 'Log set 1' }).first();
    check(await log.isEnabled(), `${where}: set 1 can be logged without typing`);
    await log.click();
    check(await page.getByRole('img', { name: 'Set 1 logged' }).count() === 1, `${where}: set 1 logged`);
    check(errors.length === 0, `${where}: no page errors (${errors.join('; ')})`);
    console.log(`${where}: ${firstDay} again; ${lastWeek.name} last week ${lastWeek.done} sets @ ${lastWeek.kg} kg; card "${card}"; previous "${row}"; set 1 "${weight}"`);
    await page.close();
  }
} finally {
  await browser.close();
  server.httpServer.close();
}

if (failures.length > 0) {
  console.error(`FAIL\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('PASS: second workout starts in 2 taps with last week\'s loads and the progressed target');
