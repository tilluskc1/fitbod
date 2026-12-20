// The This week commitment card and Recent weeks (#518, S11). Seeds history for each of the five approved states
// (monday, midweek, kept, broken, first week) under a fixed local-noon clock (lesson 35), and checks the copy the
// card computes, the day markers, the Recent weeks strip, that the old Today/Week toggle is gone, and that nothing
// scrolls sideways or clips at 390x844 and 360x780. E2E_SHOTS=<dir> saves 518-<state>-<size>-<light|dark>.png.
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
const server = await preview({ preview: { port: 4189, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const KEY = 'fitbod-clone-v1';
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

/** Local noon of a calendar day, so a day word never depends on when or where this runs. */
const noonOf = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0, 0);
/** The mockup's plan: Upper A Tue, Lower A Thu, Full Fri. */
const MOCK_TYPES = ['Rest', 'Upper', 'Rest', 'Lower', 'Full', 'Rest', 'Rest'];

/** Sessions for past weeks given by Monday [y, m, d]: kept = Tue and Thu, missed = Tue only. */
function weeks(mondays, kept) {
  return mondays.flatMap(([y, m, d], index) => (kept[index] ? [[y, m, d + 1, 'Upper A'], [y, m, d + 3, 'Lower A']] : [[y, m, d + 1, 'Upper A']]));
}
const FIVE = [[2026, 10, 5], [2026, 10, 12], [2026, 10, 19], [2026, 10, 26], [2026, 11, 2]];
const RUN_THEN_MISS = weeks([[2026, 9, 28], ...FIVE, [2026, 11, 9]], [true, true, true, true, true, true, false]);
const TWO_RUN = weeks(FIVE, [true, true, false, true, true]);

const STATES = [
  {
    name: 'monday', now: noonOf(2026, 11, 9), monday: [2026, 11, 9], sessions: TWO_RUN,
    // (ISSUE-001) Today is the slot up next, as Plan's strip shows it, so an unplanned Monday is listed and counted.
    texts: ['This week', '2 weeks kept', '4 days planned', 'Train 2 of 3 to keep your week and your 2-week run.', '2 weeks in a row'],
    markers: 'plan plan rest plan plan rest rest', today: 0, legend: false, recent: 'kept kept missed kept kept now',
  },
  {
    name: 'midweek', now: noonOf(2026, 11, 11), monday: [2026, 11, 9], sessions: TWO_RUN,
    texts: ['2 weeks kept', 'Tuesday slipped.', '2 more days keep your week and your 2-week run.', 'Dashed circle = a planned day you missed.', 'Planned: Push Tue · Push Wed · Pull Thu · Legs Fri'],
    markers: 'rest miss plan plan plan rest rest', today: 2, legend: true, recent: 'kept kept missed kept kept now',
  },
  {
    name: 'kept', now: noonOf(2026, 11, 13), monday: [2026, 11, 9],
    sessions: [...TWO_RUN, [2026, 11, 10, 'Upper A'], [2026, 11, 12, 'Lower A'], [2026, 11, 13, 'Full']],
    texts: ['3 weeks kept', 'Week kept.', '3 of 3 days done.', '3 weeks in a row.', 'Upper A Tue · Lower A Thu · Full Fri'],
    markers: 'rest done rest done done rest rest', today: 4, legend: false, recent: 'kept kept missed kept kept kept',
  },
  {
    name: 'broken', now: noonOf(2026, 11, 16), monday: [2026, 11, 16], sessions: RUN_THEN_MISS,
    texts: ['Best run: 6 weeks', 'A fresh start.', 'Last week was lighter. Train 2 of 3 days to start a new run.', 'Last week: not kept'],
    markers: 'plan plan rest plan plan rest rest', today: 0, legend: false, recent: 'kept kept kept kept missed now',
  },
  {
    name: 'first-week', now: noonOf(2026, 11, 17), monday: [2026, 11, 16], sessions: [],
    texts: ['Your first week', '3 days planned', 'Train 2 of 3 and your run starts. It builds one kept week at a time.', 'How it works', 'keeps your week.'],
    markers: 'rest plan rest plan plan rest rest', today: 1, legend: false, recent: null,
  },
];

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

/** Replace history and this week's plan in the stored state, then reload under the state's clock. */
async function seed(page, state) {
  await page.evaluate(({ key, sessions, monday, types }) => {
    const saved = JSON.parse(localStorage.getItem(key));
    const day = (y, m, d) => new Date(y, m - 1, d);
    const keyOf = (at) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
    saved.state.history = sessions.map(([y, m, d, name], index) => {
      const start = new Date(y, m - 1, d, 9, 0, 0).toISOString();
      const end = new Date(y, m - 1, d, 9, 45, 0).toISOString();
      return {
        id: `seed-${index}`, date: start, endedAt: end, name, dayIndex: 0, status: 'completed', completedEarly: false,
        exercises: [{ exerciseId: 'barbell-bench-press', name: 'Bench Press', planned: [{ reps: 8, weight: 60 }],
          performed: [{ weight: 60, reps: 8, done: true, completedAt: end }] }],
      };
    });
    const [y, m, d] = monday;
    saved.state.weekPlan = {
      weekStart: keyOf(day(y, m, d)),
      builtAt: day(y, m, d).toISOString(),
      days: types.map((type, index) => ({ date: keyOf(day(y, m, d + index)), type })),
    };
    saved.state.profile.daysPerWeek = 3;
    saved.state.current = null;
    localStorage.setItem(key, JSON.stringify(saved));
  }, { key: KEY, sessions: state.sessions, monday: state.monday, types: MOCK_TYPES });
  await page.clock.setFixedTime(state.now);
  await page.reload();
  await page.waitForSelector('.wk-card');
}

/** A screenshot once finite animations have settled (the ring fill), with the card at the top. */
async function shot(page, name) {
  if (!shots) return;
  await page.locator('.wk-card').evaluate((node) => { node.style.scrollMarginTop = '12px'; node.scrollIntoView({ block: 'start' }); });
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
    .map((animation) => animation.finished.catch(() => {}))));
  await page.screenshot({ path: join(shots, name) });
}

