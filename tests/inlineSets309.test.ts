import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { firstTimeLoaded, needsCalibration } from '../src/lib/liveProgression.ts';
import { createSession, editSet, logSet, undoCarry, updatePerformedSet } from '../src/lib/session.ts';
import { toKg } from '../src/lib/units.ts';
import type { WorkoutRecord } from '../src/types.ts';
import { rowLine, shownValue } from './loggerView380.ts';

// (#309) The weight and reps cells are the inputs; the separate editor and the first-weight block are gone.
const noop = () => {};
const at = (minute: number) => `2026-11-09T10:${String(minute).padStart(2, '0')}:00.000Z`;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// (#380) The focused set's value is its card input; any other set's is its list row (lesson 27).
const cell = shownValue;

function bench(weight = 0): WorkoutRecord {
  return createSession({ id: 'b309', name: 'Upper', dayIndex: 0, now: at(0), exercises: [{
    exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press',
    planned: Array.from({ length: 4 }, () => ({ weight, reps: 8 })),
    performed: Array.from({ length: 4 }, () => ({ weight, reps: 8, done: false, completedAt: null })),
  }] });
}

type Render = (session: WorkoutRecord, extra?: Record<string, unknown>) => string;
async function withTrain(run: (render: Render) => void) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: Train } = await server.ssrLoadModule('/src/screens/TrainScreen.tsx');
    run((session, extra = {}) => renderToStaticMarkup(createElement(Train, { session, history: [], now: Date.parse(at(1)),
      rampLoads: [], calibrationLoads: [], unit: 'lb', experience: 'Beginner', onMinimize: noop, onFinish: noop,
      onUpdateSet: noop, onLogSet: noop, onToggleRestPause: noop, onExtendRest: noop, onOpenActions: noop, onReturn: noop, ...extra })));
  } finally { await server.close(); }
}

test('a first-time Bench: no weight field above the table; every set shows the suggested start and logs in one tap', async () => {
  await withTrain((render) => {
    const html = render(bench());
    const text = plain(html);
    const hint = text.match(/Suggested start (\d+) lb\. Do 5 easy reps with it, then adjust\./);
    assert.ok(hint, text);
    // (#380) The only inputs are the focus card's: set 1's weight and reps.
    const [card] = html.match(/<section class="lg-focus"[\s\S]*?<\/section>/) ?? [''];
    assert.equal(html.split('<input').length, card.split('<input').length, 'every input is a set cell');
    assert.equal(card.split('<input').length - 1, 2);
    // (S15) Four sets show every row; each reads the suggestion.
    for (const n of [1, 2, 3, 4]) {
      assert.equal(cell(html, `Set ${n} weight, pounds`), hint[1]);
      assert.equal(cell(html, `Set ${n} reps`), '8');
    }
    assert.match(html, /aria-label="Log set 1">/, 'the next set is one tap');
    for (const n of [2, 3, 4]) assert.equal(rowLine(html, n), `${hint[1]} lb × 8`, `set ${n}'s row reads the suggestion`);
    // (S15) Four sets never fold (the table folds past 4 rows); #513's "+N sets" fold is covered in gearRebuild.
    assert.doesNotMatch(html, /lg-li--more|more sets/);
    // (S15) The unit line also names the step − and + move by.
    assert.match(html, /<small>lb(?: · bar)?(?: · [\d.]+ lb steps)?<\/small>/, 'the unit sits under the number');
    assert.match(html, /inputMode="decimal" enterKeyHint="next"[^>]*aria-label="Set 1 weight, pounds"/);
    assert.match(html, /inputMode="numeric" enterKeyHint="done"[^>]*aria-label="Set 1 reps"/);
  });
});

