// (#327) A typed working weight more than 10% over the last logged one applies to the typed set only:
// the sets it would carry to keep (or go back to) their start-of-burst values, and a Heads-up offers
// "Apply to all", which carries as #309 does with an Undo that restores every set. Typed one key at a
// time (lessons 26, 28). kg at 390x844 and 360x780, then 390x650 with the keyboard open (lesson 16).
// The lead lift is seeded with a finished session at 60 kg and today's sets at 60 kg.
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
const server = await preview({ preview: { port: 4189, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const KEY = 'fitbod-clone-v1';

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: 'kg', exact: true }).click();
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Beginner/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^3\s*days$/ }).click();
  await page.getByRole('button', { name: '60 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'At a gym' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
  await startWorkout(page);
  await page.waitForSelector('.lg-ex');
}

/**
 * The lead lift was last done at 60 kg (a finished session a week ago), and today's sets all show 60.
 * Written to storage, then reloaded, so every scenario starts from the same sets.
 */
async function seed(page, today = 60, reps1 = null) {
  await page.evaluate(([key, today, reps1]) => {
    const saved = JSON.parse(localStorage.getItem(key));
    const { state } = saved;
    const current = state.current;
    const lead = current.exercises.findIndex((exercise) => !exercise.skipped);
    const week = new Date(Date.parse(current.date) - 7 * 864e5).toISOString();
    const done = structuredClone(current);
    done.id = `${current.id}-last-week`;
    done.date = week;
    done.status = 'completed';
    done.endedAt = week;
    done.completedEarly = true;
    done.exercises = [done.exercises[lead]];
    done.exercises[0].performed = done.exercises[0].performed.map((set) => ({ ...set, weight: 60, done: true, completedAt: week }));
    done.exercises[0].planned = done.exercises[0].planned.map((set) => ({ ...set, weight: 60 }));
    state.history = [done];
    current.exercises[lead].performed = current.exercises[lead].performed.map((set) => ({ ...set, weight: today, done: false, completedAt: null }));
    current.exercises[lead].planned = current.exercises[lead].planned.map((set) => ({ ...set, weight: today }));
    current.exercises[lead].planned = current.exercises[lead].planned.map((set, i) => ({ ...set, reps: current.exercises[lead].performed[i].reps }));
    if (reps1 !== null) current.exercises[lead].performed[0].reps = reps1;
    localStorage.setItem(key, JSON.stringify(saved));
  }, [KEY, today, reps1]);
  await page.reload();
  const resume = page.locator('.rrow__go');
  await Promise.race([page.waitForSelector('.lg-ex'), resume.waitFor()]);
  if (!(await page.locator('.lg-ex').count())) await resume.click();
  await page.waitForSelector('.lg-ex');
}

/** (#513) Later planned sets fold into "+N sets": open them so every set's row can be read. */
async function expandRows(page) {
  const more = page.locator('.lg-list .lg-li--more');
  if (await more.count()) await more.first().click();
}

/** The weight each set shows: (#380) its list row's "Set N, 80 kg × 8, edit", which follows every keystroke. */
const rowWeights = () => [...document.querySelectorAll('.lg-list button.lg-li:not(.lg-li--more)')]
  .map((row) => (row.getAttribute('aria-label').match(/^Set \d+, (.*) × /)?.[1] ?? '').replace(/^—$/, '').replace(/ (lb|kg)$/, ''))
  .join(',');
async function shown(page) {
  await expandRows(page);
  return page.evaluate(rowWeights);
}

/** The lead lift's stored reps. */
async function storedReps(page) {
  return page.evaluate((key) => {
    const { state } = JSON.parse(localStorage.getItem(key));
    const lead = state.current.exercises.find((exercise) => !exercise.skipped);
    return lead.performed.map((set) => `${set.weight}x${set.reps}${set.done ? "d" : ""}`).join(',');
  }, KEY);
}

/** The lead lift's stored weights, so a value the screen shows is also the value kept (lesson 27). */
async function stored(page) {
  return page.evaluate((key) => {
    const { state } = JSON.parse(localStorage.getItem(key));
    const lead = state.current.exercises.find((exercise) => !exercise.skipped);
    return lead.performed.map((set) => set.weight).join(',');
  }, KEY);
}

const weightCell = (page, n) => page.getByLabel(new RegExp(`^Set ${n} weight`));
/** (#380) Put set `n` on the focus card (tap its row) unless it is already there. */
async function onCard(page, n) {
  await expandRows(page);
  const label = ((await page.locator('section.lg-focus').count()) ? await page.locator('section.lg-focus').getAttribute('aria-label') : '') ?? '' /* (#522) none during rest */;
  if (new RegExp(`(^|, )set ${n} of`, 'i').test(label)) return;
  // (#522) Past 4 rows the table folds to "+N sets": open it first.
  const fold = page.locator('.lg-li--more');
  if (await fold.count()) await fold.click();
  await page.getByRole('button', { name: new RegExp(`^Set ${n}, .*, (edit|next)$`) }).click(); // (#522) next: up while rest runs
}
const card = (page) => page.locator('.lg-note--held .notice-card--headsUp');
const toast = (page) => page.locator('.done-toast');
const text = async (locator) => (await locator.count()) ? (await locator.first().innerText()).replace(/\s+/g, ' ').trim() : '';

/**
 * Rows, storage and the toast in one read: a Done toast lives 4 s (#295), so a step that then taps its
 * Undo reads everything at once instead of one round trip per check (slow CI runners).
 */
async function snapshot(page) {
  await expandRows(page);
  return page.evaluate((key) => {
    const rows = [...document.querySelectorAll('.lg-list button.lg-li:not(.lg-li--more)')]
      .map((row) => (row.getAttribute('aria-label').match(/^Set \d+, (.*) × /)?.[1] ?? '').replace(/^—$/, '').replace(/ (lb|kg)$/, ''))
      .join(',');
    const { state } = JSON.parse(localStorage.getItem(key));
    const lead = state.current.exercises.find((exercise) => !exercise.skipped);
    return {
      shown: rows,
      stored: lead.performed.map((set) => set.weight).join(','),
      toast: (document.querySelector('.done-toast')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      held: document.querySelectorAll('.lg-note--held .notice-card--headsUp').length,
    };
  }, KEY);
}

/** Tap a control that should be there; a missing one is a failed check, not a crash, so every later step still reports. */
async function tap(locator, message) {
  const there = (await locator.count()) === 1;
  check(there, message);
  if (there) await locator.click();
}

/** Select the cell's value, then type one key at a time, as a phone keyboard does. */
async function typeKeys(page, n, keys) {
  await onCard(page, n);
  await weightCell(page, n).click();
  await page.keyboard.press('ControlOrMeta+A');
  for (const key of keys) await page.keyboard.press(key);
}

/** Is the element wholly inside the band and the one hit at its centre? */
async function inBand(page, locator, top, bottom) {
  if ((await locator.count()) !== 1) return { ok: false, box: null };
  const box = await locator.boundingBox();
  if (!box) return { ok: false, box };
  const owns = await locator.evaluate((el) => {
    const b = el.getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return Boolean(hit && (hit === el || el.contains(hit)));
  });
  return { ok: box.y >= top - 0.5 && box.y + box.height <= bottom + 0.5 && owns, box };
}

/** Wait for finite animations to finish before a shot (lesson 29). */
async function settle(page) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
    .map((a) => a.finished.catch(() => undefined))));
  await page.waitForTimeout(100);
}

