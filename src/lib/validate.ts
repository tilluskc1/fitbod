import { EXERCISES } from '../data/exercises.ts';
import { GYM_ITEM_IDS, orderedItems } from '../data/gymItems.ts';
import { isAdditionId } from './additionId.ts';
import { readNote } from './notes.ts';
import { BODY_LIMITS, MAX_BODY_ENTRIES } from './bodyLimits.ts';
import type {
  BodyEntry,
  AppState,
  Equipment,
  ExercisePreference,
  Experience,
  Goal,
  GymItemId,
  MuscleGroup,
  PerformedSet,
  PlanDay,
  PlannedSet,
  SwapLink,
  Profile,
  SupportEquipment,
  WorkoutExercise,
  TodayOverride,
  WorkoutFeedback,
  WorkoutRecord,
  DayType,
  WeekDayPlan,
  WeekPlan,
} from '../types.ts';

export const APP_MARKER = 'fitbod-clone';
export const SCHEMA_VERSION = 2;

const GOALS: Goal[] = ['Build Muscle', 'Lose Fat', 'Get Stronger', 'General Fitness'];
const EXPERIENCES: Experience[] = ['Beginner', 'Intermediate', 'Advanced'];
const EQUIPMENT: Equipment[] = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell', 'Bodyweight'];
const SUPPORT: SupportEquipment[] = ['Bench', 'Rack', 'Pull-up bar', 'Dip bars', 'Box', 'Ab wheel'];
const FEEDBACK: WorkoutFeedback[] = ['too-much', 'about-right', 'too-little'];
const PREFERENCES: ExercisePreference[] = ['more', 'less'];
const MUSCLES: MuscleGroup[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Core',
];
/** (#476) The split screen's five day-type chips; matches `DayType` exactly. */
const DAY_TYPES: DayType[] = ['Upper', 'Lower', 'Full', 'Rest', 'Abs'];

const MAX_HISTORY = 2000;
const MAX_EXERCISES = 40;
const MAX_SETS = 30;
const MAX_EXCLUSIONS = 200;
const MAX_LOAD_ENTRIES = 200;
/** The heaviest load the loader accepts; every weight entry refuses above it (#101). */
export const MAX_WEIGHT = 2000;
/** The most reps (or seconds held) the loader accepts; every reps entry refuses above it (#109). */
export const MAX_REPS = 1000;
/**
 * What the screens accept for one set: 100 reps, or a 10 minute hold. The loader above still reads up to
 * MAX_REPS so a backup made before this limit restores whole (a limit here must never lock the app).
 */
export const MAX_SET_REPS = 100;
export const MAX_HOLD_SECONDS = 600;
export const repsCap = (seconds: boolean): number => (seconds ? MAX_HOLD_SECONDS : MAX_SET_REPS);
/** (#390) The most paused time one clock can hold: 24 h. Writers clamp to it; the loader drops anything else. */
export const MAX_PAUSE_MS = 86_400_000;
/** The longest rest countdown the loader accepts, in seconds. */
const MAX_REST_SECONDS = 900;

class Invalid extends Error {}

function fail(path: string, message: string): never {
  throw new Invalid(`${path}: ${message}`);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function record(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) fail(path, 'expected an object');
  return value;
}

function array(value: unknown, path: string, max: number): unknown[] {
  if (!Array.isArray(value)) fail(path, 'expected an array');
  if (value.length > max) fail(path, `has more than ${max} entries`);
  return value;
}

function string(value: unknown, path: string): string {
  if (typeof value !== 'string') fail(path, 'expected text');
  return value;
}

function nonEmptyString(value: unknown, path: string): string {
  const text = string(value, path);
  if (text.trim().length === 0) fail(path, 'must not be empty');
  return text;
}

function finiteNumber(value: unknown, path: string, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'expected a finite number');
  if (value < 0 || value > max) fail(path, `must be between 0 and ${max}`);
  return value;
}

