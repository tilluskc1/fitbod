import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { createSession, logSet, skipExercise, swapPendingExercise } from '../src/lib/session.ts';
import type { WorkoutRecord } from '../src/types.ts';
import { focusedSet, rowLine, shownValue } from './loggerView380.ts';

const RACK = [10, 15, 18];
const noop = () => {};
const at = (minute: number) => `2026-11-04T10:${String(minute).padStart(2, '0')}:00.000Z`;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** A set's value (#309, #380): the card's inputs by accessible name, any other set by its list row. */
const cell = shownValue;

const sets = (weight: number, reps: number, count = 3) => ({
  planned: Array.from({ length: count }, () => ({ weight, reps })),
  performed: Array.from({ length: count }, () => ({ weight, reps, done: false, completedAt: null })),
});

function pressDay(): WorkoutRecord {
  return createSession({ id: 'fast', name: 'Push', dayIndex: 0, now: at(0), exercises: [
    { exerciseId: 'dumbbell-floor-press', name: 'Dumbbell Floor Press', ...sets(15, 8) },
    { exerciseId: 'goblet-squat', name: 'Goblet Squat', ...sets(18, 10, 2) },
  ] });
}

type Render = (session: WorkoutRecord, extra?: Record<string, unknown>) => string;
async function withTrain(run: (render: Render) => void) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: Train } = await server.ssrLoadModule('/src/screens/TrainScreen.tsx');
    run((session, extra = {}) => renderToStaticMarkup(createElement(Train, { session, history: [], now: Date.parse(at(1)),
      rampLoads: RACK, calibrationLoads: RACK, profileLoads: { Dumbbell: RACK }, unit: 'kg', onMinimize: noop,
      onFinish: noop, onUpdateSet: noop, onConfirmWeight: noop, onLogSet: noop, onToggleRestPause: noop,
      onExtendRest: noop, onOpenActions: noop, onReturn: noop, ...extra })));
  } finally { await server.close(); }
}

test('a ✓ logs exactly its own set through logSet; a logged set is never re-logged', () => {
  const start = pressDay();
  const third = logSet(start, 0, 2, at(2));
  assert.deepEqual(third.exercises[0].performed.map((set) => set.done), [false, false, true], 'that set, not the first pending');
  assert.equal(third.restStartedAt, at(2), 'rest starts as before');
  const again = logSet(third, 0, 2, at(5));
  assert.equal(again, third, 'a second tap on a logged set changes nothing, not even its time');
  assert.equal(logSet(start, 0, 9, at(2)), start, 'a missing set changes nothing');

  // Carry-forward is unchanged: the load just logged fills the next unweighted set.
  const blank = createSession({ id: 'carry', name: 'Push', dayIndex: 0, now: at(0), exercises: [
    { exerciseId: 'dumbbell-floor-press', name: 'Dumbbell Floor Press', ...sets(0, 8, 2) }] });
  blank.exercises[0].performed[0].weight = 15;
  assert.equal(logSet(blank, 0, 0, at(1)).exercises[0].performed[1].weight, 15);
});

