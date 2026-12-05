// (#557 review 1) "Exercise done" holds until Next, also across a reload: the logger resumes on the SAME exercise,
// every set logged, Next showing. After Next, a reload stays on the next exercise. Chromium and WebKit, 390x844.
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
const server = await preview({ preview: { port: 4271, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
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
const name = async (page) => (await page.locator('.aw-exercise__name').innerText()).trim();
/** A reload lands on Today with the resume row; tapping it opens the logger again, as the lifter would. */
async function reopen(page) {
  await page.reload();
  const resume = page.locator('.rrow__go');
  await Promise.race([page.waitForSelector('.lg-ex'), resume.waitFor()]);
  if (!(await page.locator('.lg-ex').count())) await resume.click();
  await page.waitForSelector('.lg-ex');
}
const nextButton = (page) => page.getByRole('button', { name: /^Next: / });

try {
  for (const [browserType, engine] of [[chromium, 'chromium'], [webkit, 'webkit']]) {
    const browser = await browserType.launch();
    const tag = `${engine} 390x844`;
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await onboard(page);
      await page.getByRole('button', { name: 'Preview workout' }).first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).click();
      await page.waitForSelector('.lg-ex');
      const first = await name(page);
      // Log every set of the first exercise; each log is followed by "Skip rest" until the last.
      for (let guard = 0; guard < 12 && (await nextButton(page).count()) === 0; guard += 1) {
        const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first();
        if (await log.count()) await log.click();
        else await page.locator('button.lg-go:not(.lg-go--finish)').first().click();
        await page.waitForTimeout(150);
      }
      check((await nextButton(page).count()) === 1, `${tag}: Next never showed after the last set`);
      check((await name(page)) === first, `${tag}: moved on by itself before Next`);
      const nextLabel = (await nextButton(page).innerText()).trim();

      await reopen(page);
      check((await name(page)) === first, `${tag}: reload while held moved to "${await name(page)}", want ${first}`);
      check((await nextButton(page).count()) === 1, `${tag}: Next is not showing after the reload`);
      check(/Set (\d+) of \1\s*done/.test((await page.locator('.lg-dock').innerText()).replace(/\s+/g, ' ')), `${tag}: the dock does not read "Set N of N done" after the reload`);
      check((await nextButton(page).innerText()).trim() === nextLabel, `${tag}: Next reads differently after the reload`);

      await nextButton(page).click();
      await page.waitForFunction((was) => document.querySelector('.aw-exercise__name')?.textContent?.trim() !== was, first, { timeout: 3000 }).catch(() => {});
      const second = await name(page);
      check(second !== first, `${tag}: Next did not move on`);
      await reopen(page);
      check((await name(page)) === second, `${tag}: after Next, a reload went back to "${await name(page)}", want ${second}`);
      console.log(`${tag}: ok`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
if (failures.length) {
  console.error(`hold-reload-557: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('hold-reload-557: pass');