/**
 * (#390) A timer field is a convenience, never the lifter's data: a wrong type or out-of-range value
 * reads as absent, the way a bad note does, so it can never lock a whole record out.
 */
function timerMs(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_PAUSE_MS ? value : undefined;
}

function restSecondsOf(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_REST_SECONDS ? value : undefined;
}

function integer(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) fail(path, 'expected a whole number');
  if (value < min || value > max) fail(path, `must be between ${min} and ${max}`);
  return value;
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail(path, 'expected true or false');
  return value;
}

function oneOf<T extends string>(value: unknown, path: string, options: readonly T[]): T {
  const text = string(value, path);
  if (!options.includes(text as T)) fail(path, `must be one of ${options.join(', ')}`);
  return text as T;
}

function isoDate(value: unknown, path: string): string {
  const text = string(value, path);
  if (Number.isNaN(Date.parse(text))) fail(path, 'expected an ISO-8601 date');
  return text;
}

function isoDateOrNull(value: unknown, path: string): string | null {
  return value === null ? null : isoDate(value, path);
}

function uniqueStrings(value: unknown, path: string, max: number): string[] {
  const items = array(value, path, max);
  const out: string[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = nonEmptyString(items[i], `${path}[${i}]`);
    if (!out.includes(item)) out.push(item);
  }
  return out;
}

const SETUPS = ['home', 'hotel', 'bodyweight', 'bands'] as const;

/** (#357) A "My gym" list: known item ids only, each once, in list order. */
function validateGymItems(value: unknown, path: string): GymItemId[] {
  // (#360) A fixed cap: the known list grows with the catalog, and a phone without it must not refuse.
  const items = array(value, path, 200);
  const out: GymItemId[] = [];
  for (let i = 0; i < items.length; i += 1) {
    // (#360) An equipment addition this phone doesn't know yet is kept as stored (lesson 37); readers skip it.
    const item = isAdditionId(items[i]) ? (items[i] as GymItemId) : oneOf(items[i], `${path}[${i}]`, GYM_ITEM_IDS);
    if (!out.includes(item)) out.push(item);
  }
  return orderedItems(out);
}

