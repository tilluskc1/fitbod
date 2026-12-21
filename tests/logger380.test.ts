import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { createSession, logSet } from '../src/lib/session.ts';
import { toKg } from '../src/lib/units.ts';
import type { WorkoutRecord } from '../src/types.ts';
import { focusedSet, isLogged, rowLine } from './loggerView380.ts';

// (#380) Logger option B: the focus card, the set list, the chips, and the More sheet's Later row.
const noop = () => {};
const at = (minute: number) => `2026-11-14T10:${String(minute).padStart(2, '0')}:00.000Z`;
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const sets = (weight: number, reps: number, count = 3) => ({
  planned: Array.from({ length: count }, () => ({ weight, reps })),
  performed: Array.from({ length: count }, () => ({ weight, reps, done: false, completedAt: null })),
});

function day(exercises: { exerciseId: string; name: string; weight: number; reps: number; count?: number }[]): WorkoutRecord {
  return createSession({ id: 'l380', name: 'Push', dayIndex: 0, now: at(0), exercises: exercises.map(({ exerciseId, name, weight, reps, count }) =>
    ({ exerciseId, name, ...sets(weight, reps, count) })) });
}

type Render = (session: WorkoutRecord, extra?: Record<string, unknown>) => string;
async function withTrain(run: (render: Render) => void) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: Train } = await server.ssrLoadModule('/src/screens/TrainScreen.tsx');
    run((session, extra = {}) => renderToStaticMarkup(createElement(Train, { session, history: [], now: Date.parse(at(1)),
      rampLoads: [], calibrationLoads: [], unit: 'lb', onMinimize: noop, onFinish: noop, onUpdateSet: noop, onLogSet: noop,
      onToggleRestPause: noop, onExtendRest: noop, onOpenActions: noop, onReturn: noop, ...extra })));
  } finally { await server.close(); }
}

