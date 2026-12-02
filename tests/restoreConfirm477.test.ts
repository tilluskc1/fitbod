import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// #477: restoreFile used to parse a chosen backup and call mergeImport immediately, with no confirm
// step — a mis-tap could silently replace the current profile and plan. The Recovery.tsx pattern
// (parse, hold as pending, confirm or cancel) now applies to the normal restore path too: both the
// splash restore link and Settings' "Restore from backup" stage the parsed file in `pendingRestore`
// through chooseRestoreFile; only confirmRestore (the Confirm restore tap) calls mergeImport/setState.
// Cancel (cancelRestore) only clears the staged file. mergeImport/parseState themselves are untouched.
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const body = (name: string) => {
  const at = app.indexOf(`const ${name} = `);
  assert.ok(at >= 0, `${name} is defined`);
  const close = app.indexOf('\n  };', at);
  assert.ok(close > at, `${name} has a closing };`);
  return app.slice(at, close);
};

test('#477: chooseRestoreFile only parses and stages; it never merges or commits state', () => {
  const fn = body('chooseRestoreFile');
  assert.match(fn, /parseState\(text\)/);
  assert.match(fn, /setPendingRestore\(\{ filename: file\.name, state: parsed\.state, fromSplash \}\)/);
  assert.doesNotMatch(fn, /mergeImport\(/, 'staging never merges');
  assert.doesNotMatch(fn, /\bsetState\(/, 'staging never commits');
});

test('#477: cancelRestore only clears the staged file, nothing else', () => {
  const at = app.indexOf('const cancelRestore = ');
  assert.ok(at >= 0, 'cancelRestore is defined');
  const line = app.slice(at, app.indexOf('\n', at));
  assert.match(line, /^const cancelRestore = \(\) => setPendingRestore\(null\);$/);
});

test('#477: confirmRestore is the only place that merges and commits the staged restore', () => {
  const fn = body('confirmRestore');
  assert.match(fn, /if \(!pendingRestore\) return;/, 'nothing to confirm without a staged file');
  assert.match(fn, /mergeImport\(state, pendingRestore\.state\)/, 'same merge restoreFile always ran');
  assert.match(fn, /setState\(\{ \.\.\.merged\.state, todayOverride: state\.todayOverride \?\? null \}\)/);
  assert.match(fn, /setPendingRestore\(null\)/, 'clears the staged file once committed');

  // mergeImport/setState for a restore appear only inside confirmRestore: no other path commits one.
  const withoutConfirm = app.slice(0, app.indexOf('const confirmRestore = ')) + app.slice(app.indexOf('\n  };', app.indexOf('const confirmRestore = ')));
  assert.doesNotMatch(withoutConfirm, /mergeImport\(state, pendingRestore\.state\)/);
});

test('#477: both restore entry points (splash, Settings) go through chooseRestoreFile, not a direct commit', () => {
  assert.match(app, /onRestore=\{\(file\) => void chooseRestoreFile\(file, true\)\}/, 'splash restore link stages first');
  assert.match(app, /onRestore=\{\(file\) => void chooseRestoreFile\(file, false\)\}/, 'Settings restore stages first');
});

test('#477: a confirm card naming the file sits over both the splash and the main screen', () => {
  const cards = [...app.matchAll(/\{pendingRestore && \(\s*<ConfirmSheet[\s\S]*?<\/ConfirmSheet>\s*\)\}/g)];
  assert.equal(cards.length, 2, 'one over the splash early return, one in the main sheet list');
  for (const [card] of cards) {
    assert.match(card, /title=\{`Restore "\$\{pendingRestore\.filename\}"\?`\}/);
    assert.match(card, /confirmLabel="Confirm restore"/);
    assert.match(card, /cancelLabel="Cancel"/);
    assert.match(card, /onConfirm=\{confirmRestore\}/);
    assert.match(card, /onCancel=\{cancelRestore\}/);
  }
});

test('#477: Settings hides while a restore is staged, so only one Sheet is ever mounted', () => {
  // Two open Sheets fight over which siblings are inert (each tries to inert the other); Settings
  // must step aside for the confirm card rather than sit open behind it.
  assert.match(app, /sheet\.kind === 'settings' && state\.profile && !pendingRestore && \(/);
});

test('#477: mergeImport and parseState keep their existing signatures — no stored-data-shape change', () => {
  const storage = readFileSync(new URL('../src/lib/storage.ts', import.meta.url), 'utf8');
  assert.match(storage, /export function mergeImport\(current: AppState, imported: AppState, nowMs: number = Date\.now\(\)\): MergeResult/);
  const validate = readFileSync(new URL('../src/lib/validate.ts', import.meta.url), 'utf8');
  assert.match(validate, /export function parseState\(/);
});