function validateProfile(value: unknown, path: string): Profile {
  const raw = record(value, path);
  const daysPerWeek = integer(raw.daysPerWeek, `${path}.daysPerWeek`, 2, 6);
  const equipmentRaw = array(raw.equipment, `${path}.equipment`, EQUIPMENT.length);
  const equipment: Equipment[] = [];
  for (let i = 0; i < equipmentRaw.length; i += 1) {
    const item = oneOf(equipmentRaw[i], `${path}.equipment[${i}]`, EQUIPMENT);
    if (item !== 'Bodyweight' && !equipment.includes(item)) equipment.push(item);
  }
  const supportRaw = raw.support === undefined ? [] : array(raw.support, `${path}.support`, SUPPORT.length);
  const support: SupportEquipment[] = [];
  for (let i = 0; i < supportRaw.length; i += 1) {
    const item = oneOf(supportRaw[i], `${path}.support[${i}]`, SUPPORT);
    if (!support.includes(item)) support.push(item);
  }

  const loads: Partial<Record<Equipment, number[]>> = {};
  if (raw.loads !== undefined) {
    const loadsRaw = record(raw.loads, `${path}.loads`);
    for (const key of Object.keys(loadsRaw)) {
      if (!EQUIPMENT.includes(key as Equipment)) fail(`${path}.loads.${key}`, 'unknown equipment');
      const values = array(loadsRaw[key], `${path}.loads.${key}`, MAX_LOAD_ENTRIES);
      const numbers = values.map((item, i) =>
        finiteNumber(item, `${path}.loads.${key}[${i}]`, MAX_WEIGHT),
      );
      loads[key as Equipment] = [...new Set(numbers)].sort((a, b) => a - b);
    }
  }

  const exclusions = raw.exclusions === undefined ? [] : uniqueStrings(raw.exclusions, `${path}.exclusions`, MAX_EXCLUSIONS);

  let preferences: Profile['preferences'];
  if (raw.preferences !== undefined) {
    const prefsRaw = record(raw.preferences, `${path}.preferences`);
    const keys = Object.keys(prefsRaw);
    if (keys.length > MAX_EXCLUSIONS) fail(`${path}.preferences`, `has more than ${MAX_EXCLUSIONS} entries`);
    preferences = {};
    for (const key of keys) {
      // Dropped, not rejected: a variant removed from the catalog must not lock the user out.
      // (#360) An addition's is kept even when this phone doesn't know it (yet, or since it was unpublished).
      if (!isAdditionId(key) && !EXERCISES.some((exercise) => exercise.id === key)) continue;
      preferences[key] = oneOf(prefsRaw[key], `${path}.preferences.${key}`, PREFERENCES);
    }
  }

  return {
    goal: oneOf(raw.goal, `${path}.goal`, GOALS),
    experience: oneOf(raw.experience, `${path}.experience`, EXPERIENCES),
    daysPerWeek,
    equipment,
    support,
    exclusions,
    loads,
    name: raw.name === undefined ? undefined : string(raw.name, `${path}.name`).slice(0, 40),
    unit: raw.unit === undefined ? undefined : oneOf(raw.unit, `${path}.unit`, ['kg', 'lb'] as const),
    sessionMinutes:
      raw.sessionMinutes === undefined
        ? undefined
        : integer(raw.sessionMinutes, `${path}.sessionMinutes`, 10, 120),
    preferences,
    // (#88) Absent stays absent: an older backup restores as On, the default.
    ...(raw.pairExercises === undefined ? {} : { pairExercises: boolean(raw.pairExercises, `${path}.pairExercises`) }),
    // (#357) Absent stays absent: no list means every machine counts, as before.
    ...(raw.gymItems === undefined ? {} : { gymItems: validateGymItems(raw.gymItems, `${path}.gymItems`) }),
  };
}

function validatePlannedSet(value: unknown, path: string): PlannedSet {
  const raw = record(value, path);
  return {
    weight: finiteNumber(raw.weight, `${path}.weight`, MAX_WEIGHT),
    reps: finiteNumber(raw.reps, `${path}.reps`, MAX_REPS),
  };
}

function validatePerformedSet(value: unknown, path: string): PerformedSet {
  const raw = record(value, path);
  return {
    weight: finiteNumber(raw.weight, `${path}.weight`, MAX_WEIGHT),
    reps: finiteNumber(raw.reps, `${path}.reps`, MAX_REPS),
    done: boolean(raw.done, `${path}.done`),
    completedAt: isoDateOrNull(raw.completedAt ?? null, `${path}.completedAt`),
  };
}

function validateSwapLink(value: unknown, path: string): SwapLink {
  const raw = record(value, path);
  return {
    exerciseId: nonEmptyString(raw.exerciseId, `${path}.exerciseId`),
    owedSets: integer(raw.owedSets, `${path}.owedSets`, 1, MAX_SETS),
  };
}