test('the logger is one row per set, pre-filled from the prescription; the next set logs in one tap', async () => {
  await withTrain((render) => {
    const html = render(pressDay());
    const text = plain(html);
    assert.match(text, /Exercise 1 of 2 Target 3 × 8/);
    assert.match(html, /<h1 class="aw-exercise__name lg-title__name"><button class="aw-exercise__name-btn"/, 'the exercise name stays a heading');
    assert.match(html, /aria-label="Exercise 1 of 2\. Tap to jump to another exercise"/);
    assert.match(html, /aria-label="Dumbbell Floor Press how-to, hold for actions"/);
    // (#380) The card holds set 1, its unit under the number; every set has its row below.
    assert.match(text, /Set 1 of 3/);
    assert.match(html, /<small>kg each(?: · [\d.]+ kg steps)?<\/small>/);
    for (const n of [1, 2, 3]) {
      assert.equal(cell(html, `Set ${n} weight, kilograms each`), '15', `set ${n} weight`);
      assert.equal(cell(html, `Set ${n} reps`), '8', `set ${n} reps`);
      assert.equal(rowLine(html, n), '15 kg × 8', `set ${n}'s row`);
    }
    assert.match(html, /aria-label="Log set 1"/, 'one Log for the next set');
    assert.equal(html.match(/aria-label="Log set \d"/g)?.length, 1);
    assert.doesNotMatch(text, /Up next/, '(#557) no Up next block; the jump list holds the others');
    assert.match(text, /Set 1 of 3/, 'the dock names the set you are on');
    assert.match(text, /0 of 5 sets/);
    assert.doesNotMatch(html, /save-bar/, 'no separate Log button to scroll to');

    const logged = render(logSet(pressDay(), 0, 0, at(1)), { now: Date.parse(at(1)) });
    assert.match(logged, /class="lg-li lg-li--done"[^>]*aria-label="Set 1, 15 kg × 8, logged, edit"/);
    assert.match(logged, /aria-label="Set 1 logged"/);
    // (S15) While rest runs, the rest panel takes the card's place; set 2 is the row marked Next and one tap skips to it.
    assert.equal(focusedSet(logged), undefined, 'no card while rest runs');
    assert.match(logged, /class="lg-li lg-li--now" aria-label="Set 2, 15 kg × 8, next" aria-current="true"/);
    assert.match(plain(logged), /Skip rest, start set 2/);
    assert.match(plain(logged), /Set 2 of 3 next/, 'while resting the dock shows the set you are about to do');
    assert.match(logged, /role="timer" aria-label="Rest, 75 seconds remaining"/);
    assert.match(logged, /aria-label="Mute rest cue"/);
    assert.match(plain(logged), /Mute Change rest/);
    assert.doesNotMatch(plain(logged), /1:15 · /, '(design P1) no second timer line: the big clock says it, Change rest explains it');
    // Once rest is over (75 s later), the card moves to set 2.
    const after = render(logSet(pressDay(), 0, 0, at(1)), { now: Date.parse(at(1)) + 80_000 });
    assert.equal(focusedSet(after), 2, 'the card moves to set 2');
    assert.match(after, /class="lg-li lg-li--now lg-li--focus" aria-label="Set 2, /);
  });
});

test('holds show seconds and bodyweight shows BW', async () => {
  const day = createSession({ id: 'hold', name: 'Core', dayIndex: 0, now: at(0), exercises: [
    { exerciseId: 'plank', name: 'Plank', ...sets(0, 45, 2) },
    { exerciseId: 'push-up', name: 'Push-Up', ...sets(0, 10, 2) },
  ] });
  await withTrain((render) => {
    const plank = render(day);
    assert.match(plain(plank), /Target 2 × 45s/);
    assert.equal(cell(plank, 'Set 1 seconds'), '45');
    assert.match(plank, /<small>sec<\/small>/);
    assert.match(plank, /<span class="lg-cell lg-cell--bw">BW</);
    const pushUp = render(skipExercise(day, 0));
    assert.equal(cell(pushUp, 'Set 1 reps'), '10');
    assert.match(pushUp, />BW</);
  });
});

test('#80: switching exercise through a skip or a swap never shows the previous exercise’s value', async () => {
  // Two typed-entry (barbell) exercises; the first holds a typed 42.3 kg over its planned 40.
  const day = createSession({ id: 'keys', name: 'Pull', dayIndex: 0, now: at(0), exercises: [
    { exerciseId: 'barbell-row', name: 'Barbell Row', ...sets(40, 8, 2) },
    { exerciseId: 'overhead-press', name: 'Overhead Press', ...sets(0, 8, 2) },
  ] });
  for (const set of day.exercises[0].performed) set.weight = 42.3;
  await withTrain((render) => {
    const row = render(day, { rampLoads: [], calibrationLoads: [], profileLoads: {} });
    assert.equal(cell(row, 'Set 1 weight, kilograms'), '42.3');
    assert.match(row, /id="barbell-row:0:0:weight"/, 'rows are keyed by exercise, segment and set');

    // Skip: the press is calibrating; its typed entry is its own, empty, and keyed to it.
    const skipped = skipExercise(day, 0);
    const press = render(skipped, { rampLoads: [], calibrationLoads: [], profileLoads: {} });
    // #309: the typed first-weight field is gone; the press's own set cells are empty and keyed to it.
    assert.match(press, /id="overhead-press:1:0:weight"/);
    assert.equal(cell(press, 'Set 1 weight, kilograms'), '');
    assert.doesNotMatch(press, /barbell-row:0|42\.3/, 'nothing of the skipped exercise is rendered');

    // Swap the press for a bench press with its own 30 kg: new key, its own value.
    const swapped = swapPendingExercise(skipped, 1,
      { exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', weight: 30, reps: 8 });
    const bench = render(swapped, { rampLoads: [], calibrationLoads: [], profileLoads: {} });
    assert.match(bench, /id="barbell-bench-press:1:0:weight"/);
    assert.equal(cell(bench, 'Set 1 weight, kilograms'), '30');
    assert.doesNotMatch(bench, /overhead-press:1|42\.3/);
  });
});

test('Mute reads Muted while pressed, and Up next skips set-aside or finished work', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: Train } = await server.ssrLoadModule('/src/screens/TrainScreen.tsx');
    const { setRestMuted } = await server.ssrLoadModule('/src/lib/restCue.ts');
    const render = (session: WorkoutRecord) => renderToStaticMarkup(createElement(Train, { session, history: [],
      now: Date.parse(at(1)), rampLoads: RACK, unit: 'kg', onMinimize: noop, onFinish: noop, onUpdateSet: noop,
      onLogSet: noop, onToggleRestPause: noop, onExtendRest: noop, onOpenActions: noop, onReturn: noop }));
    const rested = logSet(pressDay(), 0, 0, at(1));
    assert.match(render(rested), /<button type="button" class="lg-tool" aria-pressed="false" aria-label="Mute rest cue">Mute</);
    setRestMuted(rested.id, true);
    assert.match(render(rested), /<button type="button" class="lg-tool" aria-pressed="true" aria-label="Mute rest cue">Muted</);
    setRestMuted(rested.id, false);

    const day = createSession({ id: 'next', name: 'Push', dayIndex: 0, now: at(0), exercises: [
      { exerciseId: 'dumbbell-floor-press', name: 'Dumbbell Floor Press', ...sets(15, 8) },
      { exerciseId: 'goblet-squat', name: 'Goblet Squat', ...sets(18, 10, 2) },
      { exerciseId: 'push-up', name: 'Push-Up', ...sets(0, 10, 2) },
    ] });
    // (#557) A skipped exercise shows as a strip with Add back, never as "up next".
    const skippedHtml = render(skipExercise(day, 1));
    assert.match(plain(skippedHtml), /Goblet Squat skipped/);
    assert.match(skippedHtml, /aria-label="Add back Goblet Squat"/);
    assert.doesNotMatch(plain(skippedHtml), /Up next|Return to exercise/);
  } finally { await server.close(); }
});
