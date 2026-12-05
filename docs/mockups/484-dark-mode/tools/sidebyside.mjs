import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire('/opt/homebrew/lib/node_modules/')('playwright');
const out = join(dirname(fileURLToPath(import.meta.url)), '..');
const uri = (f) => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 860, height: 960 }, deviceScaleFactor: 2 });
for (const n of ['today', 'today-chart', 'logger', 'progress', 'settings', 'bodymap']) {
  await p.setContent(`<body style="margin:0;background:#888;display:flex;gap:20px;padding:20px;font:14px system-ui;color:#fff"><div><div>Light</div><img src="${uri(`${out}/${n}-light.png`)}" width="390" style="border-radius:24px;display:block"></div><div><div>Dark</div><img src="${uri(`${out}/${n}-dark.png`)}" width="390" style="border-radius:24px;display:block"></div></body>`);
  await p.waitForTimeout(400); await p.screenshot({ path: join(out, `${n}-light-vs-dark.png`) });
}
await b.close();