function validateExercise(value: unknown, path: string): WorkoutExercise {
  const raw = record(value, path);
  const plannedRaw = array(raw.planned, `${path}.planned`, MAX_SETS);
  const performedRaw = array(raw.performed, `${path}.performed`, MAX_SETS);
  if (plannedRaw.length !== performedRaw.length) {
    fail(path, 'planned and performed sets must have the same length');
  }
  return {
    exerciseId: nonEmptyString(raw.exerciseId, `${path}.exerciseId`),
    name: nonEmptyString(raw.name, `${path}.name`),
    // Preserved across restore: a swap split's original requirement must not
    // silently widen back to the remaining segments.
    originalPlannedSets:
      raw.originalPlannedSets === undefined
        ? undefined
        : integer(raw.originalPlannedSets, `${path}.originalPlannedSets`, 1, MAX_SETS),
    // Optional (#247): absent on every entry that is not a linked swap replacement, and on older records.
    ...(raw.swappedFrom === undefined ? {} : { swappedFrom: validateSwapLink(raw.swappedFrom, `${path}.swappedFrom`) }),
    // Optional. Records and backups written before skipping existed stay valid,
    // and no migration is implied by its absence.
    skipped: raw.skipped === undefined ? undefined : boolean(raw.skipped, `${path}.skipped`),
    // Optional (#188): absent on every record written before today-only setups were recorded.
    ...(raw.setup === undefined ? {} : { setup: oneOf(raw.setup, `${path}.setup`, SETUPS) }),
    // Optional (#372): a note that is not text of 1 to 120 characters is dropped; the record still loads.
    ...(readNote(raw.note) === undefined ? {} : { note: readNote(raw.note) }),
    planned: plannedRaw.map((item, i) => validatePlannedSet(item, `${path}.planned[${i}]`)),
    performed: performedRaw.map((item, i) => validatePerformedSet(item, `${path}.performed[${i}]`)),
    // Optional (#88): absent on every record written before supersets, which read as straight sets.
    // Last, where `withPairs` puts it in memory, so a reload keeps the stored key order (#483).
    ...(raw.pair === undefined ? {} : { pair: integer(raw.pair, `${path}.pair`, 1, MAX_EXERCISES) }),
  };
}

function lastActiveOf(value: unknown): string | undefined {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : undefined;
}

function validateWorkout(value: unknown, path: string): WorkoutRecord {
  const raw = record(value, path);
  const status = oneOf(raw.status, `${path}.status`, ['active', 'completed'] as const);
  return {
    id: nonEmptyString(raw.id, `${path}.id`),
    date: isoDate(raw.date, `${path}.date`),
    name: nonEmptyString(raw.name, `${path}.name`),
    dayIndex: integer(raw.dayIndex ?? 0, `${path}.dayIndex`, 0, 20),
    // Optional: records written before the program sequence existed stay valid,
    // and a record without a slot link simply cannot advance the cursor.
    slotId: raw.slotId === undefined ? undefined : nonEmptyString(raw.slotId, `${path}.slotId`),
    slotSeq:
      raw.slotSeq === undefined ? undefined : integer(raw.slotSeq, `${path}.slotSeq`, 0, MAX_SEQ),
    planRevision:
      raw.planRevision === undefined
        ? undefined
        : integer(raw.planRevision, `${path}.planRevision`, 0, MAX_SEQ),
    status,
    completedEarly: boolean(raw.completedEarly ?? false, `${path}.completedEarly`),
    endedAt: isoDateOrNull(raw.endedAt ?? null, `${path}.endedAt`),
    durationMin:
      raw.durationMin === undefined
        ? undefined
        : integer(raw.durationMin, `${path}.durationMin`, 0, 600),
    // (#390) Forgiving: a bad pausedMs, restSeconds or restPausedMs is dropped, never fails the record.
    pausedMs: timerMs(raw.pausedMs),
    pausedAt: raw.pausedAt === undefined ? undefined : isoDateOrNull(raw.pausedAt, `${path}.pausedAt`),
    restStartedAt:
      raw.restStartedAt === undefined
        ? undefined
        : isoDateOrNull(raw.restStartedAt, `${path}.restStartedAt`),
    restSeconds: restSecondsOf(raw.restSeconds),
    restPausedAt:
      raw.restPausedAt === undefined
        ? undefined
        : isoDateOrNull(raw.restPausedAt, `${path}.restPausedAt`),
    restPausedMs: timerMs(raw.restPausedMs),
    // Optional and enumerated. An old record without it stays valid; an
    // unrecognised value is rejected rather than replaced with a guess.
    feedback:
      raw.feedback === undefined ? undefined : oneOf(raw.feedback, `${path}.feedback`, FEEDBACK),
    // (#430) Optional and forgiving: a stamp that does not parse is dropped; the record still loads.
    ...(lastActiveOf(raw.lastActiveAt) === undefined ? {} : { lastActiveAt: lastActiveOf(raw.lastActiveAt) }),
    exercises: array(raw.exercises, `${path}.exercises`, MAX_EXERCISES).map((item, i) =>
      validateExercise(item, `${path}.exercises[${i}]`),
    ),
  };
}

