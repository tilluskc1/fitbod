// Nutrition Phase 3: typed quick-log in Ask, at 390x844 and 360x780 under a fixed local clock (Fri Dec 25 2026,
// noon). Speech is removed, so the centre Ask opens the typed sheet (the iOS Home Screen path). Walks: "log 40g whey
// shake" proposes the +40 g shake preset and logs nothing before Log; a double tap on Log logs once, on today, with
// source "voice"; Undo removes that entry; re-logging moves the Today card; Edit opens Custom entry prefilled; an
// unknown food says so and logs nothing; "last bench" still gets the coach; with Nutrition off the same text never
// shows the pill; and with a workout open the pill shows inside the Ask sheet and the workout's sets stay exactly as
// they were. Then at 390x844 only: a proposal shown at 23:59 and tapped at 00:01 lands on the new day. Checks no
// sideways scroll. E2E_SHOTS=<dir> saves nutrition-voice-<state>-<size>.png.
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
const server = await preview({ preview: { port: 4191, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const KEY = 'fitbod-clone-v1';
const NKEY = 'fitbod-clone-v1:nutrition';
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const NOW = new Date(2026, 11, 25, 12, 0, 0, 0);
const LATE = new Date(2026, 11, 25, 23, 59, 0, 0);
const AFTER_MIDNIGHT = new Date(2026, 11, 26, 0, 1, 0, 0);
const SHAKE_LINE = 'Log Whey shake · 40 g protein · 3 g carbs · 1 g fat · 180 kcal · today?';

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

/** Three finished workouts, a Monday weigh-in (80 kg: targets 160 g, 2,640 kcal) and Nutrition on with nothing logged. */
async function seed(page, enabled = true) {
  await page.evaluate(({ key, nkey, enabled }) => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.state.history = [[12, 15], [12, 18], [12, 22]].map(([m, d], index) => {
      const start = new Date(2026, m - 1, d, 9, 0, 0).toISOString();
      const end = new Date(2026, m - 1, d, 9, 45, 0).toISOString();
      return {
        id: `seed-${index}`, date: start, endedAt: end, name: 'Full Body', dayIndex: 0, status: 'completed', completedEarly: false,
        exercises: [{ exerciseId: 'barbell-bench-press', name: 'Bench Press', planned: [{ reps: 8, weight: 60 }],
          performed: [{ weight: 60, reps: 8, done: true, completedAt: end }] }],
      };
    });
    saved.state.bodyLog = [{ id: 'w1', date: new Date(2026, 11, 21, 8, 0, 0).toISOString(), weightKg: 80 }];
    saved.state.current = null;
    localStorage.setItem(key, JSON.stringify(saved));
    localStorage.setItem(nkey, JSON.stringify({ version: 1, revision: 1, enabled, offerDismissed: true, entries: [], favorites: [] }));
  }, { key: KEY, nkey: NKEY, enabled });
  await page.reload();
  await page.waitForSelector('.t7-hero');
}

const squash = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
const nstate = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), NKEY);
const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null')?.state ?? null, KEY);
const entries = async (page) => (await nstate(page))?.entries ?? [];
const card = (page) => page.getByRole('region', { name: 'Nutrition', exact: true });
const pill = (page) => page.getByRole('region', { name: 'Log food' });
const cardText = async (page) => squash(await card(page).textContent());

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

/** The centre Ask, typed (no speech here), then the answer area on Today. */
async function ask(page, text, answered = true) {
  await page.locator('nav.tabbar .tab-action').click();
  const input = page.getByRole('textbox', { name: 'Tell me what you want to do' });
  await input.fill(text);
  await input.press('Enter');
  await page.waitForSelector('[role="dialog"]', { state: 'detached' });
  if (answered) await page.getByText(`You asked: “${text}”`).waitFor();
}

async function start(page) {
  await page.locator('.flow-dock').getByRole('button', { name: 'Start workout' }).click();
  await page.waitForSelector('.lg-ex');
}
async function logSet(page) {
  const skip = page.locator('button.lg-go:not(.lg-go--finish)');
  if (await skip.count()) await skip.first().click();
  await page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
}

