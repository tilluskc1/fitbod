// (#514) Tap targets to 44px: the name on Today and in Settings, the planner mic, the centre Ask, the session
// length slider, and the history correction inputs and mark buttons. A sweep of every visible control on
// Today, Training settings and an opened history workout finds nothing under 44x44 (the hidden restore
// file input excepted). Chromium and WebKit at 390x844 and 360x780. E2E_SHOTS=<dir> saves each screen.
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
const server = await preview({ preview: { port: 4194, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

async function startWorkout(p) {
  const start = p.getByRole('button', { name: 'Start workout' });
  const prev = p.getByRole('button', { name: 'Preview workout' });
  await start.or(prev).first().waitFor();
  if (!(await start.first().isVisible())) {
    await prev.first().click();
    await p.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor();
  }
  await p.getByRole('button', { name: 'Start workout' }).first().click();
}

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

async function finishWorkout(page) {
  await startWorkout(page);
  await page.waitForSelector('.lg-ex');
  // (#522) Each set is Log, then Skip rest (rest takes the card's place): twice the taps.
  for (let guard = 0; guard < 240; guard += 1) {
    const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first();
    if (!(await log.count())) break;
    await log.click();
  }
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await page.getByRole('button', { name: 'Back to Today' }).click();
  await page.waitForSelector('.t7-hero');
}

/** Every visible control under 44x44 (the audit's metrics rule), inside `scope` when given. */
const smallControls = (page, scope) => page.evaluate((scopeSel) => {
  const root = scopeSel ? document.querySelector(scopeSel) : document;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out = [];
  for (const el of root.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], label.settings-row')) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (!(r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw)) continue;
    if (s.visibility === 'hidden' || s.display === 'none' || el.closest('[inert]') || el.closest('.sr-only')) continue;
    if (s.position === 'absolute' && el.offsetWidth <= 1) continue;
    if (el.classList.contains('settings-row__file')) continue; // the hidden restore file input, reached through its row
    if (r.width < 44 || r.height < 44) {
      const label = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${label}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
  }
  return out;
}, scope ?? null);

/** Sweep the screen top to bottom so controls below the fold are measured too. */
async function sweep(page, where, scrollerSel, scope) {
  const found = new Set();
  const scroller = page.locator(scrollerSel).first();
  for (let step = 0; step < 30; step += 1) {
    for (const item of await smallControls(page, scope)) found.add(item);
    const moved = await scroller.evaluate((el) => {
      const before = el.scrollTop;
      el.scrollTop += el.clientHeight * 0.6;
      return el.scrollTop !== before;
    }).catch(() => false);
    if (!moved) break;
    await page.waitForTimeout(60);
  }
  check(found.size === 0, `${where}: controls under 44x44: ${[...found].join('; ')}`);
}

/** A named target is 44x44 and takes a tap at its top and bottom edges. */
async function target(locator, name, where) {
  check((await locator.count()) > 0, `${where}: "${name}" not found`);
  if (!(await locator.count())) return;
  const result = await locator.first().evaluate((el) => {
    el.scrollIntoView({ block: 'center' });
    const { left, top, width, height } = el.getBoundingClientRect();
    const hits = [top + 2, top + height - 2].every((y) => el.contains(document.elementFromPoint(left + width / 2, y)));
    return { width: Math.round(width), height: Math.round(height), hits };
  });
  check(result.width >= 44 && result.height >= 44, `${where}: "${name}" is ${result.width}x${result.height}, under 44x44`);
  check(result.hits, `${where}: "${name}" does not take taps at its top and bottom edges`);
}

const noOverflow = async (page, where) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(over <= 0, `${where}: scrolls sideways by ${over}px`);
};

for (const [engineName, engine] of [['chromium', chromium], ['webkit', webkit]]) {
  let browser;
  try { browser = await engine.launch(); } catch { if (engineName === 'webkit') { console.log('webkit not installed, skipped'); continue; } throw new Error('chromium missing'); }
  try {
    for (const [width, height] of [[390, 844], [360, 780]]) {
      const where = `${engineName} ${width}x${height}`;
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      // The planner mic shows only where speech recognition exists. Linux WebKit (CI) has none, so stand in a
      // minimal one: this script measures the mic's size, not voice (voice-plan-426.mjs covers that).
      await page.addInitScript(() => {
        if (!('SpeechRecognition' in window) && !('webkitSpeechRecognition' in window)) {
          window.SpeechRecognition = class extends EventTarget { start() {} stop() {} abort() {} };
        }
      });
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await onboard(page);

      // Today.
      await target(page.locator('.today__name-btn'), 'name', `${where} Today`);
      await target(page.locator('.tt-mic'), 'Plan by voice', `${where} Today`);
      // (#514 follow-up) The name's 44px box stops at the goal line: the goal's top edge is the goal's own.
      await page.locator('.today__goal').scrollIntoViewIfNeeded();
      const goalTop = await page.evaluate(() => {
        const name = document.querySelector('.today__name-btn').getBoundingClientRect();
        const goal = document.querySelector('.today__goal').getBoundingClientRect();
        const hit = document.elementFromPoint(goal.left + Math.min(20, goal.width / 2), goal.top + 1);
        return { overlap: Math.round((name.bottom - goal.top) * 10) / 10, mine: Boolean(hit?.closest('.today__goal')) };
      });
      check(goalTop.overlap <= 0, `${where} Today: the name's tap box overlaps the goal line by ${goalTop.overlap}px`);
      check(goalTop.mine, `${where} Today: a tap on the top of the goal line lands on the name`);
      await target(page.getByRole('button', { name: 'Ask', exact: true }), 'Ask', `${where} Today`);
      await page.evaluate(() => document.querySelector('.screen')?.scrollTo(0, 0));
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/514-today-${engineName}-${width}x${height}.png` });
      await sweep(page, `${where} Today`, '.screen');
      await noOverflow(page, `${where} Today`);

      // Training settings: the session length slider.
      await page.getByRole('button', { name: 'Open profile and settings' }).click();
      const settings = page.getByRole('dialog', { name: 'Training settings' });
      await settings.waitFor();
      // (design 17) Settings has no name button any more (it opened erase-everything); Today's name keeps its check above.
      check(await settings.locator('.today__name-btn').count() === 0, `${where} Settings: the name button is back`);
      await target(settings.locator('.glass-range'), 'session length slider', `${where} Settings`);
      if (SHOTS) {
        await settings.locator('.glass-range').scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SHOTS}/514-settings-${engineName}-${width}x${height}.png` });
      }
      await sweep(page, `${where} Settings`, '[role=dialog] .sheet-body, [role=dialog]', '[role=dialog]');
      await noOverflow(page, `${where} Settings`);
      await page.keyboard.press('Escape');
      await settings.waitFor({ state: 'hidden' }).catch(() => {});
      if (await settings.isVisible()) await settings.getByRole('button', { name: /Close|Done/ }).first().click();

      // Progress history: one finished workout, opened, with its correction inputs and mark buttons.
      await finishWorkout(page);
      await page.getByRole('button', { name: 'Progress', exact: true }).click();
      await page.getByRole('tab', { name: 'Session history' }).click();
      const row = page.locator('button.history-row').first();
      await row.scrollIntoViewIfNeeded();
      await row.click();
      await page.waitForSelector('.history-sets');
      await target(page.getByLabel(/^Correct weight for set 1 of /), 'Correct weight', `${where} History`);
      await target(page.getByLabel(/^Correct reps for set 1 of /), 'Correct reps', `${where} History`);
      await target(page.getByRole('button', { name: /^Unmark set 1 of / }), 'Unmark', `${where} History`);
      if (SHOTS) {
        await page.locator('.history-sets').first().scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SHOTS}/514-history-${engineName}-${width}x${height}.png` });
      }
      await sweep(page, `${where} History`, '.screen', '.history-detail');
      await noOverflow(page, `${where} History`);

      check(errors.length === 0, `${where}: page errors: ${errors.join(' | ')}`);
      console.log(`${where}: checked`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
await server.close();

if (failures.length) {
  console.error(`FAIL:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('PASS: every control on Today, Settings and an opened history workout is at least 44x44');
