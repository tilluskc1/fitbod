import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { EXERCISES, INCOMPATIBLE_GROUPS, exerciseById } from '../src/data/exercises.ts';
import { buildPlan, generateWorkout } from '../src/lib/generator.ts';
import { requirementsForDay, matchesRequirement } from '../src/lib/feasibility.ts';
import { canLead, isCompound } from '../src/lib/progression.ts';
import { rankedReplacements } from '../src/lib/replacements.ts';
import { canPerform, capabilitiesFor } from '../src/lib/capabilities.ts';

const canPerformIn = (profile: Profile, exercise: Exercise) => canPerform(profile, exercise, capabilitiesFor(profile));
import { EMPTY_STATE, serializeExport } from '../src/lib/storage.ts';
import { parseState } from '../src/lib/validate.ts';
import type { AppState, Exercise, Profile, WorkoutRecord } from '../src/types.ts';

// Coach safety rulings, 2026-12-02 (#488, #482, #489).

const at = (equipment: string[], support: string[], daysPerWeek: number, extra: Partial<Profile> = {}) => ({
  goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek, equipment, support, exclusions: [], loads: {}, sessionMinutes: 60, ...extra,
}) as unknown as Profile;
const GYM = [['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell'], ['Bench', 'Rack', 'Pull-up bar', 'Dip bars', 'Box', 'Ab wheel']] as const;
const HOME = [['Dumbbell'], ['Bench']] as const;

function week(profile: Profile): { name: string; picked: Exercise[] }[] {
  return buildPlan(profile).map((day, index) => ({
    name: day.name,
    picked: generateWorkout(profile, day, index).exercises.map((entry) => exerciseById(entry.exerciseId)!),
  }));
}

// ---- #488: seated-barbell-twist is gone, not hidden ----

const TWIST = 'seated-barbell-twist';

test('#488: seated-barbell-twist is in no catalog list and no incompatible group', () => {
  assert.equal(exerciseById(TWIST), undefined);
  assert.ok(!EXERCISES.some((exercise) => exercise.id === TWIST));
  assert.ok(!INCOMPATIBLE_GROUPS.flat().includes(TWIST));
  // Nor a library row anyone could search or add (its old link key is ignored: no built-in carries it).
  for (const file of readdirSync(new URL('../public/library/', import.meta.url)).filter((name) => name.startsWith('index.'))) {
    const index = JSON.parse(readFileSync(new URL(`../public/library/${file}`, import.meta.url), 'utf8')) as { rows: { name: string }[] };
    assert.ok(!index.rows.some((row) => /seated barbell twist/i.test(row.name)), file);
  }
});

test('#488: saved data naming seated-barbell-twist still loads and shows its name', () => {
  const record: WorkoutRecord = {
    id: 'w1', date: '2026-11-20T10:00:00.000Z', name: 'Pull', dayIndex: 1, status: 'completed', completedEarly: false,
    endedAt: '2026-11-20T11:00:00.000Z',
    exercises: [{
      exerciseId: TWIST, name: 'Seated Barbell Twist',
      planned: [{ weight: 20, reps: 12 }], performed: [{ weight: 20, reps: 12, done: true, completedAt: '2026-11-20T10:10:00.000Z' }],
    }],
  } as WorkoutRecord;
  const profile = { ...at(...HOME, 3), exclusions: [TWIST], preferences: { [TWIST]: 'more', 'push-up': 'less' } } as Profile;
  const parsed = parseState(serializeExport({ ...EMPTY_STATE, profile, history: [record] } as AppState));
  assert.ok(parsed.ok, parsed.ok ? '' : parsed.error);
  if (!parsed.ok) return;
  assert.equal(parsed.state.history[0].exercises[0].name, 'Seated Barbell Twist');
  assert.equal(parsed.state.history[0].exercises[0].exerciseId, TWIST);
  assert.deepEqual(parsed.state.profile?.exclusions, [TWIST]);
  // A preference for a removed built-in drops, as for any removed built-in (lesson 41); the rest stay.
  assert.deepEqual(parsed.state.profile?.preferences, { 'push-up': 'less' });
  // Planning with it excluded or preferred never fails.
  assert.ok(week(parsed.state.profile!).every((day) => day.picked.length > 0));
});

// ---- #482: a Smith machine press done lying on a bench needs a bench ----

test('#482: every Smith machine bench, incline, decline or close-grip press needs a bench', () => {
  const lying = EXERCISES.filter((exercise) => /^smith-machine-.*(bench|decline|incline|close-grip).*press/.test(exercise.id));
  for (const exercise of lying) assert.ok(exercise.needs.includes('bench'), `${exercise.id} needs ['bench']`);
  // Named ids, whenever they are in the catalog.
  for (const id of ['smith-machine-bench-press', 'smith-machine-decline-press', 'smith-machine-incline-bench-press', 'smith-machine-close-grip-bench-press']) {
    const exercise = exerciseById(id);
    if (exercise) assert.ok(exercise.needs.includes('bench'), id);
  }
});

