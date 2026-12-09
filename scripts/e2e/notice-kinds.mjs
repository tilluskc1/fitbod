// Notices by meaning (#295): a today-only change says so in a dark Done toast for 4 s, with nothing
// beige on screen; the toast is gone in the logger; a toast never takes a tap meant for Start, Log or
// Finish and never covers Start; a failed save is a red Problem card that stays until Retry works;
// the install note is Today's one Heads-up card. Runs at 390x844, 360x780 and 390x650.
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
//   E2E_SHOTS=<dir> node scripts/e2e/notice-kinds.mjs   (one shot of each kind per size)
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
  const preview = p.getByRole('button', { name: /^(Preview workout|Train more today)$/ });
  // (#512, D3) Once today's workout is done Today has no dock. A new day shows once the app comes back
  // (it re-reads the clock then); extra work the same day is a described day ("Plan today with me").
  await start.or(preview).or(p.locator('.t7-state--done')).first().waitFor();
  if (!(await start.or(preview).count())) {
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await start.or(preview).first().waitFor({ timeout: 2000 }).catch(() => {});
  }
  if (!(await start.or(preview).count())) {
    // Still done today: the next planned workout is tomorrow's, so come back the next morning.
    // A reload drops the page's save-failure switch, so carry it over (the save error comes back on the next save).
    const [now, failing] = await p.evaluate(() => [Date.now(), Boolean(window.__failSaves)]);
    await p.clock.setFixedTime(new Date(now + 864e5));
    await p.reload();
    await p.waitForSelector('.t7-hero');
    if (failing) await p.evaluate(() => { window.__failSaves = true; });
    await start.or(preview).first().waitFor();
  }
  if (!(await start.first().isVisible())) {
    await preview.first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor();
  }
  await p.getByRole('button', { name: 'Start workout' }).first().click();
}
const server = await preview({ preview: { port: 4192, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const TOAST = '.done-toast';

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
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

/** Every animation but the toast's own 4 s life has finished, so a shot is never mid-slide. */
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => Number.isFinite(a.effect?.getComputedTiming?.().endTime) && !a.effect?.target?.closest?.('.done-toast'))
  .map((a) => a.finished.catch(() => {}))));

const shot = async (page, name, where) => {
  if (!shots) return;
  await settle(page);
  await page.waitForTimeout(250); // the toast's fade-in (5% of 4 s)
  await page.screenshot({ path: join(shots, `295-${name}-${where}.png`) });
};

/** A tap at the button's centre lands on the button itself, not on a toast or card over it. */
async function tapLands(page, locator, label, where) {
  const ok = await locator.first().evaluate((button) => {
    const r = button.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return Boolean(hit && (hit === button || button.contains(hit)));
  }).catch(() => false);
  check(ok, `${where}: a tap on ${label} does not land on it`);
}

/** The toast's box stays clear of the button's box. */
async function clearOf(page, locator, label, where) {
  const [a, b] = [await page.locator(`${TOAST} .done-toast__pill`).boundingBox(), await locator.first().boundingBox()];
  if (!a || !b) return;
  const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  check(!overlap, `${where}: the toast covers ${label} (${JSON.stringify(a)} vs ${JSON.stringify(b)})`);
}

