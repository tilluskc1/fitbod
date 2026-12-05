import { createRequire } from 'node:module';
import { createServer } from '/Users/krishna/projects/fitbod/node_modules/vite/dist/node/index.js';
const { chromium } = createRequire('/opt/homebrew/lib/node_modules/')('playwright');
const server = await createServer({ root: '/Users/krishna/projects/fitbod', server: { port: 4485 }, logLevel: 'silent' }); await server.listen();
const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 390, height: 844 } });
await page.goto('http://localhost:4485/');
await page.getByRole('button', { name: 'Get started' }).click();
await page.getByPlaceholder('Your first name').fill('Sam');
await page.getByRole('button', { name: /Build muscle/i }).click(); await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: /Intermediate/ }).click(); await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: /^4\s*days$/ }).click(); await page.getByRole('button', { name: '60 min', exact: true }).click(); await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: 'At a gym' }).click(); await page.getByRole('button', { name: 'Build my plan' }).click(); await page.waitForSelector('.t7-hero');
const prev = page.getByRole('button', { name: 'Preview workout' }); await prev.first().click(); await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).click(); await page.waitForSelector('.lg-ex');
for (let g = 0; g < 120; g++) { const c = page.getByRole('button', { name: 'Confirm' }); if (await c.count()) { await c.click(); continue; } const l = page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first(); if (!(await l.count())) break; await l.click(); }
await page.getByRole('button', { name: 'Finish workout' }).click(); await page.getByRole('button', { name: 'Back to Today' }).click();
const raw = await page.evaluate(() => localStorage.getItem('fitbod-clone-v1'));
const st = JSON.parse(raw).state; console.log(Object.keys(st)); const w = st.workouts?.[0] ?? st.history?.[0]; console.log(JSON.stringify(w).slice(0, 1200));
await b.close(); await server.close();
