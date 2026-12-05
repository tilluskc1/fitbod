import assert from 'node:assert/strict';
import test from 'node:test';
import { THEME_COLORS, THEME_KEY, applyTheme, readThemePref, resolveTheme, writeThemePref } from '../src/lib/theme.ts';

const mem = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; }, data };
};

test('absent or unknown value reads as system', () => {
  assert.equal(readThemePref(mem()), 'system');
  assert.equal(readThemePref(mem({ [THEME_KEY]: 'purple' })), 'system');
  assert.equal(readThemePref(null), 'system');
});

test('the key is the device-local fitbod-clone-v1:theme', () => {
  assert.equal(THEME_KEY, 'fitbod-clone-v1:theme');
});

test('light and dark round-trip; a refusing store does not throw', () => {
  const store = mem();
  writeThemePref('dark', store);
  assert.equal(readThemePref(store), 'dark');
  writeThemePref('light', store);
  assert.equal(readThemePref(store), 'light');
  assert.doesNotThrow(() => writeThemePref('dark', { getItem: () => null, setItem: () => { throw new Error('full'); } }));
  assert.equal(readThemePref({ getItem: () => { throw new Error('denied'); } }), 'system');
});

test('system follows the phone; light and dark force', () => {
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
});

function fakeDoc() {
  const root = { attrs: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attrs[k] = v; }, removeAttribute(k: string) { delete this.attrs[k]; } };
  const metas = [
    { media: '(prefers-color-scheme: light)', content: THEME_COLORS.light },
    { media: '(prefers-color-scheme: dark)', content: THEME_COLORS.dark },
  ];
  return { root, metas };
}

test('forcing a theme sets data-theme and both theme-color metas', () => {
  const { root, metas } = fakeDoc();
  applyTheme('dark', root, metas);
  assert.equal(root.attrs['data-theme'], 'dark');
  assert.deepEqual(metas.map((m) => m.content), [THEME_COLORS.dark, THEME_COLORS.dark]);
  applyTheme('light', root, metas);
  assert.equal(root.attrs['data-theme'], 'light');
  assert.deepEqual(metas.map((m) => m.content), [THEME_COLORS.light, THEME_COLORS.light]);
});

test('system removes data-theme and restores the paired metas', () => {
  const { root, metas } = fakeDoc();
  applyTheme('dark', root, metas);
  applyTheme('system', root, metas);
  assert.equal('data-theme' in root.attrs, false);
  assert.deepEqual(metas.map((m) => m.content), [THEME_COLORS.light, THEME_COLORS.dark]);
});

test('theme colours match the approved tokens', () => {
  assert.deepEqual(THEME_COLORS, { light: '#e6f2f1', dark: '#13181a' });
});