function validateOverride(value: unknown, path: string): TodayOverride {
  const raw = record(value, path);
  const equipmentRaw = array(raw.equipment, `${path}.equipment`, EQUIPMENT.length);
  const equipment: Equipment[] = [];
  for (let i = 0; i < equipmentRaw.length; i += 1) {
    const item = oneOf(equipmentRaw[i], `${path}.equipment[${i}]`, EQUIPMENT);
    if (item !== 'Bodyweight' && !equipment.includes(item)) equipment.push(item);
  }
  const supportRaw = raw.support === undefined ? [] : array(raw.support, `${path}.support`, SUPPORT.length);
  const support: SupportEquipment[] = [];
  for (let i = 0; i < supportRaw.length; i += 1) {
    const item = oneOf(supportRaw[i], `${path}.support[${i}]`, SUPPORT);
    if (!support.includes(item)) support.push(item);
  }
  // A described day (#193): both optional, written only when present so older data reads unchanged.
  const focus = raw.focus === undefined ? undefined : muscleList(raw.focus, `${path}.focus`);
  if (focus && focus.length === 0) fail(`${path}.focus`, 'must include at least one muscle group');
  const skip = raw.skip === undefined ? undefined : muscleList(raw.skip, `${path}.skip`);
  if (focus && skip?.some((muscle) => focus.includes(muscle))) fail(`${path}.skip`, 'must not repeat a focus muscle group');
  return {
    date: string(raw.date, `${path}.date`),
    minutes: integer(raw.minutes, `${path}.minutes`, 10, 120),
    equipment,
    support,
    appliedAt: isoDate(raw.appliedAt, `${path}.appliedAt`),
    choice:
      raw.choice === undefined
        ? undefined
        : oneOf(raw.choice, `${path}.choice`, SETUPS),
    ...(focus ? { focus } : {}),
    ...(skip ? { skip } : {}),
  };
}

/** (#476) One composed week-strip day. */
function validateWeekDayPlan(value: unknown, path: string): WeekDayPlan {
  const raw = record(value, path);
  const type = oneOf(raw.type, `${path}.type`, DAY_TYPES);
  const supersets = raw.supersets === undefined ? undefined : boolean(raw.supersets, `${path}.supersets`);
  const changedByYou = raw.changedByYou === undefined ? undefined : boolean(raw.changedByYou, `${path}.changedByYou`);
  return {
    date: isoDate(raw.date, `${path}.date`),
    type,
    ...(supersets === undefined ? {} : { supersets }),
    ...(changedByYou === undefined ? {} : { changedByYou }),
  };
}

/** (#476) The stored week rotation: exactly seven days, Monday through Sunday, no more, no fewer. */
function validateWeekPlan(value: unknown, path: string): WeekPlan {
  const raw = record(value, path);
  const daysRaw = array(raw.days, `${path}.days`, 7);
  if (daysRaw.length !== 7) fail(`${path}.days`, 'must have exactly 7 days');
  const days = daysRaw.map((item, i) => validateWeekDayPlan(item, `${path}.days[${i}]`));
  return {
    weekStart: isoDate(raw.weekStart, `${path}.weekStart`),
    days,
    builtAt: isoDate(raw.builtAt, `${path}.builtAt`),
  };
}

function muscleList(value: unknown, path: string): MuscleGroup[] {
  const items = array(value, path, MUSCLES.length);
  const out: MuscleGroup[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const muscle = oneOf(items[i], `${path}[${i}]`, MUSCLES);
    if (!out.includes(muscle)) out.push(muscle);
  }
  return out;
}