// ---- #489: pullovers are their own pattern ----

const pullovers = () => EXERCISES.filter((exercise) => /pullover/i.test(exercise.id) || /pullover/i.test(exercise.name));

test('#489: every pullover is pattern pullover, never a vertical pull, and never leads', () => {
  assert.ok(pullovers().length > 0, 'dumbbell-pullover at least');
  const pull = requirementsForDay({ name: 'Pull', focus: ['Back', 'Biceps', 'Core'] }).find((item) => item.id === 'pull')!;
  for (const exercise of pullovers()) {
    assert.equal(exercise.pattern, 'pullover', exercise.id);
    assert.ok(!(exercise.secondaryPatterns ?? []).includes('vertical_pull'), exercise.id);
    assert.ok(!matchesRequirement(exercise, pull), `${exercise.id} does not cover Pulling`);
    assert.ok(!canLead(exercise), `${exercise.id} never leads`);
    assert.ok(!canLead({ ...exercise, id: undefined }), `${exercise.id} never leads, by its pattern alone`);
  }
});

// Product, 2026-12-02: a Chest-primary pullover is a chest accessory on a day that trains Chest; that is
// the only place a pullover shows up beside a real vertical pull, and it never covers Pulling there.
const chestAccessory = (exercise: Exercise, focus: string[]) => exercise.muscles[0] === 'Chest' && focus.includes('Chest');

test('#489: with a real vertical pull in the kit, a pullover is only ever a chest accessory on a Chest day', () => {
  for (const days of [2, 3, 4, 5, 6]) {
    for (const [label, profile] of [
      ['gym', at(...GYM, days)],
      ['dumbbells + bench + pull-up bar', at(['Dumbbell'], ['Bench', 'Pull-up bar'], days)],
      ['machines', at(['Dumbbell', 'Machine', 'Cable'], ['Bench'], days)],
    ] as const) {
      buildPlan(profile).forEach((day, index) => {
        const session = generateWorkout(profile, day, index);
        const picked = session.exercises.map((entry) => exerciseById(entry.exerciseId)!);
        const at = `${label} ${days}d ${day.name}: ${picked.map((e) => e.id).join(', ')}`;
        for (const exercise of picked.filter((item) => item.pattern === 'pullover')) {
          assert.ok(chestAccessory(exercise, day.focus), at);
          assert.ok(!session.feasibility.coverage.some((item) => item.exerciseIds.includes(exercise.id)), `${at}: covers nothing`);
        }
      });
    }
  }
});

test('#489: with no real vertical pull (home dumbbells + bench), a pullover is the last-resort stand-in on a pulling day only (#174)', () => {
  for (const days of [3, 5, 6]) {
    for (const { name, picked } of week(at(...HOME, days))) {
      const ids = picked.map((exercise) => exercise.id);
      const hasPullover = picked.some((exercise) => exercise.pattern === 'pullover');
      if (/^Pull/.test(name)) assert.ok(hasPullover, `${days}d ${name}: ${ids.join(', ')}`);
      if (/^(Legs|Lower)/.test(name)) assert.ok(!hasPullover, `${days}d ${name}: ${ids.join(', ')}`);
      // On a Push day only the Chest-primary (bent-arm) pullover, as a chest accessory.
      if (/^Push/.test(name)) assert.ok(picked.every((exercise) => exercise.pattern !== 'pullover' || exercise.muscles[0] === 'Chest'), `${days}d ${name}: ${ids.join(', ')}`);
    }
  }
  // Excluding every real vertical pull opens the stand-in on a gym too.
  const noVertical = at(...GYM, 3, { exclusions: EXERCISES.filter((exercise) => exercise.pattern === 'vertical_pull').map((exercise) => exercise.id) });
  assert.ok(week(noVertical).find((day) => day.name === 'Pull')!.picked.some((exercise) => exercise.pattern === 'pullover'));
});

// ---- #489: a jump squat is plyometric, never a squat ----

const JUMP: Exercise = {
  id: 'freehand-jump-squat', name: 'Freehand Jump Squat', muscles: ['Quads', 'Glutes'], equipment: 'Bodyweight', pattern: 'plyometric',
  secondaryPatterns: [], needs: [], instructions: 'Squat down, then jump up explosively and land softly.',
};