const HELD = (kg, set) => `${kg} kg is ${Math.round(((kg - 60) / 60) * 100)}% over last time. Applied to set ${set} only.`;
const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height } });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await onboard(page);
    await seed(page);
    const sets = (await shown(page)).split(',').length;
    const all = (kg) => Array(sets).fill(kg).join(',');
    const first = (kg, rest = 60) => [kg, ...Array(sets - 1).fill(rest)].join(',');
    check(await shown(page) === all(60), `${where}: seeded sets show 60 (${await shown(page)})`);
    if (shots) { await settle(page); await page.screenshot({ path: `${shots}/327-before-${width}.png` }); }

    // A. 8 then 0 from 60: the 8 carries; the 0 makes 80, so the burst's carries go back and set 1 keeps 80.
    await typeKeys(page, 1, ['8']);
    check(await shown(page) === all(8), `${where} A: 8 carries to every set (${await shown(page)})`);
    await page.keyboard.press('0');
    check(await shown(page) === first(80), `${where} A: 80 stays on set 1, the rest go back to 60 (${await shown(page)})`);
    check(await stored(page) === first(80), `${where} A: stored as shown (${await stored(page)})`);
    check((await text(card(page))).startsWith(HELD(80, 1)), `${where} A: the Heads-up reads "${HELD(80, 1)}" (${await text(card(page))})`);
    check(await card(page).getByRole('button', { name: 'Apply to all' }).count() === 1, `${where} A: one action, Apply to all`);
    check(await card(page).getByRole('button', { name: 'Undo' }).count() === 0, `${where} A: no Undo on the Heads-up`);
    if (shots) { await settle(page); await page.screenshot({ path: `${shots}/327-after-held-${width}.png` }); }
    // Backspace to 8: the notice goes and 8 carries again; 0 again holds 80 again.
    await page.keyboard.press('Backspace');
    check(await shown(page) === all(8), `${where} A: backspace to 8 carries again (${await shown(page)})`);
    check(await card(page).count() === 0, `${where} A: backspace clears the Heads-up (${await text(card(page))})`);
    await page.keyboard.press('0');
    check(await shown(page) === first(80), `${where} A: 0 again holds 80 on set 1 (${await shown(page)})`);
    // Apply to all carries as #309; Undo restores every set, including the ones the burst reverted.
    await tap(card(page).getByRole('button', { name: 'Apply to all' }), `${where} A: Apply to all is offered`);
    const applied = await snapshot(page);
    await tap(toast(page).getByRole('button', { name: 'Undo' }), `${where} A: the carry toast offers Undo`);
    check(applied.shown === all(80), `${where} A: Apply to all carries 80 (${applied.shown})`);
    check(applied.stored === all(80), `${where} A: Apply to all is stored (${applied.stored})`);
    check(applied.toast.includes(`80 kg applied to sets 2 to ${sets}`), `${where} A: the carry toast (${applied.toast})`);
    check(applied.held === 0, `${where} A: the Heads-up is gone after Apply to all`);
    check(await shown(page) === first(80), `${where} A: Undo puts sets 2+ back to 60 (${await shown(page)})`);
    check(await stored(page) === first(80), `${where} A: Undo is stored (${await stored(page)})`);

    if (shots) {
      await seed(page);
      await typeKeys(page, 1, ['8', '0']);
      await weightCell(page, 1).blur();
      await card(page).getByRole('button', { name: 'Apply to all' }).click();
      await settle(page);
      await page.screenshot({ path: `${shots}/327-after-apply-${width}.png` });
    }

    // B. 6 then 7: 67 is over (12%); backspace and 6 makes 66, exactly 10%, which carries.
    await seed(page);
    await typeKeys(page, 1, ['6']);
    check(await shown(page) === all(6), `${where} B: 6 carries (${await shown(page)})`);
    await page.keyboard.press('7');
    check(await shown(page) === first(67), `${where} B: 67 stays on set 1 (${await shown(page)})`);
    check((await text(card(page))).startsWith(HELD(67, 1)), `${where} B: "${HELD(67, 1)}" (${await text(card(page))})`);
    await page.keyboard.press('Backspace');
    await page.keyboard.press('6');
    check(await shown(page) === all(66), `${where} B: 66 carries to every set (${await shown(page)})`);
    check(await card(page).count() === 0, `${where} B: no Heads-up at exactly 10%`);

    // C. 1, 0, 0: 1 and 10 carry, 100 is held; a refused paste then reverts the whole burst.
    await seed(page);
    await typeKeys(page, 1, ['1', '0']);
    check(await shown(page) === all(10), `${where} C: 10 carries (${await shown(page)})`);
    await page.keyboard.press('0');
    check(await shown(page) === first(100), `${where} C: 100 stays on set 1 (${await shown(page)})`);
    await page.evaluate((value) => navigator.clipboard.writeText(value), '99999');
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('ControlOrMeta+V');
    check(await shown(page) === all(60), `${where} C: the refused paste puts every set back to 60 (${await shown(page)})`);
    check(await stored(page) === all(60), `${where} C: nothing stored holds the burst's loads (${await stored(page)})`);
    check(await card(page).count() === 0, `${where} C: the Heads-up goes with the refused burst (${await text(card(page))})`);

    // D. Any set: 8, 0 in set 3 holds set 3 only, and says so. Logging a set leaves it up (it never
    // blocks logging); Apply to all still carries; an edit in another cell clears it.
    await seed(page);
    await typeKeys(page, 3, ['8', '0']);
    const third = [60, 60, 80, ...Array(sets - 3).fill(60)].join(',');
    check(await shown(page) === third, `${where} D: 80 stays on set 3 (${await shown(page)})`);
    check((await text(card(page))).startsWith(HELD(80, 3)), `${where} D: "${HELD(80, 3)}" (${await text(card(page))})`);
    await weightCell(page, 3).blur();
    await onCard(page, 1);
    await page.getByRole('button', { name: 'Log set 1', exact: true }).click();
    check(await card(page).count() === 1, `${where} D: logging set 1 leaves the Heads-up up`);
    await tap(card(page).getByRole('button', { name: 'Apply to all' }), `${where} D: Apply to all is still offered after logging set 1`);
    check(await shown(page) === [60, 60, 80, ...Array(sets - 3).fill(80)].join(','), `${where} D: Apply to all carries to sets 4+ only (${await shown(page)})`);
    await seed(page);
    await typeKeys(page, 1, ['8', '0']);
    await onCard(page, 2);
    await page.getByLabel(/^Set 2 reps/).click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.press('6');
    check(await card(page).count() === 0, `${where} D: an edit in another cell clears the Heads-up`);
    check(await shown(page) === first(80), `${where} D: and carries nothing (${await shown(page)})`);

    // F (review 1). A day whose later sets are empty ("go heavier"): logging the held set 1 carries no
    // load to them, so "Applied to set 1 only" stays true; Apply to all still carries.
    await seed(page, 0);
    await typeKeys(page, 1, ['8', '0']);
    const bare = [80, ...Array(sets - 1).fill('')].join(',');
    check(await shown(page) === bare, `${where} F: 80 on set 1, the rest empty (${await shown(page)})`);
    await weightCell(page, 1).blur();
    await onCard(page, 1);
    await page.getByRole('button', { name: 'Log set 1', exact: true }).click();
    check(await shown(page) === bare, `${where} F: logging the held set carries no load (${await shown(page)})`);
    check(await stored(page) === [80, ...Array(sets - 1).fill(0)].join(','), `${where} F: stored as shown (${await stored(page)})`);
    check((await text(card(page))).startsWith(HELD(80, 1)), `${where} F: the Heads-up stays (${await text(card(page))})`);
    await tap(card(page).getByRole('button', { name: 'Apply to all' }), `${where} F: Apply to all is offered`);
    check(await shown(page) === all(80), `${where} F: Apply to all carries 80 (${await shown(page)})`);

    // G (review 1). Set 1 at 3 reps, the rest at the planned reps; hold 80 on set 1, log it (#182 carries its
    // 3 reps to the later sets), Apply to all, Undo: the loads go back, the reps the log carried stay.
    await seed(page, 60, 3);
    await typeKeys(page, 1, ['8', '0']);
    await weightCell(page, 1).blur();
    await onCard(page, 1);
    await page.getByRole('button', { name: 'Log set 1', exact: true }).click();
    const loggedReps = await storedReps(page);
    check(loggedReps === ['80x3d', ...Array(sets - 1).fill('60x3')].join(','), `${where} G: the log carries 3 reps, no load (${loggedReps})`);
    await tap(card(page).getByRole('button', { name: 'Apply to all' }), `${where} G: Apply to all is offered`);
    await tap(toast(page).getByRole('button', { name: 'Undo' }), `${where} G: the carry toast offers Undo`);
    check(await storedReps(page) === loggedReps, `${where} G: Undo keeps the reps the log carried (${await storedReps(page)} vs ${loggedReps})`);

    check(errors.length === 0, `${where}: no page errors (${errors.join('; ')})`);
    console.log(`${where}: ${sets} sets; A-G done`);
    await context.close();
  }

  // E. 390x650 with the keyboard open (fake visualViewport, lesson 16): the notice and Apply to all sit
  // inside the visible band while set 1 is being typed.
  {
    const width = 390;
    const height = 650;
    const where = `${width}x${height} keyboard`;
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(() => {
      const real = window.visualViewport;
      const fake = new EventTarget();
      let covered = null;
      let shifted = 0;
      Object.defineProperty(fake, 'height', { get: () => covered ?? window.innerHeight });
      Object.defineProperty(fake, 'offsetTop', { get: () => shifted });
      Object.defineProperty(fake, 'width', { get: () => real?.width ?? window.innerWidth });
      Object.defineProperty(window, 'visualViewport', { get: () => fake });
      window.__fakeKeyboard = (visible, offsetTop = 0) => { covered = visible; shifted = offsetTop; fake.dispatchEvent(new Event('resize')); };
    });
    await onboard(page);
    await seed(page);
    const KB = 300;
    for (const n of [1, 3]) {
      for (const shift of [0, 120]) {
        await seed(page);
        await page.evaluate(() => window.scrollTo(0, 0));
        await onCard(page, n);
        await weightCell(page, n).click();
        await page.evaluate(([h, o]) => window.__fakeKeyboard(h, o), [height - KB, shift]);
        await page.keyboard.press('ControlOrMeta+A');
        await page.keyboard.press('8');
        await page.keyboard.press('0');
        await page.waitForTimeout(100);
        // (#380 fix 2) The band starts under the sticky top (opaque since #380), not at the window's top.
        const headerBottom = (await page.locator('.flow-header').boundingBox()).height;
        const top = Math.max(shift, headerBottom);
        const bottom = height - KB + shift;
        const tag = `${where} set ${n} (offsetTop ${shift})`;
        check(await card(page).count() === 1, `${tag}: the Heads-up shows`);
        for (const [label, loc] of [['notice', card(page)], ['Apply to all', card(page).getByRole('button', { name: 'Apply to all' })], ['weight cell', weightCell(page, n)]]) {
          const seen = await inBand(page, loc, top, bottom);
          check(seen.ok, `${tag}: ${label} outside the visible band ${top}-${bottom} (${JSON.stringify(seen.box)})`);
        }
        if (shots && shift === 0 && n === 1) {
          await settle(page);
          await page.screenshot({ path: `${shots}/327-after-keyboard-held-${width}x${height}.png` });
          await tap(card(page).getByRole('button', { name: 'Apply to all' }), `${tag}: Apply to all is offered`);
          await settle(page);
          await page.screenshot({ path: `${shots}/327-after-keyboard-apply-${width}x${height}.png` });
        }
        await page.evaluate(() => window.__fakeKeyboard(null, 0));
      }
    }
    // (#380 fix 2) CI failed E by a few pixels: a frame that lands late (slow CI) ran the card's "bring Log
    // into view" after the heads-up had opened, and card, heads-up and Log are taller than the band, so it
    // pushed the typed field under the sticky top. Here the keyboard is already up, and frames are held
    // until the keys are typed, so that order is certain. The field being typed and its heads-up win; Log
    // comes in only when it fits with them. Run again with the sticky top 10px taller, so a few pixels of
    // font metrics cannot flip the result.
    for (const taller of [0, 10]) {
      for (const shift of [0, 120]) {
        await seed(page);
        await page.evaluate((extra) => {
          document.getElementById('fix2-taller')?.remove();
          if (!extra) return;
          const style = document.createElement('style');
          style.id = 'fix2-taller';
          style.textContent = `.flow-header.lg-header { padding-bottom: ${extra}px; }`;
          document.head.append(style);
        }, taller);
        await page.evaluate(() => window.scrollTo(0, 0));
        await onCard(page, 3);
        await page.evaluate(([h, o]) => window.__fakeKeyboard(h, o), [height - KB, shift]);
        await page.evaluate(() => {
          window.__held = [];
          window.__raf = window.requestAnimationFrame;
          window.requestAnimationFrame = (callback) => window.__held.push(callback);
        });
        await weightCell(page, 3).focus();
        await page.keyboard.press('ControlOrMeta+A');
        await page.keyboard.press('8');
        await page.keyboard.press('0');
        await page.waitForTimeout(50);
        await page.evaluate(() => {
          window.requestAnimationFrame = window.__raf;
          for (const callback of window.__held) callback(performance.now());
        });
        await page.waitForTimeout(150);
        const headerBottom = (await page.locator('.flow-header').boundingBox()).height;
        const top = Math.max(shift, headerBottom);
        const bottom = height - KB + shift;
        const tag = `${where} keyboard already up, set 3 (offsetTop ${shift}, top +${taller}px)`;
        check(await card(page).count() === 1, `${tag}: the Heads-up shows`);
        for (const [label, loc] of [['weight cell', weightCell(page, 3)], ['notice', card(page)], ['Apply to all', card(page).getByRole('button', { name: 'Apply to all' })]]) {
          const seen = await inBand(page, loc, top, bottom);
          check(seen.ok, `${tag}: ${label} outside the visible band ${top}-${bottom} (${JSON.stringify(seen.box)})`);
        }
        await weightCell(page, 3).blur();
        await page.evaluate(() => window.__fakeKeyboard(null, 0));
      }
    }
    await page.evaluate(() => document.getElementById('fix2-taller')?.remove());
    if (shots) {
      await seed(page);
      await settle(page);
      await page.screenshot({ path: `${shots}/327-before-${width}x${height}.png` });
    }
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
console.log('PASS: a jump over 10% stays on its set, Apply to all carries with Undo, the notice sits in view with the keyboard open');
