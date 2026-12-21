import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// #256: while the planner is open its own bar replaces the dock and the tab bar. The browser proof
// (reach and tap target at 390x844, 360x780, 390x650, reminder on/off, keyboard open) is
// scripts/e2e/planner-reach.mjs.
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('src/index.css');
const rule = (selector: string) => { const at = css.indexOf(`${selector} {`); assert.ok(at >= 0, selector); return css.slice(at, css.indexOf('}', at)); };

test('the tab bar steps aside while the planner is open on Today', () => {
  // (#430) Today plans the day even while a workout is open, so the planner hides both bars in every state.
  assert.match(read('src/App.tsx'), /\{!\(tab === 'today' && composing\) && <TabBar/);
  // (batch1-1) The dock is always on (one primary button); only the planner hides it.
  assert.match(read('src/screens/TodayScreen.tsx'), /className="flow-dock" hidden=\{composing\}/);
});

test("every planner step and the summary keep their actions in the pinned bar", () => {
  const talk = read('src/components/TodayTalk.tsx');
  // The coach's answer card (ship-fix, P0-1) uses `tt-bar tt-bar--flow`: in the flow, not pinned.
  assert.equal(talk.split('<div className="tt-bar">').length - 1, 2);
  const bar = rule('.tt-bar');
  assert.match(bar, /position: sticky/);
  assert.match(bar, /bottom: var\(--kb, 0px\)/);
  assert.match(bar, /env\(safe-area-inset-bottom/);
  assert.match(rule('.tt-say'), /scroll-margin-bottom: calc\(150px \+ var\(--kb, 0px\)\)/);
  assert.match(rule('.tt-say'), /scroll-margin-top: calc\(12px \+ var\(--vv-top, 0px\)\)/);
});

test('the entry comes before the backup note so the reminder cannot push it under the dock', () => {
  const today = read('src/screens/TodayScreen.tsx');
  const entry = today.indexOf('{composer}');
  // (design P1) The full backup card sits under the workout list; only a one-line cue stays above.
  assert.ok(entry >= 0 && entry < today.indexOf('className="backup-note"'));
  assert.ok(today.indexOf('className="backup-note"') > today.indexOf('aria-label="The workout"'));
});

test('the keyboard inset is what the visual viewport hides, never negative', async () => {
  const { keyboardInset } = await import('../src/lib/keyboardInset.ts');
  assert.equal(keyboardInset(844, null), 0);
  assert.equal(keyboardInset(844, { height: 844, offsetTop: 0 }), 0);
  assert.equal(keyboardInset(844, { height: 514, offsetTop: 0 }), 330);
  assert.equal(keyboardInset(844, { height: 514, offsetTop: 100 }), 230); // page scrolled under the keyboard
  assert.equal(keyboardInset(844, { height: 900, offsetTop: 0 }), 0);
});

test('Android resizes the layout for the keyboard; iPhone gets the inset', () => {
  assert.match(read('index.html'), /interactive-widget=resizes-content/);
  assert.match(read('src/main.tsx'), /trackKeyboardInset\(\)/);
});
