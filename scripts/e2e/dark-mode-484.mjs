// Dark mode (#484): Settings > Appearance (System / Light / Dark) sets data-theme and the theme-color metas, the
// choice is stored under fitbod-clone-v1:theme and applied before first paint, System follows the phone live, the
// body map shows both shades in each theme (today and 2 to 3 days ago), and the main screens are shot light and
// dark at 390x844, 360x780 and 390x650 when E2E_SHOTS is set.
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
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
const server = await preview({ preview: { port: 4191, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const work = mkdtempSync(join(tmpdir(), 'e2e-484d-'));
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const TITLE = 'Back up your workouts?';
const completed = (history) => history.filter((workout) => workout.status === 'completed');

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
  // Leave the recap's own backup offer alone: this check is about Progress.
  await page.getByRole('button', { name: 'Back to Today' }).click();
  await page.waitForSelector('.t7-hero');
}

/** What is stored, read the way a reload would. */
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('fitbod-clone-v1') ?? '{}').state ?? {});

/** Run `action`; return the download it caused within `ms`, or null. */
async function downloadDuring(page, action, ms = 1200) {
  const seen = page.waitForEvent('download', { timeout: ms }).catch(() => null);
  await action();
  return seen;
}

const openSheet = async (page) => {
  await page.getByRole('button', { name: 'Progress' }).click();
  return downloadDuring(page, () => page.getByRole('button', { name: 'Back up workouts' }).click());
};
const sheet = (page) => page.getByRole('dialog', { name: TITLE });

/** Make the Share sheet available, answering with `outcome` ('share' or 'cancel'). */
const fakeShare = (page, outcome) =>
  page.evaluate((how) => {
    window.__shared = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: (data) => Boolean(data?.files?.length) });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data) => {
        if (how === 'cancel') throw new DOMException('closed', 'AbortError');
        window.__shared.push({ name: data.files[0].name, text: await data.files[0].text() });
      },
    });
  }, outcome);



const KEY = 'fitbod-clone-v1';
const THEME_KEY = 'fitbod-clone-v1:theme';
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
const LIGHT_BG = rgb('#dfe6e5');
const DARK_BG = rgb('#0b0e0f');
const bodyBg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const attr = (page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
const metas = (page) => page.evaluate(() => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute('content')));
const noon = new Date();
noon.setHours(12, 0, 0, 0);
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => Number.isFinite(a.effect?.getComputedTiming?.().endTime) && !a.effect?.target?.closest?.('.done-toast'))
  .map((a) => a.finished.catch(() => {}))));

const openSettings = async (page) => {
  await page.getByRole('button', { name: 'Open profile and settings' }).click();
  await page.getByRole('dialog', { name: 'Training settings' }).waitFor();
};
const closeSettings = async (page) => {
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Training settings' }).waitFor({ state: 'detached' });
};
const appearance = (page) => page.getByRole('group', { name: 'Appearance' });
const pick = (page, label) => appearance(page).getByRole('button', { name: label, exact: true }).click();

/** Yesterday's Legs, a Chest day 2.5 days ago, and the same lead lift three times so Today draws its chart. */
async function seedHistory(page) {
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key));
    const at = (hoursAgo) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
    const make = (id, name, hoursAgo, ids, weight) => {
      const ended = at(hoursAgo);
      const set = (w) => ({ weight: w, reps: 8, done: true, completedAt: ended });
      return { id, date: ended, endedAt: ended, name, dayIndex: 1, status: 'completed', completedEarly: false,
        exercises: ids.map((exerciseId) => ({ exerciseId, name: exerciseId, planned: [{ reps: 8, weight }], performed: [set(weight)] })) };
    };
    saved.state.history = [
      make('w-old2', 'Legs', 24 * 9, ['back-squat'], 85),
      make('w-old1', 'Legs', 24 * 6, ['back-squat'], 90),
      make('w-chest', 'Chest', 60, ['barbell-bench-press'], 70),
      make('w-legs', 'Legs', 26, ['back-squat', 'leg-curl', 'standing-calf-raise'], 95),
    ];
    delete saved.state.lastBackupAt;
    localStorage.setItem(key, JSON.stringify(saved));
  }, KEY);
  await page.reload();
  await page.waitForSelector('.t7-hero');
}

const fill = (page, tone) => page.locator(`.bm-r--${tone} path`).first().evaluate((el) => getComputedStyle(el).fill);

