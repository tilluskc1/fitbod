import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { exerciseById } from '../src/data/exercises.ts';
import { adaptWorkout } from '../src/lib/adapt.ts';
import { buildPlan } from '../src/lib/generator.ts';
import { liveAdapted, liveExercises } from '../src/lib/liveProgression.ts';
import { dayKey } from '../src/lib/plan.ts';
import { isDescribedSession, planSlots, todayProgram } from '../src/lib/sequence.ts';
import { createSession, swapPendingExercise } from '../src/lib/session.ts';
import { describedDayStatus, describedSessionStatus, talkConstraints } from '../src/lib/todayTalk.ts';
import type { TalkState } from '../src/lib/todayTalk.ts';
import type { Profile, TodayOverride } from '../src/types.ts';

/**
 * #220: a running described session ("Tell me about today", no slot link) names itself on Today's
 * hero ("Today only", never a plan slot), and its status comes from the session itself, judged
 * against what was asked while that ask (today's override) lasts; after midnight it shows none.
 */
const gym: Profile = {
  name: 'K', goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 4,
  equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell'], support: ['Bench', 'Rack', 'Pull-up bar'],
  exclusions: [], loads: {}, unit: 'lb', sessionMinutes: 60,
};
const slots = planSlots(buildPlan(gym));
const START = '2026-11-07T15:00:00.000Z';
const TODAY = dayKey(new Date(START));
const TOMORROW = dayKey(new Date(Date.parse(START) + 24 * 3600 * 1000));
// A Legs day with the back sore: home gym, 45 min. The hamstring slot is whichever move the generator picks
// with primary muscle Hamstrings (it moved from Leg Curl to Nordic Curl as #472/#490 grew the pool of tied candidates),
// so the test finds it by pattern instead of by a hard-coded id.
const talk: TalkState = { equipment: 'home', minutes: 45, train: ['Legs'], skip: ['Back'], sore: ['Back'], pain: false, notices: [] };
const constraints = talkConstraints(talk, undefined, slots[0].focus);
const program = todayProgram(gym, slots[0], [], constraints);
const live = liveAdapted(adaptWorkout(program, constraints, [], gym.goal), gym, []);
const session = createSession({ id: 's', name: live.name, dayIndex: slots[0].index, planRevision: 1,
  exercises: liveExercises(live, gym, []), now: START, durationMin: live.minutes });
const planned = createSession({ id: 'p', name: slots[0].name, dayIndex: slots[0].index, slotId: slots[0].id, slotSeq: 0, planRevision: 1,
  exercises: liveExercises(live, gym, []), now: START, durationMin: live.minutes });
const legacy = createSession({ id: 'l', name: slots[0].name, dayIndex: slots[0].index,
  exercises: liveExercises(live, gym, []), now: START, durationMin: live.minutes });
const override = (date: string): TodayOverride => ({ date, minutes: 45, equipment: ['Dumbbell'], support: [], appliedAt: START,
  choice: 'home', focus: constraints.focus, skip: constraints.skip });
const HAMSTRING_ID = session.exercises.find((exercise) => exerciseById(exercise.exerciseId)?.muscles[0] === 'Hamstrings')?.exerciseId;
const hamstring = session.exercises.findIndex((exercise) => exercise.exerciseId === HAMSTRING_ID);
const swapped = swapPendingExercise(session, hamstring, { exerciseId: 'goblet-squat', name: 'Goblet Squat', weight: 20, reps: 10 });

test('#220: a described session is the one with no slot link, never judged by name', () => {
  assert.equal(isDescribedSession(session), true);
  assert.equal(isDescribedSession(planned), false);
  assert.equal(isDescribedSession({ ...planned, name: 'Legs' }), false);
  // A record from before slot links (no slotSeq, no planRevision) is a planned session, not a described one.
  assert.equal(isDescribedSession(legacy), false);
});

