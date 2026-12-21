// The Split screen (#476): Direction 2's muscle map plus Direction 4's rotation strip, reached from
// Plan's "Change my rotation" link. Checks: opening the screen; the map, headline and explainer
// reacting live to a sore-legs chip (no apply needed); the week strip showing the SS badge on a
// short-time day; and, once applied, Plan's own compact strip, "why today" line, "Up next" card and
// the real superset card (the production pairing engine, not the week-compose prediction).
// 390x844 and 360x780 (no Today-screen change here, so no 390x650); screenshots only when E2E_SHOTS
// is set.
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
//   E2E_SHOTS=<dir>    also writes 476-<state>-<size>.png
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

const server = await preview({ preview: { port: 4476, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const squash = (text) => text.replace(/\s+/g, ' ').trim();

const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations()
  .filter((a) => Number.isFinite(a.effect?.getComputedTiming?.().endTime))
  .map((a) => a.finished.catch(() => {}))));
const shot = async (page, name, where) => {
  if (!shots) return;
  await settle(page);
  await page.screenshot({ path: join(shots, `476-${name}-${where}.png`) });
};

async function onboard(page) {
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: /^3\s*days$/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}

const openTab = async (page, name) => {
  await page.locator('nav.tabbar .tab', { hasText: name }).click();
  if (name === 'Plan') await page.waitForSelector('.plan-row--today');
};

/** Muscle map row's state text, by muscle name. */
const mapStates = (page) => page.locator('.split-map__row').evaluateAll((rows) => Object.fromEntries(
  rows.map((row) => [row.querySelector('.split-map__muscle').textContent.trim(), row.querySelector('.split-map__state').textContent.trim()]),
));

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const page = await browser.newPage({ viewport: { width, height } });
    await onboard(page);
    await openTab(page, 'Plan');

    // 1. Plan always shows the composed week once onboarded: the compact strip, the "why today"
    // line, the "Up next" card (sentence case, never shouted) and the link into the split screen.
    const planBody = squash(await page.locator('.screen').innerText());
    check(await page.locator('.week-strip--compact').count() === 1, `${where}: no compact week strip on Plan`);
    check(/Up next (Tomorrow|Next): /.test(planBody), `${where}: no "Up next" card (${planBody.slice(0, 200)})`);
    check(!/UP NEXT|AFTER THAT|Your selected equipment/.test(planBody), `${where}: shouted or stale copy on Plan`);
    check(await page.locator('.plan-open-split').count() === 1, `${where}: no "Change my rotation" link`);

    // 2. Opening the split screen from Plan.
    await page.locator('.plan-open-split').click();
    await page.waitForSelector('.split-map');
    // (design P1) The kicker and the note card under the map are gone; one sub line under the headline replaces them.
    check(await page.getByText('Your word moves the map.').count() === 0, `${where}: the removed split screen kicker is back`);
    check(squash(await page.locator('.split-screen .split-sub').innerText().catch(() => '')) === 'Pick what fits or say it in your words. Only today and the days after it can change.', `${where}: split screen sub line missing`);
    check(await page.locator('.split-screen .note-card').count() === 0, `${where}: the removed explainer card is back`);
    const chips = ['Legs sore', 'Short on time', 'Back tight'];
    for (const label of chips) check(await page.getByRole('button', { name: label }).count() === 1, `${where}: "${label}" chip missing`);
    const fresh = await mapStates(page);
    for (const muscle of ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes']) {
      check(muscle in fresh, `${where}: no ${muscle} row`);
      check(fresh[muscle] === 'Never trained', `${where}: fresh ${muscle} reads "${fresh[muscle]}"`);
    }
    // A fresh account's never-trained Core, once the week composer has gone idle long enough to add
    // an Abs day for it, reads as overdue rather than plain "Never trained" (muscleRowState's own rule).
    check(fresh.Core === 'Overdue → Abs added', `${where}: fresh Core reads "${fresh.Core}"`);
    const headlineBefore = squash(await page.locator('.split-screen .page-title').innerText());
    // (design P1) "Lower body today." style, never "your usual rotation" (it may not be).
    check(/^.+ today\.$/.test(headlineBefore) && !/usual/.test(headlineBefore), `${where}: undescribed headline reads "${headlineBefore}"`);

    // The muscle map is the hero: visible without scrolling, with the week strip reduced to one
    // slim row underneath it rather than crowding it or pushing it below the fold.
    const mapBox = await page.locator('.split-map').boundingBox();
    const stripBox = await page.locator('.week-strip').boundingBox();
    check(!!mapBox && mapBox.y < height, `${where}: muscle map not visible without scrolling (top ${mapBox?.y})`);
    check(!!stripBox && stripBox.height < 70, `${where}: week strip is not a single slim row (height ${stripBox?.height})`);
    check(!!mapBox && !!stripBox && mapBox.y < stripBox.y, `${where}: week strip sits above the muscle map`);
    await shot(page, 'split-fresh', where);

    // 3. "Legs sore": the three leg rows turn sore, live, with nothing applied yet; the headline keeps
    // the plain "<Focus> today." form.
    await page.getByRole('button', { name: 'Legs sore' }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.split-map__state')].some((el) => el.textContent.includes('you said')));
    const headlineAfter = squash(await page.locator('.split-screen .page-title').innerText());
    check(/^.+ today\.$/.test(headlineAfter) && !/usual/.test(headlineAfter), `${where}: sore headline reads "${headlineAfter}"`);
    const sore = await mapStates(page);
    for (const muscle of ['Quads', 'Hamstrings', 'Glutes']) check(sore[muscle] === 'Sore · you said', `${where}: ${muscle} reads "${sore[muscle]}" after Legs sore`);
    check(sore.Chest === 'Never trained', `${where}: Chest changed to "${sore.Chest}" from an unrelated chip`);
    await shot(page, 'split-sore', where);

    // 4. Untoggle, then describe today for real: a typed focus (Chest and arms: #490's catalog puts a barbell pullover beside the barbell row on a Chest and back day, which leaves no pairable accessory) (deterministic across any weekday,
    // since the composer picks the day type that best fits the named muscles) plus "Short on time",
    // which the week strip marks with its SS badge straight away.
    await page.getByRole('button', { name: 'Legs sore' }).click();
    await page.getByPlaceholder('Legs are sore, short on time.').fill('Chest and arms today.');
    await page.getByRole('button', { name: 'Short on time' }).click();
    await page.waitForSelector('.week-strip--compact .week-strip__day--today .week-strip__badge');
    await shot(page, 'split-described', where);

    // 5. Apply it, and Plan reflects exactly what was described: the compact strip's SS badge,
    // "why today" naming the change, the real superset card (today's actual program, paired by the
    // production pairing engine, not the week-compose prediction) and the untouched "Up next" card.
    await page.getByRole('button', { name: 'Start with this plan' }).click();
    await page.waitForSelector('.plan-row--today');
    check(await page.locator('.week-strip--compact .week-strip__day--today .week-strip__badge').count() === 1, `${where}: no SS badge on Plan's compact strip`);
    // (#7) The strip's today slot, the line under it and the day itself name the same workout.
    const stripToday = squash(await page.locator('.week-strip--compact .week-strip__day--today .week-strip__type').innerText());
    const whyLine = squash(await page.locator(".plan-why-today span").first().innerText());
    check(stripToday !== '' && whyLine.startsWith(stripToday), `${where}: strip says "${stripToday}" but the line says "${whyLine}"`);
    check(/you changed it/.test(whyLine), `${where}: today-only day not marked as changed ("${whyLine}")`);
    const whyToday = squash(await page.locator('.plan-why-today').innerText());
    check(/you changed it/.test(whyToday), `${where}: "why today" line reads "${whyToday}"`);
    const band = page.locator('.plan-superset');
    check(await band.count() >= 1, `${where}: no superset card on Plan after applying`);
    const bandText = squash(await band.first().innerText());
    check(/^Superset Rest 90s after both\. A1 .+ A2 .+$/.test(bandText), `${where}: superset card reads "${bandText}"`);
    const planAfter = squash(await page.locator('.screen').innerText());
    check(/Up next (Tomorrow|Next): /.test(planAfter), `${where}: "Up next" card lost after applying`);
    check(!/UP NEXT|AFTER THAT|Your selected equipment/.test(planAfter), `${where}: shouted or stale copy after applying`);
    await shot(page, 'plan-applied', where);

    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`split-screen-476: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('split-screen-476: pass at 390x844 and 360x780');
