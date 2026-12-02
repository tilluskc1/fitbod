// The equipment-step overlap check (#477): step 3's sticky notice bar never sits over the chip grid
// above it, even with every chip ticked and the grid scrolled all the way down. Runs at 390x844 and
// 360x780. (#252's separate "Continue reachable with no scroll" guarantee is covered by
// scripts/e2e/safety-notice.mjs and is unaffected by this fix.)
//
//   npm run e2e        (builds, then runs every scripts/e2e check against the built app)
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
const server = await preview({ preview: { port: 4196, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
const shots = process.env.E2E_SHOTS;
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const browser = await chromium.launch();
try {
  for (const [width, height] of [[390, 844], [360, 780]]) {
    const where = `${width}x${height}`;
    const page = await browser.newPage({ viewport: { width, height } });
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
    await page.getByRole('button', { name: 'At home' }).click();

    // Every equipment and support chip ticked: the tallest the step-3 grid gets.
    const chips = page.locator('.chip-wrap .chip');
    const count = await chips.count();
    for (let i = 0; i < count; i++) {
      if ((await chips.nth(i).getAttribute('aria-pressed')) === 'false') await chips.nth(i).click();
    }

    // Scroll the step all the way down: the last chip row is the one at risk.
    await page.locator('.onboarding').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    if (shots) await page.screenshot({ path: join(shots, `477-equipment-overlap-${width}x${height}.png`) });

    const barBox = await page.locator('.onboarding-actions--notice').boundingBox();
    check(Boolean(barBox), `${where}: notice bar missing`);
    const lastChip = chips.nth(count - 1);
    const chipBox = await lastChip.boundingBox();
    check(Boolean(chipBox), `${where}: last chip missing`);
    if (barBox && chipBox) {
      check(
        chipBox.y + chipBox.height <= barBox.y,
        `${where}: last chip (bottom ${Math.round(chipBox.y + chipBox.height)}) sits under the notice bar (top ${Math.round(barBox.y)})`,
      );
    }
    // The build button stays clickable (not covered) once scrolled down.
    const build = page.getByRole('button', { name: 'Build my plan' });
    check(await build.isEnabled(), `${where}: Build my plan not reachable after scrolling`);

    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`equipment-overlap-477: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('equipment-overlap-477: pass at 390x844 and 360x780, every chip ticked, scrolled to the end');