test('#220: a running described session\'s status is its own exercises judged against what was asked', () => {
  assert.equal(live.name, 'Lower', '#296: Legs alone is the Lower preset, named so on every screen');
  assert.ok(hamstring >= 0);
  assert.equal(session.exercises.filter((exercise) => exercise.exerciseId === HAMSTRING_ID).length, 1);
  const before = describedSessionStatus(session, override(TODAY), gym);
  assert.deepEqual(before, describedDayStatus(constraints, program, live, gym), 'unchanged session reads as its preview did');
  assert.equal(before?.status, 'ready');
  // The swap leaves no hamstring move: the session, not the proposed day, decides.
  const after = describedSessionStatus(swapped, override(TODAY), gym);
  assert.equal(after?.status, 'limited');
  assert.deepEqual(after?.gaps.map((gap) => gap.muscle), ['Hamstrings']);
  assert.ok(after?.reasons.some((line) => /\bhamstring\b/.test(line.text)), JSON.stringify(after?.reasons));
});

test('#220: once the ask has expired (rollover) a described session has no status; a planned one never does', () => {
  assert.equal(describedSessionStatus(session, override(TOMORROW), gym), null);
  assert.equal(describedSessionStatus(session, null, gym), null);
  const { focus: _focus, skip: _skip, ...plain } = override(TODAY);
  assert.equal(describedSessionStatus(session, plain, gym), null);
  assert.equal(describedSessionStatus(planned, override(TODAY), gym), null);
  assert.equal(describedSessionStatus(legacy, override(TODAY), gym), null);
});

async function withServer<T>(run: (load: (path: string) => Promise<Record<string, unknown>>) => Promise<T>) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try { return await run((path) => server.ssrLoadModule(path)); } finally { await server.close(); }
}
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};
const heroOf = (html: string) => /<section class="t7-hero"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
const chipOf = (html: string) => /<span class="t7-state t7-state--(\w+)"><span [^>]*>\w+<\/span>([^<]+)<\/span>/.exec(html);
/** A planned day the generator rates "Limited · x of y": what Today falls back to after midnight.
 * #472 added enough bodyweight press/triceps variety that a 60-min gym profile's bodyweight-at-30
 * override no longer runs its catalog out (it's time-capped, not catalog-capped, so the chip loses
 * its "x of y"); a 90-min profile cut to 45 still does, so that combination keeps the fraction. */
const shortDay = todayProgram({ ...gym, sessionMinutes: 90 }, slots[0], [], { equipment: 'bodyweight', minutes: 45 });

// (#430, ruling 4a) first had Today show the plan, never the open workout, for any running session; #486
// found that left the hero chip and dock disagreeing with the resume row above them, so the hero chip now
// reads the same open-session status the row does (`rowKind`), for a described, planned or legacy session
// alike. The described session's own status (above) stays in the lib for its other callers.
test('#486: a running session of any kind leaves Today\'s hero on the planned day\'s name, but its own open status', async () => {
  await withServer(async (load) => {
    const { default: Today } = await load('/src/screens/TodayScreen.tsx');
    for (const current of [session, planned, legacy]) {
      const html = renderToStaticMarkup(createElement(Today as never, { profile: gym, program: shortDay, adapted: live, equipment: 'home',
        adjusted: false, history: [], current, workoutOpen: true, now: new Date(START), described: null, slotLabel: 'Day 1 of 4',
        onPreview: noop, onAdjust: noop, onWhy: noop, onRestore: noop, onOpenSettings: noop, onOpenExercise: noop, onReviewChange: noop }));
      const hero = plain(heroOf(html));
      assert.match(hero, /Day 1 of 4/);
      assert.doesNotMatch(hero, /Today only/i);
      assert.equal(chipOf(html)?.[1], 'progress', 'the open session\'s own tone, agreeing with the resume row');
      assert.match(chipOf(html)?.[2] ?? '', /^Open · \d+ of \d+$/);
    }
  });
});