async function fresh(browser, width, height, enabled = true) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript(() => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(NOW);
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await onboard(page);
  await seed(page, enabled);
  return { context, page };
}

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const { context, page } = await fresh(browser, width, height);
    check((await cardText(page)).includes('0/160 g'), `${where}: card did not start at 0 g (${await cardText(page)})`);

    // 1. Typed Ask proposes; nothing is logged before Log.
    await ask(page, 'log 40g whey shake');
    await pill(page).waitFor();
    check(squash(await pill(page).locator('.nlp__line').textContent()) === SHAKE_LINE, `${where}: proposal reads "${squash(await pill(page).locator('.nlp__line').textContent())}"`);
    check((await entries(page)).length === 0, `${where}: something was logged before Log was tapped`);
    for (const name of ['Log', 'Edit', 'Cancel']) {
      const box = await pill(page).getByRole('button', { name, exact: true }).boundingBox();
      check(box && box.height >= 44 && box.x >= 0 && box.x + box.width <= width, `${where}: ${name} is not a whole 44px target (${JSON.stringify(box)})`);
    }
    await sideways(page, `${where} proposal`);
    await pill(page).evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot(page, `nutrition-voice-proposal-${where}.png`);

    // 2. A double tap logs once, on today, as a voice entry; the card moves at once.
    await pill(page).getByRole('button', { name: 'Log', exact: true }).dblclick();
    let list = await entries(page);
    check(list.length === 1, `${where}: a double tap on Log logged ${list.length} entries`);
    const entry = list[0];
    check(entry?.source === 'voice' && entry?.day === '2026-12-25' && entry?.proteinG === 40 && entry?.kcal === 180 && entry?.name === 'Whey shake',
      `${where}: logged ${JSON.stringify(entry)}`);
    check(squash(await pill(page).getByRole('status').textContent()) === 'Logged Whey shake' && await pill(page).getByRole('button', { name: 'Undo' }).count() === 1, `${where}: no "Logged Whey shake · Undo"`);
    check((await cardText(page)).includes('40/160 g') && (await cardText(page)).includes('180/2,640 kcal'), `${where}: card after Log reads ${await cardText(page)}`);
    await pill(page).evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot(page, `nutrition-voice-logged-${where}.png`);

    // 3. Undo removes exactly that entry; logging again moves the card again.
    await page.waitForTimeout(600); // the pill ignores taps for half a second after Log (double-tap guard)
    await pill(page).getByRole('button', { name: 'Undo', exact: true }).click();
    check((await entries(page)).length === 0, `${where}: Undo left ${(await entries(page)).length} entries`);
    check((await cardText(page)).includes('0/160 g'), `${where}: card after Undo reads ${await cardText(page)}`);
    await pill(page).getByRole('button', { name: 'Log', exact: true }).click();
    list = await entries(page);
    check(list.length === 1 && list[0].id !== entry?.id, `${where}: re-log gave ${JSON.stringify(list)}`);
    check((await cardText(page)).includes('40/160 g'), `${where}: card after re-log reads ${await cardText(page)}`);
    await page.waitForTimeout(600);
    await pill(page).getByRole('button', { name: 'Done', exact: true }).click();
    check(await pill(page).count() === 0, `${where}: Done left the pill`);

    // 4. Edit opens Custom entry with what was read; nothing is logged by opening it.
    await ask(page, 'log 25g protein');
    await pill(page).getByRole('button', { name: 'Edit', exact: true }).click();
    const sheet = page.getByRole('dialog');
    await sheet.waitFor();
    check(squash(await sheet.locator('#nutrition-title').textContent()) === 'Custom entry', `${where}: Edit opened "${squash(await sheet.locator('#nutrition-title').textContent())}"`);
    check(await sheet.locator('#add-name').inputValue() === 'Protein' && await sheet.locator('#add-proteinG').inputValue() === '25' && await sheet.locator('#add-kcal').inputValue() === '',
      `${where}: Edit prefill is wrong`);
    check((await entries(page)).length === 1, `${where}: Edit logged something`);
    await shot(page, `nutrition-voice-edit-${where}.png`);
    await sheet.getByRole('button', { name: 'Close' }).first().click();
    await page.waitForSelector('[role="dialog"]', { state: 'detached' });
    // Edit clears the proposal: no stale "Log Protein … today?" is left to tap twice.
    check(await pill(page).count() === 0 && await page.getByText('Log Protein', { exact: false }).count() === 0, `${where}: Edit left the proposal pill behind`);
    check((await entries(page)).length === 1, `${where}: closing Custom entry after Edit logged something`);

    // 5. Unknown food: the hint, never a guess. Cancel on a proposal logs nothing.
    await ask(page, 'ate a mystery burrito');
    await pill(page).waitFor();
    check(squash(await pill(page).textContent()).includes("I couldn't read that as food. Try 'log 40g protein' or a saved meal name."), `${where}: no not-understood hint in "${squash(await pill(page).textContent())}"`);
    check((await entries(page)).length === 1, `${where}: an unknown food was logged`);
    await shot(page, `nutrition-voice-unknown-${where}.png`);
    await pill(page).getByRole('button', { name: 'OK', exact: true }).click();
    await ask(page, 'add 25g protein');
    await pill(page).getByRole('button', { name: 'Cancel', exact: true }).click();
    check(await pill(page).count() === 0 && (await entries(page)).length === 1, `${where}: Cancel logged or stayed`);

    // 6. Non-food still gets the coach.
    await ask(page, 'last bench');
    await page.getByRole('region', { name: 'Coach answer' }).waitFor();
    check(await pill(page).count() === 0, `${where}: "last bench" showed the food pill`);
    await page.getByRole('region', { name: 'Coach answer' }).getByRole('button', { name: 'Done' }).click();

    // 7. With a workout open: the pill sits inside the Ask sheet; the workout's sets never change.
    await start(page);
    await logSet(page);
    const before = JSON.stringify((await stored(page)).current);
    await page.locator('.lg-title').getByRole('button', { name: 'Ask', exact: true }).click();
    const askSheet = page.getByRole('dialog');
    await askSheet.getByRole('button', { name: /Back to my workout/ }).waitFor();
    const field = askSheet.getByRole('textbox', { name: "Ask about today's plan" });
    await field.fill('log 40g whey shake');
    await field.press('Enter');
    await askSheet.locator('.nlp').waitFor();
    check(squash(await askSheet.locator('.nlp__line').textContent()) === SHAKE_LINE, `${where}: in-workout proposal reads "${squash(await askSheet.locator('.nlp__line').textContent())}"`);
    await sideways(page, `${where} in-workout proposal`);
    await shot(page, `nutrition-voice-workout-${where}.png`);
    await askSheet.getByRole('button', { name: 'Log', exact: true }).click();
    check((await entries(page)).length === 2, `${where}: in-workout Log gave ${(await entries(page)).length} entries`);
    check(squash(await askSheet.locator('.nlp [role="status"]').textContent()) === 'Logged Whey shake', `${where}: in-workout pill did not say Logged`);
    check(JSON.stringify((await stored(page)).current) === before, `${where}: in-workout quick-log changed the open workout`);
    await askSheet.getByRole('button', { name: /Back to my workout/ }).click();
    await page.waitForSelector('.lg-ex');
    check(JSON.stringify((await stored(page)).current) === before, `${where}: the workout changed after going back`);
    await context.close();

    // 8. Nutrition off: the same text never shows the pill and logs nothing.
    const off = await fresh(browser, width, height, false);
    await ask(off.page, 'log 40g whey shake', false);
    await off.page.waitForTimeout(200);
    check(await pill(off.page).count() === 0, `${where}: the pill showed with Nutrition off`);
    check((await entries(off.page)).length === 0, `${where}: Nutrition off logged something`);
    await off.context.close();
  }

  // 9. Midnight: proposed at 23:59, tapped at 00:01, it lands on the new day.
  {
    const { context, page } = await fresh(browser, 390, 844);
    await page.clock.setFixedTime(LATE);
    await ask(page, 'add 25g protein');
    await pill(page).waitFor();
    await page.clock.setFixedTime(AFTER_MIDNIGHT);
    await pill(page).getByRole('button', { name: 'Log', exact: true }).click();
    const list = await entries(page);
    check(list.length === 1 && list[0].day === '2026-12-26', `midnight: logged on ${list[0]?.day}`);
    await context.close();
  }

  // 10. Dark mode: the proposal at 390x844 (screenshot only).
  {
    const { context, page } = await fresh(browser, 390, 844);
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    await ask(page, 'log 40g whey shake');
    await pill(page).waitFor();
    await pill(page).evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot(page, 'nutrition-voice-proposal-dark-390x844.png');
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`nutrition-voice: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('nutrition-voice: ok (390x844, 360x780, midnight, dark)');