test('(#557) the dock shows the set you are on and sets done; no header ticks, bottom bar or caption', async () => {
  const session = logSet(day([
    { exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', weight: toKg(135, 'lb'), reps: 5 },
    { exerciseId: 'overhead-press', name: 'Overhead Press', weight: toKg(65, 'lb'), reps: 8, count: 2 },
  ]), 0, 0, at(1));
  await withTrain((render) => {
    const html = render(session);
    assert.match(plain(render(session, { now: Date.parse(at(1)) + 120_000 })), /1 of 5 sets/, 'the all-sets count is on the dock while logging');
    assert.doesNotMatch(html, /lg-ticks|lg-count|lg-cap|lg-bar|lg-dots|class="lg-hero__dots/, 'ticks, dots and the old caption are gone');
    assert.match(html, /<div class="lg-dock"/);
  });
});

test('the card reads "lb · bar" only at the empty barbell; kg reads "kg · bar"; dumbbells never', async () => {
  await withTrain((render) => {
    const bench = (lb: number) => day([{ exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', weight: toKg(lb, 'lb'), reps: 5 }]);
    // (S15) The unit line ends with the step − and + move by, when there is one.
    const steps = (unit: string) => `(?: · [\\d.]+ ${unit} steps)?`;
    assert.match(render(bench(45)), new RegExp(`<small>lb · bar${steps('lb')}</small>`));
    assert.match(render(bench(135)), new RegExp(`<small>lb${steps('lb')}</small>`));
    const kg = day([{ exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', weight: 20, reps: 5 }]);
    assert.match(render(kg, { unit: 'kg' }), new RegExp(`<small>kg · bar${steps('kg')}</small>`));
    const press = day([{ exerciseId: 'dumbbell-floor-press', name: 'Dumbbell Floor Press', weight: toKg(45, 'lb'), reps: 8 }]);
    assert.match(render(press), new RegExp(`<small>lb each${steps('lb')}</small>`));
    assert.doesNotMatch(render(press), /· bar/);
  });
});

test('one Log button for the next set; every set is a row button into the card; − and + sit in the weight box', async () => {
  const session = logSet(day([{ exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', weight: toKg(135, 'lb'), reps: 5, count: 4 }]), 0, 0, at(1));
  await withTrain((render) => {
    // (S15) Set 1's rest takes the card's place: no Log button until it ends or is skipped.
    const resting = render(session);
    assert.equal(focusedSet(resting), undefined);
    assert.doesNotMatch(resting, /aria-label="Log set \d"/);
    assert.match(resting, /aria-label="Set 2, 135 lb × 5, next" aria-current="true"/);
    const html = render(session, { now: Date.parse(at(20)) });
    assert.equal(focusedSet(html), 2);
    assert.equal(html.match(/aria-label="Log set \d"/g)?.join(), 'aria-label="Log set 2"');
    assert.match(html, /<button type="button" class="lg-log" aria-label="Log set 2">/);
    for (const n of [1, 2, 3, 4]) assert.equal(rowLine(html, n), '135 lb × 5', `set ${n}'s row`);
    assert.ok(isLogged(html, 1) && !isLogged(html, 2));
    // (#380 review 1) Each row's name carries its state.
    assert.match(html, /aria-label="Set 2, 135 lb × 5, now" aria-current="true"/, 'the card\'s set is marked');
    assert.match(html, /aria-label="Set 1, 135 lb × 5, logged, edit"/);
    assert.match(html, /aria-label="Set 3, 135 lb × 5, edit"/);
    assert.match(plain(html), /Set 2, 135 lb × 5|2 135 lb × 5 Now/);
    const box = html.match(/<div class="lg-field lg-field--w"[\s\S]*?<\/button><\/div>/)?.[0] ?? '';
    assert.match(box, /aria-label="− 5 lb"[\s\S]*aria-label="Set 2 weight, pounds"[\s\S]*aria-label="\+ 5 lb"/, '− input + in one box');
  });
});

test('(S15) one More in the header beside Finish; no chips, How-to, Later or ⋮ button on the card', async () => {
  const session = day([
    { exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', weight: toKg(135, 'lb'), reps: 5 },
    { exerciseId: 'overhead-press', name: 'Overhead Press', weight: toKg(65, 'lb'), reps: 8 },
  ]);
  await withTrain((render) => {
    // History, Replace and How-to moved into More (the exercise's actions sheet, which App opens); Later stays in it.
    const right = (html: string) => [...(html.match(/<div class="lg-hero__bar">[\s\S]*$/)?.[0].split('</div>')[0] ?? '')
      .matchAll(/<button[^>]*?>([\s\S]*?)<\/button>/g)].map((m) => (/aria-label="([^"]+)"/.exec(m[0])?.[1] ?? m[1].replace(/<[^>]*>/g, '')));
    for (const extra of [{ onReplace: noop, onLater: noop }, { onLater: noop }]) {
      const html = render(session, extra);
      assert.deepEqual(right(html), ['Minimize workout', 'Finish'], '(#557) Back and Finish are the only controls on the photo');
      assert.match(html, /aria-label="More"/);
      assert.match(html, /class="flow-ask flow-more" aria-label="More" aria-haspopup="dialog"/);
      assert.doesNotMatch(html, /class="lg-acts"|More actions for|class="lg-more"/);
      // (#557) The dock's meta line carries one History link; no other action chip sits on the screen.
      assert.doesNotMatch(html.replace(/<button type="button" class="lg-dock__hist">History<\/button>/, ''), />(?:History|Replace|How-to|Later)</, 'no action chip on the screen');
    }
  });
});

test('Q2: a superset lists the pair round by round; the card names the half; the partner rows are display-only', async () => {
  const session = day([
    { exerciseId: 'dumbbell-row', name: 'Dumbbell Row', weight: toKg(50, 'lb'), reps: 10 },
    { exerciseId: 'incline-dumbbell-press', name: 'Incline Dumbbell Press', weight: toKg(40, 'lb'), reps: 10 },
  ]);
  await withTrain((render) => {
    const first = render(session, { pairs: [[0, 1]] });
    assert.match(plain(first), /Dumbbell Row Exercise 1 of 2[\s\S]*Round 1 of 3/, '(design P1) the title names the half; the dock leads with the round');
    const order = [...first.matchAll(/<span class="lg-li__n">([AB]\d)<\/span>/g)].map((m) => m[1]);
    assert.deepEqual(order, ['A1', 'B1', 'A2', 'B2', 'A3', 'B3']);
    assert.equal((first.match(/<button type="button" class="lg-li/g) ?? []).length, 3, 'only the shown exercise\'s rows are buttons');
    assert.equal((first.match(/<div class="lg-li lg-li--partner/g) ?? []).length, 3, 'the partner rows are plain, muted');
    // Logging A1 moves the card to B1, labelled B1 (pairedPendingIndex, unchanged), once the rest to it is over (S15).
    const switching = render(logSet(session, 0, 0, at(1), 30), { pairs: [[0, 1]] });
    assert.equal(focusedSet(switching), undefined, 'the rest to B1 takes the card\'s place');
    assert.match(plain(switching), /Skip switch, start Incline Dumbbell Press/);
    assert.doesNotMatch(plain(switching), /Change rest/, 'the 0:30 switch has no Change rest');
    const second = render(logSet(session, 0, 0, at(1)), { pairs: [[0, 1]], now: Date.parse(at(10)) });
    assert.match(plain(second), /Incline Dumbbell Press Exercise 2 of 2[\s\S]*Round 1 of 3/);
    assert.match(second, /aria-label="Log set 1"/);
    assert.match(plain(second), /Incline Dumbbell Press/);
  });
});

test('More opens the actions sheet with Later first, only when the exercise can move', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { ExerciseActionsSheet } = await server.ssrLoadModule('/src/screens/Sheets.tsx');
    const profile = { name: 'Sam', unit: 'lb', goal: 'muscle', experience: 'Beginner', days: 3, minutes: 60, equipment: ['Barbell'],
      exclusions: [], loads: {} };
    const props = { exerciseId: 'barbell-bench-press', exerciseName: 'Barbell Bench Press', exerciseIndex: 0, exerciseCount: 2,
      planned: [{ weight: 60, reps: 5 }], pending: 1, done: 0, history: [], unit: 'lb', profile, inSession: true, skipped: false,
      onReplace: noop, onSaveProfile: noop, onRemoveToday: noop, onReturn: noop, onClose: noop };
    const rows = (html: string) => [...html.matchAll(/class="context-row sheet-menu__row"[^>]*><span>([^<]+)<\/span>/g)].map((m) => m[1]);
    const withLater = rows(renderToStaticMarkup(createElement(ExerciseActionsSheet, { ...props, onLater: noop })));
    assert.equal(withLater[0], 'Do this exercise later', `rows: ${withLater.join(', ')}`);
    const without = rows(renderToStaticMarkup(createElement(ExerciseActionsSheet, props)));
    assert.ok(!without.includes('Do this exercise later'), 'no Later without its handler');
    assert.deepEqual(withLater.slice(1), without, 'the rest of the menu is unchanged');
  } finally { await server.close(); }
});

test('review 1: the #327 heads-up sits on the card only for its own set; otherwise under that set\'s row', async () => {
  const session = day([{ exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', weight: toKg(135, 'lb'), reps: 5, count: 4 }]);
  const held = (setIndex: number) => ({ exerciseIndex: 0, setIndex, text: 'Big jump held', onApply: noop, onDismiss: noop });
  await withTrain((render) => {
    const card = (html: string) => html.match(/<section class="lg-focus"[\s\S]*?<\/section>/)?.[0] ?? '';
    const list = (html: string) => html.match(/<section class="lg-list"[\s\S]*?<\/section>/)?.[0] ?? '';
    const own = render(session, { held: held(0) });
    assert.match(card(own), /Big jump held/, 'on the card that shows set 1');
    assert.doesNotMatch(list(own), /Big jump held/);
    const other = render(session, { held: held(2) });
    assert.doesNotMatch(card(other), /Big jump held/, 'not on set 1\'s card');
    assert.match(list(other), /aria-label="Set 3, [^"]*"[\s\S]*?<\/button><div class="lg-note lg-note--held"[\s\S]*Big jump held/, 'under set 3\'s row');
    assert.equal((other.match(/Big jump held/g) ?? []).length, 1);
  });
});

test('review 1: a long load keeps 32px in a tighter style; a short one keeps the big number', async () => {
  await withTrain((render) => {
    const at = (kg: number, unit: 'kg' | 'lb') => render(day([{ exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', weight: kg, reps: 5 }]), { unit });
    assert.match(at(102.5, 'kg'), /class="lg-cell lg-input lg-input--long"[^>]*aria-label="Set 1 weight, kilograms"/);
    assert.match(at(toKg(1000, 'lb'), 'lb'), /class="lg-cell lg-input"[^>]*aria-label="Set 1 weight, pounds"[^>]*value="1000"/, 'four characters keep the big number');
    assert.match(at(toKg(135, 'lb'), 'lb'), /class="lg-cell lg-input"[^>]*aria-label="Set 1 weight, pounds"/);
  });
});