test('no Save set, Done, Cancel, Confirm, Skip or reps stepper remains in the logger', async () => {
  await withTrain((render) => {
    for (const session of [bench(), logSet(bench(toKg(135, 'lb')), 0, 0, at(1))]) {
      const html = render(session);
      for (const word of ['Save set', 'Done', 'Cancel', 'Confirm', 'Skip']) assert.doesNotMatch(html, new RegExp(`>${word}<`), word);
      assert.doesNotMatch(html, /class="stepper"|Increase reps|Decrease reps/);
    }
  });
  const source = readFileSync(new URL('../src/screens/TrainScreen.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /className="stepper"|CalibrationStep|SaveSetRow/);
  // (S15) The one "Save set" left is the edit card's "Save set N" for a logged set (the story's wording), not the
  // old per-set save row: it appears once, next to "Cancel · back to set K".
  assert.deepEqual(source.match(/Save set[^\n]*/g), ['Save set {n}']);
  assert.match(source, /Cancel · back to set \$\{activeSet \+ 1\}/);
});

test('an empty weight cannot be logged for a loaded lift, without a suggestion or once it is cleared', async () => {
  await withTrain((render) => {
    const html = render(bench(), { experience: undefined });
    assert.doesNotMatch(plain(html), /Suggested start/);
    for (const n of [1, 2, 3, 4]) assert.equal(cell(html, `Set ${n} weight, pounds`), '');
    assert.match(html, /aria-label="Log set 1" disabled=""/);
    for (const n of [2, 3, 4]) assert.equal(rowLine(html, n), '— × 8', `set ${n} shows no load`);
    const typed = render(updatePerformedSet(bench(), 0, 0, { weight: toKg(135, 'lb') }, at(1)), { experience: undefined });
    assert.equal(cell(typed, 'Set 1 weight, pounds'), '135');
    assert.match(typed, /aria-label="Log set 1">/);
  });
});

test('logging at the suggestion writes it to that set and carries it to later empty sets only', () => {
  // App.logOneSet: the suggested start is written to the tapped set, then logSet carries it (#182).
  const start = editSet(bench(), 0, 2, { weight: toKg(95, 'lb') }, at(1)).session;
  const filled = updatePerformedSet(start, 0, 0, { weight: toKg(45, 'lb') }, at(2));
  const logged = logSet(filled, 0, 0, at(2));
  const weights = logged.exercises[0].performed.map((set) => Math.round(set.weight / toKg(1, 'lb')));
  assert.deepEqual(weights, [45, 45, 95, 95], 'set 3 keeps its typed 95 and set 4 followed it');
  assert.equal(logged.exercises[0].performed[0].done, true);
  assert.deepEqual(logged.exercises[0].planned, bench().exercises[0].planned, 'prescriptions are never changed');
});

test('set 1 typed to 135 carries to sets 2 to 4; logging it leaves them at 135', () => {
  const typed = editSet(bench(), 0, 0, { weight: toKg(135, 'lb') }, at(1));
  assert.deepEqual(typed.carried, [1, 2, 3]);
  const logged = logSet(typed.session, 0, 0, at(2));
  assert.ok(logged.exercises[0].performed.every((set) => Math.abs(set.weight - toKg(135, 'lb')) < 1e-9));
  assert.deepEqual(logged.exercises[0].performed.map((set) => set.done), [true, false, false, false]);
});

test('Undo of a logged-set edit puts that set and its carried sets back', () => {
  const kg = (lb: number) => toKg(lb, 'lb');
  const logged = logSet(bench(kg(135)), 0, 0, at(1));
  const edit = editSet(logged, 0, 0, { weight: kg(140) }, at(2));
  assert.deepEqual(edit.carried, [1, 2, 3]);
  const before = logged.exercises[0].performed[0];
  const undone = undoCarry(edit.session, 0, 'barbell-bench-press', edit.previous, at(3), { index: 0, weight: before.weight, reps: before.reps });
  assert.deepEqual(undone.exercises[0].performed.map((set) => set.weight), logged.exercises[0].performed.map((set) => set.weight));
  assert.equal(undone.exercises[0].performed[0].done, true, 'still logged');
  // Without `edited`, the logged set itself is not touched (the #306 rule).
  assert.equal(undoCarry(edit.session, 0, 'barbell-bench-press', edit.previous, at(3)).exercises[0].performed[0].weight, kg(140));
});

test('firstTimeLoaded keeps the hint while set 1 is typed; needsCalibration still needs an empty set 1', () => {
  const typed = updatePerformedSet(bench(), 0, 0, { weight: toKg(135, 'lb') }, at(1)).exercises[0];
  assert.equal(firstTimeLoaded(typed, []), true);
  assert.equal(needsCalibration(typed, []), false);
  assert.equal(firstTimeLoaded(logSet(bench(toKg(135, 'lb')), 0, 0, at(1)).exercises[0], []), false, 'a logged set ends it');
});

test('review 1: a set logged out of order keeps the suggestion on the empty cells; (#513) the hint stays', async () => {
  const second = logSet(updatePerformedSet(bench(), 0, 1, { weight: toKg(45, 'lb') }, at(1)), 0, 1, at(1));
  assert.equal(firstTimeLoaded(second.exercises[0], [], { evenIfLogged: true }), true);
  await withTrain((render) => {
    // (S15) Logging set 2 starts rest, which takes the card's place; set 1 is the row up next.
    assert.equal(rowLine(render(second), 1), '45 lb × 8', 'set 1 still offers the suggestion during rest');
    const html = render(second, { now: Date.parse(at(20)) });
    assert.equal(cell(html, 'Set 1 weight, pounds'), '45', 'set 1 still offers the suggestion');
    assert.match(html, /aria-label="Log set 1">/, 'and logs in one tap');
    assert.match(plain(html), /Suggested start 45 lb\. Do 5 easy reps with it, then adjust\./, '(#513) one coach line per exercise: it does not flip once a set is logged');
  });
});

test('review 1: a set with no reps (or seconds) cannot be logged, and says why', async () => {
  await withTrain((render) => {
    const html = render(updatePerformedSet(bench(toKg(135, 'lb')), 0, 0, { reps: 0 }, at(1)));
    assert.match(html, /aria-label="Log set 1" disabled=""/);
    assert.match(plain(html), /Enter reps to log this set/);
    assert.equal(rowLine(html, 2), '135 lb × 8', 'the other sets are unaffected');
    assert.equal(html.match(/Enter reps to log this set/g)?.length, 1, 'only the card says why');
  });
});

test('#300 ramp rows sit above the working sets and stay tick-only; only working sets edit in the row', async () => {
  await withTrain((render) => {
    const html = render(bench(toKg(135, 'lb')));
    const warm = html.match(/<div class="lg-li lg-li--warm[^"]*">[\s\S]*?<\/button><\/div>/g) ?? [];
    assert.ok(warm.length > 0, 'the lead shows W rows before set 1');
    for (const row of warm) {
      assert.doesNotMatch(row, /<input/, 'a W row has no input');
      assert.match(row, /class="lg-wcheck" aria-pressed="false"/, 'a W row keeps its tick');
    }
    const body = html.match(/<section class="lg-list"[\s\S]*?<\/section>/)?.[0] ?? '';
    assert.ok(body.indexOf('lg-li--warm') >= 0 && body.indexOf('lg-li--warm') < body.indexOf('aria-label="Set 1, '), 'W rows come first');
    assert.equal(html.split('<input').length - 1, 2, 'weight and reps inputs for the working set on the card only');
    for (const n of [1, 2, 3, 4]) assert.equal(cell(html, `Set ${n} weight, pounds`), '135');
    assert.doesNotMatch(html, /lg-li--more/, '(S15) four sets do not fold');
    assert.doesNotMatch(render(logSet(bench(toKg(135, 'lb')), 0, 0, at(1))), /lg-li--warm/, 'W rows leave once set 1 is logged');
  });
});
