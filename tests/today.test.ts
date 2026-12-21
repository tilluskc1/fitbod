import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { FULL_BODY_A } from '../src/data/flagship.ts';
import { adaptWorkout, toWorkoutExercises } from '../src/lib/adapt.ts';
import { completeSession, createSession, logSet, updatePerformedSet } from '../src/lib/session.ts';
import { liveAdapted, liveExercises, targetReason } from '../src/lib/liveProgression.ts';
import type { Profile } from '../src/types.ts';

// Render the actual screen. (#430, ruling 4a) first had Today show the plan, never the open workout; #486
// made the hero's status chip and dock action read the open session too (the same `rowKind` the resume
// row above them reads), so those two differ on purpose when a session is open. Everything else — the
// workout list, its sets and minutes — still comes from the plan, not the open session's own targets.
test('Today shows the plan, the same with or without an open workout (except the open status itself)', async () => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
  });
  try {
    const { default: TodayScreen } = await server.ssrLoadModule('/src/screens/TodayScreen.tsx');
    const adapted = adaptWorkout(FULL_BODY_A, { minutes: 20, equipment: 'home' }, [], undefined);
    const current = logSet(createSession({
      id: 'accepted', name: adapted.name, dayIndex: 0, durationMin: 20,
      exercises: toWorkoutExercises(adapted), now: '2026-10-31T10:00:00.000Z',
    }), 0, 0, '2026-10-31T10:05:00.000Z');
    const noop = () => {};
    const render = (open: boolean) => renderToStaticMarkup(createElement(TodayScreen, {
      profile: { goal: 'Build Muscle', experience: 'Beginner', daysPerWeek: 3,
        equipment: ['Dumbbell'], support: [], exclusions: [], loads: {}, name: 'Today review' },
      program: FULL_BODY_A,
      adapted: adaptWorkout(FULL_BODY_A, { minutes: 35, equipment: 'home' }, [], undefined),
      equipment: 'home', adjusted: false, history: [], ...(open ? { current, workoutOpen: true, logged: 1 } : {}),
      now: new Date('2026-10-31T10:10:00.000Z'),
      onPreview: noop, onAdjust: noop, onWhy: noop, onRestore: noop,
      onOpenSettings: noop, onOpenExercise: noop,
    }));
    const text = render(true).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    // The plan's own 35-minute day, not the open 20-minute session's 8 sets.
    assert.match(text, /The workout 31 min · 11 sets/);
    // Uniform reps read compactly ("3 × 9"), so the row fits at 360 px (#97).
    assert.match(text, /3 × 9 @ 15 kg each/);
    assert.doesNotMatch(text, /8 sets|2 × 9/);
    // (design P1) The Session card (with its "1 /11 sets logged") is gone; the open count reads on the chip below.
    assert.doesNotMatch(text, /sets logged/);
    // (#486) The hero chip reads "In progress · 1 of 8" (the open session's own sets). (#512, D3) The
    // dock steps aside while open: the resume row above is the one Resume control.
    assert.match(text, /In progress · 1 of 8/);
    assert.match(render(true), /<button class="pill-primary">Resume workout/);
    assert.match(render(false), /<button class="pill-primary">Start workout/);
    // (#486) The hero chip and the dock's primary button read the open session on purpose; strip those
    // two elements from the raw markup (rather than their rendered text, which differs by design) before
    // comparing everything else.
    const stripOpenStatus = (html: string) => html
      .replace(/<span class="t7-state[^"]*">[\s\S]*?<\/span>[\s\S]*?<\/span>/, '')
      .replace(/<button class="pill-primary"[^>]*>[\s\S]*?<\/button>/, '')
      // (batch1-1) "Short on time or gear?" is not offered while a workout is open.
      .replace(/<button class="text-action">(?:(?!<\/button>)[\s\S])*Short on time or gear\?<\/button>/, '');
    const plainOf = (html: string) => stripOpenStatus(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const counts = / [01] \/11 sets logged| [01]\/11 sets today/g;
    assert.equal(plainOf(render(false)).replace(counts, ''), plainOf(render(true)).replace(counts, ''),
      'nothing else on Today reads the open workout');
  } finally {
    await server.close();
  }
});


