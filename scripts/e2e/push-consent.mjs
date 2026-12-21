// (S10, #517) The Allow reminders card and Settings › Reminders, with the browser's push stack faked
// (headless Chromium never grants notifications). Nothing on first open; after the first finished
// workout the card shows; Not now raises the toast and the card stays away after a reload; Settings
// has the three reminder rows and its toggle turns reminders on and off against the (routed) server.
// A refused permission prompt hides the card for good and Settings shows only the blocked note with
// dimmed rows that take no taps. After a second Not now the card never comes back, and Settings still
// works. iPhone Safari (no PushManager in a browser tab): Turn on shows the four install steps.
// Runs at 390x844 and 360x780.
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
//   E2E_SHOTS=<dir> node scripts/e2e/push-consent.mjs   (also saves screenshots)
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
const server = await preview({ preview: { port: 4193, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const ASK_KEY = 'fitbod-clone-v1:push-reminders';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const TOAST = 'No problem. Turn reminders on in Settings.';
// A valid-looking VAPID key (65 bytes, base64url) and subscription keys for the server's shape check.
const VAPID = `B${'A'.repeat(86)}`;

/**
 * The browser's push stack, faked before the app loads: Notification.permission and its prompt, the
 * service worker registration and its PushManager. Permission and subscription survive a reload.
 * `answer` is what the prompt returns; `install` removes PushManager as an iPhone Safari tab does.
 */
function fakePush({ permission, answer, install }) {
  const saved = JSON.parse(sessionStorage.getItem('__push') ?? 'null') ?? { permission, sub: false };
  const save = () => sessionStorage.setItem('__push', JSON.stringify(saved));
  window.__prompts = 0;
  Object.defineProperty(Notification, 'permission', { configurable: true, get: () => saved.permission });
  Notification.requestPermission = () => {
    window.__prompts += 1;
    // A real prompt takes a moment to answer (lesson 56).
    return new Promise((resolve) => setTimeout(() => {
      saved.permission = answer;
      save();
      resolve(answer);
    }, 150));
  };
  const subscription = () => ({
    endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-push-consent',
    toJSON() {
      return { endpoint: this.endpoint, keys: { p256dh: `B${'p'.repeat(86)}`, auth: 'a'.repeat(22) } };
    },
    unsubscribe: async () => {
      saved.sub = false;
      save();
      return true;
    },
  });
  const pushManager = {
    getSubscription: async () => (saved.sub ? subscription() : null),
    subscribe: async () => {
      saved.sub = true;
      save();
      return subscription();
    },
  };
  const registration = { pushManager };
  Object.defineProperty(navigator.serviceWorker, 'ready', { configurable: true, get: () => Promise.resolve(registration) });
  navigator.serviceWorker.getRegistration = async () => registration;
  if (install) delete window.PushManager;
}

async function newPage(width, height, { permission = 'default', answer = 'granted', install = false, userAgent } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', ...(userAgent ? { userAgent } : {}) });
  await context.addInitScript(fakePush, { permission, answer, install });
  const page = await context.newPage();
  const calls = [];
  await page.route('**/api/push/key', (route) => route.fulfill({ json: { publicKey: VAPID } }));
  await page.route('**/api/push/subscription', (route) => {
    const request = route.request();
    calls.push({ method: request.method(), body: request.postDataJSON() });
    return route.fulfill({ json: { ok: true } });
  });
  return { context, page, calls };
}

async function startWorkout(p) {
  const start = p.getByRole('button', { name: 'Start workout' });
  const previewButton = p.getByRole('button', { name: 'Preview workout' });
  await start.or(previewButton).first().waitFor();
  if (!(await start.first().isVisible())) {
    await previewButton.first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor();
  }
  await p.getByRole('button', { name: 'Start workout' }).first().click();
}

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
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

async function finishWorkout(page) {
  await startWorkout(page);
  await page.waitForSelector('.lg-ex');
  for (let guard = 0; guard < 120; guard += 1) {
    const confirm = page.getByRole('button', { name: 'Confirm' });
    if (await confirm.count()) { await confirm.click(); continue; }
    const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first(); // (#522) Log, or Skip rest
    if (!(await log.count())) break;
    await log.click();
  }
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('button', { name: 'Back to Today' }).click();
  await page.waitForSelector('.t7-hero');
}

const card = (page) => page.locator('section.reminders-card');
const askState = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), ASK_KEY);
/** pushAvailability is read after the first render: give it a moment before asserting an absence. */
const settle = (page) => page.waitForTimeout(400);
/** (lesson 29) Every finite animation done, except the Done toast's own 4 s life. */
const still = (page) =>
  page.evaluate(() => Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming?.().endTime) && !a.effect?.target?.closest?.('.done-toast')).map((a) => a.finished.catch(() => {}))));
