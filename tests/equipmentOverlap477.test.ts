import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// #477: the equipment step's sticky notice bar overlapped the chip grid at small viewports once every
// chip was ticked (the bar is taller than other steps', because of the safety notice, and sticky
// positioning does not reserve space for itself). Interim CSS fix only (the structural move lands with
// #474): step 3's content reserves bottom padding at least as tall as the notice bar, measured with
// every chip ticked at 390x844 and 360x780 (scripts/e2e/equipment-overlap-477.mjs is the browser proof).
// #252's "Continue reachable on first render, no scroll" guarantee (sticky, pinned to the bottom) is
// untouched.
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const rule = (selector: string) => { const at = css.indexOf(`${selector} {`); assert.ok(at >= 0, selector); return css.slice(at, css.indexOf('}', at)); };
const onboarding = readFileSync(new URL('../src/components/Onboarding.tsx', import.meta.url), 'utf8');

test('#477: step 3 (equipment) reserves bottom padding to clear the taller notice bar', () => {
  const padding = rule('.onboarding-step--equipment');
  const match = padding.match(/padding-bottom:\s*(\d+)px/);
  assert.ok(match, 'a fixed bottom padding is reserved');
  assert.ok(Number(match[1]) >= 165, 'at least as tall as the measured notice bar (165px)');
});

test('#477: only step 3 carries the extra padding; other steps are unaffected', () => {
  // (design decision 1) Steps 2 and 3 merged, so the equipment step is index 2 of 3.
  assert.match(onboarding, /step === 2 && \(\s*<section className="onboarding-step onboarding-step--equipment">/);
  assert.equal((onboarding.match(/onboarding-step--equipment/g) ?? []).length, 1, 'the modifier appears exactly once');
});

test('#477: #252\'s sticky, first-render-reachable Continue bar is unchanged', () => {
  const actions = rule('.onboarding-actions');
  assert.match(actions, /position: sticky/);
  assert.match(actions, /bottom: 0/);
  assert.match(actions, /margin-top: auto/);
});
