// (#511) Nothing hides under the rest dock. While rest runs, and after it runs out ("Rest over", #510),
// scrolling the logger to its end leaves every row, the "Up next" row included, fully above the dock's bar.
// The dock is sticky, so mid-scroll it covers what is behind it like any bottom bar; the end must be clear.
// Checked at 360x780, 390x844 and 430x932 in Chromium and WebKit, on a 5-set lead and a 3-set accessory.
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

const { chromium, webkit } = await loadPlaywright();
const server = await preview({ preview: { port: 4261, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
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
  await page.getByRole('button', { name: /^3\s*days$/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}
const logSet = (page) => page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();

/** Scrolls the logger to its end; returns what still reaches below the top of the dock's bar. */
async function underDock(page) {
  return page.evaluate(async () => {
    const screen = document.querySelector('.flow-screen');
    if (screen) screen.scrollTop = screen.scrollHeight;
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const bar = document.querySelector('.lg-dock .lg-rest');
    if (!bar) return { missing: true, hidden: [] };
    const top = bar.getBoundingClientRect().top;
    const hidden = [...document.querySelectorAll('.lg-body *')]
      .filter((el) => el.children.length === 0 && el.textContent.trim() && el.getBoundingClientRect().height > 0)
      .filter((el) => el.getBoundingClientRect().bottom > top + 0.5)
      .map((el) => el.textContent.trim().slice(0, 30));
    const upNext = [...document.querySelectorAll('.lg-body *')].find((el) => /^Up next/.test(el.textContent.trim()) && el.children.length <= 3);
    return { missing: false, hidden, upNext: Boolean(upNext) };
  });
}

async function runOne(browserType, engine, width, height) {
  const where = `${width}x${height}`;
  const tag = `${engine} ${where}`;
  const browser = await browserType.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.clock.install();
    await onboard(page);
    await page.getByRole('button', { name: 'Preview workout' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).click();
    await page.waitForSelector('.lg-ex');

    // Lead lift: rest running, then Rest over.
    await logSet(page);
    const timer = page.locator('.lg-rest[role="timer"]');
    await timer.waitFor();
    let result = await underDock(page);
    check(!result.missing, `${tag}: no rest dock after logging a set`);
    check(result.upNext, `${tag}: no "Up next" row to check`);
    check(result.hidden.length === 0, `${tag}: under the running rest dock at scroll end: ${result.hidden.join(' | ')}`);
    if (shots) await page.screenshot({ path: join(shots, `511-rest-running-end-${where}-${engine}.png`) });
    const seconds = Number((await timer.getAttribute('aria-label')).match(/(\d+) seconds/)[1]);
    await page.clock.runFor(seconds * 1000);
    await page.locator('.lg-rest--over').waitFor({ timeout: 3000 });
    result = await underDock(page);
    check(result.hidden.length === 0, `${tag}: under the Rest over dock at scroll end: ${result.hidden.join(' | ')}`);
    if (shots) await page.screenshot({ path: join(shots, `511-rest-over-end-${where}-${engine}.png`) });

    // Finish the lead so an accessory with its own rows and Up next is open, then rest again.
    for (let i = 0; i < 12 && !(await page.locator('.lg-ex', { hasText: /Exercise 2 of/ }).count()); i += 1) await logSet(page);
    await logSet(page);
    await timer.waitFor();
    result = await underDock(page);
    check(result.upNext, `${tag}: no "Up next" row on exercise 2`);
    check(result.hidden.length === 0, `${tag}: under the rest dock on exercise 2 at scroll end: ${result.hidden.join(' | ')}`);
    console.log(`${tag}: ok`);
  } finally {
    await browser.close();
  }
}

try {
  for (const [browserType, engine] of [[chromium, 'chromium'], [webkit, 'webkit']]) {
    for (const [width, height] of [[360, 780], [390, 844], [430, 932]]) await runOne(browserType, engine, width, height);
  }
} finally {
  await server.close();
}
if (failures.length) {
  console.error(`rest-dock-511: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('rest-dock-511: pass');