test('#489: a plyometric move is never a main lift and never interchangeable with a squat', (t) => {
  // The catalog's jump squat is held out until #490; prove the pattern rules with its shape.
  const had = EXERCISES.some((exercise) => exercise.id === JUMP.id);
  if (!had) EXERCISES.push(JUMP);
  t.after(() => { if (!had) EXERCISES.splice(EXERCISES.findIndex((exercise) => exercise.id === JUMP.id), 1); });
  const jump = exerciseById(JUMP.id)!;
  assert.equal(jump.pattern, 'plyometric');
  assert.ok(!isCompound(jump) && !canLead(jump));
  const squat = requirementsForDay({ name: 'Legs', focus: ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core'] }).find((item) => item.id === 'squat')!;
  assert.ok(!matchesRequirement(jump, squat), 'does not cover Squat or lunge');
  const bodyweight = at([], [], 3);
  assert.ok(!rankedReplacements(exerciseById('bodyweight-squat')!, bodyweight, [], EXERCISES.length).some((e) => e.id === JUMP.id), 'not a swap for a squat');
  assert.ok(!rankedReplacements(jump, bodyweight, [], EXERCISES.length).some((e) => e.pattern === 'squat'), 'a squat is not its swap');
  for (const days of [2, 3, 4, 5, 6]) {
    for (const { name, picked } of week(at([], [], days))) {
      const ids = picked.map((exercise) => exercise.id);
      if (ids.includes(JUMP.id)) assert.ok(picked.some((exercise) => exercise.pattern === 'squat' || exercise.pattern === 'lunge'), `${days}d ${name}: the squat slot is a real squat`);
    }
  }
});

test('#489: Replace is one way for a pullover: never offered for anything else, but it may swap to a real pull', () => {
  let pullsOffered = 0;
  for (const profile of [at(...GYM, 3), at(...HOME, 3), at(['Dumbbell', 'Machine', 'Cable'], ['Bench'], 3)]) {
    for (const exercise of EXERCISES) {
      const swaps = rankedReplacements(exercise, profile, [], EXERCISES.length);
      if (exercise.pattern !== 'pullover') {
        assert.deepEqual(swaps.filter((swap) => swap.pattern === 'pullover').map((swap) => swap.id), [], `${exercise.id} never offers a pullover`);
      } else {
        assert.ok(!swaps.some((swap) => swap.pattern === 'plyometric'), `${exercise.id} never offers a jump`);
        pullsOffered += swaps.filter((swap) => swap.pattern === 'vertical_pull' || swap.pattern === 'horizontal_pull').length;
      }
    }
  }
  assert.ok(pullsOffered > 0, 'replacing a pullover still lists real pulls and rows');
  // Never an empty sheet: the pullover has a swap even with a full gym.
  assert.ok(rankedReplacements(exerciseById('dumbbell-pullover')!, at(...GYM, 3)).length > 0);
});

test('#489 review: a pullover never takes a feasible real vertical pull\'s place', () => {
  const kits = {
    gym: GYM, machines: [['Machine', 'Cable'], []], dbMachines: [['Dumbbell', 'Machine', 'Cable'], ['Bench']],
    homeBar: [['Dumbbell'], ['Bench', 'Pull-up bar']], gymNoBar: [GYM[0], GYM[1].filter((item) => item !== 'Pull-up bar')],
  } as const;
  let checked = 0;
  for (const [kit, [equipment, support]] of Object.entries(kits)) for (const experience of ['Beginner', 'Intermediate', 'Advanced']) {
    for (const days of [2, 3, 4, 5, 6]) for (const sessionMinutes of [15, 30, 45, 60, 90]) {
      const profile = at([...equipment], [...support], days, { experience, sessionMinutes } as Partial<Profile>);
      buildPlan(profile).forEach((day, index) => {
        const picked = generateWorkout(profile, day, index).exercises.map((entry) => exerciseById(entry.exerciseId)!);
        const realFeasible = EXERCISES.some((exercise) => exercise.pattern === 'vertical_pull' && day.focus.includes(exercise.muscles[0])
          && canPerformIn(profile, exercise));
        if (!realFeasible) return;
        checked += 1;
        if (!picked.some((exercise) => exercise.pattern === 'pullover')) return;
        assert.ok(picked.some((exercise) => exercise.pattern === 'vertical_pull'),
          `${kit} ${experience} ${days}d ${sessionMinutes}m ${day.name}: ${picked.map((e) => e.id).join(', ')}`);
      });
    }
  }
  assert.ok(checked > 600, `swept ${checked} days with a feasible real vertical pull`);
});

test('#489 review 3: beside a pull-up, the bent-arm pullover still fills a chest-accessory slot (dumbbells + bench + bar)', () => {
  // Intermediate, 4 days, 30 min, Upper B: main's 6 exercises, the pull-up and the pullover both kept.
  const profile = at(['Dumbbell'], ['Bench', 'Pull-up bar'], 4, { sessionMinutes: 30 });
  const index = buildPlan(profile).findIndex((day) => day.name === 'Upper B');
  const session = generateWorkout(profile, buildPlan(profile)[index], index);
  const ids = session.exercises.map((entry) => entry.exerciseId);
  assert.equal(ids.length, 6, ids.join(', '));
  assert.ok(ids.includes('pull-up') && ids.includes('bent-arm-dumbbell-pullover'), ids.join(', '));
  assert.ok(!session.feasibility.coverage.some((item) => item.exerciseIds.includes('bent-arm-dumbbell-pullover')), 'covers nothing');
});
