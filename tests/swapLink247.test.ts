import assert from 'node:assert/strict';
import test from 'node:test';
import { exerciseById } from '../src/data/exercises.ts';
import { adaptWorkout, restorePendingWorkout } from '../src/lib/adapt.ts';
import type { AdaptedWorkout } from '../src/lib/adapt.ts';
import type { Constraints } from '../src/lib/constraints.ts';
import { defaultConstraints } from '../src/lib/constraints.ts';
import { buildPlan } from '../src/lib/generator.ts';
import { liveExercises, progressionLines } from '../src/lib/liveProgression.ts';
import { exerciseInWorkout } from '../src/lib/plan.ts';
import { prescribeExercise } from '../src/lib/progression.ts';
import { rankedReplacements } from '../src/lib/replacements.ts';
import { planSlots, todayProgram } from '../src/lib/sequence.ts';
import { completeSession, createSession, logSet, swapPendingExercise, updatePerformedSet } from '../src/lib/session.ts';
import { EMPTY_STATE, serializeExport } from '../src/lib/storage.ts';
import { parseState, validateState } from '../src/lib/validate.ts';
import type { AppState, Profile, WorkoutRecord } from '../src/types.ts';
import { FUZZ_PROFILES } from './restoreFuzz250.ts';

/**
 * #247 (owner-approved 2026-12-02): a mid-session swap stores an explicit link on the replacement,
 * `swappedFrom: { exerciseId, owedSets }`. The replacement owes the slot's remaining sets and is
 * complete once they are logged; the swapped-away exercise still repeats its target (lesson 5).
 */
const gym: Profile = {
  goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 5,
  equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell'], support: ['Bench', 'Rack', 'Pull-up bar'],
  exclusions: [], loads: {}, unit: 'kg', sessionMinutes: 60,
};
const push = planSlots(buildPlan(gym)).find((slot) => slot.name === 'Push')!;
const NOW = '2026-12-01T10:00:00.000Z';
let clock = 0;
const at = () => new Date(Date.parse(NOW) + (clock += 1) * 60_000).toISOString();
const dayAt = (today: Partial<Constraints> = {}): AdaptedWorkout =>
  adaptWorkout(todayProgram(gym, push, [], today), { ...defaultConstraints(gym), ...today }, gym.exclusions, gym.goal);
const full = dayAt();
const lead = full.exercises[0].exerciseId;
const start = () => createSession({ id: 'w247', name: full.name, dayIndex: push.index, now: NOW, durationMin: full.minutes,
  exercises: liveExercises(full, gym, []) });
const indexOf = (session: WorkoutRecord, exerciseId: string) =>
  session.exercises.findIndex((exercise) => exercise.exerciseId === exerciseId && exercise.performed.some((set) => !set.done));
const log = (session: WorkoutRecord, exerciseId: string, times = 1): WorkoutRecord => {
  let next = session;
  for (let count = 0; count < times; count += 1) {
    const index = indexOf(next, exerciseId);
    const set = next.exercises[index].performed.findIndex((entry) => !entry.done);
    next = logSet(updatePerformedSet(next, index, set, { weight: 40 }, at()), index, set, at());
  }
  return next;
};
const inDay = full.exercises.map((exercise) => exerciseById(exercise.exerciseId)!);
const replacementOf = (exerciseId: string) => rankedReplacements(exerciseById(exerciseId)!, gym, inDay)[0];
const swap = (session: WorkoutRecord, exerciseId: string) => {
  const candidate = replacementOf(exerciseId);
  return swapPendingExercise(session, indexOf(session, exerciseId), { exerciseId: candidate.id, name: candidate.name, weight: 30, reps: 8 });
};
const finish = (session: WorkoutRecord, early: boolean) => completeSession(session, { early, now: at() });
const line = (workout: WorkoutRecord, exerciseId: string) =>
  progressionLines(workout, gym, [workout], 'kg').find((item) => item.exerciseId === exerciseId)!;
const slotSets = full.exercises[0].sets;
const swapIn = replacementOf(lead);

test('#247: a swap after 1 set links the replacement to the lead and owes the rest of the slot', () => {
  const swapped = swap(log(start(), lead), lead);
  const [kept, replacement] = swapped.exercises;
  assert.equal(kept.exerciseId, lead);
  assert.equal(kept.swappedFrom, undefined, 'the swapped-away half carries no link');
  assert.equal(kept.originalPlannedSets, slotSets, 'the swapped-away half keeps the slot requirement');
  assert.equal(replacement.exerciseId, swapIn.id);
  assert.deepEqual(replacement.swappedFrom, { exerciseId: lead, owedSets: slotSets - 1 });
  assert.equal(replacement.performed.length, slotSets - 1);
});

