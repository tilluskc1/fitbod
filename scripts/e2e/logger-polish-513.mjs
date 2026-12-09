// (#513) Logger polish within tokens. On a fresh lead lift:
//   - (S15, #522) past 4 rows, the sets after the one in play fold into one "+N sets" row; one tap opens them;
//   - planned rows read short ("135 × 8"), the card's set and logged sets keep the unit;
//   - the coach line stays the same once set 1 is logged (one line per exercise);
//   - −5 at the floor is visibly off (dashed outline), not missing;
//   - Finish is a 44 px pill; the how-to glyph on the thumbnail is white on a dark disc.
// Checked at 390x844 and 360x780 in Chromium and WebKit. Screenshots only when E2E_SHOTS is set.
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
const server = await preview({ preview: { port: 4263, strictPort: false }, logLevel: 'silent' });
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
const rowLabels = (page) => page.locator('.lg-list button.lg-li:not(.lg-li--more)').evaluateAll((rows) => rows.map((row) => row.getAttribute('aria-label')));

async function runOne(browserType, engine, width, height) {
  const tag = `${engine} ${width}x${height}`;
  const browser = await browserType.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await onboard(page);
    await page.getByRole('button', { name: 'Preview workout' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).click();
    await page.waitForSelector('.lg-ex');

    const total = Number((await page.locator('section.lg-focus').getAttribute('aria-label')).match(/of (\d+)/i)?.[1]);
    const more = page.locator('.lg-list .lg-li--more');
    // (S15, #522) The S15 table folds past 4 rows and shows only up to the set in play (set 1 on a fresh lift), so the
    // fold holds every set after set 1; #513's checks (one row, its name, 44 px, one tap opens it, short rows) stay.
    if (total > 4) {
      const folded = total - 1;
      check(await more.count() === 1, `${tag}: ${total} sets show one fold row`);
      check(await more.getAttribute('aria-label') === `Show ${folded} more sets`, `${tag}: fold row says ${await more.getAttribute('aria-label')}`);
      check((await more.innerText()).includes(`+${folded} sets`), `${tag}: fold row reads +${folded} sets`);
      const shown = await rowLabels(page);
      check(shown.length === 1, `${tag}: before opening, the only row is set 1 (now) (${JSON.stringify(shown)})`);
      check(/, now$/.test(shown[0]) && /^Set 1, .* (lb|kg) × /.test(shown[0]), `${tag}: the card's set keeps its unit (${shown[0]})`);
      const box = await more.boundingBox();
      check(box && box.height >= 44, `${tag}: fold row is a 44 px target (${box?.height})`);
      if (shots) await page.screenshot({ path: `${shots}/513-folded-${width}-${engine}.png` });
      await more.click();
      check(await more.count() === 0, `${tag}: one tap opens the folded sets`);
      check((await rowLabels(page)).length === total, `${tag}: every set has a row once opened`);
    } else {
      check(await more.count() === 0, `${tag}: ${total} sets never fold`);
    }
    if (total >= 2) {
      // The visible line of a planned row is short; the row's accessible name keeps the unit for screen readers.
      const shown = await rowLabels(page);
      const set2 = (await page.locator('.lg-list button.lg-li:not(.lg-li--more)').nth(1).locator('.lg-li__v').innerText()).trim();
      check(/^(—|[\d.]+) × \d+$/.test(set2), `${tag}: a planned row reads short (${set2})`);
      check(/^Set 2, .* (lb|kg) × \d+, edit$/.test(shown[1]) || /^Set 2, — × /.test(shown[1]), `${tag}: its name keeps the unit (${shown[1]})`);
    }

    // The coach line does not flip once set 1 is logged.
    const coach = page.locator('.lg-coach');
    const before = (await coach.count()) ? (await coach.innerText()).trim() : '';
    await logSet(page);
    await page.waitForTimeout(100);
    const after = (await coach.count()) ? (await coach.innerText()).trim() : '';
    check(before === after, `${tag}: coach line stays the same (${JSON.stringify(before)} → ${JSON.stringify(after)})`);
    const logged = (await rowLabels(page)).find((label) => /^Set 1, /.test(label)) ?? '';
    check(/^Set 1, .* (lb|kg) × \d+, logged, edit$/.test(logged) || /^Set 1, (—|BW) × /.test(logged), `${tag}: a logged row keeps its unit (${logged})`);

    // Finish: a 44 px pill.
    const finish = await page.locator('.lg-hero__bar .finish-btn').boundingBox();
    check(finish && finish.height >= 44, `${tag}: Finish is ${finish?.height} px tall`);

    // How-to glyph: white on a dark disc, when the lift has a thumbnail.
    const play = page.locator('.lg-thumb__play').first();
    const seen = [];
    if (await play.count()) {
      seen.push('glyph');
      const style = await play.evaluate((el) => { const s = getComputedStyle(el); return { color: s.color, bg: s.backgroundColor, w: el.getBoundingClientRect().width }; });
      check(style.color === 'rgb(255, 255, 255)' && /rgba\(0, 0, 0, 0\.6\)/.test(style.bg) && style.w >= 24, `${tag}: how-to glyph is visible (${JSON.stringify(style)})`);
    }

    // −5 at the floor: step down until it stops, then it is visibly off, not missing.
    // (S15, #522) Logging set 1 started rest, which takes the card's place: skip it to bring the card back.
    const skip = page.locator('button.lg-go:not(.lg-go--finish)');
    if (await skip.count()) await skip.first().click();
    const minus = page.locator('.lg-focus .lg-step').first();
    if (await minus.count()) {
      for (let i = 0; i < 80 && await minus.isEnabled(); i += 1) await minus.click();
      if (!(await minus.isEnabled())) {
        seen.push('floor');
        const style = await minus.evaluate((el) => { const s = getComputedStyle(el); return { border: s.borderTopStyle, opacity: s.opacity, visible: el.getBoundingClientRect().width > 0 }; });
        check(style.border === 'dashed' && style.opacity === '1' && style.visible, `${tag}: −5 at the floor is dashed and visible (${JSON.stringify(style)})`);
        if (shots) await page.screenshot({ path: `${shots}/513-floor-${width}-${engine}.png` });
      }
    }
    check(errors.length === 0, `${tag}: no page errors (${errors.join('; ')})`);
    console.log(`${tag}: ok (${total} sets; checked ${seen.join(', ') || 'no glyph or floor'})`);
  } finally {
    await browser.close();
  }
}

try {
  for (const [browserType, engine] of [[chromium, 'chromium'], [webkit, 'webkit']]) {
    for (const [width, height] of [[390, 844], [360, 780]]) await runOne(browserType, engine, width, height);
  }
} finally {
  await server.close();
}
if (failures.length) {
  console.error(`FAIL logger-polish-513:\n - ${failures.join('\n - ')}`);
  process.exit(1);
}
console.log('logger-polish-513: pass');
