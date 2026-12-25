// Nutrition Phase 1 at 390x844, 360x780 and 390x650 under a fixed local clock (Fri Dec 25 2026, noon).
// Seeds three finished workouts and a Monday weigh-in (80 kg), then walks: the one-time offer and Not now (gone
// for good), Settings > Nutrition On, the card below the workout content with the hero, the planner and the dock
// button at the same y as with Nutrition off, a preset with Undo, a saved meal logged in one tap, a custom entry
// refusing a negative number, delete with Undo, deleting a saved meal with Undo, the local-day rollover and Copy
// yesterday, Off keeping the data, and dark mode. Then once at 390x844 with the sheet left open across midnight: the
// sheet follows the new day, a +25 g protein entry saved unchanged keeps 0 kcal, "1,500" typed key by key is 1,500
// kcal, and the 100-saved-meal limit. Checks no sideways scroll. E2E_SHOTS=<dir> saves nutrition-<state>-<size>.png.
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
const server = await preview({ preview: { port: 4190, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const KEY = 'fitbod-clone-v1';
const NKEY = 'fitbod-clone-v1:nutrition';
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const NOW = new Date(2026, 11, 25, 12, 0, 0, 0);
const NEXT_DAY = new Date(2026, 11, 26, 0, 10, 0, 0);
// Build muscle → lean bulk, 3 days/week: 80 × 30 × 1.1 = 2,640 kcal, protein 80 × 2.0 = 160 g.
const TARGET_P = 160;
const TARGET_KCAL = '2,640';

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

/** Three finished workouts this month and a Monday weigh-in, so the check-in is quiet and the offer is due. */
async function seed(page) {
  await page.evaluate(({ key }) => {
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
  }, { key: KEY });
  await page.reload();
  await page.waitForSelector('.t7-hero');
}

const squash = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
const nstate = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), NKEY);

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

/** The y of the hero, the planner and the dock's one primary button, from the top of the page. */
async function anchors(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  return page.evaluate(() => {
    const y = (selector) => {
      const node = document.querySelector(selector);
      return node ? Math.round(node.getBoundingClientRect().top + window.scrollY) : null;
    };
    return { hero: y('.t7-hero'), planner: y('section[aria-label="Plan today with me"]'), dock: y('.flow-dock .pill-primary'), dockLabel: document.querySelector('.flow-dock .pill-primary')?.textContent?.trim() };
  });
}

const card = (page) => page.getByRole('region', { name: 'Nutrition', exact: true });
const offer = (page) => page.getByRole('region', { name: 'Nutrition offer' });
const sheet = (page) => page.getByRole('dialog');

async function settingsToggle(page, label) {
  await page.getByRole('button', { name: 'Open profile and settings' }).click();
  const group = page.getByRole('group', { name: 'Show Nutrition on Today' });
  await group.scrollIntoViewIfNeeded();
  await group.getByRole('button', { name: label, exact: true }).click();
  await sheet(page).getByRole('button', { name: 'Done', exact: true }).click();
  await page.waitForSelector('[role="dialog"]', { state: 'detached' });
}

async function proteinTotal(page) {
  const text = squash(await sheet(page).getByRole('region', { name: 'Totals' }).textContent());
  return Number(/Protein\s*([\d,]+)/.exec(text)?.[1].replace(',', '') ?? NaN);
}

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780], [390, 650]]) {
    const where = `${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.clock.setFixedTime(NOW);
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
    await onboard(page);
    await seed(page);

    // 1. Off by default: no card, one slim offer, and the anchors with Nutrition off.
    check(await card(page).count() === 0, `${where}: a Nutrition card shows before it was turned on`);
    check(await offer(page).count() === 1, `${where}: no one-time offer after three workouts`);
    check(squash(await offer(page).textContent()).startsWith('Track protein and calories?'), `${where}: offer copy`);
    const off = await anchors(page);
    await sideways(page, `${where} offer`);
    await offer(page).evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot(page, `nutrition-offer-${where}.png`);

    // 2. Not now hides the offer for good.
    await offer(page).getByRole('button', { name: 'Not now' }).click();
    check(await offer(page).count() === 0, `${where}: the offer stays after Not now`);
    await page.reload();
    await page.waitForSelector('.t7-hero');
    check(await offer(page).count() === 0, `${where}: the offer comes back after a reload`);
    check((await nstate(page))?.offerDismissed === true, `${where}: Not now was not stored`);

    // 3. Settings > Nutrition On: the card sits after the workout content, and nothing above it moves.
    await settingsToggle(page, 'On');
    check(await card(page).count() === 1, `${where}: no card after turning Nutrition on`);
    const on = await anchors(page);
    for (const key of ['hero', 'planner', 'dock']) {
      check(off[key] !== null && Math.abs(on[key] - off[key]) <= 1, `${where}: ${key} moved from ${off[key]} to ${on[key]} with Nutrition on`);
    }
    check(on.dockLabel === off.dockLabel && /Start workout|Resume workout|Train more today/.test(on.dockLabel ?? ''), `${where}: dock label "${on.dockLabel}"`);
    const order = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('.t7-workout, .coach-card, .wk-card, section[aria-label="Nutrition"], .t7-lift')];
      return nodes.map((node) => node.matches('section[aria-label="Nutrition"]') ? 'nutrition' : node.matches('.t7-lift') ? 'lift' : 'workout');
    });
    const at = order.indexOf('nutrition');
    check(at > 0 && order.slice(0, at).includes('workout') && !order.slice(0, at).includes('lift'), `${where}: card order ${order.join(',')}`);
    const box = await card(page).boundingBox();
    check(box && box.height <= 100, `${where}: card is ${box?.height}px tall`);
    const cardText = squash(await card(page).textContent());
    check(cardText.includes(`0/${TARGET_P} g`) && cardText.includes(`0/${TARGET_KCAL} kcal`), `${where}: card "${cardText}"`);
    const pills = await page.locator('.pill-primary:visible').count();
    check(pills === 1, `${where}: ${pills} primary buttons on Today`);
    await sideways(page, `${where} card`);
    await card(page).evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot(page, `nutrition-card-empty-${where}.png`);

    // 4. + Log opens the sheet; a preset logs in one tap and Undo takes it back.
    await card(page).getByRole('button', { name: 'Log', exact: true }).click();
    await sheet(page).getByRole('button', { name: '+40 g protein shake' }).click();
    check(await proteinTotal(page) === 40, `${where}: shake preset total ${await proteinTotal(page)}`);
    await sheet(page).getByRole('button', { name: 'Undo' }).click();
    check(await proteinTotal(page) === 0, `${where}: Undo left ${await proteinTotal(page)} g`);
    await sheet(page).getByRole('button', { name: '+25 g protein' }).click();

    // 5. A saved meal, then one tap logs a serving.
    await sheet(page).getByRole('region', { name: 'Saved meals' }).getByRole('button', { name: 'Add' }).click();
    await sheet(page).getByRole('button', { name: 'New saved meal' }).click();
    await sheet(page).getByLabel('Name', { exact: true }).fill('Chicken bowl');
    await sheet(page).getByLabel('Protein').fill('45');
    await sheet(page).getByLabel('Calories').fill('520');
    await sheet(page).getByRole('button', { name: 'Save meal' }).click();
    await sheet(page).getByRole('button', { name: /Back to today/ }).click();
    await sheet(page).getByRole('button', { name: /Chicken bowl/ }).click();
    check(await proteinTotal(page) === 70, `${where}: one-tap saved meal total ${await proteinTotal(page)}`);

    // 5b. Deleting a saved meal says so where you tapped, and Undo brings it back.
    await sheet(page).getByRole('region', { name: 'Saved meals' }).getByRole('button', { name: 'Edit' }).click();
    await sheet(page).getByRole('button', { name: /Chicken bowl/ }).click();
    await sheet(page).getByRole('button', { name: 'Delete saved meal' }).click();
    const removedNote = squash(await sheet(page).getByRole('status').textContent());
    check(removedNote.startsWith('Removed Chicken bowl.'), `${where}: saved-meal delete note "${removedNote}"`);
    check((await nstate(page))?.favorites?.length === 0, `${where}: the saved meal was not deleted`);
    await sheet(page).getByRole('button', { name: 'Undo' }).click();
    check((await nstate(page))?.favorites?.[0]?.name === 'Chicken bowl', `${where}: Undo did not restore the saved meal`);
    check(await sheet(page).getByRole('button', { name: /Chicken bowl/ }).count() === 1, `${where}: the restored meal is not listed`);
    await sheet(page).getByRole('button', { name: /Back to today/ }).click();

    // 6. Custom entry refuses a negative number, then logs protein only with kcal from macros.
    await sheet(page).getByRole('button', { name: 'Custom' }).click();
    await sheet(page).getByLabel('Protein').fill('-5');
    await sheet(page).getByRole('button', { name: 'Log it' }).click();
    check(await sheet(page).getByRole('alert').count() === 1, `${where}: a negative protein was not refused`);
    await sideways(page, `${where} custom`);
    await shot(page, `nutrition-custom-error-${where}.png`);
    await sheet(page).getByLabel('Protein').fill('20');
    await sheet(page).getByLabel('Carbs').fill('10');
    await sheet(page).getByLabel('Fat').fill('5');
    await sheet(page).getByRole('button', { name: 'Log it' }).click();
    check(await proteinTotal(page) === 90, `${where}: custom total ${await proteinTotal(page)}`);
    const log = squash(await sheet(page).getByRole('region', { name: "Today's log" }).textContent());
    check(log.includes('Quick add') && log.includes('(kcal from macros)'), `${where}: log "${log}"`);
    await sideways(page, `${where} sheet`);
    await shot(page, `nutrition-sheet-${where}.png`);

    // 7. Edit > Delete, then Undo restores it.
    await sheet(page).getByRole('button', { name: /^Quick add/ }).click();
    await sheet(page).getByRole('button', { name: 'Delete entry' }).click();
    check(await proteinTotal(page) === 70, `${where}: delete left ${await proteinTotal(page)} g`);
    await sheet(page).getByRole('button', { name: 'Undo' }).click();
    check(await proteinTotal(page) === 90, `${where}: undo delete gives ${await proteinTotal(page)} g`);
    await sheet(page).getByRole('button', { name: 'Targets', exact: true }).click();
    const basis = squash(await sheet(page).locator('.nut-basis').textContent());
    check(basis === 'Based on 176.4 lb · Build muscle → Lean bulk · 3 days/week', `${where}: targets basis "${basis}"`);
    check(await sheet(page).getByLabel('Protein').inputValue() === String(TARGET_P), `${where}: targets protein field`);
    await sideways(page, `${where} targets`);
    await shot(page, `nutrition-targets-${where}.png`);
    await sheet(page).getByRole('button', { name: /Back to today/ }).click();
    await sheet(page).getByRole('button', { name: 'Close' }).click();
    const logged = squash(await card(page).textContent());
    check(logged.includes(`90/${TARGET_P} g`), `${where}: card after logging "${logged}"`);
    const workout = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).state, KEY);
    check(!('nutrition' in workout), `${where}: nutrition leaked into the workout record`);
    check((await nstate(page))?.entries?.length === 3, `${where}: stored entries ${(await nstate(page))?.entries?.length}`);
    await card(page).evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot(page, `nutrition-card-${where}.png`);

    // 8. Local midnight: a new day starts empty, and Copy yesterday brings yesterday's items over.
    await page.clock.setFixedTime(NEXT_DAY);
    await page.reload();
    await page.waitForSelector('.t7-hero');
    const fresh = squash(await card(page).textContent());
    check(fresh.includes(`0/${TARGET_P} g`), `${where}: the new day starts with "${fresh}"`);
    await card(page).getByRole('button', { name: /Open Nutrition/ }).click();
    await sheet(page).getByRole('button', { name: 'Copy yesterday' }).click();
    check(await proteinTotal(page) === 90, `${where}: Copy yesterday gives ${await proteinTotal(page)} g`);
    await sheet(page).getByRole('button', { name: 'Close' }).click();

    // 9. Off hides the card and keeps the data.
    await settingsToggle(page, 'Off');
    check(await card(page).count() === 0, `${where}: the card stays after Off`);
    check((await nstate(page))?.entries?.length === 6, `${where}: Off changed the stored log`);

    // 10. Dark mode: the card reads the dark tokens.
    await page.evaluate(() => localStorage.setItem('fitbod-clone-v1:theme', 'dark'));
    await settingsToggle(page, 'On');
    await page.reload();
    await page.waitForSelector('.t7-hero');
    const colors = await card(page).evaluate((node) => {
      const style = getComputedStyle(node);
      return { bg: style.backgroundColor, fg: getComputedStyle(node.querySelector('.nut-card__t')).color };
    });
    check(colors.bg !== 'rgb(255, 255, 255)' && colors.fg !== 'rgb(20, 26, 26)', `${where}: dark card colors ${JSON.stringify(colors)}`);
    await sideways(page, `${where} dark`);
    await card(page).evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await shot(page, `nutrition-card-dark-${where}.png`);
    await card(page).getByRole('button', { name: /Open Nutrition/ }).click();
    await shot(page, `nutrition-sheet-dark-${where}.png`);

    await context.close();
  }

  // 11. Once at 390x844: the sheet left open across midnight, number typing, and the 100-saved-meal limit.
  {
    const where = 'midnight 390x844';
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.clock.install({ time: new Date(2026, 11, 25, 23, 57, 0, 0) });
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
    await onboard(page);
    await seed(page);
    await page.evaluate((key) => {
      const at = new Date(2026, 11, 1, 12).toISOString();
      const favorites = Array.from({ length: 100 }, (_, index) => ({
        id: `fav-${index}`, name: `Meal ${index}`, servingLabel: '1 serving', perServing: { proteinG: 10, kcal: 100 },
        createdAt: at, updatedAt: at, useCount: index === 0 ? 5 : 0,
        ...(index === 0 ? { items: [{ id: 'rice', name: 'Rice', carbsG: 80, kcal: 320 }, { id: 'egg', name: 'Egg', proteinG: 12, kcal: 140 }], recipeServings: 2 } : {}),
      }));
      localStorage.setItem(key, JSON.stringify({ version: 1, revision: 1, enabled: true, offerDismissed: true, entries: [], favorites }));
    }, NKEY);
    await page.reload();
    await page.waitForSelector('.t7-hero');
    await card(page).getByRole('button', { name: 'Log', exact: true }).click();
    const before = squash(await sheet(page).locator('.nut-day__l').textContent());
    check(before === 'Today · Fri Dec 25', `${where}: header before midnight "${before}"`);

    // Midnight passes with the sheet open: it moves to the new today, and a log lands on it.
    await page.clock.fastForward('05:00');
    await page.waitForFunction(() => document.querySelector('.nut-day__l')?.textContent === 'Today · Sat Dec 26', null, { timeout: 5000 }).catch(() => {});
    const after = squash(await sheet(page).locator('.nut-day__l').textContent());
    check(after === 'Today · Sat Dec 26', `${where}: header after midnight "${after}"`);
    await sheet(page).getByRole('button', { name: '+25 g protein' }).click();
    let stored = await nstate(page);
    check(stored?.entries?.[0]?.day === '2026-12-26', `${where}: the post-midnight log landed on ${stored?.entries?.[0]?.day}`);

    // A +25 g protein entry opened and saved unchanged keeps 0 kcal.
    await sheet(page).getByRole('button', { name: /^Protein/ }).click();
    await sheet(page).getByRole('button', { name: 'Save', exact: true }).click();
    stored = await nstate(page);
    check(stored?.entries?.[0]?.kcal === undefined && stored?.entries?.[0]?.proteinG === 25, `${where}: unchanged preset save stored ${JSON.stringify(stored?.entries?.[0])}`);

    // "1,500" typed key by key is 1,500 kcal; at the limit "Save as a saved meal" still logs it, with Undo and a note.
    await sheet(page).getByRole('button', { name: 'Custom' }).click();
    await sheet(page).getByLabel('Calories').pressSequentially('1,500');
    await sheet(page).getByLabel('Save as a saved meal').check();
    await sheet(page).getByRole('button', { name: 'Log it' }).click();
    stored = await nstate(page);
    const big = stored?.entries?.find((entry) => entry.source === 'custom');
    check(big?.kcal === 1500, `${where}: "1,500" stored as ${big?.kcal} kcal`);
    check(stored?.favorites?.length === 100, `${where}: ${stored?.favorites?.length} saved meals after the limit`);
    const limitNote = squash(await sheet(page).getByRole('status').textContent());
    check(limitNote.includes('Logged Quick add.') && limitNote.includes('Not added to saved meals: you already have 100.'), `${where}: limit note "${limitNote}"`);
    check(await sheet(page).getByRole('button', { name: 'Undo' }).count() === 1, `${where}: no Undo for the entry logged at the limit`);
    await shot(page, 'nutrition-limit-logged-390x844.png');

    // At 100 saved meals, "New saved meal" is off and says why.
    await sheet(page).getByRole('region', { name: 'Saved meals' }).getByRole('button', { name: 'Edit' }).click();
    const newMeal = sheet(page).getByRole('button', { name: 'New saved meal' });
    check(await newMeal.isDisabled(), `${where}: New saved meal is enabled at 100`);
    check(await sheet(page).getByText('You have 100 saved meals, the most there can be.').count() === 1, `${where}: no limit message`);
    await newMeal.scrollIntoViewIfNeeded();
    await shot(page, 'nutrition-limit-list-390x844.png');

    // Deleting the recipe meal shows Removed with Undo in this view; Undo restores it with its ingredients.
    const recipe = stored?.favorites?.find((item) => item.id === 'fav-0');
    await sheet(page).getByRole('button', { name: /Meal 0 ·/ }).click();
    await sheet(page).getByRole('button', { name: 'Delete saved meal' }).click();
    check((await nstate(page))?.favorites?.length === 99, `${where}: delete did not remove the meal`);
    check(squash(await sheet(page).getByRole('status').textContent()).startsWith('Removed Meal 0.'), `${where}: no Removed note in Saved meals`);
    check(!(await newMeal.isDisabled()), `${where}: New saved meal stays off at 99`);
    await sheet(page).getByRole('status').scrollIntoViewIfNeeded();
    await shot(page, 'nutrition-saved-meal-removed-390x844.png');
    await sheet(page).getByRole('button', { name: 'Undo' }).click();
    stored = await nstate(page);
    const back = stored?.favorites?.find((item) => item.id === 'fav-0');
    check(stored?.favorites?.length === 100 && JSON.stringify(back) === JSON.stringify(recipe), `${where}: Undo restored ${JSON.stringify(back)}`);
    await sideways(page, where);
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`nutrition: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('nutrition: ok (390x844, 360x780, 390x650, midnight 390x844)');
