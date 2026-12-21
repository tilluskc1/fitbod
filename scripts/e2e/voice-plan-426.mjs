// The voice planner check (#426): "Plan today with me" has a small, subtle mic entry point next
// to the existing button. Tapping it opens a listening sheet, then (R1) hides the mic for the rest
// of the session on a start error, an unsupported browser or a permission denial — never on a
// silent timeout, which instead offers "Try again" / "Use the chips instead". A heard sentence with
// pain goes straight to the existing sore step; anything else shows "Here's what I heard" with four
// tap-to-fix slots (Time/Sore/Train/Gear) and a cardio notice that is display-only, never stored.
// Every reading goes through the same parser typed text uses (`talkParse`/`composeTalk`), so this
// check only needs to confirm voice reaches that engine and the UI reacts to it — not re-prove the
// parser, which `tests/todayTalk.test.ts` already covers.
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
//
// Set E2E_SHOTS=<dir> to also save a screenshot of every step, in Chromium and WebKit.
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
const server = await preview({ preview: { port: 4185, strictPort: false }, logLevel: 'silent' });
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
  await page.getByRole('button', { name: /^4\s*days$/ }).click();
  await page.getByRole('button', { name: '60 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'At a gym' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
}

/** A fake SpeechRecognition the page's own code drives; the test only calls the hooks it leaves on window. */
function installFakeRecognition(ctorName) {
  window.__voice = { lastError: null };
  class FakeRecognition {
    start() { window.__voiceLive = this; }
    stop() { this.onend?.(); }
    abort() {}
  }
  window[ctorName] = FakeRecognition;
  window.__voiceSay = (text) => {
    window.__voiceLive.onresult?.({ results: [{ 0: { transcript: text } }] });
  };
  window.__voiceEnd = () => { window.__voiceLive.onend?.(); };
  window.__voiceStart = () => { window.__voiceLive.onstart?.(); };
  window.__voiceError = (error) => { window.__voiceLive.onerror?.({ error }); };
}

/** A recognizer that never calls back at all — `start()` succeeds but nothing (`onresult`,
 * `onerror`, `onend`) ever fires, even after `stop()` — the symptom of the WebKit restriction on
 * speech recognition in iOS Home Screen apps (bugs.webkit.org #225298): the service never comes
 * alive, so there is nothing for the normal silence/error/end handling to catch. */
function installDeadRecognition(ctorName) {
  class DeadRecognition {
    start() { window.__voiceLive = this; }
    stop() {}
    abort() {}
  }
  window[ctorName] = DeadRecognition;
}

async function shot(page, name) {
  if (!shots) return;
  await page.waitForTimeout(300); // let the sheet's 220ms rise / 160ms fade settle first
  await page.screenshot({ path: join(shots, `426-${name}.png`) });
}

/** The listening sheet's body: there while the mic is starting or listening, gone once it stops. */
const LISTENING = '.tt-voice-listen';

/** Opens the sheet and waits for the effect that wires up `window.__voiceLive`, so a fired event always hits the live recognizer. */
async function openListening(page, mic) {
  await mic.click();
  // (design P1) The mic sheet is titled "What do you want to do today?" (as the typed Ask is); "Listening…" shows only from Ask.
  await page.locator(LISTENING).waitFor();
}

async function voiceFlow(browser, where) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(installFakeRecognition, 'SpeechRecognition');
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await onboard(page);

  const mic = page.locator('.tt-mic');
  check(await mic.isVisible(), `${where}: mic entry not shown when SpeechRecognition exists`);
  const micBox = await mic.boundingBox();
  const openBox = await page.locator('.tt-open').boundingBox();
  check(micBox.width <= 44 && micBox.height <= 44, `${where}: mic is ${micBox.width}x${micBox.height}, want small (<=44px)`);
  check(Math.abs(micBox.y - openBox.y) < openBox.height, `${where}: mic not beside the main entry`);
  // (#506) The R2 disclosure moved off Today into the listening sheet itself.
  check(!(await page.getByText('Your browser turns speech into text').isVisible().catch(() => false)), `${where}: R2 disclosure still on Today`);
  await shot(page, `${where}-today`);

  // Heard: a sentence with sore (not pain) and a cardio word goes to the "heard you" card.
  await openListening(page, mic);
  check(await page.getByText('Your browser turns speech into text and may send it to its provider.').isVisible(), `${where}: R2 disclosure not shown in the listening sheet`);
  await shot(page, `${where}-listening`);
  await page.evaluate(() => window.__voiceSay('thirty minutes, lower back is a bit sore, some biking and upper body'));
  await page.evaluate(() => window.__voiceEnd());
  await page.locator("text=Here's what I heard").waitFor();
  check(await page.getByText('“thirty minutes, lower back is a bit sore, some biking and upper body”').isVisible(), `${where}: transcript not shown`);
  check(await page.getByText('Biking noted, not tracked.').isVisible(), `${where}: cardio notice missing`);
  check(await page.locator('.tt-voice-slot__value').getByText('30 min').isVisible(), `${where}: Time slot wrong`);
  check(await page.locator('.tt-voice-slot__value').getByText('Back', { exact: true }).isVisible(), `${where}: Sore slot wrong`);
  await shot(page, `${where}-heard`);

  // Tapping a slot opens that question, seeded, instead of building straight away.
  await page.getByText('Time', { exact: true }).locator('xpath=..').click();
  await page.locator('.tt h2:has-text("How long do you have?")').waitFor();
  await shot(page, `${where}-slot-time`);
  await page.locator('.tt-nav .secondary').click(); // Cancel back to Today
  await page.locator('.tt-open').waitFor();

  // Yes, build it: builds straight to the summary, Back excluded by the sore reading.
  await openListening(page, mic);
  await page.evaluate(() => window.__voiceSay('thirty minutes, lower back is a bit sore, some biking and upper body'));
  await page.evaluate(() => window.__voiceEnd());
  await page.getByRole('button', { name: 'Yes, build it' }).click();
  await page.getByRole('button', { name: 'Start workout' }).waitFor();
  check(!(await page.getByText('Back', { exact: true }).isVisible().catch(() => false)), `${where}: sore Back still offered to train`);
  await shot(page, `${where}-summary`);
  await page.getByRole('button', { name: 'Change answers' }).click();
  await page.locator('.tt-nav .secondary').click();
  await page.locator('.tt-open').waitFor();

  // Pain skips the heard-you card and goes straight to the existing sore step.
  await openListening(page, mic);
  await page.evaluate(() => window.__voiceSay('my knee hurts'));
  await page.evaluate(() => window.__voiceEnd());
  await page.locator('.tt h2:has-text("Anything sore or hurting?")').waitFor();
  check(!(await page.getByText("Here's what I heard").isVisible().catch(() => false)), `${where}: pain shown a heard-you card instead of the sore step`);
  await shot(page, `${where}-pain`);
  await page.locator('.tt-nav .secondary').click(); // "Back" from sore (index 1) to time (index 0)
  await page.locator('.tt-nav .secondary').click(); // "Cancel" from time (index 0) closes the planner
  await page.locator('.tt-open').waitFor();

  // A spoken question is answered from local data. A recognized but unsupported request gets an honest refusal.
  await openListening(page, mic);
  await page.evaluate(() => window.__voiceSay('what should I train today'));
  await page.evaluate(() => window.__voiceEnd());
  await page.locator('[aria-label="Coach answer"]').waitFor({ timeout: 3000 }).catch(() => check(false, `${where}: a spoken question was not answered`));
  check(await page.getByText(/^Today's plan: /).isVisible().catch(() => false), `${where}: the spoken question did not name today's plan`);
  await shot(page, `${where}-coach-answer`);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.locator('.tt-open').waitFor();
  await openListening(page, mic);
  await page.evaluate(() => window.__voiceSay('asdf qwerty'));
  await page.evaluate(() => window.__voiceEnd());
  await page.getByRole('heading', { name: "I can't answer that" }).waitFor();
  check(await page.getByText(/no AI chat connected/).isVisible(), `${where}: unrecognized intent was not explained`);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.locator('.tt-open').waitFor();

  // A silent timeout (no result at all) offers Try again / Use the chips instead; the mic stays.
  await openListening(page, mic);
  await page.evaluate(() => window.__voiceEnd());
  await page.getByRole('heading', { name: "Didn't catch that" }).waitFor();
  await shot(page, `${where}-empty`);
  await page.getByRole('button', { name: 'Use the chips instead' }).click();
  await page.locator('.tt h2:has-text("How long do you have?")').waitFor();
  await page.locator('.tt-nav .secondary').click();
  await page.locator('.tt-open').waitFor();
  check(await mic.isVisible(), `${where}: mic hidden after a silent timeout (should only hide on a real failure)`);

  // A permission denial hides the mic for the rest of the session, with a plain message and the
  // typing fallback ("Plan today with me") still reachable right where the mic used to be (#440).
  await openListening(page, mic);
  await page.evaluate(() => window.__voiceError('not-allowed'));
  await page.locator('.tt-open').waitFor();
  await mic.waitFor({ state: 'hidden' }).catch(() => {});
  check(!(await mic.isVisible().catch(() => false)), `${where}: mic still shown after a permission denial`);
  check(await page.getByText('Mic access is off for this site — type your answer instead.').isVisible().catch(() => false),
    `${where}: no plain message after a permission denial`);
  await shot(page, `${where}-denied`);
  await page.locator('.tt-open').click();
  await page.locator('.tt h2:has-text("How long do you have?")').waitFor();
  check(true, `${where}: typing fallback unreachable after a permission denial`);
  await page.locator('.tt-nav .secondary').click();
  await page.locator('.tt-open').waitFor();

  check(errors.length === 0, `${where}: page errors: ${errors.join(' | ')}`);
  await page.close();
}

/** A chip tap left over from an earlier, cancelled chip session must still show in the heard-you
 * card — and match what "Yes, build it" actually builds. Regression: the card used to read
 * `NO_TAPS` instead of the real taps/text, so it could show different values than the build. */
async function staleTaps(browser, where) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(installFakeRecognition, 'SpeechRecognition');
  await onboard(page);
  const mic = page.locator('.tt-mic');

  await page.locator('.tt-open').click();
  await page.locator('.tt h2:has-text("How long do you have?")').waitFor();
  await page.locator('[role="group"][aria-label="Time"]').getByText('20 min', { exact: true }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.locator('.tt h2:has-text("Anything sore or hurting?")').waitFor();
  await page.locator('[role="group"][aria-label="Sore or hurting"]').getByText('Back', { exact: true }).click();
  await page.locator('.tt-nav .secondary').click(); // Back: sore (index 1) to time (index 0)
  await page.locator('.tt-nav .secondary').click(); // Cancel: time (index 0) closes the planner
  await page.locator('.tt-open').waitFor();

  await openListening(page, mic);
  await page.evaluate(() => window.__voiceSay('legs'));
  await page.evaluate(() => window.__voiceEnd());
  await page.locator("text=Here's what I heard").waitFor();
  check(await page.locator('.tt-voice-slot__value').getByText('20 min').isVisible(), `${where}: heard-you card dropped the earlier 20 min tap`);
  check(await page.locator('.tt-voice-slot__value').getByText('Back', { exact: true }).isVisible(), `${where}: heard-you card dropped the earlier Back tap`);
  check(await page.locator('.tt-voice-slot__value').getByText('Legs', { exact: true }).isVisible(), `${where}: heard-you card missing Legs from "legs"`);
  await page.getByRole('button', { name: 'Yes, build it' }).click();
  await page.getByRole('button', { name: 'Start workout' }).waitFor();
  // `.tt-line` echoes `talk.minutes` verbatim (unlike `.tt-meta`, which shows the adapted/approx
  // exercise time), so it proves the build used the same 20-minute tap the card showed.
  check(await page.locator('.tt-line').getByText('20 min').isVisible(), `${where}: built plan did not use the 20 min tap the card showed`);
  await shot(page, `${where}-stale-taps-summary`);
  await page.close();
}

/** A real browser's `onend` can fire right after `onerror`; the network message must survive it
 * instead of getting overwritten by the generic "Didn't catch that" (the fake recognizer normally
 * fires only one or the other, so this drives both explicitly to reproduce the real sequencing). */
async function errorThenEnd(browser, where) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(installFakeRecognition, 'SpeechRecognition');
  await onboard(page);
  const mic = page.locator('.tt-mic');

  await openListening(page, mic);
  await page.evaluate(() => window.__voiceError('network'));
  await page.getByRole('heading', { name: "Didn't catch that" }).waitFor();
  await page.evaluate(() => window.__voiceEnd());
  await page.waitForTimeout(100); // lets a regression's setState (onend overwriting the stage) settle before the check below
  check(await page.getByText("Voice needs your browser's speech service online.").isVisible().catch(() => false),
    `${where}: onend after onerror overwrote the network message`);
  await page.close();
}

/** (#440) The tab losing focus mid-listen (a call, another app, the lock screen) stops the mic
 * cleanly through the same path a silence timeout already takes, instead of leaving the sheet
 * stuck on "Listening…" with a recognizer no one can hear; the mic stays available afterward,
 * same as any other silent timeout — a focus loss is never a "blocked" reason. */
async function focusLoss(browser, where) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(installFakeRecognition, 'SpeechRecognition');
  await onboard(page);
  const mic = page.locator('.tt-mic');

  await openListening(page, mic);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.getByRole('heading', { name: "Didn't catch that" }).waitFor();
  check(await mic.isVisible(), `${where}: mic hidden after a focus loss (only a real failure should hide it)`);
  await shot(page, `${where}-focus-loss`);
  await page.getByRole('button', { name: 'Use the chips instead' }).click();
  await page.locator('.tt h2:has-text("How long do you have?")').waitFor();
  await page.close();
}

/** (#506) A dead recognizer (no event at all, even after `stop()`) in a normal browser tab: after
 * the 12 s stall window the sheet offers Try again and the chips, and the mic stays on Today. */
async function deadRecognizer(browser, where) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(installDeadRecognition, 'SpeechRecognition');
  await onboard(page);
  const mic = page.locator('.tt-mic');
  await openListening(page, mic);
  check(await page.getByText('Turning on the microphone. Allow it if your browser asks.').isVisible(), `${where}: no "starting" line before the recognizer reports listening`);
  await page.waitForTimeout(6000);
  check(await page.locator(LISTENING).isVisible(), `${where}: sheet gave up before the stall window (old 5 s watchdog)`);
  await page.getByText("Voice didn't start. Try again, or type it instead.").waitFor({ timeout: 10000 });
  await shot(page, `${where}-stalled`);
  await page.getByRole('button', { name: 'Use the chips instead' }).click();
  await page.locator('.tt h2:has-text("How long do you have?")').waitFor();
  await page.locator('.tt-nav .secondary').click();
  await page.locator('.tt-open').waitFor();
  check(await mic.isVisible(), `${where}: mic hidden after a stall (should offer Try again, not hide)`);
  await page.close();
}

/** (#506) The 2–3 tap bug: a recognizer that starts listening 3 s after the tap (the permission
 * prompt, iOS opening its audio session) and a lifter who starts talking 4 s after that must still
 * be heard on the first tap. The old 2 s silence timer from sheet-open stopped it first. */
async function slowStart(browser, where) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(installFakeRecognition, 'SpeechRecognition');
  await onboard(page);
  const mic = page.locator('.tt-mic');
  await openListening(page, mic);
  await page.waitForTimeout(3000);
  check(await page.locator(LISTENING).isVisible(), `${where}: sheet stopped while the mic was still starting`);
  await page.evaluate(() => window.__voiceStart());
  // `onstart` lands outside a React event, so the re-render is scheduled, not synchronous: an
  // instant isVisible() raced it and failed ~1 in 20 WebKit runs under CI load. Wait for the render
  // (well inside the 8 s pre-speech window this test then checks) instead of sampling once.
  const heardStart = await page.getByText('Say how long, what’s sore, and what to train.')
    .waitFor({ timeout: 2000 }).then(() => true, () => false);
  check(heardStart, `${where}: no listening prompt after onstart`);
  await page.waitForTimeout(4000);
  check(!(await page.getByText("Didn't catch that").isVisible().catch(() => false)), `${where}: "Didn't catch that" before the lifter spoke`);
  await page.evaluate(() => window.__voiceSay('thirty minutes, upper body'));
  await page.evaluate(() => window.__voiceEnd());
  await page.locator("text=Here's what I heard").waitFor();
  await shot(page, `${where}-heard`);
  await page.close();
}

/** (#506) The silence windows themselves, with a recognizer whose `stop()` ends the attempt: 8 s
 * before the first word, then 2 s after it. */
async function silenceWindows(browser, where) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.addInitScript(installFakeRecognition, 'SpeechRecognition');
  await onboard(page);
  const mic = page.locator('.tt-mic');
  await openListening(page, mic);
  await page.evaluate(() => window.__voiceStart());
  await page.waitForTimeout(6500);
  check(await page.locator(LISTENING).isVisible(), `${where}: pre-speech window shorter than 8 s`);
  await page.getByRole('heading', { name: "Didn't catch that" }).waitFor({ timeout: 4000 });
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.locator(LISTENING).waitFor();
  await page.evaluate(() => window.__voiceStart());
  await page.evaluate(() => window.__voiceSay('thirty minutes, upper body'));
  await page.locator("text=Here's what I heard").waitFor({ timeout: 4000 });
  await page.close();
}

/** (#506) The installed iOS Home Screen app (WebKit, bugs.webkit.org #225298): no mic, one plain
 * line, the typed planner in one tap, and the centre Ask opens the typed sheet straight away. */
async function homeScreenApp(browser, where, { width = 390, height = 844 } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.addInitScript(installDeadRecognition, 'SpeechRecognition');
  await page.addInitScript(() => {
    Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true });
  });
  await onboard(page);
  check(!(await page.locator('.tt-mic').isVisible().catch(() => false)), `${where}: mic shown in the Home Screen app`);
  check(await page.getByText("Voice works in Safari, not the Home Screen app. Type here instead.").isVisible(),
    `${where}: no Home Screen app voice line`);
  check(!(await page.getByText('Your browser turns speech into text').isVisible().catch(() => false)), `${where}: speech-service hint on Today`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check(!overflow, `${where} ${width}x${height}: sideways scroll with the Home Screen app line shown`);
  await shot(page, `${where}-${width}x${height}-today`);
  await page.locator('.tt-open').click();
  await page.locator('.tt h2:has-text("How long do you have?")').waitFor();
  await page.locator('.tt-nav .secondary').click();
  await page.locator('.tt-open').waitFor();
  const started = Date.now();
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await page.getByRole('heading', { name: 'What do you want to do today?' }).waitFor({ timeout: 2000 });
  check(Date.now() - started < 2000, `${where}: Ask waited before opening the typed sheet`);
  check(!(await page.locator(LISTENING).isVisible().catch(() => false)), `${where}: Ask opened listening in the Home Screen app`);
  await shot(page, `${where}-${width}x${height}-ask`);
  await page.close();
}

/** (#471) The amber hint and the Try again / Use the chips instead bar must never overlap, at any
 * reviewed size — a sticky-bottom bar inside the voice sheet's short, bounded height pins over the
 * text instead of reserving room for it once the text needs more room than the sheet gives it. */
async function retryOverlap(browser, where) {
  for (const [width, height] of [[360, 780], [390, 844], [430, 932], [768, 1024], [1280, 900]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(installFakeRecognition, 'SpeechRecognition');
    await onboard(page);
    const mic = page.locator('.tt-mic');
    await openListening(page, mic);
    await page.evaluate(() => window.__voiceError('network')); // the longest hint text
    await page.getByRole('heading', { name: "Didn't catch that" }).waitFor();
    await page.waitForTimeout(300); // let the sheet's 220ms rise settle first, same as shot()
    const warnBox = await page.locator('.tt-voice-notheard').boundingBox();
    const barBox = await page.locator('.tt-bar').boundingBox();
    check(warnBox.y + warnBox.height <= barBox.y + 1,
      `${where} ${width}x${height}: the bar overlaps the hint text (hint bottom ${warnBox.y + warnBox.height}, bar top ${barBox.y})`);
    await shot(page, `${where}-${width}x${height}-retry-overlap`);
    await page.close();
  }
}

async function noSupport(browser, where) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  // Real Chromium ships its own webkitSpeechRecognition; R1 needs the true no-support case, so remove both.
  await page.addInitScript(() => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
  });
  await onboard(page);
  check(!(await page.locator('.tt-mic').isVisible().catch(() => false)), `${where}: mic shown with no SpeechRecognition constructor`);
  await page.locator('.tt-open').click();
  await page.locator('.tt h2').waitFor();
  check(true, `${where}: chips still reachable with no voice support`);
  await page.close();
}

async function layoutShots(browser, label) {
  for (const [width, height] of [[360, 780], [390, 844], [430, 932], [768, 1024], [1280, 900]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.addInitScript(installFakeRecognition, 'SpeechRecognition');
    await onboard(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(!overflow, `${label} ${width}x${height}: sideways scroll on Today with the mic shown`);
    await shot(page, `${label}-${width}x${height}-today`);
    await page.locator('.tt-mic').click();
    await page.evaluate(() => window.__voiceSay('thirty minutes, upper body'));
    await page.evaluate(() => window.__voiceEnd());
    await page.locator("text=Here's what I heard").waitFor();
    const overflowSheet = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(!overflowSheet, `${label} ${width}x${height}: sideways scroll on the heard-you sheet`);
    await shot(page, `${label}-${width}x${height}-heard`);
    await page.close();
  }
}

// CI sets E2E_SHOTS for every group (screenshot artifacts) and installs WebKit too (checks.yml,
// #435), so this always runs both there; a local shot pass without E2E_SHOTS skips WebKit.
const chromiumBrowser = await chromium.launch();
const webkitBrowser = shots ? await webkit.launch() : null;
try {
  await voiceFlow(chromiumBrowser, 'chromium');
  await staleTaps(chromiumBrowser, 'chromium-stale-taps');
  await errorThenEnd(chromiumBrowser, 'chromium-error-then-end');
  await focusLoss(chromiumBrowser, 'chromium-focus-loss');
  await deadRecognizer(chromiumBrowser, 'chromium-stalled');
  await slowStart(chromiumBrowser, 'chromium-slow-start');
  await silenceWindows(chromiumBrowser, 'chromium-silence-windows');
  for (const [width, height] of [[360, 780], [390, 844], [430, 932], [768, 1024], [1280, 900]]) {
    await homeScreenApp(chromiumBrowser, 'chromium-home-screen', { width, height });
  }
  await noSupport(chromiumBrowser, 'chromium-no-support');
  await retryOverlap(chromiumBrowser, 'chromium-retry-overlap');
  await layoutShots(chromiumBrowser, 'chromium');
  if (webkitBrowser) {
    await layoutShots(webkitBrowser, 'webkit');
    // The real-world failure (bugs.webkit.org #225298) is WebKit-specific, so the standalone
    // dead-recognizer case gets its own WebKit pass, not just Chromium's.
    await homeScreenApp(webkitBrowser, 'webkit-home-screen', { width: 390, height: 844 });
    await homeScreenApp(webkitBrowser, 'webkit-home-screen', { width: 360, height: 780 });
    await slowStart(webkitBrowser, 'webkit-slow-start');
    await retryOverlap(webkitBrowser, 'webkit-retry-overlap');
  }
} finally {
  await chromiumBrowser.close();
  if (webkitBrowser) await webkitBrowser.close();
  await server.close();
}

if (failures.length) {
  console.error(`voice-plan-426: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('voice-plan-426: pass — mic entry, R2 disclosure, listening, heard-you slots, stale taps match the build, a network error surviving onend, pain bypass, silent timeout vs. real failure, a denied-permission message with the typing fallback still reachable, a focus loss stopping cleanly, a dead recognizer offering Try again after 12 s with the mic kept, a slow start heard on the first tap, 8 s/2 s silence windows, the iOS Home Screen app typing-first with Ask straight to the typed sheet, no-support fallback, the "didn\'t catch that" bar never overlapping the hint text at 360/390/430/tablet/desktop, and layout at 360/390/430/tablet/desktop in Chromium and WebKit');
