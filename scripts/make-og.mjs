// (ship-fix, P0-3) Builds public/og.png (1200x630), the link-preview image, from the app's own look:
// the mint surface, Outfit, the welcome photo and the Home Strength headline. Re-run after a copy or
// photo change: node scripts/make-og.mjs   (needs Playwright, as the e2e scripts do).
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
    return createRequire(join(root, 'noop.js'))('playwright');
  }
}

const pub = resolve(import.meta.dirname, '..', 'public');
const font = pathToFileURL(join(pub, 'fonts/outfit-latin-var.woff2')).href;
const photo = pathToFileURL(join(pub, 'hero/splash-poster.jpg')).href;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Outfit'; font-weight: 200 700; src: url('${font}') format('woff2'); }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; background: #e6f2f1; font-family: 'Outfit', sans-serif; color: #141a1a; display: flex; overflow: hidden; }
.copy { flex: 1; padding: 72px 64px 64px 80px; display: flex; flex-direction: column; justify-content: space-between; }
.brand { font-size: 22px; letter-spacing: 0.16em; font-weight: 600; color: #3d4847; }
h1 { font-size: 92px; line-height: 94px; font-weight: 700; letter-spacing: -0.045em; max-width: 700px; }
p { margin-top: 24px; font-size: 30px; line-height: 40px; color: #3d4847; max-width: 660px; }
.pill { align-self: flex-start; background: #121515; color: #fff; font-size: 26px; font-weight: 600; padding: 16px 34px; border-radius: 40px; }
.photo { width: 354px; height: 630px; margin-right: 72px; align-self: flex-end; border-radius: 36px 36px 0 0; background: url('${photo}') center 40% / cover; }
</style></head><body>
<div class="copy">
  <span class="brand">HOME STRENGTH</span>
  <div><h1>Every set, accounted for.</h1><p>A strength coach for your phone. Plans built from your gear, days and time.</p></div>
  <span class="pill">Open it in your browser</span>
</div>
<div class="photo"></div>
</body></html>`;

const { chromium } = await loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
// A file page (not setContent) so the local font and photo load.
const dir = mkdtempSync(join(tmpdir(), 'og-'));
writeFileSync(join(dir, 'og.html'), html);
await page.goto(pathToFileURL(join(dir, 'og.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(pub, 'og.png') });
await browser.close();
rmSync(dir, { recursive: true, force: true });
console.log('wrote public/og.png');
