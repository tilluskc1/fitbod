// (#369) Later moves the exercise to "Skipped today" and the logger shows the next exercise with work left;
// the toast's Undo brings it back as the current exercise. (#380) Later is the first row of the sheet the
// More chip opens, one tap after More, and it is missing on the only exercise with work left. The chips
// (History, Replace, More) sit on one line and nothing overflows sideways. 390x844 and 360x780. Shots only
// with E2E_SHOTS.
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
const server = await preview({ preview: { port: 4185, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
// Lesson 29: wait for finite animations; a Done toast's own 4 s life is skipped, its fade-in is not.
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => Number.isFinite(a.effect?.getComputedTiming?.().endTime) && !a.effect?.target?.closest?.('.done-toast'))
  .map((a) => a.finished.catch(() => {}))));
const shot = async (page, name) => {
  if (!shots) return;
  await settle(page);
  await page.waitForTimeout(250); // the toast's fade-in (5% of 4 s)
  await page.screenshot({ path: `${shots}/369-${name}.png` });
};

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: 'lb', exact: true }).click();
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
}

const current = async (page) => (await page.locator('.aw-exercise__name').innerText()).trim();
// (#557) The "Skipped today" block is gone: the strip names the latest skipped exercise, with Add back.
const skippedNames = async (page) => {
  const strip = page.locator('.lg-strip', { hasText: ' skipped' });
  if ((await strip.count()) === 0) return [];
  return [(await strip.first().locator('.lg-strip__name').innerText()).trim()];
};
const more = (page) => page.locator('button.flow-more');
const sheetRows = (page) => page.getByRole('dialog').locator('.sheet-menu__row');
/** (#380) More, then the sheet's Later row; null (sheet closed again) when the sheet has no Later. */
async function later(page) {
  await more(page).click();
  const first = sheetRows(page).first();
  await first.waitFor();
  if ((await first.locator('span').first().innerText()).trim() === 'Later') return first;
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' }).catch(() => {});
  return null;
}

/** (#522) The chip row moved into the header: Ask, More, Finish. Every action's top, whether any runs
 *  past the row or the row scrolls sideways, and the page's width. */