const MAX_SEQ = 1_000_000;

/** (#520) A finite number in range, or undefined. */
function bodyNumber(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : undefined;
}

/** (#520) One well-formed body entry, or undefined. A bad optional measurement is dropped; the entry stays. */
function readBodyEntry(value: unknown): BodyEntry | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const weightKg = bodyNumber(raw.weightKg, BODY_LIMITS.weightKg.min, BODY_LIMITS.weightKg.max);
  if (typeof raw.id !== 'string' || raw.id.trim() === '' || typeof raw.date !== 'string') return undefined;
  if (!Number.isFinite(Date.parse(raw.date)) || weightKg === undefined) return undefined;
  const entry: BodyEntry = { id: raw.id, date: raw.date, weightKg };
  for (const key of ['waistCm', 'chestCm', 'armCm'] as const) {
    const cm = bodyNumber(raw[key], BODY_LIMITS.lengthCm.min, BODY_LIMITS.lengthCm.max);
    if (cm !== undefined) entry[key] = cm;
  }
  return entry;
}

/**
 * (#520) The body log, forgiving like the other optional fields: a weigh-in must never lock workout history behind
 * Recovery. A non-array reads as absent; a malformed entry or a repeated id is dropped and the rest load, oldest
 * first. One entry per day is kept by the save, not checked here: a phone that changed time zone may see two saves
 * on one local day, and that must still load.
 */