// (#512, D3) A workout saved today: a Done chip and no dock. Extra work asked for since (a described day
// from "Plan today with me", Switch or Ask) brings the dock back, so the day never dead-ends.
test('#512: done today hides the dock behind a Done chip; a described day brings it back', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: TodayScreen } = await server.ssrLoadModule('/src/screens/TodayScreen.tsx');
    const adapted = adaptWorkout(FULL_BODY_A, { minutes: 20, equipment: 'home' }, [], undefined);
    const finished = completeSession(logSet(createSession({
      id: 'done', name: 'Full Body A', dayIndex: 0, durationMin: 20,
      exercises: toWorkoutExercises(adapted), now: '2026-10-31T10:00:00.000Z',
    }), 0, 0, '2026-10-31T10:05:00.000Z'), { early: true, now: '2026-10-31T10:06:00.000Z' });
    const noop = () => {};
    const render = (described: unknown) => renderToStaticMarkup(createElement(TodayScreen, {
      profile: { goal: 'Build Muscle', experience: 'Beginner', daysPerWeek: 3,
        equipment: ['Dumbbell'], support: [], exclusions: [], loads: {}, name: 'Done today' },
      program: FULL_BODY_A,
      adapted: adaptWorkout(FULL_BODY_A, { minutes: 35, equipment: 'home' }, [], undefined),
      equipment: 'home', adjusted: false, history: [finished], described,
      now: new Date('2026-10-31T10:10:00.000Z'),
      onPreview: noop, onAdjust: noop, onWhy: noop, onRestore: noop,
      onOpenSettings: noop, onOpenExercise: noop,
    }));
    const doneHtml = render(null);
    assert.match(doneHtml, /<button class="pill-primary">Train more today/);
    // (design P1) The Done chip's facts moved into the hero: "<name> done" over "1 set logged. Next: …".
    assert.match(doneHtml.replace(/<[^>]+>/g, ''), /Full Body A done1 set logged\./);
    assert.doesNotMatch(doneHtml, /t7-state--done/);
    const extra = render({ status: 'ready', gaps: [], reasons: [] });
    assert.match(extra, /<button class="pill-primary">Start workout/);
    assert.doesNotMatch(extra, /t7-state--done/);
  } finally {
    await server.close();
  }
});

test('Today preserves the actual fractional load in last performance', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: TodayScreen } = await server.ssrLoadModule('/src/screens/TodayScreen.tsx');
    const adapted = adaptWorkout(FULL_BODY_A, { minutes: 35, equipment: 'home' }, [], undefined);
    const profile: Profile = { goal: 'Build Muscle', experience: 'Beginner', daysPerWeek: 3,
      equipment: ['Dumbbell'], support: [], exclusions: [], loads: {}, name: 'Today review' };
    // A first live session plans no load, so the one typed set is the baseline an early finish repeats (#104).
    const active = createSession({ id: 'actual', name: adapted.name, dayIndex: 0,
      now: '2026-10-31T10:00:00.000Z', exercises: liveExercises(adapted, profile, []) });
    const logged = updatePerformedSet(active, 0, 0, { weight: 42.3, reps: 8, done: true }, '2026-10-31T10:05:00.000Z');
    const history = [completeSession(logged, { early: true, now: '2026-10-31T10:06:00.000Z' })];
    const noop = () => {};
    const html = renderToStaticMarkup(createElement(TodayScreen, {
      profile, program: FULL_BODY_A, adapted: liveAdapted(adapted, profile, history), equipment: 'home',
      adjusted: false, history, current: null, now: new Date('2026-11-01T10:10:00.000Z'), onPreview: noop,
      onAdjust: noop, onWhy: noop, onRestore: noop, onOpenSettings: noop, onOpenExercise: noop,
    }));
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    // (#50) Today's coach line reads today's load exactly as the target does...
    assert.match(text, /Finish every set: 42\.3 kg for 8\./);
    // 42.3 kg was logged: no coach sentence may call a different load "same" or "last time".
    const coach = (html.match(/coach-card__text">([^<]*)</) ?? [])[1] ?? '';
    assert.ok(coach, 'coach line rendered');
    for (const sentence of coach.split(/(?<=\.)\s+/)) {
      if (/same|last/i.test(sentence)) assert.doesNotMatch(sentence, /\d+(\.\d+)? kg/, sentence);
    }
    assert.match(text, /Today’s target 3 sets of 8 at 42\.3 kg each/);
    // ...and the logged fractional load stays exact one tap away, under "Why this target".
    assert.match(targetReason('dumbbell-floor-press', profile, history, 'kg') ?? '', /42\.3 kg/);
  } finally { await server.close(); }
});

test('(design) Last session reads "5 sets of 6 at 45 lb total"; mixed reps keep their line', async () => {
  const { lastSessionLine } = await import('../src/data/flagship.ts');
  assert.equal(lastSessionLine('6 · 6 · 6 · 6 · 6 @ 45 lb total'), '5 sets of 6 at 45 lb total');
  assert.equal(lastSessionLine('8 @ 42.3 kg each'), '1 set of 8 at 42.3 kg each');
  assert.equal(lastSessionLine('9 · 8 @ 15 kg each'), '9 · 8 at 15 kg each');
  assert.equal(lastSessionLine('6 · 6 · 6'), '6 · 6 · 6');
});
