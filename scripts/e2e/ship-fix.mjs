// (ship-fix, audit 2026-12-20) Checks the visible fixes on a built app at 390x844, 360x780 and 390x650:
// A. the first screen explains the product, keeps Get started on screen and says nothing false about privacy;
// B. a 40-character name with no spaces stays inside Today at 360px;
// C. the coach answers questions from local data (typed in the planner, and in the centre Ask) and says plainly
//    what it cannot do, never building a day from gibberish;
// D. a first workout: 1000 reps is refused and never copied to the later sets, and the "Workout saved." toast
//    does not cover "Back up now".
// Screenshots only when E2E_SHOTS is set.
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
const server = await preview({ preview: { port: 4531, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const squash = (s) => s.replace(/\s+/g, ' ').trim();
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

async function onboard(page, name) {
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill(name);
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^3\s*days$/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}

async function runOne(width, height) {
  const tag = `${width}x${height}`;
  const browser = await chromium.launch();
  try {
    // The mic is out of the picture: Ask opens its typed sheet, the same path a phone without voice takes.
    const context = await browser.newContext({ viewport: { width, height } });
    await context.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
    const page = await context.newPage();
    await page.goto(url);

    // A. First screen.
    await page.waitForSelector('.splash__steps');
    const splashText = squash(await page.locator('.splash').innerText());
    check(/strength coach for your phone/i.test(splashText), `${tag} A: no plain description of the product`);
    check((await page.locator('.splash__steps li').count()) === 3, `${tag} A: not three steps`);
    check(!/nothing leaves/i.test(splashText) && !/full-body program/i.test(splashText), `${tag} A: an old false line is back`);
    check(/only anonymous usage counts are sent/.test(splashText), `${tag} A: the privacy line is missing`);
    check(/Privacy/.test(splashText) && /Terms/.test(splashText), `${tag} A: Privacy and Terms links are missing`);
    const start = await page.getByRole('button', { name: 'Get started' }).boundingBox();
    check(Boolean(start) && start.y + start.height <= height, `${tag} A: Get started is below the fold (${start?.y + start?.height} > ${height})`);
    const copy = await page.locator('.splash__copy').boundingBox();
    check(Boolean(copy) && copy.y >= 0, `${tag} A: the headline is cut off at the top (${copy?.y})`);
    check(!(await sideways(page)), `${tag} A: the first screen scrolls sideways`);
    if (shots) await page.screenshot({ path: join(shots, `ship-fix-splash-${tag}.png`) });

    // B. A 40-character name with no spaces.
    await onboard(page, 'A'.repeat(40));
    check(!(await sideways(page)), `${tag} B: Today scrolls sideways with a 40-character name`);
    const name = await page.locator('.today__name').boundingBox();
    check(Boolean(name) && name.x >= 0 && name.x + name.width <= width + 0.5, `${tag} B: the name runs off the screen (${name?.x} + ${name?.width})`);
    if (shots) await page.screenshot({ path: join(shots, `ship-fix-longname-${tag}.png`) });

    // C. The coach: typed in "Or just tell me".
    const ask = async (text) => {
      await page.getByRole('button', { name: /Plan today with me/ }).first().click();
      await page.locator('#tt-say').fill(text);
      await page.getByRole('button', { name: 'Plan from what I said' }).click();
      await page.waitForSelector('[aria-label="Coach answer"]', { timeout: 3000 });
      return squash(await page.locator('[aria-label="Coach answer"]').innerText());
    };
    let reply = await ask('how much did I bench last time?');
    check(/No Barbell Bench Press logged yet/.test(reply), `${tag} C: bench question: ${reply}`);
    if (shots) await page.screenshot({ path: join(shots, `ship-fix-coach-bench-${tag}.png`) });
    await page.getByRole('button', { name: 'Done' }).click();
    reply = await ask('asdf qwerty');
    check(/I can't answer that/.test(reply) && /no AI chat connected/.test(reply), `${tag} C: gibberish: ${reply}`);
    if (shots) await page.screenshot({ path: join(shots, `ship-fix-coach-unsure-${tag}.png`) });
    await page.getByRole('button', { name: 'Done' }).click();
    reply = await ask('what should I train today?');
    check(/Today's plan: Push/.test(reply) && /Barbell Bench Press/.test(reply), `${tag} C: today's plan: ${reply}`);
    await page.getByRole('button', { name: 'Done' }).click();
    reply = await ask('swap squats, my knee hurts');
    check(/not pain/.test(reply) && /choose Replace/i.test(reply), `${tag} C: swap + pain: ${reply}`);
    await page.getByRole('button', { name: 'Done' }).click();
    // A plan request still builds a day.
    await page.getByRole('button', { name: /Plan today with me/ }).first().click();
    await page.locator('#tt-say').fill('20 min, legs are sore');
    await page.getByRole('button', { name: 'Plan from what I said' }).click();
    await page.waitForSelector('[aria-label="Today\'s workout preview"]', { timeout: 3000 }).catch(() => check(false, `${tag} C: a plan request no longer builds a day`));
    await page.getByRole('button', { name: 'Change answers' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();

    // The centre Ask, typed.
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await page.getByLabel('Tell me what you want to do').fill('what should I train today?');
    await page.getByRole('button', { name: /Preview workout/ }).click();
    await page.waitForSelector('[aria-label="Coach answer"]', { timeout: 3000 }).catch(() => check(false, `${tag} C: the centre Ask did not answer`));
    await page.getByRole('button', { name: 'Done' }).click();

    // D. 1000 reps is refused, and never copied to the later sets.
    await page.getByRole('button', { name: 'Start workout' }).click();
    await page.waitForSelector('.lg-ex');
    const reps = page.getByLabel(/^Set 1 reps$/);
    await reps.click();
    await reps.fill('1000');
    check((await reps.inputValue()) !== '1000', `${tag} D: 1000 reps was accepted (${await reps.inputValue()})`);
    await reps.fill('0');
    await reps.blur();
    check(await page.getByRole('button', { name: 'Log set 1' }).isDisabled(), `${tag} D: a set can be logged at 0 reps`);
    await reps.fill('8');
    await reps.blur();
    await page.getByRole('button', { name: 'Log set 1' }).dblclick({ delay: 12 });
    check(await page.getByRole('button', { name: /^Skip rest, start set 2/ }).isVisible(), `${tag} D: a second touch on Log skipped rest`);
    const body = squash(await page.locator('body').innerText());
    check(!/× 1000/.test(body), `${tag} D: 1000 reps shows on the logger`);

    // Finish the whole workout: the "Workout saved." toast must not cover "Back up now".
    for (let guard = 0; guard < 120; guard += 1) {
      const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first();
      if (!(await log.count())) break;
      await log.click();
    }
    await page.getByRole('button', { name: 'Finish workout' }).click();
    await page.waitForSelector('.done-toast');
    await page.waitForSelector('.recap-backup');
    const covered = await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const toast = document.querySelector('.done-toast__pill')?.getBoundingClientRect();
      const button = [...document.querySelectorAll('.recap-backup button')].find((el) => /Back up now/.test(el.textContent ?? ''))?.getBoundingClientRect();
      if (!toast || !button) return null;
      const overlap = toast.left < button.right && toast.right > button.left && toast.top < button.bottom && toast.bottom > button.top;
      return { overlap, toast: [toast.top, toast.bottom], button: [button.top, button.bottom] };
    });
    check(covered !== null && !covered.overlap, `${tag} D: the toast covers "Back up now" ${JSON.stringify(covered)}`);
    if (shots) await page.screenshot({ path: join(shots, `ship-fix-recap-${tag}.png`) });
  } finally {
    await browser.close();
  }
}

for (const [w, h] of [[390, 844], [360, 780], [390, 650]]) await runOne(w, h);
await server.close();
if (failures.length) {
  console.error(failures.map((f) => `FAIL ${f}`).join('\n'));
  process.exit(1);
}
console.log('ship-fix: all checks passed');