/** No element on screen wears the old beige banner fill. */
const beige = (page) => page.evaluate(() => [...document.querySelectorAll('body *')]
  .some((node) => getComputedStyle(node).backgroundColor === 'rgb(251, 240, 221)'));

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780], [390, 650]]) {
    const where = `${width}x${height}`;
    const page = await browser.newPage({ viewport: { width, height }, userAgent: SAFARI });
    await page.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (window.__failSaves && key === 'fitbod-clone-v1') throw new Error('blocked');
        return setItem.call(this, key, value);
      };
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await onboard(page);

    // Done: today at 45 min says so in a dark toast, nothing beige, gone after 4 s.
    await page.locator('.t7-controls .t7-pill').first().click();
    await page.getByRole('button', { name: /^45 min/ }).click();
    const toast = page.locator(TOAST);
    await toast.waitFor({ timeout: 3000 }).catch(() => {});
    const text = (await toast.innerText().catch(() => '')).trim();
    check(text === 'Changed for today. Your plan stays the same.', `${where}: toast reads "${text}"`);
    check(await toast.getAttribute('role') === 'status', `${where}: the toast is not role=status`);
    check(!(await beige(page)), `${where}: something beige is on screen`);
    check(!(await page.getByRole('button', { name: 'Dismiss message' }).count()), `${where}: the toast has a Dismiss link`);
    const fill = await page.locator(`${TOAST} .done-toast__pill`).evaluate((n) => getComputedStyle(n).backgroundColor);
    check(fill === 'rgb(18, 21, 21)', `${where}: toast fill is ${fill}, not --btn`);
    await clearOf(page, page.locator('.tab-action'), 'Start', where);
    await clearOf(page, page.locator('.tabbar'), 'the tab bar', where);
    await tapLands(page, page.locator('.tab-action'), 'Start', where);
    await shot(page, 'done', where);
    await page.waitForTimeout(4300);
    check(!(await toast.count()), `${where}: the toast is still up after 4 s`);

    // A toast on Today is gone in the logger (#259).
    await page.locator('.t7-today-only__undo').click();
    await toast.waitFor({ timeout: 3000 }).catch(() => {});
    check(await toast.count() === 1, `${where}: no toast after Undo`);
    await clearOf(page, page.locator('.flow-dock .pill-primary'), 'Preview workout', where);
    await startWorkout(page);
    await page.waitForSelector('.lg-ex');
    check(!(await toast.count()), `${where}: the Today toast followed into the logger`);

    // In the logger a toast never takes a tap meant for Log or Finish.
    await page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
    await page.locator('button.flow-more').click();
    await page.getByRole('button', { name: "Remove today's remaining work" }).click();
    await page.getByRole('button', { name: "Remove from today's workout" }).click();
    await toast.waitFor({ timeout: 3000 }).catch(() => {});
    check(await toast.count() === 1, `${where}: no toast in the logger`);
    // (#557) Finish sits in the photo's bar, which scrolls with the page: bring the top into view first.
    await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll('.flow-screen, .lg-body')) el.scrollTop = 0; });
    await page.waitForTimeout(100);
    await tapLands(page, page.locator('.finish-btn'), 'Finish', where);
    await tapLands(page, page.locator('button.lg-log:not(.lg-log--back):not([disabled])'), 'Log', where);
    // (#380) Removing the exercise ended the rest: log the next set so rest runs. (#522) Rest takes the card's
    // place in the page (no dock): the rest panel is clear of the toast, Skip rest takes a tap, and after it
    // the card's next Log still takes a tap.
    await page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
    const restPanel = page.locator('.lg-dock__clock[role="timer"]');
    await restPanel.waitFor({ timeout: 3000 }).catch(() => {});
    check(await restPanel.count() === 1, `${where}: no rest panel after logging a set`);
    check(await page.locator('.lg-dock').count() === 1, `${where}: want the one dock`);
    await page.waitForTimeout(250); // the toast re-places a frame after the dock grows for rest
    await clearOf(page, page.locator('.lg-dock'), 'the rest dock', where);
    await tapLands(page, page.locator('button.lg-go'), 'Skip rest', where);
    await page.locator('button.lg-go').click();
    await tapLands(page, page.locator('button.lg-log:not(.lg-log--back):not([disabled])'), 'Log after rest', where);
    await shot(page, 'done-logger', where);

    // Problem: a failed save is a red card with Retry, and stays until Retry succeeds.
    const toastBefore = await toast.count();
    await page.evaluate(() => { window.__failSaves = true; });
    await page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
    const card = page.locator('.app-alerts .notice-card--problem');
    await card.waitFor({ timeout: 3000 }).catch(() => {});
    check(await card.getByText('Not saved.').isVisible().catch(() => false), `${where}: no Problem card on a failed save`);
    check(await card.getAttribute('role') === 'alert', `${where}: the Problem card is not role=alert`);
    // (#333) Plain copy, no developer talk.
    const body = (await card.locator('.notice-card__body').innerText().catch(() => '')).trim();
    check(body === "Couldn't save on this phone. Tap Retry. Until then, this change is only in this tab.", `${where}: Problem copy reads "${body}"`);
    // A Problem while a toast shows: the toast goes, the Problem stays (review 1).
    check(toastBefore === 1, `${where}: no toast was up before the failed save, so the check below proves nothing`);
    check(!(await toast.count()), `${where}: a Done toast still shows beside the Problem card`);
    const title = await card.locator('.notice-card__title').evaluate((n) => getComputedStyle(n).color);
    check(title === 'rgb(160, 50, 36)', `${where}: Problem title is ${title}, not --danger`);
    await shot(page, 'problem', where);
    await page.waitForTimeout(4300);
    check(await card.count() === 1, `${where}: the Problem card left before it was resolved`);
    await page.evaluate(() => { window.__failSaves = false; });
    await card.getByRole('button', { name: 'Retry' }).click();
    await page.waitForTimeout(300);
    check(!(await card.count()), `${where}: the Problem card stayed after Retry worked`);

    // (#333) Today's remaining work was removed, so Finish is a partial save: a Heads-up card on the
    // recap, never a Done toast. A failed save then removes it, as it removes a toast (planner-reach).
    await page.locator('.finish-btn').click();
    await page.getByRole('button', { name: /Save completed work|Finish workout/ }).first().click();
    await page.locator('.recap-actions').waitFor({ timeout: 3000 });
    const partial = page.locator('.app-alerts .notice-card--headsUp', { hasText: 'Saved the completed sets. The rest was not recorded.' });
    check(await partial.count() === 1, `${where}: the partial save is not a Heads-up card on the recap`);
    check(!(await toast.count()), `${where}: the partial save shows a Done toast`);
    await shot(page, 'partial-recap', where);
    await page.waitForTimeout(4300);
    check(await partial.count() === 1, `${where}: the partial-save Heads-up passed on its own`);
    // On Today the install note is the one Heads-up card; the carried message waits behind it (#295, #307).
    await page.getByRole('button', { name: 'Back to Today' }).click();
    await page.waitForSelector('.t7-hero');
    check(await page.locator('.notice-card--headsUp').count() === 1, `${where}: Today shows more than one Heads-up card after a partial save`);
    check(await page.locator('.install-note').count() === 1, `${where}: the install note is not the one card after a partial save`);
    await shot(page, 'partial-today', where);

    // A full workout: "Workout saved." is a Done toast on the recap and follows it to Today.
    await startWorkout(page);
    await page.waitForSelector('.lg-ex');
    // (#522) Each set is Log, then Skip rest: twice the taps.
    for (let i = 0; i < 160 && await page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').count(); i += 1) {
      await page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first().click();
      await page.waitForTimeout(30);
    }
    await page.locator('.finish-btn').click();
    // On the recap, scrolling its buttons up never puts them under the toast (review 1).
    await page.locator('.recap-actions').waitFor({ timeout: 3000 });
    await toast.waitFor({ timeout: 3000 }).catch(() => {});
    check((await toast.innerText().catch(() => '')).trim() === 'Workout saved.', `${where}: the recap toast is not "Workout saved."`);
    await page.locator('.recap-actions').evaluate((n) => n.scrollIntoView({ block: 'end' }));
    await page.waitForTimeout(150);
    if (await toast.count()) await clearOf(page, page.locator('.recap-actions'), 'the recap buttons', where);
    await page.getByRole('button', { name: 'Back to Today' }).click();
    await page.waitForSelector('.t7-hero');
    await page.waitForTimeout(100);
    check(await toast.count() === 1, `${where}: "Workout saved." (the finish toast) did not follow the recap to Today`);
    // Heads-up: Today shows one card, the install note, white with an amber title.
    const cards = page.locator(".notice-card--headsUp");
    check(await cards.count() === 1, `${where}: Today shows ${await cards.count()} Heads-up cards`);
    check(await page.locator('.install-note').count() === 1, `${where}: the install note is not the one card`);
    const amber = await page.locator('.install-note .notice-card__title').evaluate((n) => getComputedStyle(n).color).catch(() => '');
    check(amber === 'rgb(138, 83, 0)', `${where}: Heads-up title is ${amber}, not --amber`);
    const white = await page.locator('.install-note').evaluate((n) => getComputedStyle(n).backgroundColor).catch(() => '');
    check(white === 'rgb(255, 255, 255)', `${where}: Heads-up card is ${white}, not white`);
    // (#333) On Today the toast sits at the top and covers no card text; (#296 r2, owner) it sits
    // under the greeting row, never on it.
    if (await toast.count()) {
      await clearOf(page, page.locator('.today__greeting'), 'the greeting row', where);
      await clearOf(page, page.locator('.install-note'), 'the install card', where);
      await clearOf(page, page.locator('.t7-hero'), "today's workout card", where);
      await tapLands(page, page.getByRole('button', { name: 'Open profile and settings' }), 'the avatar', where);
    }
    await shot(page, 'today-toast', where);
    const x = await page.getByRole('button', { name: 'Dismiss for 7 days' }).boundingBox();
    check(x && x.width >= 44 && x.height >= 44, `${where}: × is under 44px`);
    await page.locator('.install-note').evaluate((n) => n.scrollIntoView({ block: 'center' }));
    await shot(page, 'heads-up', where);

    // (#332) Only a Done already showing when a Problem appears goes. One raised while the Problem
    // stands shows as usual, below the card.
    await page.waitForTimeout(4300); // "Workout saved." has passed
    await page.evaluate(() => { window.__failSaves = true; });
    await page.locator('.t7-controls .t7-pill').first().click();
    await page.getByRole('button', { name: /^45 min/ }).click();
    const problemCard = page.locator('.app-alerts .notice-card--problem');
    await problemCard.waitFor({ timeout: 3000 }).catch(() => {});
    check(await problemCard.count() === 1, `${where} (#332): no Problem card after a failed save on Today`);
    check(!(await toast.count()), `${where} (#332): the Done showing when the save failed stayed beside the card`);
    // Raised after: export from the card's own Data button; "Backup downloaded." shows, the card stays.
    await problemCard.getByRole('button', { name: 'Data' }).click();
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON backup' }).click();
    await downloaded;
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await toast.waitFor({ timeout: 3000 }).catch(() => {});
    const exported = (await toast.innerText().catch(() => '')).trim();
    check(exported === 'Backup downloaded.', `${where} (#332): export under a save error shows "${exported}", not "Backup downloaded."`);
    check(await problemCard.count() === 1, `${where} (#332): the Problem card left when the export toast showed`);
    const pill = page.locator(`${TOAST} .done-toast__pill`);
    const [cardBox, pillBox] = await toast.count() ? [await problemCard.boundingBox(), await pill.boundingBox()] : [null, null];
    check(!cardBox || !pillBox || pillBox.y >= cardBox.y + cardBox.height, `${where} (#332): the toast is not below the Problem card`);
    if (shots) {
      await settle(page);
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(shots, `332-export-${where}.png`) });
    }
    // Raised after: a carry's Undo is reachable while the save error stands.
    await page.waitForTimeout(4300);
    await startWorkout(page);
    await page.waitForSelector('.lg-ex');
    const set1 = page.getByLabel(/^Set 1 weight/);
    // (#380) Set 2 is a list row under the card: "Set 2, 135 lb × 8, edit".
    const set2 = async () => (await page.getByRole('button', { name: /^Set 2, .*, edit$/ }).getAttribute('aria-label')).match(/^Set 2, ([\d.]+)/)?.[1];
    // (#522) Past 4 rows the table folds to "+N sets": open it so set 2's row is there to read.
    const fold = page.locator('.lg-list .lg-li--more');
    if (await fold.count()) await fold.first().click();
    const before = await set2();
    await set1.click();
    await set1.fill('');
    await set1.pressSequentially(String(Number(before) + 5));
    await set1.blur();
    await toast.waitFor({ timeout: 3000 }).catch(() => {});
    const undo = page.locator(TOAST).getByRole('button', { name: 'Undo' });
    check(await undo.count() === 1, `${where} (#332): a carry under a save error has no Undo toast`);
    check(await problemCard.count() === 1, `${where} (#332): the Problem card left when the carry toast showed`);
    if (await undo.count()) {
      await tapLands(page, undo, 'Undo', `${where} (#332)`);
      await undo.click();
      check(await set2() === before, `${where} (#332): Undo did not put set 2 back to ${before}`);
    }
    // (#351) Finishing under a standing save error: no "Workout saved." toast, the Problem card stays
    // and says what happened. Retry then saves with no new message.
    await page.waitForTimeout(4300); // the carry toast has passed
    // (#522) Each set is Log, then Skip rest: twice the taps.
    for (let i = 0; i < 160 && await page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').count(); i += 1) {
      await page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first().click();
      await page.waitForTimeout(30);
    }
    if (await page.locator('.finish-btn').count()) await page.locator('.finish-btn').click();
    await page.locator('.recap-actions').waitFor({ timeout: 3000 }).catch(() => {});
    check(await page.locator('.recap-actions').count() === 1, `${where} (#351): finishing under a save error did not reach the recap`);
    await page.waitForTimeout(300);
    const claim = (await toast.innerText().catch(() => '')).trim();
    check(claim !== 'Workout saved.', `${where} (#351): "Workout saved." shows beside "Not saved."`);
    check(await problemCard.getByText('Not saved.').count() === 1, `${where} (#351): the Problem card left when the workout finished`);
    if (shots) {
      await settle(page);
      await page.waitForTimeout(250);
      await page.screenshot({ path: join(shots, `351-finish-${where}.png`) });
    }
    await page.evaluate(() => { window.__failSaves = false; });
    await problemCard.getByRole('button', { name: 'Retry' }).click();
    await page.waitForTimeout(300);
    check(!(await problemCard.count()), `${where} (#351): the Problem card stayed after Retry worked`);
    check(!(await toast.count()), `${where} (#351): Retry raised a message ("${(await toast.innerText().catch(() => '')).trim()}")`);

    check(errors.length === 0, `${where}: page errors: ${errors.join(' | ')}`);
    await page.close();
  }

  // (#332) Same rules when the Problem is a tab conflict. Two pages in one context share storage; a
  // tab with a failed save that sees another tab's newer write gets the conflict card.
  {
    const where = '390x844 conflict';
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: SAFARI });
    await context.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (window.__failSaves && key === 'fitbod-clone-v1') throw new Error('blocked');
        return setItem.call(this, key, value);
      };
    });
    const a = await context.newPage();
    await onboard(a);
    const b = await context.newPage();
    await b.goto(url);
    await b.waitForSelector('.t7-hero');
    const exportFrom = async (page) => {
      await page.getByRole('button', { name: 'Open profile and settings' }).click();
      const downloaded = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export JSON backup' }).click();
      await downloaded;
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await page.locator(TOAST).waitFor({ timeout: 3000 }).catch(() => {});
      return (await page.locator(TOAST).innerText().catch(() => '')).trim();
    };
    await a.bringToFront();
    await a.evaluate(() => { window.__failSaves = true; });
    await a.locator('.t7-controls .t7-pill').first().click();
    await a.getByRole('button', { name: /^45 min/ }).click();
    await a.locator('.app-alerts .notice-card--problem').waitFor({ timeout: 3000 }).catch(() => {});
    await a.waitForTimeout(4300);
    // A Done showing under "Not saved." when the conflict appears: it goes.
    const first = await exportFrom(a);
    check(first === 'Backup downloaded.', `${where}: export under a save error shows "${first}"`);
    await b.locator('.t7-controls .t7-pill').first().click();
    await b.getByRole('button', { name: /^30 min/ }).click();
    const conflictCard = a.locator('.app-alerts .notice-card--problem', { hasText: 'Newer data in another tab.' });
    await conflictCard.waitFor({ timeout: 3000 }).catch(() => {});
    check(await conflictCard.count() === 1, `${where}: no conflict card after another tab saved`);
    check(!(await a.locator(TOAST).count()), `${where}: the Done showing when the conflict appeared stayed beside the card`);
    // Raised after: an export under the conflict shows its toast; the card stays.
    const second = await exportFrom(a);
    check(second === 'Backup downloaded.', `${where}: export under a conflict shows "${second}", not "Backup downloaded."`);
    check(await conflictCard.count() === 1, `${where}: the conflict card left when the export toast showed`);
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`notice-kinds: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('notice-kinds: pass at 390x844, 360x780 and 390x650');
