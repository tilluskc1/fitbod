// (S10) The service worker's push handler: a reminder push shows one notification with the server's
// title and body, a non-JSON push still shows the fallback (Safari revokes push for silent pushes),
// and a foreign `url` is kept on this origin. Chromium only: the test fires PushEvents inside the worker.
// No UI change: the app itself is untouched, so there are no screenshots.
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
const server = await preview({ preview: { port: 4181, strictPort: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0].replace('127.0.0.1', 'localhost');
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  const page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  // Headless Chromium never grants notification permission, so record showNotification calls instead
  // and fire real PushEvents at the worker's own `push` listener.
  await worker.evaluate(() => {
    self.__shown = [];
    self.registration.showNotification = (title, options) => {
      self.__shown.push({ title, body: options.body, tag: options.tag, url: options.data && options.data.url });
      return Promise.resolve();
    };
  });
  const push = (data) =>
    worker.evaluate(async (payload) => {
      self.__shown = [];
      const event = new PushEvent('push', { data: payload });
      const waits = [];
      event.waitUntil = (promise) => waits.push(promise);
      self.dispatchEvent(event);
      await Promise.all(waits);
      return self.__shown;
    }, data);

  let shown = await push(JSON.stringify({ kind: 'planned', title: 'Lower A today · 58 min', body: 'Your workout is ready when you are.', tag: 'planned-2026-12-02', url: '/' }));
  check(shown.length === 1, `reminder: expected 1 notification, got ${JSON.stringify(shown)}`);
  check(shown[0]?.title === 'Lower A today · 58 min' && shown[0]?.tag === 'planned-2026-12-02', `reminder: wrong notification ${JSON.stringify(shown[0])}`);
  check(shown[0]?.url === '/', `reminder: url ${shown[0]?.url}`);

  shown = await push('not json');
  check(shown.length === 1 && shown[0].title === 'Home Strength', `fallback: got ${JSON.stringify(shown)}`);

  shown = await push(JSON.stringify({ title: 'Upper B today', body: 'x', tag: 't', url: 'https://evil.example/phish' }));
  check(shown[0]?.url === '/', `foreign url must stay on this origin, got ${shown[0]?.url}`);
  await context.close();
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}

if (failures.length) {
  console.error(`push-sw: ${failures.length} failure(s)\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log('push-sw: ok (reminder, fallback, same-origin url)');
