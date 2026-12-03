// The Sunday weekly review (#519, S12). Seeds history under a fixed local-noon clock (lesson 35) and checks Today's
// card on a Sunday (a strong week with PRs), Got it / × → "Saved to Progress › Weeks" toast → Undo → dismiss again,
// Progress › Weeks (latest with Reviewed, earlier weeks newest first), the empty state, a short week with a muted 0 PRs,
// and a Monday session after the review (last week keeps its numbers, no new review until Sunday). No sideways scroll.
// E2E_SHOTS=<dir> saves 519-<state>-<390x844|360x780>.png, plus 519-today-390x650.png with the card on screen.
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
const REVIEWED = 'fitbod-clone-v1:reviewed-weeks';
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

/** Local noon of a calendar day, so a day word never depends on when or where this runs. */
const noonOf = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0, 0);
const SUNDAY = noonOf(2026, 11, 29);
const MONDAY = noonOf(2026, 11, 30);
const WEDNESDAY = noonOf(2026, 11, 25);

/** [y, m, d, name, benchKg, squatKg]: one session, 3 bench sets and 3 squat sets (6 sets). */
const EARLIER = [
  [2026, 11, 3, 'Upper A', 60, 40], [2026, 11, 5, 'Lower A', 60, 40], [2026, 11, 6, 'Full', 60, 40],
  [2026, 11, 10, 'Upper A', 60, 40], [2026, 11, 12, 'Lower A', 60, 40],
  [2026, 11, 17, 'Upper A', 60, 40], [2026, 11, 19, 'Lower A', 60, 40], [2026, 11, 20, 'Full', 60, 40],
];
/** Nov 23–29: three sessions; bench and squat each beat every earlier session once (2 PRs). */
const STRONG = [...EARLIER, [2026, 11, 24, 'Upper A', 62.5, 40], [2026, 11, 26, 'Lower A', 60, 42.5], [2026, 11, 27, 'Full', 60, 40]];
/** Nov 23–29: one session at the same loads (0 PRs). */
const SHORT = [...EARLIER, [2026, 11, 24, 'Upper A', 60, 40]];

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^3\s*days$/ }).click();
  await page.getByRole('button', { name: '60 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'At a gym' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}

/** Replace history (and the dismissed weeks) in storage, then reload under `now`. */
async function seed(page, sessions, now, reviewed = null) {
  await page.evaluate(({ key, reviewedKey, sessions, reviewed }) => {
    const saved = JSON.parse(localStorage.getItem(key));
    const sets = (weight, end) => Array.from({ length: 3 }, () => ({ weight, reps: 8, done: true, completedAt: end }));
    saved.state.history = sessions.map(([y, m, d, name, bench, squat], index) => {
      const start = new Date(y, m - 1, d, 9, 0, 0).toISOString();
      const end = new Date(y, m - 1, d, 9, 45, 0).toISOString();
      return {
        id: `seed-${index}`, date: start, endedAt: end, name, dayIndex: 0, status: 'completed', completedEarly: false,
        exercises: [
          { exerciseId: 'barbell-bench-press', name: 'Bench Press', planned: Array.from({ length: 3 }, () => ({ reps: 8, weight: bench })), performed: sets(bench, end) },
          { exerciseId: 'back-squat', name: 'Back Squat', planned: Array.from({ length: 3 }, () => ({ reps: 8, weight: squat })), performed: sets(squat, end) },
        ],
      };
    });
    saved.state.profile.daysPerWeek = 3;
    saved.state.current = null;
    saved.state.weekPlan = null;
    localStorage.setItem(key, JSON.stringify(saved));
    if (reviewed === null) localStorage.removeItem(reviewedKey);
    else localStorage.setItem(reviewedKey, JSON.stringify(reviewed));
  }, { key: KEY, reviewedKey: REVIEWED, sessions, reviewed });
  await page.clock.setFixedTime(now);
  await page.reload();
  await page.waitForSelector('.t7-hero');
}

const squash = (text) => text.replace(/\s+/g, ' ').trim();

async function noSideways(page, at) {
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(wide <= 0, `${at}: the page scrolls sideways by ${wide}px`);
  const clipped = await page.locator('.wr-card, .wr-grp, .wr-empty, .segmented').evaluateAll((cards) => cards.flatMap((card) => {
    const box = card.getBoundingClientRect();
    return [...card.querySelectorAll('b, span, p, h2, small, button')].filter((node) => {
      const r = node.getBoundingClientRect();
      return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || node.scrollWidth > node.clientWidth + 1);
    }).map((node) => node.textContent);
  }));
  check(clipped.length === 0, `${at}: clipped text ${JSON.stringify(clipped)}`);
}

async function shot(page, name, target = '.wr-card') {
  if (!shots) return;
  const node = page.locator(target).first();
  if (await node.count()) await node.evaluate((el) => { el.style.scrollMarginTop = '12px'; el.scrollIntoView({ block: 'start' }); });
  await page.screenshot({ path: join(shots, name) });
}

async function openWeeks(page) {
  await page.getByRole('button', { name: 'Progress' }).first().click();
  await page.getByRole('tab', { name: 'Weeks' }).click();
}

async function tiles(card) {
  return card.locator('.wr-tile').evaluateAll((items) => items.map((item) => ({
    label: item.querySelector('small')?.textContent, value: item.querySelector('b')?.textContent?.replace(/\s+/g, ' ').trim(),
    zero: item.classList.contains('wr-tile--zero'),
  })));
}

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.clock.setFixedTime(SUNDAY);
    await onboard(page);

    // 1. Sunday card: a strong week with 2 PRs, above the This week card.
    await seed(page, STRONG, SUNDAY);
    let at = `${where} sunday-card`;
    const card = page.getByRole('region', { name: 'Week in review' });
    check(await card.count() === 1, `${at}: no review card on Sunday`);
    const text = squash(await card.textContent());
    for (const want of ['Week in review · Nov 23–29', 'Strong week: 3 sessions, 18 sets, 2 PRs.', 'Next week', 'days · about 60 min each', 'Got it']) {
      check(text.includes(want), `${at}: missing "${want}" in "${text}"`);
    }
    const strong = await tiles(card);
    check(JSON.stringify(strong.map((t) => t.value)) === JSON.stringify(['3 of 3', '18', '2']), `${at}: tiles ${JSON.stringify(strong)}`);
    // The review's sets equal the This week card's source (weekSummary): 3 sessions here, the S11 ring reads 3/3.
    check(squash(await page.locator('.wk-ring__c').textContent()).startsWith('3/3'), `${at}: S11 ring disagrees`);
    const order = await page.evaluate(() => {
      const review = document.querySelector('.wr-card');
      const week = document.querySelector('.wk-card');
      return Boolean(review && week && (review.compareDocumentPosition(week) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    check(order, `${at}: the review is not above the This week card`);
    const x = card.getByRole('button', { name: 'Dismiss review' });
    const box = await x.boundingBox();
    check(box && box.width >= 44 && box.height >= 44, `${at}: the × is ${box?.width}x${box?.height}`);
    await noSideways(page, at);
    await shot(page, `519-sunday-card-${where}.png`);
    if (width === 390) {
      await page.setViewportSize({ width: 390, height: 650 });
      await shot(page, '519-today-390x650.png');
      await page.setViewportSize({ width, height });
    }

    // 2. Dismiss → toast with Undo → Undo brings it back → Got it dismisses again.
    at = `${where} dismissed`;
    await x.click();
    const toast = page.locator('.done-toast');
    check(squash(await toast.textContent()).includes('Saved to Progress › Weeks'), `${at}: no toast`);
    check(await card.count() === 0, `${at}: the card stays after ×`);
    await noSideways(page, at);
    if (shots) {
      await page.waitForTimeout(500); // the toast fades in
      await page.screenshot({ path: join(shots, `519-dismissed-${where}.png`) });
    }
    await toast.getByRole('button', { name: 'Undo' }).click();
    check(await card.count() === 1, `${at}: Undo did not bring the card back`);
    await card.getByRole('button', { name: 'Got it' }).click();
    check(await card.count() === 0, `${at}: the card stays after Got it`);
    const stored = await page.evaluate((key) => localStorage.getItem(key), REVIEWED);
    check(stored === JSON.stringify(['2026-11-23']), `${at}: dismissed weeks stored as ${stored}`);
    // Never back on Today that week, even after a reload.
    await page.reload();
    await page.waitForSelector('.t7-hero');
    check(await card.count() === 0, `${at}: the card returned after a reload`);

    // 3. Progress › Weeks: latest with Reviewed, then earlier weeks newest first.
    at = `${where} progress-weeks`;
    await openWeeks(page);
    const latest = page.getByRole('region', { name: 'Latest review' });
    const latestText = squash(await latest.textContent());
    for (const want of ['Nov 23–29', 'Reviewed', 'Strong week: 3 sessions, 18 sets, 2 PRs.']) {
      check(latestText.includes(want), `${at}: latest misses "${want}" in "${latestText}"`);
    }
    const rows = await page.locator('.wr-row').evaluateAll((items) => items.map((item) => item.textContent.replace(/\s+/g, ' ').trim()));
    const wantRows = ['Nov 16–223 sessions · 18 sets · 0 PRs', 'Nov 9–152 sessions · 12 sets · 0 PRs', 'Nov 2–83 sessions · 18 sets · 0 PRs'];
    check(JSON.stringify(rows) === JSON.stringify(wantRows), `${at}: rows ${JSON.stringify(rows)}`);
    await page.locator('.wr-row').nth(2).click();
    check(squash(await page.locator('.wr-row__say').textContent()) === 'First week logged: 3 sessions, 18 sets. Welcome in.', `${at}: the first week's line`);
    await page.locator('.wr-row').nth(2).click();
    await noSideways(page, at);
    await shot(page, `519-progress-weeks-${where}.png`, '.segmented');

    // 4. Monday after the review: the Monday session is the new week's; last week keeps its numbers.
    at = `${where} monday-after`;
    await page.getByRole('button', { name: 'Today' }).first().click();
    await seed(page, [...STRONG, [2026, 11, 30, 'Upper A', 65, 45]], MONDAY, ['2026-11-23']);
    check(await card.count() === 0, `${at}: a review shows on Monday`);
    await openWeeks(page);
    const monday = squash(await latest.textContent());
    check(monday.includes('Nov 23–29') && monday.includes('Reviewed') && monday.includes('Strong week: 3 sessions, 18 sets, 2 PRs.'), `${at}: last week changed: "${monday}"`);
    check(await page.getByText('Nov 30–Dec 6').count() === 0, `${at}: the new week is listed before its Sunday`);
    await noSideways(page, at);
    await shot(page, `519-monday-after-${where}.png`, '.segmented');
    await page.getByRole('button', { name: 'Today' }).first().click();

    // 5. Empty: the first week, before its Sunday.
    at = `${where} progress-empty`;
    await seed(page, [[2026, 11, 24, 'Upper A', 60, 40]], WEDNESDAY);
    await openWeeks(page);
    check(squash(await page.locator('.wr-empty').textContent()).startsWith('No weekly reviews yet.'), `${at}: no empty state`);
    await noSideways(page, at);
    await shot(page, `519-progress-empty-${where}.png`, '.segmented');
    await page.getByRole('button', { name: 'Today' }).first().click();

    // 6. A short week: 1 of 3, PRs a muted 0, never hidden.
    at = `${where} light-week`;
    await seed(page, SHORT, SUNDAY);
    const short = squash(await card.textContent());
    check(short.includes('A short week: 1 session, 6 sets. Back on plan next week.'), `${at}: line in "${short}"`);
    const shortTiles = await tiles(card);
    check(shortTiles.length === 3 && shortTiles[2].label === 'PRs' && shortTiles[2].value === '0' && shortTiles[2].zero, `${at}: PRs tile ${JSON.stringify(shortTiles)}`);
    check(shortTiles[0].value === '1 of 3', `${at}: sessions ${shortTiles[0].value}`);
    await noSideways(page, at);
    await shot(page, `519-light-week-${where}.png`);

    // Hidden while a workout is open.
    at = `${where} open-workout`;
    await page.evaluate((key) => {
      const saved = JSON.parse(localStorage.getItem(key));
      const now = new Date().toISOString();
      saved.state.current = {
        id: 'open-1', date: now, name: 'Upper A', dayIndex: 0, status: 'active', completedEarly: false, endedAt: null, lastActiveAt: now,
        exercises: [{ exerciseId: 'barbell-bench-press', name: 'Bench Press', planned: [{ reps: 8, weight: 60 }], performed: [{ weight: 60, reps: 8, done: false }] }],
      };
      localStorage.setItem(key, JSON.stringify(saved));
    }, KEY);
    await page.reload();
    await page.waitForSelector('.t7-hero');
    check(await card.count() === 0, `${at}: the review shows while a workout is open`);

    await context.close();
  }
} finally {
  await browser.close();
  await server.httpServer.close();
}

if (failures.length) {
  console.error(`weekly-review-519: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('weekly-review-519: ok');