function readBodyLog(value: unknown): BodyEntry[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ids = new Set<string>();
  const entries: BodyEntry[] = [];
  for (const item of value.slice(0, MAX_BODY_ENTRIES)) {
    const entry = readBodyEntry(item);
    if (!entry || ids.has(entry.id)) continue;
    ids.add(entry.id);
    entries.push(entry);
  }
  return entries.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

/** (#520) A skip marker that is not a `YYYY-MM-DD` day is dropped: the check-in simply shows again. */
function readSkippedWeek(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined;
}

/** A cursor with no revision is the first slot of the current plan. */
function validateCursor(value: unknown, revision: number): { revision: number; seq: number } {
  if (value === null || value === undefined) return { revision, seq: 0 };
  const raw = record(value, 'state.programCursor');
  return {
    revision: integer(raw.revision ?? revision, 'state.programCursor.revision', 0, MAX_SEQ),
    seq: integer(raw.seq ?? 0, 'state.programCursor.seq', 0, MAX_SEQ),
  };
}

function validateSkips(value: unknown): NonNullable<AppState['slotSkips']> {
  if (value === undefined) return [];
  return array(value, 'state.slotSkips', 1000).map((item, i) => {
    const raw = record(item, `state.slotSkips[${i}]`);
    return {
      id: nonEmptyString(raw.id, `state.slotSkips[${i}].id`),
      revision: integer(raw.revision, `state.slotSkips[${i}].revision`, 0, MAX_SEQ),
      seq: integer(raw.seq, `state.slotSkips[${i}].seq`, 0, MAX_SEQ),
      slotId: nonEmptyString(raw.slotId, `state.slotSkips[${i}].slotId`),
      at: isoDate(raw.at, `state.slotSkips[${i}].at`),
    };
  });
}

function validatePlan(value: unknown, path: string): PlanDay[] {
  return array(value, path, 7).map((item, i) => {
    const raw = record(item, `${path}[${i}]`);
    const focusRaw = array(raw.focus, `${path}[${i}].focus`, MUSCLES.length);
    const focus: MuscleGroup[] = [];
    for (let j = 0; j < focusRaw.length; j += 1) {
      const muscle = oneOf(focusRaw[j], `${path}[${i}].focus[${j}]`, MUSCLES);
      if (!focus.includes(muscle)) focus.push(muscle);
    }
    if (focus.length === 0) fail(`${path}[${i}].focus`, 'must include at least one muscle group');
    return { name: nonEmptyString(raw.name, `${path}[${i}].name`), focus };
  });
}

function looksLegacy(value: unknown): boolean {
  const raw = record(value, 'state');
  const profile = raw.profile;
  if (isRecord(profile) && !('support' in profile)) return true;
  if (isRecord(raw.current) && 'workout' in raw.current) return true;
  const first = Array.isArray(raw.history) ? raw.history[0] : null;
  if (isRecord(first) && Array.isArray(first.exercises)) {
    const exercise = first.exercises[0];
    if (isRecord(exercise) && 'sets' in exercise) return true;
  }
  return false;
}

function legacySets(value: unknown, date: string, path: string): { planned: PlannedSet[]; performed: PerformedSet[] } {
  const raw = record(value, path);
  const sets = array(raw.sets ?? [], `${path}.sets`, MAX_SETS);
  const planned: PlannedSet[] = [];
  const performed: PerformedSet[] = [];
  for (let i = 0; i < sets.length; i += 1) {
    const set = record(sets[i], `${path}.sets[${i}]`);
    const weight = finiteNumber(set.weight ?? 0, `${path}.sets[${i}].weight`, MAX_WEIGHT);
    const reps = finiteNumber(set.reps ?? 0, `${path}.sets[${i}].reps`, MAX_REPS);
    const done = set.done === true;
    planned.push({ weight, reps });
    performed.push({ weight, reps, done, completedAt: done ? date : null });
  }
  return { planned, performed };
}

function migrateLegacyWorkout(
  value: unknown,
  options: { status: 'active' | 'completed'; dayIndex: number },
  path: string,
): WorkoutRecord {
  const raw = record(value, path);
  const date = isoDate(raw.date, `${path}.date`);
  const exercises = array(raw.exercises, `${path}.exercises`, MAX_EXERCISES).map((item, i) => {
    const exercise = record(item, `${path}.exercises[${i}]`);
    const sets = legacySets(exercise, date, `${path}.exercises[${i}]`);
    return {
      exerciseId: nonEmptyString(exercise.exerciseId, `${path}.exercises[${i}].exerciseId`),
      name: nonEmptyString(exercise.name, `${path}.exercises[${i}].name`),
      planned: sets.planned,
      performed: sets.performed,
    };
  });
  const allDone = exercises.every((exercise) => exercise.performed.every((set) => set.done));
  return {
    id: nonEmptyString(raw.id, `${path}.id`),
    date,
    name: nonEmptyString(raw.name, `${path}.name`),
    dayIndex: options.dayIndex,
    status: options.status,
    completedEarly: options.status === 'completed' ? !allDone : false,
    endedAt: options.status === 'completed' ? date : null,
    exercises,
  };
}

/** Convert the pre-v2 blob into the current model without touching history ids/dates. */
export function migrateLegacyState(value: unknown): AppState {
  const raw = record(value, 'state');
  const profile = raw.profile === null ? null : validateProfile({ support: [], exclusions: [], loads: {}, ...record(raw.profile, 'state.profile') }, 'state.profile');
  const plan = validatePlan(raw.plan ?? [], 'state.plan');
  const history = array(raw.history ?? [], 'state.history', MAX_HISTORY).map((item, i) =>
    migrateLegacyWorkout(item, { status: 'completed', dayIndex: 0 }, `state.history[${i}]`),
  );

  let current: WorkoutRecord | null = null;
  if (raw.current !== null && raw.current !== undefined) {
    const currentRaw = record(raw.current, 'state.current');
    const workout = 'workout' in currentRaw ? currentRaw.workout : currentRaw;
    const dayIndex = integer(currentRaw.dayIndex ?? 0, 'state.current.dayIndex', 0, 20);
    current = migrateLegacyWorkout(workout, { status: 'active', dayIndex }, 'state.current');
  }

  return { profile, plan, history, current };
}

/**
 * Validate untrusted state (stored data or an imported file). Legacy v1 data
 * is migrated, anything incompatible is rejected with a path-specific error.
 */
export function validateState(value: unknown): { ok: true; state: AppState; migrated: boolean } | { ok: false; error: string } {
  try {
    const migrated = looksLegacy(value);
    const state = normaliseState(migrated ? migrateLegacyState(value) : value);
    return { ok: true, state, migrated };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Invalid ? error.message : 'The saved data could not be validated.',
    };
  }
}