const browser = await chromium.launch();
try {
  // 1. System follows the phone, live; no stored choice.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
    const page = await context.newPage();
    await onboard(page);
    check((await attr(page)) === null, 'a fresh install sets no data-theme');
    check((await bodyBg(page)) === LIGHT_BG, `light phone, System: page is ${await bodyBg(page)}`);
    await page.emulateMedia({ colorScheme: 'dark' });
    check((await bodyBg(page)) === DARK_BG, `phone turns dark, System follows live: page is ${await bodyBg(page)}`);

    // 2. The Appearance row: three buttons, System pressed, helper line.
    await openSettings(page);
    const row = appearance(page);
    check((await row.getByRole('button').count()) === 3, 'Appearance has three buttons');
    check((await row.getByRole('button', { name: 'System', exact: true }).getAttribute('aria-pressed')) === 'true', 'System starts pressed');
    check(await page.getByText("System follows your phone's setting.").isVisible(), 'the helper line is missing');
    const heights = await row.getByRole('button').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    check(heights.every((h) => h >= 44), `Appearance buttons are ${heights.join(', ')}px tall`);

    // 3. Light forces light on a dark phone; Dark forces dark; both stored and applied to the metas.
    await pick(page, 'Light');
    check((await attr(page)) === 'light' && (await bodyBg(page)) === LIGHT_BG, 'Light on a dark phone did not force light');
    check((await metas(page)).every((c) => c === '#e6f2f1'), `Light metas: ${await metas(page)}`);
    check((await page.evaluate((k) => localStorage.getItem(k), THEME_KEY)) === 'light', 'Light was not stored');
    await pick(page, 'Dark');
    check((await attr(page)) === 'dark' && (await bodyBg(page)) === DARK_BG, 'Dark did not force dark');
    check((await metas(page)).every((c) => c === '#13181a'), `Dark metas: ${await metas(page)}`);
    check((await row.getByRole('button', { name: 'Dark', exact: true }).getAttribute('aria-pressed')) === 'true', 'Dark is not pressed');
    const profile = await page.evaluate((k) => localStorage.getItem(k), KEY);
    check(!/"theme"/.test(profile ?? ''), 'the theme leaked into the stored profile');

    // 4. No flash: after a reload the attribute is set before the app mounts.
    await page.emulateMedia({ colorScheme: 'light' });
    await closeSettings(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    check((await attr(page)) === 'dark', 'after a reload the forced theme was not applied at first paint');
    check((await bodyBg(page)) === DARK_BG, 'after a reload the page painted light first');
    await page.waitForSelector('.t7-hero');

    // 5. System hands control back to the phone.
    await openSettings(page);
    check((await row.getByRole('button', { name: 'Dark', exact: true }).getAttribute('aria-pressed')) === 'true', 'Dark was not remembered');
    await pick(page, 'System');
    check((await attr(page)) === null && (await bodyBg(page)) === LIGHT_BG, 'System did not return control to the light phone');
    check((await metas(page)).join() === '#e6f2f1,#13181a', `System metas: ${await metas(page)}`);
    await context.close();
  }

  // 6. Body map: both shades in each theme, and the legend flips with the theme.
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.clock.setFixedTime(noon);
    await onboard(page);
    await seedHistory(page);
    await page.getByRole('button', { name: 'Switch workout' }).click();
    await page.locator('.sheet--switch').waitFor();
    await settle(page);
    const recent = await fill(page, 'recent');
    const earlier = await fill(page, 'earlier');
    const want = scheme === 'dark' ? [rgb('#c1eee2'), rgb('#62867e')] : [rgb('#8fb8b0'), rgb('#bdd6d1')];
    check(recent === want[0], `${scheme}: trained today is ${recent}, wanted ${want[0]}`);
    check(earlier === want[1], `${scheme}: trained 2 to 3 days ago is ${earlier}, wanted ${want[1]}`);
    check(recent !== earlier, `${scheme}: the two shades are the same`);
    const legend = await page.locator('.bm-legend span:visible').filter({ hasText: 'trained recently' }).innerText();
    check(legend === (scheme === 'dark' ? 'Lighter = trained recently' : 'Darker = trained recently'), `${scheme}: legend reads "${legend}"`);
    if (shots) {
      await page.locator('.sw-else__title').first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await settle(page);
      await page.screenshot({ path: join(shots, `484-bodymap-${scheme}-390x844.png`) });
    }
    await context.close();
  }

  // 6b. Media frames do not flip: the exercise demo frame stays dark, the Review-changes photo square is a themed well.
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
    const page = await context.newPage();
    await onboard(page);
    const got = await page.evaluate(() => {
      const make = (cls) => { const el = document.createElement('div'); el.className = cls; document.body.append(el); const bg = getComputedStyle(el).backgroundColor; el.remove(); return bg; };
      const probe = document.createElement('div');
      probe.style.background = 'var(--surface-container-highest)';
      document.body.append(probe);
      const well = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { demo: make('lib-photo'), photo: make('review-row__photo'), well };
    });
    check(got.demo === rgb('#141a1a'), `${scheme}: demo frame (.lib-photo) is ${got.demo}, wanted a fixed dark frame`);
    check(got.photo === got.well, `${scheme}: Review-changes photo square is ${got.photo}, wanted the themed well ${got.well}`);
    check(got.photo !== 'rgba(0, 0, 0, 0)' && (scheme === 'light' || got.photo === rgb('#2c3537')), `${scheme}: photo square is ${got.photo}`);
    await context.close();
  }

  // 7. Screens, light and dark, at the three phone sizes (screenshots only when E2E_SHOTS is set).
  if (shots) {
    for (const scheme of ['light', 'dark']) {
      for (const [width, height] of [[390, 844], [360, 780], [390, 650]]) {
        const where = `${scheme}-${width}x${height}`;
        const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });
        const page = await context.newPage();
        await page.clock.setFixedTime(noon);
        await onboard(page);
        await seedHistory(page);
        await page.screenshot({ path: join(shots, `484-today-${where}.png`) });
        await page.locator('.t7-lift').evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => undefined);
        await settle(page);
        await page.screenshot({ path: join(shots, `484-today-chart-${where}.png`) });
        await page.getByRole('button', { name: 'Progress' }).click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(shots, `484-progress-${where}.png`) });
        await page.getByRole('button', { name: 'Today', exact: true }).click();
        await openSettings(page);
        await page.screenshot({ path: join(shots, `484-settings-${where}.png`) });
        await closeSettings(page);
        await startWorkout(page);
        await page.waitForSelector('.lg-ex');
        await settle(page);
        await page.screenshot({ path: join(shots, `484-logger-${where}.png`) });
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('dark-mode-484: ok');
