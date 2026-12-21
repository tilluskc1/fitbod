// The day-counter check (#271): Today's hero and Plan's Up next say "Day N of M" (plan position),
// never "Slot" and never a "this week" claim; the two always agree, including after workouts on a
// Saturday and a reload on Sunday; Train never says "slot". 390x844 and 360x780.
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

// (#430) The centre button is Ask only: a workout starts from Preview workout -> Start workout. A Start
// already on screen (the preview sheet, a switched or adapted day) is used as is.
async function startWorkout(p) {
  const start = p.getByRole('button', { name: 'Start workout' });
  const preview = p.getByRole('button', { name: 'Preview workout' });
  // (#512, D3) Once today's workout is done Today has no dock. A new day shows once the app comes back
  // (it re-reads the clock then); extra work the same day is a described day ("Plan today with me").
  await start.or(preview).or(p.locator('.t7-hero__title', { hasText: / done$/ })).first().waitFor();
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
const server = await preview({ preview: { port: 4189, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const counterOf = (text) => text.match(/\bDay (\d+) of (\d+)\b/i)?.slice(1).join('/') ?? null;
const SAT = new Date('2026-11-07T09:00:00');
const SUN = new Date('2026-11-08T09:00:00');

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: /^4\s*days$/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}

/** One whole workout, back on Today. */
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

/**
 * Today's hero carries the day counter and names the same day Plan's Today row does; neither claims
 * "this week". (#297 moved the counter off Plan's rows, which now read Today / Next / Then.)
 */
async function heroMatchesPlan(page, where) {
  await page.waitForSelector('.t7-hero');
  const hero = await page.locator('.t7-hero').innerText();
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await page.waitForSelector('.plan-row--today');
  const planToday = (await page.locator('.plan-row--today .plan-row__name').innerText()).trim();
  const plan = await page.locator('body').innerText();
  // (design P1) A done day's hero reads "<Day> done" and "N sets logged. Next: <Day> on <Weekday>" in place of the counter.
  const doneHero = / done\n/.test(hero);
  check(doneHero ? !counterOf(hero) && /\bNext: \S/.test(hero) : counterOf(hero), `${where}: hero lacks a day counter ("${hero.replace(/\n/g, ' | ')}")`);
  check(planToday && hero.includes(planToday), `${where}: hero "${hero.replace(/\n/g, ' | ')}" does not name Plan Today "${planToday}"`);
  // #476's own "Up next" card is sentence case ("Up next" on the week's tomorrow entry), never the
  // old shouted "UP NEXT" counter leftover (#297) this check guards against, so matching stays
  // case-sensitive here.
  check(!/\bDay \d+ of \d+ this week/i.test(hero + plan) && !/UP NEXT/.test(plan), `${where}: the counter claims "this week" or UP NEXT lingers`);
  await page.getByRole('button', { name: 'Today', exact: true }).click();
}

const noSlot = (text, where) => check(!/\bslots?\b/i.test(text), `${where} says "slot": ${text.match(/.{0,30}\bslots?\b.{0,30}/i)?.[0]}`);

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const page = await browser.newPage({ viewport: { width, height } });
    await onboard(page);

    const hero = await page.locator('.t7-hero').innerText();
    check(/Day 1 of 4(?! this week)/.test(hero), `${where}: Today hero lacks "Day 1 of 4": ${hero.replace(/\n/g, ' | ')}`);
    noSlot(await page.locator('body').innerText(), `${where} Today`);
    if (shots) await page.screenshot({ path: join(shots, `271-today-${where}.png`) });

    await page.getByRole('button', { name: 'Plan', exact: true }).click();
    await page.waitForSelector('.plan-row--today');
    const plan = await page.locator('body').innerText();
    // (#297) Plan reads Today / Next / Then with plain-word focus, no "DAY n OF m" counter and no
    // shouted "UP NEXT" (case-sensitive: #476's own sentence-case "Up next" card is not this).
    check(/Today[\s\S]*Next[\s\S]*Then/.test(plan) && !/DAY \d+ OF/i.test(plan) && !/UP NEXT/.test(plan), `${where}: Plan still shows the old day-counter rows`);
    noSlot(plan, `${where} Plan`);
    if (shots) await page.screenshot({ path: join(shots, `271-plan-${where}.png`) });

    // Skip today: the counter moves on and the notice never says "slot".
    await page.getByRole('button', { name: 'Today', exact: true }).click();
    await page.getByRole('button', { name: 'Skip this session' }).click();
    await page.waitForFunction(() => document.querySelector('.t7-hero')?.textContent?.includes('Day 2 of 4'), null, { timeout: 4000 }).catch(() => {});
    check((await page.locator('.t7-hero').innerText()).includes('Day 2 of 4'), `${where}: counter did not move to day 2 after a skip`);
    noSlot(await page.locator('body').innerText(), `${where} Today after skip`);
    if (shots) await page.screenshot({ path: join(shots, `271-today-after-skip-${where}.png`) });

    await startWorkout(page);
    await page.waitForSelector('.lg-ex');
    noSlot(await page.locator('body').innerText(), `${where} Train`);
    await page.close();

    // Calendar vs plan: workouts on Friday and Saturday, reopen on Sunday (a new week starts Sunday).
    // (#512) Not two on Saturday: once a day is done Today has no dock for a second planned workout.
    const cal = await browser.newPage({ viewport: { width, height } });
    await cal.clock.setFixedTime(new Date(SAT.getTime() - 864e5));
    await onboard(cal);
    await finishWorkout(cal);
    await cal.clock.setFixedTime(SAT);
    await cal.reload();
    await cal.waitForSelector('.t7-hero');
    await finishWorkout(cal);
    await heroMatchesPlan(cal, `${where} Saturday after two workouts`);
    await cal.clock.setFixedTime(SUN);
    await cal.reload();
    await cal.waitForSelector('.t7-hero');
    await heroMatchesPlan(cal, `${where} Sunday`);
    if (shots) await cal.screenshot({ path: join(shots, `271-sunday-${where}.png`) });
    await cal.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`day-counter: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('day-counter: pass at 390x844 and 360x780');