function normaliseState(value: unknown): AppState {
  const raw = record(value, 'state');
  const profile = raw.profile === null ? null : validateProfile(raw.profile, 'state.profile');
  const plan = validatePlan(raw.plan, 'state.plan');
  const history = array(raw.history, 'state.history', MAX_HISTORY).map((item, i) => {
    const workout = validateWorkout(item, `state.history[${i}]`);
    if (workout.status !== 'completed') fail(`state.history[${i}].status`, 'history can only contain completed workouts');
    return workout;
  });
  const current = raw.current === null || raw.current === undefined ? null : validateWorkout(raw.current, 'state.current');
  if (current && current.status !== 'active') fail('state.current.status', 'an active session must be active');
  const todayOverride =
    raw.todayOverride === null || raw.todayOverride === undefined
      ? null
      : validateOverride(raw.todayOverride, 'state.todayOverride');
  const planRevision =
    raw.planRevision === undefined ? 0 : integer(raw.planRevision, 'state.planRevision', 0, MAX_SEQ);
  const programCursor = validateCursor(raw.programCursor, planRevision);
  const slotSkips = validateSkips(raw.slotSkips);
  // (#225) Optional and written only when present, so older data reads unchanged.
  const lastBackupAt = raw.lastBackupAt === undefined ? undefined : isoDate(raw.lastBackupAt, 'state.lastBackupAt');
  // (#307) Same rule: optional, at most two dismissal dates.
  const installNoteDismissals =
    raw.installNoteDismissals === undefined
      ? undefined
      : array(raw.installNoteDismissals, 'state.installNoteDismissals', 2).map((value, index) =>
          isoDate(value, `state.installNoteDismissals[${index}]`),
        );
  // (#476) Optional and written only when present: absent until the split screen first composes one.
  const weekPlan =
    raw.weekPlan === undefined
      ? undefined
      : raw.weekPlan === null
        ? null
        : validateWeekPlan(raw.weekPlan, 'state.weekPlan');
  // (#520) Optional and written only when present: absent until the first weigh-in or skip.
  // Forgiving: anything malformed is dropped and the rest of the state loads.
  const bodyLog = readBodyLog(raw.bodyLog);
  const bodyPromptSkippedWeek = readSkippedWeek(raw.bodyPromptSkippedWeek);

  const ids = new Set<string>();
  for (const workout of [...history, ...(current ? [current] : [])]) {
    if (ids.has(workout.id)) fail('state', `duplicate workout id "${workout.id}"`);
    ids.add(workout.id);
  }

  return {
    profile,
    plan,
    history,
    current,
    todayOverride,
    planRevision,
    programCursor,
    slotSkips,
    ...(lastBackupAt === undefined ? {} : { lastBackupAt }),
    ...(installNoteDismissals === undefined ? {} : { installNoteDismissals }),
    ...(weekPlan === undefined ? {} : { weekPlan }),
    ...(bodyLog === undefined ? {} : { bodyLog }),
    ...(bodyPromptSkippedWeek === undefined ? {} : { bodyPromptSkippedWeek }),
  };
}

/** Parse a JSON string into validated state. Used by restore. */
export function parseState(text: string): { ok: true; state: AppState; migrated: boolean } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Not valid JSON. Nothing was changed.' };
  }
  if (isRecord(parsed) && 'state' in parsed) {
    if (parsed.app !== APP_MARKER || parsed.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, error: 'Unsupported backup app or schema version. Nothing was changed.' };
    }
    return validateState(parsed.state);
  }
  return validateState(parsed);
}
