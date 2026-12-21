// (S15, #522) The focus card logger, Chromium and WebKit at 390x844 and 360x780:
// - "Exercise X of Y" shows once; the header's More holds How-to, History and Replace;
// - the ghost line reads Last time and PR; the reserved line under Log is the PR target only when all five
//   conditions hold (no history, a deload, an earlier set below its matched prior set, a time-budget trim
//   and a sore muscle each give the plain prescribed line, with no "beat" or "PR" words);
// - Log, the reserved line's height and the set table below sit where they were with and without the PR
//   target (#522 review 1: two lines reserved), and the line reads the set as programmed: stepping never moves it;
// - Cancel on a logged set is a plain restore: history 45, logged 50, + 1 rep, Cancel gives back 50 × its reps,
//   with no Heads-up and no toast (#522 review 1), and re-tapping the open row keeps what Cancel restores;
// - logging hands the card to rest (no dock): Skip rest names the next set, then rest runs out to "Rest over"
//   with Start set N; editing a logged set offers "Save set N" and Cancel (which puts it back);
// - the set table folds to "+N sets" past 4 rows; all logged ends in one "Finish workout".
// E2E_SHOTS=<dir> saves the seven states as 522-<state>-<engine>-<w>x<h>.png.
//
//   npm run e2e        (builds, then runs this against the built app)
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
const KEY = 'fitbod-clone-v1';
const DAY0 = new Date('2026-11-02T08:00:00');
const server = await preview({ preview: { port: 4522, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const squash = (text) => text.replace(/\s+/g, ' ').trim();
const LOG = 'button.lg-log:not(.lg-log--back):not([disabled])';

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

async function startWorkout(page) {
  const start = page.getByRole('button', { name: 'Start workout' });
  const previewButton = page.getByRole('button', { name: 'Preview workout' });
  await start.or(previewButton).first().waitFor();
  if (!(await start.first().isVisible())) {
    await previewButton.first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor();
  }
  await page.getByRole('button', { name: 'Start workout' }).first().click();
  await page.locator('.lg-ex').waitFor();
}

/** Two days ago: Bench Press 5 × 45 lb × 6, every set done (the PR is 45 × 6). `feedback`: how it felt. */
async function seedBench(page, feedback) {
  await page.evaluate(({ key, feedback }) => {
    const saved = JSON.parse(localStorage.getItem(key));
    const ended = new Date(Date.now() - 2 * 864e5).toISOString();
    const five = (row) => Array.from({ length: 5 }, () => ({ ...row }));
    saved.state.history = [{
      id: 'w-bench', date: ended, endedAt: ended, name: 'Upper A', dayIndex: 0, status: 'completed', completedEarly: false,
      ...(feedback ? { feedback } : {}),
      exercises: [{ exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press',
        planned: five({ weight: 20.41, reps: 6 }), performed: five({ weight: 20.41, reps: 6, done: true, completedAt: ended }) }],
    }];
    saved.state.current = null;
    localStorage.setItem(key, JSON.stringify(saved));
  }, { key: KEY, feedback });
  await page.reload();
  await page.waitForSelector('.t7-hero');
}

/** Edits the stored state, then reloads into the logger. */
async function edit(page, change) {
  await page.evaluate(({ key, change }) => {
    const saved = JSON.parse(localStorage.getItem(key));
    new Function('state', change)(saved.state);
    localStorage.setItem(key, JSON.stringify(saved));
  }, { key: KEY, change });
  await page.reload();
  const resume = page.getByRole('button', { name: /^Resume( workout)?$/ });
  await resume.or(page.locator('.lg-ex')).first().waitFor();
  if (await resume.first().isVisible()) await resume.first().click();
  await page.locator('.lg-ex').waitFor();
}

const card = (page) => page.locator('section.lg-focus');
const target = (page) => page.locator('section.lg-focus .lg-target');
const targetText = async (page) => squash(await target(page).innerText());
/** Log's top: the same whether or not the PR target shows. (#557) Log lives in the dock, so it is measured on the
 *  screen, and the card's own height is read alongside it (the reserved line keeps both fixed). */
const logOffset = (page) => page.evaluate(() => {
  const box = document.querySelector('section.lg-focus');
  const log = document.querySelector('.lg-dock button.lg-log');
  return box && log ? `${Math.round(log.getBoundingClientRect().top)}/${Math.round(box.getBoundingClientRect().height)}` : null;
});
/** (#522 review 1) The reserved line's height, and the set table's top, both measured from the card's top. */
const layout = (page) => page.evaluate(() => {
  const box = document.querySelector('section.lg-focus')?.getBoundingClientRect();
  const line = document.querySelector('section.lg-focus .lg-target')?.getBoundingClientRect();
  const table = document.querySelector('section.lg-list')?.getBoundingClientRect();
  return box && line && table ? `line ${Math.round(line.height)}, table ${Math.round(table.top - box.top)}` : null;
});
const exerciseOfCount = async (page) => ((await page.locator('#root').innerText()).match(/Exercise \d+ of \d+/g) ?? []).length;
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
/** (S7, #514) Every visible control in this state is at least 44x44 (the same rule as tap-targets-514). */
async function targets(page, state, where) {
  // Settle first: a sheet or toast measured mid-slide/scale reads 43.x and flakes (#557 round 2). The 44px rule itself is unchanged.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {}))));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const small = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button]')) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (!(r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth)) continue;
      if (s.visibility === 'hidden' || s.display === 'none' || el.closest('[inert]') || el.closest('.sr-only')) continue;
      if (s.position === 'absolute' && el.offsetWidth <= 1) continue;
      if (r.width < 44 || r.height < 44) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
  check(small.length === 0, `${where} ${state}: controls under 44x44: ${small.join('; ')}`);
}
async function shot(page, state, where) {
  await targets(page, state, where);
  if (!SHOTS) return;
  // Lesson 29: let the screen settle (fonts, images, the rest-over flash) before the picture.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `522-${state}-${where}.png`) });
}
/** Runs the installed clock to the second rest reaches zero, then waits for "Rest over". */
async function runOutRest(page) {
  const timer = page.locator('.lg-dock__clock[role="timer"]');
  await timer.waitFor();
  const seconds = Number((await timer.getAttribute('aria-label')).match(/(\d+) seconds/)[1]);
  await page.clock.runFor(seconds * 1000);
  await page.locator('.lg-dock--over').waitFor({ timeout: 3000 });
}

async function runOne(engine, engineName, width, height) {
  const where = `${engineName}-${width}x${height}`;
  const browser = await engine.launch();
  try {
    // ---------- A. A first-ever session: no history, the plain line; rest, rest over, editing, all logged ----------
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.clock.install({ time: DAY0 });
    await onboard(page);
    await startWorkout(page);
    await card(page).waitFor();
    check(await exerciseOfCount(page) === 1, `${where}: "Exercise X of Y" shows ${await exerciseOfCount(page)} times`);
    const plain = await targetText(page);
    // (design P1) The plain line no longer repeats the boxes ("Planned 45 lb × 6 reps"): its slot is kept, empty.
    check(plain === '' && await target(page).getAttribute('class') === 'lg-target lg-target--plain', `${where}: no history reads "${plain}"`);
    check(!/beat|PR/.test(plain), `${where}: the plain line names a PR`);
    const plainY = await logOffset(page);
    const plainLayout = await layout(page);
    check(plainLayout !== null, `${where}: no card, reserved line or set table to measure`);
    // The table: 5 sets fold to the one in play and "+4 sets".
    const more = page.locator('.lg-li--more');
    check(await more.count() === 1 && /^\+4 sets · \d+ × 6 each$/.test(squash(await more.innerText())),
      `${where}: the table does not fold past 4 rows (${await more.count() ? squash(await more.innerText()) : 'no more row'})`);
    check(await page.locator('.lg-list button.lg-li:not(.lg-li--more)').count() === 1, `${where}: the folded table shows more than set 1`);
    check(await fits(page), `${where}: sideways scroll on the card`);
    await shot(page, '1-start', where);
    // (#557 review 1) Weight, reps and Log are all on screen at once, above the dock, with nothing scrolled.
    const reach = await page.evaluate(() => {
      const dock = document.querySelector('.lg-dock').getBoundingClientRect().top;
      const box = (sel) => document.querySelector(sel)?.getBoundingClientRect();
      const w = box('.lg-field--w .lg-field__num'); const r = box('.lg-field--r .lg-field__num');
      return { dock, w: w && { top: w.top, bottom: w.bottom, left: w.left }, r: r && { top: r.top, bottom: r.bottom, left: r.left },
        sideBySide: Boolean(w && r && Math.abs(w.top - r.top) < 4 && r.left > w.left), scrolled: (document.querySelector('.flow-screen')?.scrollTop ?? 0) + window.scrollY };
    });
    check(reach.w && reach.r && reach.w.bottom <= reach.dock && reach.r.bottom <= reach.dock && reach.scrolled === 0,
      `${where}: weight or reps hidden under the dock without scrolling (${JSON.stringify(reach)})`);
    check(reach.sideBySide, `${where}: weight and reps are not side by side (${JSON.stringify(reach)})`);
    // More: How-to, History and Replace live in the header's More, not on the card.
    check(await page.locator('.lg-acts').count() === 0, `${where}: the chip row is still on the card`);
    await page.getByRole('button', { name: 'More', exact: true }).click();
    const sheet = page.getByRole('dialog');
    await sheet.waitFor();
    const rows = squash(await sheet.innerText());
    for (const label of ['Instructions and demo', 'History for this exercise', 'Replace for the remaining sets']) {
      check(rows.includes(label), `${where}: More has no "${label}" (${rows.slice(0, 160)})`);
    }
    await shot(page, '6-more-menu', where);
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'hidden' });

    // Log set 1: rest takes the card's place; no dock.
    await page.locator(LOG).first().click();
    const timer = page.locator('.lg-dock__clock[role="timer"]');
    await timer.waitFor();
    check(await card(page).count() === 0, `${where}: the card still shows during rest`);
    check(await page.locator('.lg-dock').count() === 1, `${where}: the rest dock is not the one dock`);
    const skip = page.locator('button.lg-go');
    const skipText = squash(await skip.innerText());
    check(/^(arrow_forward )?Skip rest, start set 2$/.test(skipText), `${where}: Skip reads "${skipText}"`);
    check(await page.getByRole('button', { name: /^Set 2, .*, next$/ }).count() === 1, `${where}: set 2 is not "Next" in the table`);
    check(/^\+3 sets · \d+ × 6 each$/.test(squash(await page.locator('.lg-li--more').innerText())), `${where}: during rest the table does not fold to "+3 sets"`);
    await skip.click();
    await card(page).waitFor();
    check(await timer.count() === 0, `${where}: Skip rest left the timer running`);
    check(squash(await page.locator('.lg-dock__count').innerText()) === 'Set 2 of 5', `${where}: after Skip the card is not set 2`);

    // Rest runs out: "Rest over", then Start set 3.
    await page.locator(LOG).first().click();
    await runOutRest(page);
    const over = page.locator('.lg-dock--over');
    const overText = squash(await over.innerText());
    // (design P1) The dock no longer repeats the exercise name: the big title above already shows it.
    check(/^Set 3 of 5 ?next 0:00 rest over Mute Change rest .*Start set 3$/.test(overText) && !overText.includes('Barbell Bench Press'),
      `${where}: rest over reads "${overText}"`);
    const startText = squash(await page.locator('button.lg-go').innerText());
    check(/^(arrow_forward )?Start set 3$/.test(startText), `${where}: Start reads "${startText}"`);
    await shot(page, '7-rest-over', where);
    await page.locator('button.lg-go').dispatchEvent('click');
    await card(page).waitFor();
    check(squash(await page.locator('.lg-dock__count').innerText()) === 'Set 3 of 5', `${where}: Start did not open set 3`);

    // Editing set 1: Save set 1 and Cancel; Cancel puts the set back.
    const row1 = page.getByRole('button', { name: /^Set 1, .*, logged, edit$/ });
    const row1Name = await row1.getAttribute('aria-label');
    await row1.click();
    await page.getByRole('button', { name: 'Save set 1' }).waitFor();
    check(squash(await page.locator('.lg-focus__set').innerText()) === 'Editing set 1', `${where}: the card does not say Editing set 1`);
    check(/^Logged \d+ × 6$/.test(squash(await page.locator('.lg-focus .lg-chip').innerText())), `${where}: no "Logged" chip`);
    const cancel = page.getByRole('button', { name: 'Cancel · back to set 3' });
    check(await cancel.count() === 1, `${where}: no "Cancel · back to set 3"`);
    await page.getByRole('button', { name: '+ 1 rep' }).click();
    await page.waitForTimeout(100);
    check(await page.locator('.lg-focus input[aria-label="Set 1 reps"]').inputValue() === '7', `${where}: + 1 rep did not move set 1 to 7`);
    await shot(page, '4-editing', where);
    // Tapping the open row again keeps what Cancel puts back (#522 review 1).
    await page.getByRole('button', { name: /^Set 1, .*, logged, edit$/ }).click();
    await cancel.click();
    await card(page).waitFor();
    check(await page.getByRole('button', { name: row1Name }).count() === 1, `${where}: Cancel did not put set 1 back (${row1Name})`);
    await page.getByRole('button', { name: row1Name }).click();
    await page.getByRole('button', { name: '+ 1 rep' }).click();
    await page.getByRole('button', { name: 'Save set 1' }).click();
    check(await page.getByRole('button', { name: /^Set 1, \d+ lb × 7, logged, edit$/ }).count() === 1, `${where}: Save set 1 did not keep 7 reps`);

    // All logged: one Finish workout in the page.
    for (let guard = 0; guard < 120; guard += 1) {
      if (await page.locator('.lg-go--finish').count()) break;
      const next = page.locator(`${LOG}, button.lg-go:not(.lg-go--finish)`).first();
      if (!(await next.count())) { await page.waitForTimeout(50); continue; }
      await next.dispatchEvent('click');
    }
    const finish = page.getByRole('button', { name: 'Finish workout' });
    check(await finish.count() === 1, `${where}: all logged has ${await finish.count()} Finish workout buttons`);
    // (#557) The last exercise holds on "Set N of N done" with the dock saying so, until Finish.
    const sum = squash(await page.locator('.lg-dock__why').innerText().catch(() => ''));
    check(/^All \d+ sets logged\. Finish to see what moved\.$/.test(sum), `${where}: all logged reads "${sum}"`);
    check(await fits(page), `${where}: sideways scroll when all logged`);
    await shot(page, '5-all-logged', where);
    check(errors.length === 0, `${where}: page errors (${errors.join('; ')})`);
    await page.close();

    // ---------- B. Last time 45 × 6, every set done: the next set beats the PR ----------
    const pr = await browser.newPage({ viewport: { width, height } });
    await pr.clock.install({ time: DAY0 });
    await onboard(pr);
    await seedBench(pr);
    await startWorkout(pr);
    await card(pr).waitFor();
    check(squash(await pr.locator('.lg-ghost').innerText()) === 'Last time 45 × 6 · PR 45 × 6', `${where}: ghost reads "${await pr.locator('.lg-ghost').innerText()}"`);
    const beat = await targetText(pr);
    check(/^Log \d+ × \d+ to beat your PR by (\d+ lb|\d+ reps?)$/.test(beat), `${where}: beats the PR reads "${beat}"`);
    check(await logOffset(pr) === plainY, `${where}: Log moved with the PR target (${await logOffset(pr)} vs ${plainY})`);
    check(await layout(pr) === plainLayout, `${where}: the reserved line or the set table moved with the PR target (${await layout(pr)} vs ${plainLayout})`);
    check(await exerciseOfCount(pr) === 1, `${where}: "Exercise X of Y" not once with history`);
    await shot(pr, '2-start-callout', where);
    // Set 1 logged below its matched prior set (45 × 4 against 45 × 6): set 2 gets no target, even raised.
    await pr.getByRole('group', { name: 'Weight steps for set 1' }).getByRole('button', { name: /^− \d+ lb$/ }).click();
    // The line reads set 1 as programmed: stepping the weight never moves its numbers (Coach rule, #522 review 1).
    const set1 = await targetText(pr);
    check(set1 === beat, `${where}: stepping set 1 moved the line ("${set1}" vs "${beat}")`);
    await pr.locator(LOG).first().click();
    await pr.locator('.lg-dock__clock[role="timer"]').waitFor();
    check(await pr.locator('.lg-callout').count() === 1, `${where}: no S9 line on the rest panel`);
    await shot(pr, '3-rest', where);
    await pr.locator('button.lg-go').click();
    await card(pr).waitFor();
    const below = await targetText(pr);
    check(below === '' && await target(pr).getAttribute('class') === 'lg-target lg-target--plain', `${where}: after a set below its prior set, set 2 reads "${below}"`);
    await pr.getByRole('button', { name: /^\+ \d+ lb$/ }).click();
    check(await targetText(pr) === below, `${where}: stepping set 2 moved the plain line ("${await targetText(pr)}" vs "${below}")`);
    // (The raised load opens the big-jump note in the card, so Log's height is checked on the other cases.)
    await pr.close();

    // ---------- C. A deload ("Too much" last time), D. a time-budget trim, E. a sore muscle: plain ----------
    for (const [name, feedback, change] of [
      ['deload', 'too-much', null],
      ['time-trim', undefined, 'state.current.exercises[0].originalPlannedSets = state.current.exercises[0].performed.length + 2;'],
      ['sore', undefined, `const d = new Date(Date.now()); const p = (v) => String(v).padStart(2, '0');
        state.todayOverride = { date: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), minutes: 60, equipment: [], support: [],
          appliedAt: d.toISOString(), skip: ['Chest'] };`],
    ]) {
      const other = await browser.newPage({ viewport: { width, height } });
      await other.clock.install({ time: DAY0 });
      await onboard(other);
      await seedBench(other, feedback);
      await startWorkout(other);
      if (change) await edit(other, change);
      await card(other).waitFor();
      const text = await targetText(other);
      check(text === '' && await target(other).getAttribute('class') === 'lg-target lg-target--plain', `${where}: ${name} reads "${text}"`);
      check(await logOffset(other) === plainY, `${where}: Log moved on ${name}`);
      check(await layout(other) === plainLayout, `${where}: the reserved line or the set table moved on ${name} (${await layout(other)} vs ${plainLayout})`);
      await other.close();
    }

    // ---------- F. History 45, set 1 logged at 50, + 1 rep, Cancel: a plain restore (#522 review 1) ----------
    const back = await browser.newPage({ viewport: { width, height } });
    const backErrors = [];
    back.on('pageerror', (error) => backErrors.push(String(error)));
    await back.clock.install({ time: DAY0 });
    await onboard(back);
    await seedBench(back);
    await startWorkout(back);
    await card(back).waitFor();
    const weightIn = back.locator('section.lg-focus .lg-field:not(.lg-field--r) input');
    for (let guard = 0; guard < 10 && Number(await weightIn.inputValue()) < 50; guard += 1) {
      await back.getByRole('group', { name: 'Weight steps for set 1' }).getByRole('button', { name: /^\+ \d+ lb$/ }).click();
    }
    check(await weightIn.inputValue() === '50', `${where} F: set 1 is not at 50 (${await weightIn.inputValue()})`);
    const reps = await back.locator('.lg-focus input[aria-label="Set 1 reps"]').inputValue();
    await back.locator(LOG).first().click();
    await back.locator('.lg-dock__clock[role="timer"]').waitFor();
    await back.locator('button.lg-go').click();
    await card(back).waitFor();
    const set2 = await back.getByRole('button', { name: /^Set 2, .*, now$/ }).getAttribute('aria-label');
    const logged = `Set 1, 50 lb × ${reps}, logged, edit`;
    // The Set 1 updated toast from logging is gone before the edit starts.
    const notices = '.done-toast, .app-alerts .notice-card, .lg-note--held';
    await back.getByRole('button', { name: logged }).click();
    await back.getByRole('button', { name: 'Save set 1' }).waitFor();
    await back.getByRole('button', { name: '+ 1 rep' }).click();
    await back.waitForTimeout(100);
    check(await back.locator('.lg-focus input[aria-label="Set 1 reps"]').inputValue() === String(Number(reps) + 1), `${where} F: + 1 rep did not move set 1`);
    await back.getByRole('button', { name: 'Cancel · back to set 2' }).click();
    await card(back).waitFor();
    await back.waitForTimeout(100);
    check(await back.getByRole('button', { name: logged }).count() === 1, `${where} F: Cancel did not give back "${logged}"`);
    check(await back.getByRole('button', { name: set2 }).count() === 1, `${where} F: Cancel left set 2 changed (wanted "${set2}")`);
    const left = squash(await back.locator(notices).allInnerTexts().then((all) => all.join(' | ')));
    check(left === '', `${where} F: Cancel raised a notice ("${left}")`);
    check(!/Heads-up|updated/.test(squash(await back.locator('#root').innerText())), `${where} F: Cancel left a Heads-up or an "updated" toast`);
    check(backErrors.length === 0, `${where} F: page errors (${backErrors.join('; ')})`);
    await back.close();
    console.log(`${where}: ok ("${plain}" / "${beat}")`);
  } finally {
    await browser.close();
  }
}

try {
  for (const [engine, engineName] of [[chromium, 'chromium'], [webkit, 'webkit']]) {
    for (const [width, height] of [[390, 844], [360, 780]]) await runOne(engine, engineName, width, height);
  }
} finally {
  server.httpServer.close();
}
if (failures.length) {
  console.error(`focus-card-522: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('focus-card-522: pass');