test('#247: logging every owed set finishes the replacement; the swapped-away lead still repeats its target', () => {
  let session = swap(log(start(), lead), lead);
  session = log(session, swapIn.id, slotSets - 1);
  const workout = finish(session, true);
  assert.equal(exerciseInWorkout(workout, swapIn.id)?.requirement, slotSets - 1);
  const replacement = line(workout, swapIn.id);
  assert.match(replacement.performed ?? '', new RegExp(`^${slotSets - 1}/${slotSets - 1} sets`));
  assert.doesNotMatch(replacement.reason, /cut short/, 'the replacement is not cut short');
  const swappedAway = line(workout, lead);
  assert.match(swappedAway.performed ?? '', new RegExp(`^1/${slotSets} set`));
  assert.match(swappedAway.reason, /cut short/, 'the swapped-away lead repeats its target');
  const next = prescribeExercise(exerciseById(lead)!, gym, [workout], true);
  assert.equal(next.basis, 'repeat');
});

test('#247: a swap before any set owes the whole slot, and logging it all finishes the replacement', () => {
  let session = swap(start(), lead);
  assert.equal(session.exercises.some((exercise) => exercise.exerciseId === lead), false);
  assert.deepEqual(session.exercises[0].swappedFrom, { exerciseId: lead, owedSets: slotSets });
  session = log(session, swapIn.id, slotSets);
  const workout = finish(session, false);
  const replacement = line(workout, swapIn.id);
  assert.match(replacement.performed ?? '', new RegExp(`^${slotSets}/${slotSets} sets`));
  assert.doesNotMatch(replacement.reason, /cut short/);
});

test('#247: a swap then finishing early leaves the replacement cut short against what it owed', () => {
  let session = swap(log(start(), lead), lead);
  session = log(session, swapIn.id, 1);
  const workout = finish(session, true);
  const replacement = line(workout, swapIn.id);
  assert.match(replacement.performed ?? '', new RegExp(`^1/${slotSets - 1} sets`));
  assert.match(replacement.reason, /cut short/);
  assert.match(line(workout, lead).reason, /cut short/);
});

test('#247: a replacement swapped again keeps its link on the logged half and links the next one to the slot', () => {
  let session = swap(log(start(), lead), lead);
  session = log(session, swapIn.id, 1);
  const third = rankedReplacements(exerciseById(lead)!, gym, inDay).find((exercise) => exercise.id !== swapIn.id)!;
  session = swapPendingExercise(session, indexOf(session, swapIn.id), { exerciseId: third.id, name: third.name, weight: 30, reps: 8 });
  const [, keptReplacement, next] = session.exercises;
  assert.deepEqual(keptReplacement.swappedFrom, { exerciseId: lead, owedSets: slotSets - 1 });
  assert.deepEqual(next.swappedFrom, { exerciseId: lead, owedSets: slotSets - 2 });
  session = log(session, third.id, slotSets - 2);
  const workout = finish(session, true);
  assert.match(line(workout, swapIn.id).reason, /cut short/, 'the swapped-away replacement repeats too');
  assert.doesNotMatch(line(workout, third.id).reason, /cut short/);
});

test('#247: a legacy record without the link reads exactly as before (cut short) and validates', () => {
  let session = swap(log(start(), lead), lead);
  session = log(session, swapIn.id, slotSets - 1);
  const linked = finish(session, true);
  const legacy: WorkoutRecord = { ...linked, exercises: linked.exercises.map((exercise) => {
    const copy = { ...exercise };
    delete copy.swappedFrom;
    return copy;
  }) };
  assert.equal(exerciseInWorkout(legacy, swapIn.id)?.requirement, slotSets);
  assert.match(line(legacy, swapIn.id).performed ?? '', new RegExp(`^${slotSets - 1}/${slotSets} sets`));
  assert.match(line(legacy, swapIn.id).reason, /cut short/);
  const result = validateState({ ...EMPTY_STATE, history: [legacy] });
  assert.ok(result.ok);
  if (result.ok) assert.equal(result.state.history[0].exercises.some((exercise) => 'swappedFrom' in exercise), false);
});

test('#247: export and restore round-trip the link; validate rejects bad values', () => {
  let session = swap(log(start(), lead), lead);
  session = log(session, swapIn.id, slotSets - 1);
  const state: AppState = { ...EMPTY_STATE, history: [finish(session, true)] };
  const parsed = parseState(serializeExport(state));
  assert.ok(parsed.ok);
  if (parsed.ok) {
    assert.deepEqual(parsed.state.history[0].exercises[1].swappedFrom, { exerciseId: lead, owedSets: slotSets - 1 });
    assert.equal(JSON.stringify(parsed.state.history[0].exercises), JSON.stringify(state.history[0].exercises), 'every entry round-trips');
  }
  const bad: unknown[] = [null, 'bench', 3, [], {}, { exerciseId: '', owedSets: 2 }, { exerciseId: lead },
    { exerciseId: lead, owedSets: 0 }, { exerciseId: lead, owedSets: 31 }, { exerciseId: lead, owedSets: 1.5 },
    { exerciseId: lead, owedSets: '2' }, { exerciseId: 7, owedSets: 2 }];
  for (const value of bad) {
    const workout = state.history[0];
    const broken = { ...workout, exercises: workout.exercises.map((exercise, index) => index === 1 ? { ...exercise, swappedFrom: value } : exercise) };
    const result = validateState({ ...state, history: [broken] });
    assert.equal(result.ok, false, `rejects ${JSON.stringify(value)}`);
    if (!result.ok) assert.match(result.error, /swappedFrom/);
  }
});

