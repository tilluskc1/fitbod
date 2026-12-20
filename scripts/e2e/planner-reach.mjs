// The planner reach check (#256): the "Plan today with me" entry and every planner step's main
// action are fully on screen and take the tap themselves (nothing from the nav or dock on top),
// at 390x844, 360x780 and 390x650 (iPhone Chrome's visible area), with and without the backup
// reminder, and with the keyboard open on the text box. The entry also clears the dock by at least
// 8px (#276), including right after Finish while the "Workout saved." toast shows.
// (#279) The dock's primary label ("Preview workout"; #512 hides the dock while a session runs,
// #486) is one line high; "Short on time or gear?" keeps its whole text and a 44px target; no sideways scroll.
// A message floats only on Today: on Train it never covers Finish or Minimize, and with a save
// error showing, Retry and Data stay tappable.
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
//
// Set E2E_SHOTS=<dir> to also save a screenshot of every step.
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
const server = await preview({ preview: { port: 4184, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const MONDAY = new Date('2026-11-02T08:00:00');
const day = (n) => new Date(MONDAY.getTime() + n * 864e5);
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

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

/** One whole workout, so the backup reminder (#243) shows on Today afterwards. */
async function finishWorkout(page, afterFinish) {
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
  if (afterFinish) await afterFinish();
}

/**
 * Fully inside the viewport, and the element at its centre is the button (or inside it):
 * a real tap there lands on it, not on the tab bar, the Start button or the dock.
 * No scrolling first: "reachable" means where the screen puts it.
 */
async function reachable(page, locator, label, where) {
  const ok = await locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const inside = box.top >= 0 && box.left >= 0 && box.bottom <= vh && box.right <= vw && box.height > 0;
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { inside, hits: Boolean(hit && (hit === el || el.contains(hit))), top: Math.round(box.top), bottom: Math.round(box.bottom), vh, on: hit ? `${hit.tagName}.${hit.className}` : 'none' };
  });
  check(ok.inside && ok.hits, `${where}: ${label} not reachable (y ${ok.top}-${ok.bottom} of ${ok.vh}, centre hits ${ok.on})`);
}

/**
 * (#402) Wait for the screen to settle before measuring. The icon font is `font-display: block`: until
 * it loads, every icon's ligature name ("chevron_right", "tune") is laid out as wide invisible text, so
 * the entry wraps to about 130px and the dock grows for a few frames (a few tens of ms locally, longer on a
 * slow CI runner). A measurement in that window read the entry 43px too low, under the dock. Lesson 29:
 * measure after the finite layout work is over, not before. The margin checks themselves are unchanged.
 */
async function settled(page) {
  await page.evaluate(async () => {
    await document.fonts.load('24px "Material Symbols Outlined"');
    await document.fonts.ready;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}

/**
 * (#276) The entry's bottom sits at least 8px above the dock's top, so it never brushes it. (#512) With
 * the dock hidden (today's workout done), the tab bar is what it must clear.
 */
async function clearsDock(page, where) {
  const gap = await page.evaluate(() => {
    const entry = document.querySelector('.tt-open')?.getBoundingClientRect();
    const dock = (document.querySelector('.flow-dock:not([hidden])') ?? document.querySelector('nav.tabbar'))?.getBoundingClientRect();
    return entry && dock ? { entry: Math.round(entry.bottom), dock: Math.round(dock.top) } : null;
  });
  check(gap && gap.entry <= gap.dock - 8, `${where}: entry bottom ${gap?.entry} not 8px above dock top ${gap?.dock}`);
}

/**
 * (#279) The dock's primary label is one line: its text (icon left out) has one line box and a
 * one-line-high box. The adjust action, when shown, keeps its whole text and a 44px target.
 */
async function dockLabels(page, where, want) {
  await settled(page);
  const got = await page.locator('.flow-dock').evaluate((dock) => {
    const primary = dock.querySelector('.pill-primary');
    const text = [...primary.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    const range = document.createRange();
    range.selectNodeContents(text);
    const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
    const box = range.getBoundingClientRect();
    const adjust = dock.querySelector('.text-action');
    return {
      label: text.textContent.trim(),
      lines: tops.size,
      height: Math.round(box.height),
      lineHeight: parseFloat(getComputedStyle(primary).lineHeight),
      primaryHeight: Math.round(primary.getBoundingClientRect().height),
      adjust: adjust ? adjust.textContent.trim() : null,
      adjustClipped: adjust ? adjust.scrollWidth > adjust.clientWidth : false,
      adjustHeight: adjust ? Math.round(adjust.getBoundingClientRect().height) : null,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  check(got.label === want, `${where}: dock primary says "${got.label}", want "${want}"`);
  check(got.lines === 1 && got.height < got.lineHeight * 1.5, `${where}: "${got.label}" is ${got.lines} lines (${got.height}px high), want one line`);
  check(got.primaryHeight >= 44, `${where}: dock primary ${got.primaryHeight}px tall, want 44`);
  if (want === 'Start workout' || want === 'Train more today' || want === 'Resume workout') {
    check(/Short on time or gear\?$/.test(got.adjust ?? ''), `${where}: adjust action reads "${got.adjust}"`);
    check(!got.adjustClipped, `${where}: adjust action clipped`);
    check(got.adjustHeight >= 44, `${where}: adjust action ${got.adjustHeight}px tall, want 44`);
  }
  check(!got.overflowX, `${where}: page scrolls sideways`);
}

async function shot(page, name) {
  if (shots) await page.screenshot({ path: join(shots, `256-${name}.png`) });
}

async function walkPlanner(page, where) {
  await settled(page);
  const entry = page.locator('.tt-open');
  await reachable(page, entry, 'Plan today with me', where);
  await clearsDock(page, where);
  await shot(page, `${where}-entry`);
  await entry.click();

  const next = page.locator('.tt-nav .pill-primary');
  const build = page.locator('.tt-skip');
  const back = page.locator('.tt-nav .secondary');
  for (let step = 1; step <= 4; step += 1) {
    await page.locator('.tt h2').waitFor();
    await reachable(page, next, `step ${step} primary`, where);
    await reachable(page, back, `step ${step} Back/Cancel`, where);
    if (step < 4) await reachable(page, build, `step ${step} Build with these answers`, where);
    check((await page.locator('nav.tabbar').count()) === 0 || !(await page.locator('nav.tabbar').isVisible()), `${where}: tab bar still shown on step ${step}`);
    await shot(page, `${where}-step${step}`);
    if (step === 1) {
      // Keyboard open, as a phone does it: the layout keeps its height and the keyboard covers the
      // bottom 330px; the visual viewport shrinks, and on iPhone may also shift up (offsetTop).
      // The test does not scroll for the app: whatever reveals the box must be the app's own doing.
      const size = page.viewportSize();
      // 0: no shift; 120: partly shifted; 330: shifted by the whole keyboard (then --kb is 0).
      for (const shift of [0, 120, 330]) {
        const top = shift;
        const bottom = size.height - 330 + shift;
        await page.locator('#tt-say').focus();
        await page.evaluate(([h, o]) => window.__fakeKeyboard(h, o), [size.height - 330, shift]);
        await page.waitForTimeout(50);
        const say = await page.locator('#tt-say').boundingBox();
        const bar = await page.locator('.tt-bar').boundingBox();
        const nb = await next.boundingBox();
        const tag = `${where} keyboard (offsetTop ${shift})`;
        check(nb && nb.y >= top && nb.y + nb.height <= bottom, `${tag}: Next outside the visible band (y ${nb && Math.round(nb.y)}-${nb && Math.round(nb.y + nb.height)}, band ${top}-${bottom})`);
        check(say && say.y >= top && say.y + say.height <= bottom, `${tag}: text box outside the visible band (y ${say && Math.round(say.y)}-${say && Math.round(say.y + say.height)}, band ${top}-${bottom})`);
        check(say && bar && say.y + say.height <= bar.y, `${tag}: text box behind the action bar`);
        for (const [label, loc] of [['Next', next], ['text box', page.locator('#tt-say')]]) {
          const own = await loc.evaluate((el) => { const b = el.getBoundingClientRect(); const h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return Boolean(h && (h === el || el.contains(h))); });
          check(own, `${tag}: ${label} does not own its tap`);
        }
        await shot(page, `${where}-step1-keyboard${shift ? '-shifted' : ''}`);
        await page.locator('#tt-say').blur();
        await page.evaluate(() => window.__fakeKeyboard(null, 0));
      }
    }
    const heading = await page.locator('.tt h2').innerText();
    await next.click();
    if (step < 4) {
      const moved = await page.waitForFunction((was) => document.querySelector('.tt h2')?.textContent !== was, heading, { timeout: 3000 }).then(() => true, () => false);
      check(moved, `${where}: Next on step ${step} did not move to the next question`);
    }
  }
  const start = page.getByRole('button', { name: 'Start workout' });
  await start.waitFor();
  await reachable(page, start, 'summary Start this workout', where);
  await shot(page, `${where}-summary`);
  await page.getByRole('button', { name: 'Change answers' }).click();
  await page.locator('.tt-nav .secondary').click(); // Cancel on step 1 closes the planner
  await page.locator('.tt-open').waitFor();
  const navBack = await page.locator('nav.tabbar').waitFor({ timeout: 3000 }).then(() => true, () => false);
  check(navBack, `${where}: tab bar did not come back after closing the planner`);
}

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780], [390, 650]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    // Chromium cannot shrink the visual viewport without shrinking the layout, so stand in a
    // controllable visualViewport; the app reads only height, offsetTop and its events.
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
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.clock.setFixedTime(day(0));
    await onboard(page);
    await dockLabels(page, `${width}x${height}`, 'Start workout');
    await walkPlanner(page, `${width}x${height}`);

    // With the backup reminder: one finished workout, then the next day.
    // Right after Finish, while the "Workout saved." toast still shows.
    await finishWorkout(page, async () => {
      await settled(page);
      const where = `${width}x${height}-finish-toast`;
      check(await page.getByText('Workout saved.').isVisible(), `${where}: finish message not showing`);
      // (batch1-1) The dock is always on: after a finished day its one button reads "Train more today".
      check(await page.locator('.flow-dock').getByRole('button', { name: 'Train more today' }).isVisible(), `${where}: the dock has no "Train more today" after today's workout is done`);
      await reachable(page, page.locator('.tt-open'), 'Plan today with me', where);
      await clearsDock(page, where);
      await shot(page, `${where}-entry`);
    });
    await page.clock.setFixedTime(day(1));
    await page.reload();
    await page.waitForSelector('.t7-hero');
    await settled(page);
    const reminder = await page.getByText(/back up/i).first().isVisible().catch(() => false);
    check(reminder, `${width}x${height}: backup reminder did not show after a finished workout`);
    await dockLabels(page, `${width}x${height}-reminder`, 'Start workout');
    await walkPlanner(page, `${width}x${height}-reminder`);
    check(errors.length === 0, `${width}x${height}: page errors: ${errors.join(' | ')}`);
    await page.close();

    // (#276) Off Today a message stays in the page: on Train it never covers Finish or Minimize.
    const train = await browser.newPage({ viewport: { width, height } });
    await train.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (window.__failSaves && key === 'fitbod-clone-v1') throw new Error('blocked');
        return setItem.call(this, key, value);
      };
    });
    await train.clock.setFixedTime(day(0));
    await onboard(train);
    await startWorkout(train);
    await train.waitForSelector('.lg-ex');
    await train.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
    // (#512, D3) A running session: Today's dock steps aside; the resume row above is the one Resume control.
    await train.getByRole('button', { name: 'Minimize workout' }).click();
    await train.waitForSelector('.t7-hero');
    // (batch1-1) With a workout open the dock's one button is Resume workout.
    check(await train.locator('.flow-dock').getByRole('button', { name: 'Resume workout' }).isVisible(), `${width}x${height}-running: the dock has no Resume workout while a workout is open`);
    await shot(train, `${width}x${height}-running`);
    await train.locator('.rrow__go').click();
    await train.waitForSelector('.lg-ex');
    await train.locator('button.flow-more').click();
    await train.getByRole('button', { name: "Remove today's remaining work" }).click();
    await train.getByRole('button', { name: "Remove from today's workout" }).click();
    const where = `${width}x${height}-train-message`;
    // One set was logged first, so the message says it is kept (#105), not "skipped".
    check(await train.getByText(/rest removed today\. 1 logged set kept/).isVisible(), `${where}: message not showing`);
    await reachable(train, train.locator('.finish-btn'), 'Finish', where);
    await reachable(train, train.getByRole('button', { name: 'Minimize workout' }), 'Minimize', where);
    await shot(train, where);

    // (#276) With a save error showing, the message never floats over Retry or Data.
    // (#295) A Done toast has no Dismiss; taps pass through it.
    await train.evaluate(() => { window.__failSaves = true; });
    await train.locator('.finish-btn').click();
    await train.getByRole('button', { name: 'Save completed work' }).click();
    await train.getByRole('button', { name: 'Back to Today' }).click();
    await train.waitForSelector('.t7-hero');
    const failed = `${width}x${height}-save-error`;
    check(await train.getByText('Not saved.').isVisible(), `${failed}: save error not showing`);
    // (#295 review 1) A Problem while a toast shows: the toast goes, the Problem stays.
    check(!(await train.getByText(/Saved the completed sets/).isVisible()), `${failed}: the finish toast shows beside "Not saved."`);
    await reachable(train, train.getByRole('button', { name: 'Retry' }), 'Retry', failed);
    await reachable(train, train.getByRole('button', { name: 'Data', exact: true }), 'Data', failed);
    await shot(train, failed);
    await train.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`planner-reach: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('planner-reach: pass at 390x844, 360x780 and 390x650, with and without the backup reminder, with the finish message, and with a message on Train or over a save error');
