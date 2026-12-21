// Switch workout's "Or train something else" (#296): presets and body parts build a today-only day
// through Plan today with me's path; the plan's own day stays next. Checks the chips' layout (at most
// two lines per row, no wrapped label), Build pinned in view at 390x650, "Pick at least one", the
// recovery label, a Limited pick with its reason and gear fix, the pain link, and Undo back to the
// planned day. Round 2 (owner): the Today toast clears the greeting, the planner card's badge names the
// day the hero names while a today-only day stands, and the Core chip reads "Core".
// 390x844, 360x780 and 390x650; screenshots only when E2E_SHOTS is set.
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
  await start.or(preview).first().waitFor();
  if (!(await start.first().isVisible())) {
    await preview.first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor();
  }
  await p.getByRole('button', { name: 'Start workout' }).first().click();
}
const server = await preview({ preview: { port: 4199, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const squash = (text) => text.replace(/\s+/g, ' ').trim();
const KEY = 'fitbod-clone-v1';

const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => Number.isFinite(a.effect?.getComputedTiming?.().endTime) && !a.effect?.target?.closest?.('.done-toast'))
  .map((a) => a.finished.catch(() => {}))));
const shot = async (page, name, where) => {
  if (!shots) return;
  await settle(page);
  await page.screenshot({ path: join(shots, `296-${name}-${where}.png`) });
};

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
const heroTitle = async (page) => squash(await page.locator('.t7-hero__title').innerText());
const openSwitch = async (page) => {
  await page.getByRole('button', { name: 'Switch workout' }).click();
  await page.locator('.sheet--switch').waitFor();
  await settle(page);
};
const chip = (page, name) => page.locator('.sw-chip', { hasText: new RegExp(`^${name}`) }).first();
/** The sheet scrolled to its end: chips, the consequence and its note above the pinned Build. */
const toBottom = (page) => page.locator('.sheet--switch').evaluate((sheet) => { sheet.scrollTop = sheet.scrollHeight; });
/** The planner card's badge as written (textContent: the stylesheet uppercases it on screen). */
/** (design P1) The closed "Plan today with me" card is one row with no badge: the hero alone names the day. */
const noBadge = async (page) => (await page.locator('section.tt--closed .tt-badge').count()) === 0 && (await page.locator('section.tt--closed').count()) === 1;
/** "Pull": the day name the hero title shows (null once done). */
const heroDay = async (page) => ((t) => (/ done$|^Nothing in /.test(t) ? null : t))(await heroTitle(page)); // (design P1) the hero title is the day name alone
/** (#296 r2) The Today toast, fully faded in, shares no pixel with the greeting row nor the hero. */
async function toastClear(page, where, label) {
  const pill = page.locator('.done-toast .done-toast__pill');
  await pill.waitFor({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(300); // past the 200 ms fade-in and its 8px rise
  const [t, g, h] = [await pill.boundingBox(), await page.locator('.today__greeting').boundingBox(), await page.locator('.t7-hero').boundingBox()];
  const meets = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  check(t && g, `${where}: no ${label} toast or greeting to compare (${JSON.stringify(t)} / ${JSON.stringify(g)})`);
  if (!t || !g) return;
  check(!meets(t, g), `${where}: the ${label} toast covers the greeting (${JSON.stringify(t)} vs ${JSON.stringify(g)})`);
  check(!h || !meets(t, h), `${where}: the ${label} toast covers the workout card (${JSON.stringify(t)} vs ${JSON.stringify(h)})`);
}
const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null')?.state ?? null, KEY);

/** Each chip row takes at most two lines and no chip's label wraps or is cut. */
async function chipsFit(page, where) {
  const fit = await page.locator('.sw-chips').evaluateAll((rows) => rows.map((row) => {
    const chips = [...row.querySelectorAll('.sw-chip')];
    const tops = new Set(chips.map((el) => Math.round(el.getBoundingClientRect().top)));
    const wrapped = chips.filter((el) => [...el.children].length
      ? [...el.children].some((part) => part.getClientRects().length > 1 || part.scrollWidth > part.clientWidth + 1)
      : el.getClientRects().length > 1 || el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().height > 46);
    const small = chips.filter((el) => el.getBoundingClientRect().height < 44);
    return { lines: tops.size, wrapped: wrapped.map((el) => el.textContent), small: small.length };
  }));
  fit.forEach((row, index) => {
    check(row.lines <= 2, `${where}: chip row ${index + 1} takes ${row.lines} lines`);
    check(row.wrapped.length === 0, `${where}: chip labels wrap or are cut: ${row.wrapped.join(', ')}`);
    check(row.small === 0, `${where}: a chip is under 44px`);
  });
}

/** Build sits inside the visible viewport, not under the fold. */
async function buildInView(page, where) {
  const box = await page.locator('.sw-build').boundingBox();
  const height = page.viewportSize().height;
  check(box && box.y >= 0 && box.y + box.height <= height, `${where}: Build is not in view (${JSON.stringify(box)} of ${height})`);
}

const noon = new Date();
noon.setHours(12, 0, 0, 0);
const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780], [390, 650]]) {
    const where = `${width}x${height}`;
    const page = await browser.newPage({ viewport: { width, height } });
    // (#296 review 2) A fixed local noon, so "yesterday" and "2 days ago" never depend on when this runs.
    await page.clock.setFixedTime(noon);
    await onboard(page);
    const planned = await heroTitle(page);
    check(/Push/.test(planned), `${where}: a 3-day plan does not start on Push ("${planned}")`);
    // (#296 r2) No override: the hero names the planned day; the closed card has no badge (design P1).
    check(await heroDay(page) === 'Push' && await noBadge(page), `${where}: with no override the hero reads "${await heroTitle(page)}" or the closed card shows a badge`);

    // A finished chest session yesterday: the Chest chip says so and stays selectable.
    await page.evaluate((key) => {
      const saved = JSON.parse(localStorage.getItem(key));
      const { state } = saved;
      // The page clock is fixed at local noon: 26 h ago is yesterday 10:00, 40 h ago two days ago 20:00.
      const ended = new Date(Date.now() - 26 * 3_600_000).toISOString();
      const twoDays = new Date(Date.now() - 40 * 3_600_000).toISOString();
      state.history = [{
        id: 'w-yesterday', date: ended, endedAt: ended, name: 'Earlier', dayIndex: 0, status: 'completed', completedEarly: false,
        exercises: [{ exerciseId: 'barbell-bench-press', name: 'Bench Press', planned: [{ reps: 8, weight: 95 }], performed: [{ weight: 95, reps: 8, done: true, completedAt: ended }] }],
      }, {
        // (#296 review 1) 40 h ago, so a chip carries the longest label, "trained 2 days ago", at every size.
        id: 'w-two-days', date: twoDays, endedAt: twoDays, name: 'Earlier', dayIndex: 1, status: 'completed', completedEarly: false,
        exercises: [{ exerciseId: 'back-squat', name: 'Back Squat', planned: [{ reps: 8, weight: 135 }], performed: [{ weight: 135, reps: 8, done: true, completedAt: twoDays }] }],
      }];
      localStorage.setItem(key, JSON.stringify(saved));
    }, KEY);
    await page.reload();
    await page.waitForSelector('.t7-hero');

    // Default: nothing picked, Build disabled with its hint, Build pinned in view.
    await openSwitch(page);
    await shot(page, 'default', where);
    check(await page.locator('.sw-build').isDisabled(), `${where}: Build is enabled with nothing picked`);
    check(await page.getByText('Pick at least one').count() === 1, `${where}: no "Pick at least one" hint`);
    await buildInView(page, where);
    const chest = squash(await chip(page, 'Chest').innerText());
    check(/trained (yesterday|today)/.test(chest), `${where}: the Chest chip reads "${chest}"`);
    check(await chip(page, 'Chest').isEnabled(), `${where}: the recovering Chest chip is not selectable`);
    const legs = squash(await chip(page, 'Legs').innerText());
    check(legs === 'Legs trained 2 days ago', `${where}: the Legs chip reads "${legs}"`);
    await chipsFit(page, where);

    // A preset fills its parts; the consequence line names it.
    await chip(page, 'Pull').click();
    check(await chip(page, 'Back').getAttribute('aria-pressed') === 'true', `${where}: Pull did not fill Back`);
    const pullLine = squash(await page.locator('.sw-line').innerText());
    check(/^Pull · \d+ exercises · \d+ sets · ≈?\d+ min$/.test(pullLine), `${where}: Pull line reads "${pullLine}"`);
    await chipsFit(page, where);
    await buildInView(page, where);
    await toBottom(page);
    await shot(page, 'preset', where);

    // Body parts: editing a part clears the preset. (#296 r2, owner) The core chip reads "Core".
    await chip(page, 'Pull').click(); // off
    check(await page.locator('.sw-chip', { hasText: /^Abs/ }).count() === 0, `${where}: a chip still reads "Abs"`);
    await chip(page, 'Shoulders').click();
    await chip(page, 'Arms').click();
    await chip(page, 'Core').click();
    check(await chip(page, 'Core').getAttribute('aria-pressed') === 'true', `${where}: no "Core" chip to pick`);
    check(await chip(page, 'Pull').getAttribute('aria-pressed') === 'false', `${where}: a preset stays on after editing parts`);
    const partsLine = squash(await page.locator('.sw-line').innerText());
    check(/^Shoulders \+ Arms \+ Core · \d+ exercises · \d+ sets · ≈?\d+ min$/.test(partsLine), `${where}: parts line reads "${partsLine}"`);
    await chipsFit(page, where);
    await buildInView(page, where);
    await toBottom(page);
    await shot(page, 'parts', where);

    // Pull → Build: Today is Pull, nothing stored but the override's focus, the plan stays on Push.
    await chip(page, 'Shoulders').click();
    await chip(page, 'Arms').click();
    await chip(page, 'Core').click();
    await chip(page, 'Pull').click();
    const before = await stored(page);
    await page.locator('.sw-build').click();
    await page.locator('.sheet--switch').waitFor({ state: 'detached' });
    check(/Pull/.test(await heroTitle(page)) && !/Push/.test(await heroTitle(page)), `${where}: Today reads "${await heroTitle(page)}" after building Pull`);
    const after = await stored(page);
    check(JSON.stringify(after.programCursor) === JSON.stringify(before.programCursor), `${where}: the plan cursor moved`);
    check(JSON.stringify(after.todayOverride?.focus) === JSON.stringify(['Back', 'Biceps']), `${where}: override focus ${JSON.stringify(after.todayOverride)}`);
    check(Object.keys(after).sort().join() === Object.keys(before).sort().join(), `${where}: stored keys changed`);
    const bar = squash(await page.locator('.t7-today-only__l').innerText());
    check(/^Today only: Pull \(you chose\)/.test(bar), `${where}: bar reads "${bar}"`);
    // (#296 r2) The toast clears the greeting; the hero names the built day (no badge to echo it, design P1).
    await toastClear(page, where, '"Changed for today"');
    const built = await heroDay(page);
    check(built === 'Pull' && await noBadge(page), `${where}: hero day "${built}", or the closed card shows a badge`);
    await shot(page, 'built', where);

    // Undo returns to the planned day.
    await page.locator('.t7-today-only__undo').click();
    check(await heroTitle(page) === planned, `${where}: Undo left "${await heroTitle(page)}"`);
    check(await heroDay(page) === 'Push' && await noBadge(page), `${where}: after Undo the hero reads "${await heroTitle(page)}" or a badge shows`);
    await toastClear(page, where, 'Undo');

    // (#296 r2) A described day as Plan today with me stores it (the same override, its own focus):
    // the hero names it too.
    await page.evaluate(([key, override]) => {
      const saved = JSON.parse(localStorage.getItem(key));
      saved.state.todayOverride = { ...override, focus: ['Shoulders', 'Biceps', 'Triceps'] };
      localStorage.setItem(key, JSON.stringify(saved));
    }, [KEY, after.todayOverride]);
    await page.reload();
    await page.waitForSelector('.t7-hero');
    const described = await heroDay(page);
    check(Boolean(described) && described !== 'Push' && await noBadge(page), `${where}: described day: hero "${described}", or the closed card shows a badge`);
    await page.locator('.t7-today-only__undo').click();
    check(await heroDay(page) === 'Push' && await noBadge(page), `${where}: after the described day's Undo the hero reads "${await heroTitle(page)}" or a badge shows`);

    // Limited: bodyweight today, Arms (no biceps work without gear); the reason and the gear fix show.
    await page.locator('.t7-pill--gym').click();
    await page.getByRole('button', { name: /^Bodyweight/ }).click();
    await openSwitch(page);
    await chip(page, 'Arms').click();
    const limited = squash(await page.locator('.sw-out').innerText());
    check(/Limited/.test(limited) && /Not possible here: no biceps exercise with this gear/.test(limited), `${where}: limited pick reads "${limited}"`);
    check(await page.getByRole('button', { name: "Change today's gear" }).count() === 1, `${where}: no gear fix on a gear gap`);
    await buildInView(page, where);
    await toBottom(page);
    await shot(page, 'limited', where);
    await chip(page, 'Arms').click();
    await chip(page, 'Back').click();
    // #504: the door-frame row trains back with no gear, so a bodyweight Back day builds and is never Not enough.
    const back = squash(await page.locator('.sw-out').innerText());
    check(!await page.locator('.sw-build').isDisabled() && !/Not enough/.test(back), `${where}: a bodyweight Back day does not build: "${back}"`);

    // The pain link opens Plan today with me; Switch never asks about pain itself.
    check(!/pain|hurt/i.test(squash(await page.locator('.sw-chips').first().innerText())), `${where}: Switch asks about pain`);
    await page.getByRole('button', { name: /Sore or hurt\? Plan today with me/ }).click();
    await page.getByText('How long do you have?').waitFor({ timeout: 3000 }).catch(() => {});
    check(await page.getByText('How long do you have?').count() === 1, `${where}: the pain link did not open the planner`);
    await page.close();
  }

  // (#397, #430) Switch is live while a session runs. Opening it never ends the open workout (#430: asking and
  // previewing never edit it); picking another day closes an empty one quietly, with no sheet in between.
  // The sets-logged path (the start-conflict sheet) is in scripts/e2e/end-workout.mjs.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await onboard(page);
  await startWorkout(page);
  await page.getByRole('button', { name: 'Minimize workout' }).click();
  await page.locator('.t7-hero').waitFor();
  const switchPill = page.getByRole('button', { name: 'Switch workout' });
  check(await switchPill.count() === 1, '390x844: no Switch pill on Today while a session runs');
  check(await switchPill.isEnabled(), '390x844: Switch is disabled while a session runs (#397: no dead chip)');
  await switchPill.click();
  await page.locator('.sheet--switch').waitFor({ timeout: 3000 }).catch(() => {});
  check(await page.locator('.sheet--switch').count() === 1, '390x844: Switch with an empty session open did not open Switch');
  check((await stored(page))?.current !== null, '390x844: opening Switch ended the open workout (#430)');
  await page.locator('.sheet--switch button.len-opt:not([aria-current])').first().click();
  await page.locator('.sheet--switch').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  check(await page.getByRole('dialog').count() === 0, '390x844: picking a day with an empty workout open asked a question');
  check((await stored(page))?.current === null, '390x844: picking a day left the empty session open');
  await page.close();
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

if (failures.length) {
  console.error(`switch-picks: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('switch-picks: ok');
