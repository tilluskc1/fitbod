// Renders the real app (vite dev server on src/, untouched) in light and dark at 390x844.
// Dark = the final token set from tokens.mjs injected as a [data-theme=dark] override, plus a
// property-aware remap of the literal colours in the three stylesheets (what the build PR's sweep does).
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from '/Users/krishna/projects/fitbod/node_modules/vite/dist/node/index.js';
import { dark } from './tokens.mjs';
const { chromium } = createRequire('/opt/homebrew/lib/node_modules/')('playwright');
const root = '/tmp/fb-484'; // 56db759, the commit the first renders used
const out = join(dirname(fileURLToPath(import.meta.url)), '..');
const server = await createServer({ root, server: { port: 4484 }, logLevel: 'silent' });
await server.listen();
const url = 'http://localhost:4484/';

const tokenCss = ':root{' + Object.entries(dark).filter(([k]) => !k.startsWith('--chip') && !k.startsWith('--chart')).map(([k, v]) => `${k}:${v}`).join(';') + ';color-scheme:dark}';
const map = {
  bg: { '#ffffff': 'var(--surface-container)', '#fff': 'var(--surface-container)', '#eef7f6': 'var(--surface-container-high)', '#f6fbfa': 'var(--surface-container-low)', '#e8f1ef': 'var(--surface-container-high)',
        '#dde8e6': 'var(--surface-container-highest)', '#e3eedc': '#2a3320', '#121515': 'var(--btn)', '#d5e2d2': '#33402b', '#c9dc8a': '#33402b' },
  line: { '#dde8e6': 'var(--outline-variant)', '#c9d6d4': 'var(--line-strong)', '#ffffff': 'var(--surface-container)', '#eef7f6': 'var(--outline-variant)', '#e3eedc': '#3a4a2e' },
  text: { '#141a1a': 'var(--on-surface)', '#3d4847': 'var(--on-surface-muted)', '#56615f': 'var(--on-surface-variant)', '#4f5d0c': 'var(--accent-text)', '#121515': 'var(--on-surface)', '#a03224': 'var(--danger)', '#8a5300': 'var(--amber)' },
};
const remap = (css) => css.replace(/rgba\(230, 242, 241, ([0-9.]+)\)/g, 'rgba(19, 24, 26, $1)').replace(/rgba\(255, 255, 255, 0?\.(5|55)\)/g, 'rgba(27, 33, 35, .6)').replace(/rgba\(20, 40, 38, \.14\)/g, 'rgba(238, 243, 242, .14)').replace(/([a-z-]+)\s*:\s*([^;{}]*#[0-9a-fA-F]{3,6}\b[^;{}]*);/g, (m, prop, val) => {
  if (prop.startsWith('--')) return m;
  const kind = /^color$|^fill$|^stroke$/.test(prop) ? 'text' : /border|outline/.test(prop) ? 'line' : 'bg';
  const v = val.replace(/#[0-9a-fA-F]{3,6}\b/g, (h) => map[kind][h.toLowerCase()] ?? (kind === 'text' ? h : map.bg[h.toLowerCase()] ?? h));
  return `${prop}: ${v};`;
});
const sweep = ['src/index.css', 'src/split.css', 'src/supersets.css'].map((f) => { try { return remap(readFileSync(join(root, f), 'utf8')); } catch { return ''; } }).join('\n')
  .replace(/\.plan-chip--limited[^}]*}/, '').replace(/\.plan-chip--none[^}]*}/, '');
const darkCss = sweep + '\n' + tokenCss + `
.bm{--bm-earlier:${dark['--bm-earlier']};--bm-recent:${dark['--bm-recent']}}
.plan-chip--limited{background:${dark['--chip-limited-bg']};color:${dark['--chip-limited-fg']}}
.plan-chip--none{background:${dark['--chip-none-bg']};color:${dark['--chip-none-fg']}}
.chart line{stroke:${dark['--chart-axis']}} .chart polyline{stroke:${dark['--chart-line']}}
.chart circle{fill:${dark['--chart-dot']}} .chart circle:last-of-type{fill:${dark['--chart-dot-latest']}}
.glass-scope .unit-toggle button.on{box-shadow:var(--shadow-selection,none)}
select{background-image:linear-gradient(45deg,transparent 50%,${dark['--chevron']} 50%),linear-gradient(135deg,${dark['--chevron']} 50%,transparent 50%)!important}
.t7-ticks i{background:${dark['--tick-empty']}!important} .t7-ticks i.on{background:#c5dd3c!important}
.t7-week__toggle button{background:${dark['--sky-pill']}!important;color:var(--on-sky)!important} .t7-week__toggle button[aria-pressed='true']{background:${dark['--sky-pill-on']}!important}
.t7-chart polyline{stroke:${dark['--chart-line']}} .t7-chart line{stroke:${dark['--chart-empty']}}
.chart stop{stop-color:${dark['--chart-fill']}} .chart stop:first-child{stop-opacity:.16}`;