async function shot(page, name, width, height) {
  if (!shots) return;
  await still(page);
  await page.screenshot({ path: join(shots, `517-${name}-${width}x${height}.png`) });
}
async function fits(page, where) {
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  check(!sideways, `${where}: sideways scroll`);
}
async function openSettings(page) {
  await page.getByRole('button', { name: 'Open profile and settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Training settings' });
  await settings.waitFor();
  await settings.getByRole('heading', { name: 'Reminders' }).scrollIntoViewIfNeeded();
  return settings;
}
const pressed = (settings, group, name) => settings.getByRole('group', { name: group }).getByRole('button', { name, exact: true }).getAttribute('aria-pressed');

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;

    // 1. Not on first open; after the first workout the card; Not now, toast, gone after a reload.
    {
      const { context, page, calls } = await newPage(width, height);
      await onboard(page);
      await settle(page);
      check(!(await card(page).count()), `${where}: card on first open`);
      await finishWorkout(page);
      await card(page).waitFor({ timeout: 3000 }).catch(() => {});
      check(await card(page).getByRole('heading', { name: 'Get a nudge on training days?' }).isVisible(), `${where}: no card after the first workout`);
      for (const name of ['Turn on reminders', 'Not now']) {
        const box = await card(page).getByRole('button', { name }).boundingBox();
        check(box && box.height >= 44, `${where}: ${name} under 44px`);
      }
      await fits(page, `${where} card`);
      await card(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await shot(page, 'card', width, height);
      // (product, #517) The example names the same day Today's header does: "Lower A today · 60 min",
      // or on a rest day the next planned day and its weekday, "Lower A · Thu".
      // (design P1) No "Planned today · X" badge any more: the hero names the day, or once it is done the list reads "Next: X".
      const title = ((await page.locator('.t7-hero__title').textContent()) ?? '').trim();
      const badge = / done$/.test(title) ? ((await page.locator('.t7-workout .list-head h2').textContent()) ?? '').trim() : title;
      const planned = badge.replace(/^Next: /, '');
      const example = (await card(page).locator('.reminders-ban b').innerText()).trim();
      check(planned.length > 0 && !/ done$/.test(planned), `${where}: no Today header to compare: ${badge}`);
      const restDay = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].some((weekday) => example === `${planned} · ${weekday}`);
      check(example === `${planned} today · 60 min` || restDay, `${where}: card example "${example}" does not match the header "${badge}"`);

      await card(page).getByRole('button', { name: 'Not now' }).click();
      check(!(await card(page).count()), `${where}: Not now left the card`);
      await page.getByText(TOAST).waitFor({ timeout: 2000 }).catch(() => {});
      check(await page.getByText(TOAST).isVisible(), `${where}: no Not now toast`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, 'not-now', width, height);
      check((await askState(page))?.asks?.length === 1, `${where}: Not now not stored`);
      await page.reload();
      await page.waitForSelector('.t7-hero');
      await settle(page);
      check(!(await card(page).count()), `${where}: card back after a reload`);
      check(await page.evaluate(() => window.__prompts) === 0, `${where}: the permission prompt fired without a tap`);

      // 2. Settings: three rows; On asks permission and saves the plan; Time and Off reach the server.
      const settings = await openSettings(page);
      for (const row of ['Training reminders', 'Time', 'Missed-day nudge']) {
        check(await settings.getByText(row, { exact: true }).isVisible(), `${where}: Settings has no ${row} row`);
      }
      check(!(await settings.locator('section[aria-labelledby="settings-reminders"]').getByText(/Rest-over/i).count()), `${where}: a rest-over row under Reminders`);
      check(await pressed(settings, 'Training reminders', 'Off') === 'true', `${where}: reminders not Off before turning on`);
      await settings.getByRole('group', { name: 'Training reminders' }).getByRole('button', { name: 'On', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[aria-labelledby="reminders-label"] button[aria-pressed="true"]')?.textContent === 'On', null, { timeout: 3000 }).catch(() => {});
      check(await pressed(settings, 'Training reminders', 'On') === 'true', `${where}: On did not turn reminders on`);
      const saved = calls.find((call) => call.method === 'POST');
      check(saved && Array.isArray(saved.body?.plan?.days) && saved.body.plan.days.length > 0, `${where}: no plan sent on: ${JSON.stringify(saved?.body?.plan)}`);
      check(saved?.body?.plan?.done?.length === 1, `${where}: the finished workout is not in done`);
      check(saved?.body?.plan?.days?.every((day) => day.title && day.minutes === 60), `${where}: planned days without title/minutes`);
      check(!saved?.body?.plan?.days?.some((day) => /^(Upper body|Lower body|Full body|Abs)$/.test(day.title)), `${where}: rotation words in the plan titles`);
      await settings.getByLabel('Time', { exact: true }).scrollIntoViewIfNeeded();
      await fits(page, `${where} settings`);
      await shot(page, 'settings-on', width, height);
      const posts = calls.filter((call) => call.method === 'POST').length;
      await settings.getByLabel('Time', { exact: true }).selectOption('6');
      await page.waitForTimeout(300);
      const timed = calls.filter((call) => call.method === 'POST');
      check(timed.length > posts && timed.at(-1).body.hour === 6, `${where}: the Time row did not send hour 6`);
      check((await askState(page))?.hour === 6, `${where}: hour not kept`);
      await settings.getByRole('group', { name: 'Training reminders' }).getByRole('button', { name: 'Off', exact: true }).click();
      await page.waitForTimeout(300);
      check(calls.some((call) => call.method === 'DELETE'), `${where}: Off did not delete the server row`);
      check(await pressed(settings, 'Training reminders', 'Off') === 'true', `${where}: Off did not turn reminders off`);
      await context.close();
    }

    // 3. Blocked in the phone's settings: no card, the note, dimmed rows that take no taps.
    {
      const { context, page, calls } = await newPage(width, height, { permission: 'denied' });
      await onboard(page);
      await finishWorkout(page);
      await settle(page);
      check(!(await card(page).count()), `${where}: card while blocked`);
      const settings = await openSettings(page);
      check(await settings.getByRole('note').filter({ hasText: 'Blocked in' }).isVisible(), `${where}: no blocked note`);
      const buttons = settings.locator('.reminders-rows button');
      check(await buttons.count() === 4, `${where}: expected 4 toggle buttons`);
      for (let i = 0; i < 4; i += 1) check(await buttons.nth(i).isDisabled(), `${where}: blocked button ${i} still enabled`);
      check(await settings.getByLabel('Time', { exact: true }).isDisabled(), `${where}: blocked Time still enabled`);
      check(await settings.locator('.reminders-rows[aria-disabled="true"]').count() === 1, `${where}: rows not marked disabled`);
      check(await settings.locator('.reminders-rows button.on.is-neutral').count() === 2, `${where}: Off is not in the neutral fill`);
      check(calls.length === 0, `${where}: blocked state reached the server`);
      await settings.locator('.reminders-rows').evaluate((element) => element.scrollIntoView({ block: 'center' }));
      await fits(page, `${where} blocked`);
      await shot(page, 'settings-blocked', width, height);
      await context.close();
    }
  }

  // 4. The permission prompt refused from the card: never again, Settings blocked.
  {
    const { context, page } = await newPage(390, 844, { answer: 'denied' });
    await onboard(page);
    await finishWorkout(page);
    await card(page).waitFor({ timeout: 3000 });
    await card(page).getByRole('button', { name: 'Turn on reminders' }).click();
    await page.waitForTimeout(500);
    check(await page.evaluate(() => window.__prompts) === 1, 'refused: the tap did not prompt');
    check(!(await card(page).count()), 'refused: card still up');
    check((await askState(page))?.denied === true, 'refused: not stored');
    await page.reload();
    await page.waitForSelector('.t7-hero');
    await settle(page);
    check(!(await card(page).count()), 'refused: card back after a reload');
    const settings = await openSettings(page);
    check(await settings.getByRole('note').filter({ hasText: 'Blocked in' }).isVisible(), 'refused: Settings not blocked');
    await context.close();
  }

  // 4b. The prompt closed without an answer (still 'default'): one ask spent, not a refusal.
  {
    const { context, page } = await newPage(390, 844, { answer: 'default' });
    await onboard(page);
    await finishWorkout(page);
    await card(page).waitFor({ timeout: 3000 });
    await card(page).getByRole('button', { name: 'Turn on reminders' }).click();
    await page.waitForTimeout(500);
    check(!(await card(page).count()), 'dismissed: card still up');
    const stored = await askState(page);
    check(stored?.denied === false && stored?.asks?.length === 1, `dismissed: stored as ${JSON.stringify(stored)}`);
    const settings = await openSettings(page);
    check(!(await settings.getByRole('note').filter({ hasText: 'Blocked in' }).count()), 'dismissed: Settings shows blocked');
    check(await settings.getByRole('group', { name: 'Training reminders' }).getByRole('button', { name: 'On', exact: true }).isEnabled(), 'dismissed: Settings On disabled');
    await context.close();
  }

  // 5. Two Not nows already (seeded, long ago): the card never comes back; the Settings toggle still works.
  {
    const { context, page, calls } = await newPage(390, 844);
    await onboard(page);
    await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [ASK_KEY, {
      v: 1,
      denied: false,
      asks: [{ at: new Date(Date.now() - 60 * 86_400_000).toISOString(), workouts: 0 }, { at: new Date(Date.now() - 30 * 86_400_000).toISOString(), workouts: 0 }],
    }]);
    await finishWorkout(page);
    await page.reload();
    await page.waitForSelector('.t7-hero');
    await settle(page);
    check(!(await card(page).count()), 'two asks: card shows again');
    const settings = await openSettings(page);
    await settings.getByRole('group', { name: 'Training reminders' }).getByRole('button', { name: 'On', exact: true }).click();
    await page.waitForTimeout(500);
    check(await pressed(settings, 'Training reminders', 'On') === 'true', 'two asks: Settings could not turn reminders on');
    check(calls.some((call) => call.method === 'POST'), 'two asks: nothing saved on the server');
    // Sync on app open: a reload with reminders on sends the plan again.
    const before = calls.length;
    await page.reload();
    await page.waitForSelector('.t7-hero');
    await page.waitForTimeout(500);
    check(calls.length > before && calls.at(-1).method === 'POST', 'reminders on: no plan sync on app open');
    await context.close();
  }

  // 6. iPhone Safari tab (no PushManager): Turn on shows the four install steps; Got it closes the card.
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const { context, page } = await newPage(width, height, { install: true, userAgent: SAFARI });
    await onboard(page);
    await finishWorkout(page);
    await card(page).waitFor({ timeout: 3000 });
    await card(page).getByRole('button', { name: 'Turn on reminders' }).click();
    check(await card(page).getByRole('heading', { name: 'Add to Home Screen first' }).isVisible(), `install ${width}: no install steps`);
    check(await card(page).locator('.reminders-steps li').count() === 4, `install ${width}: expected 4 steps`);
    check(await page.evaluate(() => window.__prompts) === 0, `install ${width}: prompted in a browser tab`);
    await fits(page, `install ${width}`);
    await card(page).evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await shot(page, 'install-steps', width, height);
    await card(page).getByRole('button', { name: 'Got it' }).click();
    check(!(await card(page).count()), `install ${width}: Got it left the card`);
    check((await askState(page))?.asks?.length === 1, `install ${width}: Got it not counted as an ask`);
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

if (failures.length) {
  console.error(`push-consent: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('push-consent: ok (first open, card, Not now, reload, Settings on/time/off, blocked, refused, dismissed, two asks, install steps)');
