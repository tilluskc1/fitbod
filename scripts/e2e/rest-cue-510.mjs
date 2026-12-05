// (#510) Rest cue I can hear and see. The page clock is installed, so rest runs out on command, and every
// oscillator the app starts is counted (one chime = 2 notes). Checks at 390x844 and 360x780, Chromium and WebKit:
// A. Sound (default): when rest hits zero the rest panel turns into "Rest over · Set N of M" (#522) and one chime
//    plays; it plays once more 1 s later. Tapping the bar first stops that repeat. Logging the next set clears it.
// B. Settings > Rest-over cue: Sound plays one test chime (no repeat); Off is kept after a reload and ends rest with the
//    "Rest over" bar only, no tone.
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
const server = await preview({ preview: { port: 4251, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const squash = (text) => text.replace(/\s+/g, ' ').trim();

const COUNT_TONES = () => {
  window.__tones = 0;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const create = Ctx.prototype.createOscillator;
  Ctx.prototype.createOscillator = function patched() {
    window.__tones += 1;
    return create.call(this);
  };
};
const tones = (page) => page.evaluate(() => window.__tones);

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
async function start(page) {
  await page.getByRole('button', { name: 'Preview workout' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).click();
  await page.waitForSelector('.lg-ex');
}
const logSet = (page) => page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
/** Runs the clock to the exact second rest reaches zero. */
async function runOutRest(page) {
  const timer = page.locator('.lg-dock__clock[role="timer"]');
  await timer.waitFor();
  const seconds = Number((await timer.getAttribute('aria-label')).match(/(\d+) seconds/)[1]);
  await page.clock.runFor(seconds * 1000);
  await page.locator('.lg-dock--over').waitFor({ timeout: 3000 }).catch(() => {});
}
const shot = async (page, name, where, engine) => {
  if (shots) await page.screenshot({ path: join(shots, `510-${name}-${where}-${engine}.png`) });
};
const openSettings = async (page) => {
  await page.getByRole('button', { name: 'Open profile and settings' }).click();
  await page.getByRole('dialog', { name: 'Training settings' }).waitFor();
};
const cueGroup = (page) => page.getByRole('group', { name: 'Rest-over cue' });

async function runOne(browserType, engine, width, height) {
  const where = `${width}x${height}`;
  const tag = `${engine} ${where}`;
  const browser = await browserType.launch();
  try {
    // A. Default sound.
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(COUNT_TONES);
    await page.clock.install();
    await onboard(page);
    await start(page);
    await logSet(page);
    const before = await tones(page);
    await runOutRest(page);
    const over = page.locator('.lg-dock--over');
    check(await over.count() === 1, `${tag}: no "Rest over" bar when rest ran out`);
    const overText = squash(await over.innerText().catch(() => ''));
    // (#522) Rest over holds the card's place: "Rest over · Set N of M · Go. · Next set · w × r".
    // (#557) The dock reads the set count, 0:00 "rest over", Mute / Change rest, the reason and "Start set N".
    check(/^\S.* Set \d+ of \d+ ?next 0:00 rest over .*Start set \d+$/.test(overText), `${tag}: bar reads "${overText}"`);
    check(await tones(page) - before === 2, `${tag}: expected one two-note chime at zero, got ${await tones(page) - before} notes`);
    // The logger's floor follows what covers it (review: the swap kept the countdown's height). (#522) Rest over
    // is in the page, not a dock: nothing covers the logger, so --lg-dock is 0px.
    const dock = await page.evaluate(() => ({
      published: getComputedStyle(document.documentElement).getPropertyValue('--lg-dock').trim(),
      docks: document.querySelectorAll('.lg-dock').length,
    }));
    // (#557) The dock is in the layout and publishes its measured height, so the list clears it.
    check(dock.docks === 1 && parseFloat(dock.published) > 0, `${tag}: --lg-dock is ${dock.published} with ${dock.docks} docks, want one dock with a height`);
    await shot(page, 'rest-over', where, engine);
    await page.clock.runFor(1100);
    check(await tones(page) - before === 4, `${tag}: expected the chime to repeat once after 1 s, got ${await tones(page) - before} notes`);
    await page.clock.runFor(3000);
    check(await tones(page) - before === 4, `${tag}: the chime repeated more than once`);
    // Starting the next set clears the bar (#522: Start set N, then Log); a tap on the bar before the repeat stops it.
    await page.locator('button.lg-go').dispatchEvent('click');
    check(await over.count() === 0, `${tag}: "Rest over" still showing after Start set`);
    await logSet(page);
    const second = await tones(page);
    await runOutRest(page);
    // The installed clock also flows in real time, so the tap must land inside 1 s: no actionability wait.
    await over.dispatchEvent('click');
    await page.clock.runFor(1500);
    check(await tones(page) - second === 2, `${tag}: tapping the bar did not stop the repeat (${await tones(page) - second} notes)`);
    await page.close();

    // B. Settings row.
    const set = await browser.newPage({ viewport: { width, height } });
    await set.addInitScript(COUNT_TONES);
    await set.clock.install();
    await onboard(set);
    await openSettings(set);
    const group = cueGroup(set);
    check(await group.getByRole('button', { name: 'Sound' }).getAttribute('aria-pressed') === 'true', `${tag}: Sound is not the default`);
    await set.locator('#rest-cue-note').scrollIntoViewIfNeeded();
    await shot(set, 'settings-sound', where, engine);
    await group.getByRole('button', { name: 'Off' }).click();
    const t0 = await tones(set);
    await group.getByRole('button', { name: 'Sound' }).click();
    check(await tones(set) - t0 === 2, `${tag}: choosing Sound did not play a test chime`);
    await set.clock.runFor(1500);
    check(await tones(set) - t0 === 2, `${tag}: the test chime repeated (${await tones(set) - t0} notes)`);
    // (#511) Vibrate (offered only where the phone can vibrate, e.g. Chromium/Android) never promises a chime.
    const vibrate = group.getByRole('button', { name: 'Vibrate' });
    if (await vibrate.count()) {
      await vibrate.click();
      if (shots) await set.waitForTimeout(600); // let the toggle's highlight finish sliding before the shot
      await shot(set, 'settings-vibrate', where, engine);
      const buzz = squash(await set.locator('#rest-cue-note').innerText());
      check(buzz === 'A vibration and a "Rest over" bar.', `${tag}: Vibrate note reads "${buzz}"`);
    }
    await group.getByRole('button', { name: 'Off' }).click();
    const note = squash(await set.locator('#rest-cue-note').innerText());
    check(note === 'Rest ends with a "Rest over" bar only.', `${tag}: Off note reads "${note}"`);
    const label = await set.locator('#rest-cue-label').boundingBox();
    check(label && label.height < 30, `${tag}: the "Rest-over cue" label wraps (${label?.height}px tall)`);
    await set.waitForTimeout(300);
    await shot(set, 'settings-off', where, engine);
    await set.reload();
    await set.waitForSelector('.t7-hero');
    await openSettings(set);
    check(await cueGroup(set).getByRole('button', { name: 'Off' }).getAttribute('aria-pressed') === 'true', `${tag}: Off was not kept after a reload`);
    await set.keyboard.press('Escape');
    await set.getByRole('dialog', { name: 'Training settings' }).waitFor({ state: 'hidden' }).catch(() => {});
    await start(set);
    await logSet(set);
    const t1 = await tones(set);
    await runOutRest(set);
    check(await set.locator('.lg-dock--over').count() === 1, `${tag}: with Off, no "Rest over" bar`);
    await set.clock.runFor(1500);
    check(await tones(set) === t1, `${tag}: with Off, a tone still played`);
    await set.close();
    console.log(`${tag}: ok`);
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
  console.error(`rest-cue-510: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('rest-cue-510: pass');
