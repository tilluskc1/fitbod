// (#247) Recap after a mid-session swap: log the lead's first set, Replace it, log everything else, finish,
// and shoot the replacement's "What moved" card. Usage: node scripts/e2e/shots-247.mjs <url> <dir> <tag>
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(execSync('npm root -g', { encoding: 'utf8' }).trim(), 'noop.js'));
const { chromium } = await import('playwright').catch(() => require('playwright'));
const [url, dir, tag] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
for (const [w, h] of [[390, 844], [360, 780]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.clock.setFixedTime(new Date('2026-11-02T12:00:00'));
  await page.goto(url, { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^3\s*days$/ }).click();
  await page.getByRole('button', { name: '60 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'At a gym' }).click();
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForSelector('.t7-hero');
  const start = page.getByRole('button', { name: 'Start workout' });
  const previewButton = page.getByRole('button', { name: 'Preview workout' });
  await start.or(previewButton).first().waitFor();
  if (!(await start.first().isVisible())) await previewButton.first().click();
  await page.getByRole('button', { name: 'Start workout' }).first().click();
  await page.waitForSelector('.lg-ex');
  await page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first().click();
  // (#522) Replace moved from the card's chip row into the header's More.
    await page.locator('button.flow-more').click();
    await page.getByRole('dialog').getByRole('button', { name: /^Replace for the remaining sets/ }).click();
  const option = page.getByRole('dialog').locator('button.context-row').first();
  const picked = (await option.locator('span').first().innerText()).trim();
  await option.click();
  for (let guard = 0; guard < 120; guard += 1) {
    const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled]), button.lg-go:not(.lg-go--finish)').first(); // (#522) Log, or Skip rest
    if (!(await log.count())) break;
    await log.click();
  }
  await page.getByRole('button', { name: 'Finish workout' }).click();
  const card = page.locator('section[aria-label="Progress by exercise"] .card', { hasText: picked }).first();
  await card.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -160));
  await page.waitForTimeout(600);
  console.log(tag, `${w}x${h}`, picked, '|', (await card.innerText()).replace(/\s+/g, ' '));
  await page.screenshot({ path: `${dir}/${tag}-recap-${w}x${h}.png` });
  await page.close();
}
await browser.close();
