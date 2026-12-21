import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { canSaveHere } from '../src/lib/storage.ts';

// Design pass (edges): storage-blocked splash (decision 2) and the onboarding skip (decision 1).
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('canSaveHere needs a real write and leaves nothing behind', () => {
  const kept = new Map<string, string>();
  const works = { setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  assert.equal(canSaveHere(works), true);
  assert.equal(kept.size, 0, 'the probe key is removed');
  const refuses = { setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
  assert.equal(canSaveHere(refuses), false, 'private mode: storage exists but every write throws');
  assert.equal(canSaveHere(null), false, 'no storage at all');
});

test('a blocked splash warns first, offers "Try it without saving" and drops the false promise', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const render = async (store: unknown) => {
    Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true });
    const { default: Splash } = await server.ssrLoadModule('/src/screens/SplashScreen.tsx');
    return renderToStaticMarkup(createElement(Splash, { onStart: () => {} }));
  };
  try {
    const blocked = await render({ setItem: () => { throw new Error('blocked'); }, removeItem: () => {} });
    assert.match(blocked, /role="alert"><b>This browser can(&#x27;|')t save your workouts\.<\/b>/);
    assert.match(blocked, /Open this page in a normal tab to keep your plan\./);
    assert.match(blocked, />Try it without saving</);
    assert.doesNotMatch(blocked, /Get started|stay on this phone|splash__steps/);

    const fine = await render({ setItem: () => {}, removeItem: () => {} });
    assert.match(fine, />Get started</);
    assert.match(fine, /splash__steps/);
    assert.doesNotMatch(fine, /role="alert"|Try it without saving/);
    assert.match(fine, /class="splash__brand">Home Strength</);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    await server.close();
  }
});

test('the onboarding skip names the real defaults and finishes with them (3 steps in all)', () => {
  const onboarding = read('src/components/Onboarding.tsx');
  assert.match(onboarding, /useState\(3\)/, '3 days');
  assert.match(onboarding, /useState<number \| null>\(45\)/, '45 min');
  assert.match(onboarding, /useState<'gym' \| 'home' \| null>\('gym'\)/, 'full gym');
  assert.match(onboarding, /useState<Equipment\[\]>\(\[\.\.\.EQUIPMENT_OPTIONS\]\)/);
  assert.match(onboarding, /step === 0 && \(\s*<button className="onboarding-skip" onClick=\{finish\}>\s*Skip: use 3 days, 45 min, full gym/);
  assert.match(onboarding, /Step \$\{step \+ 1\} of 3/);
});