async function chipRow(page) {
  return page.locator('.lg-title__ctl').evaluate((row) => {
    const chips = [...row.querySelectorAll('button')].map((chip) => {
      const box = chip.getBoundingClientRect();
      const icon = chip.querySelector('.ms, svg')?.getBoundingClientRect();
      return { text: chip.getAttribute('aria-label') ?? chip.textContent.trim(), top: box.top, right: box.right, height: box.height, icon: icon?.width ?? null };
    });
    return {
      chips,
      rowScrolls: row.scrollWidth > row.clientWidth + 0.5,
      rowRight: row.getBoundingClientRect().right,
      pageScrolls: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await onboard(page);
    await startWorkout(page);
    await page.waitForSelector('.lg-ex');
    // Real clicks only: a capture listener counts every tap the lifter makes from here.
    await page.evaluate(() => { window.__taps = 0; document.addEventListener('click', (event) => { if (event.isTrusted) window.__taps += 1; }, true); });

    const first = await current(page);
    const row = await chipRow(page);
    const labels = row.chips.map((chip) => chip.text);
    // (#557) Finish is the neutral pill in the dock (README point 7); the header keeps Ask and More.
    check(labels.join() === 'Ask,More', `${where}: header actions read ${JSON.stringify(labels)}`);
    const tops = row.chips.map((chip) => chip.top);
    check(Math.max(...tops) - Math.min(...tops) <= 1, `${where}: header actions not on one line (tops ${tops.join(', ')})`);
    check(!row.rowScrolls, `${where}: header actions scroll sideways`);
    check(row.chips.every((chip) => chip.right <= row.rowRight + 0.5), `${where}: an action runs past the row (${row.chips.map((c) => c.right).join(', ')} > ${row.rowRight})`);
    check(!row.pageScrolls, `${where}: the page scrolls sideways`);
    check(row.chips.every((chip) => chip.height >= 44), `${where}: a header action is under 44px tall (${row.chips.map((c) => c.height).join(', ')})`);
    // A ligature missing from the subset font renders as its name, far wider than its box.
    check(row.chips.every((chip) => chip.icon === null || (chip.icon > 0 && chip.icon <= 24)), `${where}: an icon did not render as a glyph (${row.chips.map((c) => c.icon).join(', ')})`);
    await shot(page, `${width}-before`);

    // More, then Later: the sheet's first row.
    const row1 = await later(page);
    check(row1 !== null, `${where}: Later is not the first row of More's sheet`);
    await shot(page, `${width}-more-sheet`);
    await row1?.click();
    const taps = await page.evaluate(() => window.__taps);
    check(taps === 2, `${where}: Later took ${taps} taps (More, then Later)`);
    check(await page.getByRole('dialog').count() === 0, `${where}: the sheet stayed open after Later`);
    await page.waitForFunction((name) => document.querySelector('.aw-exercise__name')?.textContent?.trim() !== name, first, { timeout: 3000 }).catch(() => {});
    const second = await current(page);
    check(second !== first, `${where}: logger still shows ${first} after Later`);
    const exerciseNo = (await page.locator('.lg-title__sub').innerText()).match(/Exercise (\d+) of/)?.[1];
    check(exerciseNo === '2', `${where}: logger shows exercise ${exerciseNo} after Later, not the 2nd`);
    const skipped = await skippedNames(page);
    check(skipped.includes(first), `${where}: ${first} not under Skipped today (${JSON.stringify(skipped)})`);
    await shot(page, `${width}-after-later`);

    // (#557) The jump sheet lists today's exercises in order, with "skipped" where one was moved to later.
    const jumpList = async () => {
      await page.getByRole('button', { name: /Tap to jump to another exercise/ }).click();
      const rows = page.getByRole('dialog').locator('.lg-jumplist__row');
      await rows.first().waitFor();
      const list = await rows.evaluateAll((els) => els.map((el) => ({
        name: el.querySelector('b').textContent.replace(/^\d+\.\s*/, '').trim(),
        skipped: /skipped/.test(el.querySelector('small').textContent),
      })));
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'detached' }).catch(() => {});
      return list;
    };

    // The Later toast reads "<name> moved to later." and carries its own Undo.
    const toast = page.locator('.done-toast');
    const toastText = (await toast.locator('.done-toast__text').innerText().catch(() => '')).trim();
    check(toastText === `${first} moved to later.`, `${where}: toast reads "${toastText}"`);
    const undo = toast.getByRole('button', { name: 'Undo' });
    check((await undo.count()) === 1, `${where}: no Undo on the Later toast`);
    if ((await undo.count()) === 1) {
      await undo.click();
      await page.waitForFunction((name) => document.querySelector('.aw-exercise__name')?.textContent?.trim() === name, first, { timeout: 3000 }).catch(() => {});
      check((await current(page)) === first, `${where}: Undo did not bring ${first} back as current (${await current(page)})`);
      check(!(await skippedNames(page)).includes(first), `${where}: ${first} still skipped after Undo`);
      check((await toast.count()) === 0, `${where}: the Later toast stayed after Undo`);
      await shot(page, `${width}-after-undo`);
    }

    // Add back (the strip's link) puts it at the END of today's list, with the toast that has no Undo.
    await (await later(page))?.click();
    const before = (await jumpList()).map((item) => item.name);
    check(before[0] === first, `${where}: ${first} is not first in the list before Add back (${before.join(', ')})`);
    await page.getByRole('button', { name: `Add back ${first}` }).first().click();
    check(!(await skippedNames(page)).includes(first), `${where}: ${first} still skipped after Add back`);
    const after = (await jumpList()).map((item) => item.name);
    check(after[after.length - 1] === first && after.length === before.length,
      `${where}: Add back did not put ${first} at the end (${after.join(', ')})`);
    const returned = (await toast.locator('.done-toast__text').innerText().catch(() => '')).trim();
    check(/is back in today's session\.$/.test(returned), `${where}: Add back's toast reads "${returned}"`);
    check((await toast.getByRole('button', { name: 'Undo' }).count()) === 0, `${where}: Add back's toast offers the Later Undo`);
    await shot(page, `${width}-after-add-back`);

    // Later hides on the only exercise with work left: move every other one to later.
    for (let guard = 0; guard < 20; guard += 1) {
      const row = await later(page);
      if (!row) break;
      await row.click();
    }
    const list = await jumpList();
    const left = list.filter((item) => item.skipped).length;
    check(left === list.length - 1, `${where}: Later hid with ${left} of ${list.length - 1} others skipped`);
    check((await later(page)) === null, `${where}: Later shows on the last exercise with work left`);
    await shot(page, `${width}-last-exercise`);

    check(errors.length === 0, `${where}: page errors ${errors.join(' | ')}`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.httpServer.close();
}

if (failures.length) {
  console.error(`later-369: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('later-369: Later is first under More and moves on, Undo brings it back, chips on one line at 390 and 360');