const squash = (text) => text.replace(/\s+/g, ' ').trim();

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    await page.clock.setFixedTime(STATES[0].now);
    await onboard(page);
    for (const state of STATES) {
      const at = `${where} ${state.name}`;
      await seed(page, state);
      const card = page.locator('.wk-card');
      const text = squash(await card.textContent() + ' ' + await page.locator('.wk-hist, .wk-how').textContent());
      for (const want of state.texts) check(text.includes(want), `${at}: missing "${want}" in "${text}"`);
      // The old blue card is gone: no toggle, no set blocks, no "Weekly goal".
      check(await page.locator('.t7-blocks, .t7-week__toggle').count() === 0, `${at}: the old WeekCard toggle or blocks still render`);
      check(await page.getByText(/Weekly goal/).count() === 0, `${at}: "Weekly goal" still shows`);
      // One This week card, read-only.
      check(await page.getByRole('region', { name: 'This week' }).count() === 1, `${at}: not exactly one This week card`);
      check(await card.locator('button').count() === 0, `${at}: the card holds a control`);
      // Day markers by shape, today underlined.
      const markers = await card.locator('.wk-day').evaluateAll((days) => days.map((day) => day.className.match(/wk-day--(done|plan|miss|rest)/)?.[1]).join(' '));
      check(markers === state.markers, `${at}: markers "${markers}", want "${state.markers}"`);
      const today = await card.locator('.wk-day').evaluateAll((days) => days.findIndex((day) => day.classList.contains('wk-day--today')));
      check(today === state.today, `${at}: today is day ${today}, want ${state.today}`);
      check((await card.locator('.wk-card__rule').count() === 1) === state.legend, `${at}: the dashed legend shows=${!state.legend}`);
      // Ring: the number in words for screen readers; no fill stroke at 0.
      const ringLabel = await card.locator('.wk-ring').getAttribute('aria-label');
      check(/^\d of 3 planned days done this week$/.test(ringLabel ?? ''), `${at}: ring label "${ringLabel}"`);
      if (ringLabel?.startsWith('0')) check(await card.locator('.wk-ring__fill').count() === 0, `${at}: a cap dot at 0`);
      // Recent weeks: kept = check, missed = open ring, Now = solid ring (or a check once kept).
      if (state.recent) {
        const strip = await page.locator('.wk-hist__weeks i').evaluateAll((items) => items.map((item) => (item.classList.contains('is-kept') ? 'kept' : item.classList.contains('is-now') ? 'now' : 'missed')).join(' '));
        check(strip === state.recent, `${at}: Recent weeks "${strip}", want "${state.recent}"`);
        check(await page.locator('.wk-hist__key').innerText().then((key) => /week kept.*week missed/s.test(key)), `${at}: Recent weeks has no kept/missed key`);
      } else {
        check(await page.locator('.wk-hist').count() === 0, `${at}: Recent weeks shows in the first week`);
      }
      // Today's sets stay on the Session card.
      check(await page.locator('.t7-session').getByText(/sets logged/).count() === 1, `${at}: the Session card lost its sets`);
      // Nothing sideways, nothing clipped.
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(wide <= 0, `${at}: the page scrolls sideways by ${wide}px`);
      const clipped = await page.locator('.wk-card, .wk-hist, .wk-how').evaluateAll((cards) => cards.flatMap((cardNode) => {
        const box = cardNode.getBoundingClientRect();
        return [...cardNode.querySelectorAll('b, span, p, h2, i')].filter((node) => {
          const r = node.getBoundingClientRect();
          return r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow === 'hidden');
        }).map((node) => node.textContent);
      }));
      check(clipped.length === 0, `${at}: clipped text ${JSON.stringify(clipped)}`);

      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await shot(page, `518-${state.name}-${where}-${scheme}.png`);
      }
      await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
    }
    await context.close();
  }
} finally {
  await browser.close();
  await server.httpServer.close();
}

if (failures.length) {
  console.error(`weekly-streak-518: ${failures.length} failure(s)`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('weekly-streak-518: ok');