test('#247 (#250): a replacement swapped before a set restores against the exercise it took over, not by pattern', () => {
  // The close-grip press's replacement is a horizontal push, like the bench already logged: pattern alone is ambiguous.
  // (#490 restored the held-out entries and #479 reshuffled ties, so this day's third press is Smith Machine Close-Grip.)
  const incline = 'smith-machine-close-grip-bench-press';
  assert.ok(full.exercises.some((exercise) => exercise.exerciseId === incline));
  const bench = 'barbell-bench-press';
  const replacement = replacementOf(incline);
  let early = log(start(), bench);
  early = swap(early, incline);
  early = log(early, replacement.id);
  early = restorePendingWorkout(early, dayAt({ minutes: 20 }), gym, []);
  const restored = restorePendingWorkout(early, full, gym, []);
  const pending = (id: string) => restored.exercises.filter((exercise) => exercise.exerciseId === id)
    .reduce((sum, exercise) => sum + exercise.performed.filter((set) => !set.done).length, 0);
  const sets = (id: string) => full.exercises.find((exercise) => exercise.exerciseId === id)!.sets;
  assert.equal(pending(bench), sets(bench) - 1, 'bench owes only its own');
  assert.equal(pending(incline), sets(incline) - 1, 'the incline owes its sets minus its replacement\'s 1');
  assert.equal(pending(replacement.id), 0);
  const ids = restored.exercises.map((exercise) => exercise.exerciseId);
  assert.equal(new Set(ids).size, ids.length, ids.join(', '));
  assert.ok(ids.indexOf(replacement.id) < ids.indexOf(incline), `the replacement sits in the incline's slot: ${ids.join(', ')}`);
});

test('#247 (#250 sweep): every swap before a set, shortened and restored, owes each slot exactly its own work', () => {
  // On main (b64d0a9) 145 of these 948 flows misplaced a lift; the stored link makes it 0.
  let flows = 0;
  for (const profile of FUZZ_PROFILES) {
    for (const slot of planSlots(buildPlan(profile))) {
      const day = (today: Partial<Constraints>) => adaptWorkout(todayProgram(profile, slot, [], today),
        { ...defaultConstraints(profile), ...today }, profile.exclusions, profile.goal);
      const whole = day({});
      const catalog = whole.exercises.map((exercise) => exerciseById(exercise.exerciseId)!);
      for (const target of whole.exercises) {
        for (const replacementSets of [0, 1, 2]) {
          for (const minutes of [15, 20, 30, 45]) {
            let session = createSession({ id: 'sweep', name: whole.name, dayIndex: slot.index, now: NOW, durationMin: whole.minutes,
              exercises: liveExercises(whole, profile, []) });
            const candidate = rankedReplacements(exerciseById(target.exerciseId)!, profile, catalog)
              .find((exercise) => !session.exercises.some((entry) => entry.exerciseId === exercise.id));
            if (!candidate) continue;
            session.exercises.forEach((entry, index) => {
              if (entry.exerciseId !== target.exerciseId) session = logSet(session, index, 0, at());
            });
            session = swapPendingExercise(session, session.exercises.findIndex((entry) => entry.exerciseId === target.exerciseId),
              { exerciseId: candidate.id, name: candidate.name, weight: 20, reps: 8 });
            const at247 = session.exercises.findIndex((entry) => entry.exerciseId === candidate.id);
            for (let set = 0; set < replacementSets; set += 1) session = logSet(session, at247, set, at());
            const restored = restorePendingWorkout(restorePendingWorkout(session, day({ minutes }), profile, []), whole, profile, []);
            const label = `${profile.experience} ${slot.name} swap ${target.exerciseId} -> ${candidate.id}, ${minutes} min`;
            const listed = restored.exercises.map((entry) => `${entry.exerciseId}|${entry.setup ?? ''}`);
            assert.equal(new Set(listed).size, listed.length, `${label}: ${listed.join(', ')}`);
            for (const prescribed of whole.exercises) {
              const counts = (id: string) => (id === candidate.id ? target.exerciseId : id) === prescribed.exerciseId;
              const logged = session.exercises.filter((entry) => counts(entry.exerciseId))
                .reduce((sum, entry) => sum + entry.performed.filter((set) => set.done).length, 0);
              const pending = restored.exercises.filter((entry) => counts(entry.exerciseId))
                .reduce((sum, entry) => sum + entry.performed.filter((set) => !set.done).length, 0);
              assert.equal(pending, Math.max(0, prescribed.sets - logged), `${label}: ${prescribed.exerciseId}`);
            }
            flows += 1;
          }
        }
      }
    }
  }
  assert.ok(flows > 900, `${flows} flows`);
});