const browser = await chromium.launch();
const settle = (p) => p.waitForTimeout(500);
async function run(mode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: mode });
  const page = await ctx.newPage();
  const apply = async () => { if (mode === 'dark') await page.addStyleTag({ content: darkCss }); };
  const shot = async (name) => { await apply(); await settle(page); await page.screenshot({ path: join(out, `${name}-${mode}.png`) }); };
  const startWorkout = async () => {
    const start = page.getByRole('button', { name: 'Start workout' }); const prev = page.getByRole('button', { name: 'Preview workout' });
    await start.or(prev).first().waitFor();
    if (!(await start.first().isVisible())) { await prev.first().click(); await page.getByRole('dialog').getByRole('button', { name: 'Start workout' }).waitFor(); }
    await page.getByRole('button', { name: 'Start workout' }).first().click();
    await page.waitForSelector('.lg-ex');
  };
  const finish = async () => {
    await startWorkout();
    for (let g = 0; g < 120; g++) {
      const c = page.getByRole('button', { name: 'Confirm' }); if (await c.count()) { await c.click(); continue; }
      const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first(); if (!(await log.count())) break; await log.click();
    }
    await page.getByRole('button', { name: 'Finish workout' }).click();
    await page.getByRole('button', { name: 'Back to Today' }).click(); await page.waitForSelector('.t7-hero');
  };
  await page.goto(url);
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByPlaceholder('Your first name').fill('Sam');
  await page.getByRole('button', { name: /Build muscle/i }).click(); await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Intermediate/ }).click(); await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /^4\s*days$/ }).click(); await page.getByRole('button', { name: '60 min', exact: true }).click(); await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'At a gym' }).click(); await page.getByRole('button', { name: 'Build my plan' }).click(); await page.waitForSelector('.t7-hero');
  await finish();
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('fitbod-clone-v1')); const base = raw.state.history[0];
    const mult = [0.78, 0.84, 0.88, 0.93, 0.97, 1.0];
    mult.forEach((m, i) => { const c = JSON.parse(JSON.stringify(base)); c.id = 'seed' + i; const d = new Date(Date.now() - (6 - i) * 6 * 864e5); c.date = d.toISOString(); c.endedAt = d.toISOString();
      c.exercises.forEach((e) => e.performed.forEach((s, k) => { s.weight = Math.round(s.weight * 1.3 * m * 2) / 2 + 2 * k * 0; s.completedAt = c.date; })); raw.state.history.push(c); });
    raw.state.history.sort((a, b) => b.date.localeCompare(a.date));
    localStorage.setItem('fitbod-clone-v1', JSON.stringify(raw));
  });
  await page.reload(); await page.waitForSelector('.t7-hero'); await page.waitForTimeout(4500);
  await shot('today');
  await page.getByRole('button', { name: 'Progress' }).click(); await page.waitForTimeout(500);
  const sel = page.locator('select').first(); await sel.selectOption({ label: 'Barbell Bench Press' }).catch(() => {});
  await page.waitForSelector('svg.chart'); await page.locator('svg.chart').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('svg.chart').scrollIntoView({ block: 'center' }));
  await shot('progress');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Today' }).click();
  await page.getByRole('button', { name: 'Open profile and settings' }).click(); await page.waitForTimeout(600);
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('.settings-row')].find((r) => r.textContent.startsWith('Units'));
    const html = `<div class="settings-row settings-row--stack"><span id="theme-label">Appearance</span><div class="unit-toggle" role="group" aria-labelledby="theme-label" style="display:flex;width:100%"><button class="on" aria-pressed="true" style="flex:1">System</button><button aria-pressed="false" style="flex:1">Light</button><button aria-pressed="false" style="flex:1">Dark</button></div><p class="settings-row__note" style="margin:8px 0 0;font-size:13px;color:var(--on-surface-variant)">System follows your phone's setting.</p></div>`;
    row.insertAdjacentHTML('afterend', html);
  });
  await shot('settings');
  await page.getByRole('button', { name: /close/i }).first().click().catch(() => {});
  await page.waitForTimeout(400);
  await startWorkout();
  for (let i = 0; i < 4; i++) { const c = page.getByRole('button', { name: 'Confirm' }); if (await c.count()) await c.click(); const log = page.locator('button.lg-log:not(.lg-log--back):not([disabled])').first(); if (await log.count()) await log.click(); }
  await page.waitForTimeout(800);
  await shot('logger');
  await page.reload(); await page.waitForSelector('.t7-hero'); await page.waitForTimeout(4500);
    await page.evaluate(() => document.querySelector('.t7-lift')?.scrollIntoView({ block: 'center' })); await shot('today-chart');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Switch' }).first().click(); await page.waitForSelector('.bm'); await page.evaluate(() => document.querySelector('.bm').scrollIntoView({ block: 'center' })); await page.waitForTimeout(500);
  if (mode === 'dark') await page.evaluate(() => document.querySelectorAll('.bm-legend').forEach((l) => { l.lastChild.textContent = 'Lighter = trained recently'; }));
  await shot('bodymap');
  await ctx.close();
}
await run('light'); await run('dark');
await browser.close(); await server.close();
