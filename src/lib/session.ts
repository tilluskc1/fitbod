import type { AppState, PerformedSet, SetupChoice, WorkoutExercise, WorkoutRecord } from '../types.ts';
import { needsLoad, setUnit } from '../data/flagship.ts';
import { advanceAfterFinish } from './sequence.ts';
import { dayKey, withoutCustomDay } from './plan.ts';
import { MAX_PAUSE_MS, MAX_REPS, MAX_WEIGHT, repsCap } from './validate.ts';
import { unpair } from './supersets.ts';

function cleanNumber(value: number, fallback = 0): number {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function copyExercise(exercise: WorkoutExercise): WorkoutExercise {
  return {
    ...exercise,
    planned: exercise.planned.map((set) => ({ ...set })),
    performed: exercise.performed.map((set) => ({ ...set })),
  };
}

function copyRecord(workout: WorkoutRecord): WorkoutRecord {
  return { ...workout, exercises: workout.exercises.map(copyExercise) };
}

export function createSession(args: {
  id: string;
  name: string;
  dayIndex: number;
  slotId?: string;
  slotSeq?: number;
  planRevision?: number;
  exercises: WorkoutExercise[];
  now: string;
  durationMin?: number;
}): WorkoutRecord {
  return {
    id: args.id,
    date: args.now,
    name: args.name,
    dayIndex: args.dayIndex,
    // Only written when there is a slot to link: a record with no program
    // sequence keeps exactly the shape it always had.
    ...(args.slotId === undefined ? {} : { slotId: args.slotId }),
    ...(args.slotSeq === undefined ? {} : { slotSeq: args.slotSeq }),
    ...(args.planRevision === undefined ? {} : { planRevision: args.planRevision }),
    status: 'active',
    completedEarly: false,
    endedAt: null,
    durationMin: args.durationMin,
    pausedMs: 0,
    pausedAt: null,
    restStartedAt: null,
    restSeconds: 75,
    restPausedAt: null,
    restPausedMs: 0,
    exercises: args.exercises.map(copyExercise),
  };
}

/** Milliseconds since the session started, excluding paused time. */
export function elapsedMs(session: WorkoutRecord, nowMs: number): number {
  const started = Date.parse(session.date);
  if (Number.isNaN(started)) return 0;
  const paused = session.pausedMs ?? 0;
  const pausedAt = session.pausedAt ? Date.parse(session.pausedAt) : null;
  const currentPause = pausedAt !== null && !Number.isNaN(pausedAt) ? Math.max(0, nowMs - pausedAt) : 0;
  return Math.max(0, nowMs - started - paused - currentPause);
}


export function startRest(session: WorkoutRecord, now: string, seconds = 75): WorkoutRecord {
  const next = copyRecord(session);
  next.restStartedAt = now;
  next.restSeconds = Math.max(15, Math.min(600, Math.round(seconds)));
  next.restPausedAt = null;
  next.restPausedMs = 0;
  return next;
}

export function extendRest(session: WorkoutRecord, extraSeconds: number): WorkoutRecord {
  const next = copyRecord(session);
  next.restSeconds = Math.max(0, Math.min(900, (next.restSeconds ?? 75) + extraSeconds));
  return next;
}


/** (S15, #522) Skip rest, or start the next set once rest is over: the rest clock stops. */
export function endRest(session: WorkoutRecord): WorkoutRecord {
  if (!session.restStartedAt) return session;
  const next = copyRecord(session);
  next.restStartedAt = null;
  next.restPausedAt = null;
  next.restPausedMs = 0;
  return next;
}

/** Pause or resume only the rest countdown, not the session clock. */
export function toggleRestPause(session: WorkoutRecord, now: string): WorkoutRecord {
  if (!session.restStartedAt) return session;
  const next = copyRecord(session);
  if (next.restPausedAt) {
    const pausedFor = Math.max(0, Date.parse(now) - Date.parse(next.restPausedAt));
    // (#390) Capped at 24 h: an overnight pause must still save a record the loader accepts.
    next.restPausedMs = Math.min(MAX_PAUSE_MS, (next.restPausedMs ?? 0) + pausedFor);
    next.restPausedAt = null;
  } else {
    next.restPausedAt = now;
  }
  return next;
}

/** Seconds left on the rest clock, or 0 when idle or finished. */
export function restRemaining(session: WorkoutRecord, nowMs: number): number {
  if (!session.restStartedAt) return 0;
  const started = Date.parse(session.restStartedAt);
  if (Number.isNaN(started)) return 0;
  const pausedNow = session.pausedAt ? Math.max(0, nowMs - Date.parse(session.pausedAt)) : 0;
  const restPausedNow = session.restPausedAt
    ? Math.max(0, nowMs - Date.parse(session.restPausedAt))
    : 0;
  // A clock tick older than the log stamp must not read as negative time: the countdown starts at the rest.
  const elapsed = Math.max(0, (nowMs - started - pausedNow - (session.restPausedMs ?? 0) - restPausedNow) / 1000);
  return Math.max(0, Math.round((session.restSeconds ?? 75) - elapsed));
}

/** Mark a set done and start the rest clock in one immutable step. */
export function logSet(
  session: WorkoutRecord,
  exerciseIndex: number,
  setIndex: number,
  now: string,
  seconds = 75,
  /** (#327) false: a held jump's set logs without carrying its load into later sets; reps still carry. */
  options: { carryWeight?: boolean } = {},
): WorkoutRecord {
  const { carryWeight: carriesLoad = true } = options;
  // A repeated tap must not rewrite when a logged set was done.
  if (session.exercises[exerciseIndex]?.performed[setIndex]?.done) return session;
  let updated = updatePerformedSet(session, exerciseIndex, setIndex, { done: true }, now);
  if (updated === session) return session;
  // Carry what was just logged into the sets still to come (#182): the load into every later set with
  // no load yet, and a changed rep count into every later set still at its planned reps. A later set the
  // user already edited keeps its own value; `planned` is never touched.
  const exercise = updated.exercises[exerciseIndex];
  const logged = exercise.performed[setIndex];
  const repsChanged = logged.reps !== exercise.planned[setIndex]?.reps;
  exercise.performed.forEach((set, i) => {
    if (i <= setIndex || set.done) return;
    const patch: { weight?: number; reps?: number } = {};
    if (carriesLoad && logged.weight > 0 && set.weight === 0) patch.weight = logged.weight;
    if (repsChanged && logged.reps > 0 && set.reps === exercise.planned[i]?.reps) patch.reps = logged.reps;
    if (patch.weight !== undefined || patch.reps !== undefined) updated = updatePerformedSet(updated, exerciseIndex, i, patch, now);
  });
  return startRest(updated, now, seconds);
}

/** The later sets that follow an edited set, per field (#306). */
export interface Followers {
  weight: number[];
  reps: number[];
}

/** What an edit carried (#306): the later sets it changed and their values before, for Undo. */
export interface CarryResult {
  session: WorkoutRecord;
  carried: number[];
  previous: { index: number; weight: number; reps: number }[];
  /** Which sets followed, so the rest of a keystroke burst moves the same sets and no others. */
  followers?: Followers;
}

/**
 * Edit one set and carry the change forward (#306). A later set not yet logged takes the new weight
 * (or reps) when it was following: it held the edited set's value when the edit (or keystroke burst)
 * began. A set the lifter changed by hand to anything else keeps it, even if a keystroke passes through
 * its value, and so does a set an Undo put back (it no longer matches). Logged sets, `planned` and the done state
 * are never touched. No stored flag: the rule reads the same after a reload.
 */
export function editSet(
  session: WorkoutRecord,
  exerciseIndex: number,
  setIndex: number,
  patch: Partial<PerformedSet>,
  now: string,
  /** A burst's followers, fixed at its first keystroke; omitted, they are read from this edit. */
  fixed?: Followers,
  stepped = false,
): CarryResult {
  const before = session.exercises[exerciseIndex]?.performed[setIndex];
  const edited = updatePerformedSet(session, exerciseIndex, setIndex, patch, now, stepped ? 'step' : 'entry');
  const none = { weight: [], reps: [] };
  if (!before || edited === session) return { session, carried: [], previous: [], followers: fixed ?? none };
  const after = edited.exercises[exerciseIndex].performed[setIndex];
  const weightMoved = Math.abs(after.weight - before.weight) > 1e-9;
  const repsMoved = after.reps !== before.reps;
  const later = edited.exercises[exerciseIndex].performed
    .map((set, i) => ({ set, i }))
    .filter(({ set, i }) => i > setIndex && !set.done);
  const followers: Followers = fixed ?? {
    weight: later.filter(({ set }) => Math.abs(set.weight - before.weight) < 1e-9).map(({ i }) => i),
    reps: later.filter(({ set }) => set.reps === before.reps).map(({ i }) => i),
  };
  const follows: Partial<PerformedSet>[] = edited.exercises[exerciseIndex].performed.map((set, i) => {
    if (i <= setIndex || set.done) return {};
    return {
      // A cleared field (0) carries nothing: the prefills wait for the first typed value.
      ...(weightMoved && after.weight > 0 && followers.weight.includes(i) ? { weight: after.weight } : {}),
      ...(repsMoved && after.reps > 0 && followers.reps.includes(i) ? { reps: after.reps } : {}),
    };
  });
  return { ...applyToSets(edited, exerciseIndex, follows, now), followers };
}

/** "Set all remaining sets to…" (#306): every set not yet logged takes this weight and these reps. */
export function setRemaining(
  session: WorkoutRecord,
  exerciseIndex: number,
  value: { weight: number; reps: number },
  now: string,
): CarryResult {
  const exercise = session.exercises[exerciseIndex];
  if (!exercise) return { session, carried: [], previous: [] };
  return applyToSets(session, exerciseIndex, exercise.performed.map((set) => (set.done ? {} : { ...value })), now);
}

/**
 * (#327) "Apply to all" after a held jump: the sets that followed the typed one, not yet logged, take
 * its weight, as the carry would have done (#309).
 */
export function carryWeight(
  session: WorkoutRecord,
  exerciseIndex: number,
  indices: number[],
  weight: number,
  now: string,
): CarryResult {
  const exercise = session.exercises[exerciseIndex];
  if (!exercise) return { session, carried: [], previous: [] };
  return applyToSets(session, exerciseIndex, exercise.performed.map((set, i) => (!set.done && indices.includes(i) ? { weight } : {})), now);
}

function applyToSets(
  session: WorkoutRecord,
  exerciseIndex: number,
  patches: Partial<PerformedSet>[],
  now: string,
): CarryResult {
  let next = session;
  const carried: number[] = [];
  const previous: CarryResult['previous'] = [];
  patches.forEach((patch, i) => {
    if (patch.weight === undefined && patch.reps === undefined) return;
    const set = next.exercises[exerciseIndex].performed[i];
    const changed = updatePerformedSet(next, exerciseIndex, i, patch, now);
    const out = changed.exercises[exerciseIndex].performed[i];
    if (changed === next || (out.weight === set.weight && out.reps === set.reps)) return;
    previous.push({ index: i, weight: set.weight, reps: set.reps });
    carried.push(i);
    next = changed;
  });
  return { session: next, carried, previous };
}

/**
 * Undo a carry: the listed sets return to their earlier values unless they were logged since.
 * `edited`: a logged set the edit itself changed (#309); it returns to its earlier values too.
 */
export function undoCarry(
  session: WorkoutRecord,
  exerciseIndex: number,
  exerciseId: string,
  previous: CarryResult['previous'],
  now: string,
  edited?: CarryResult['previous'][number],
): WorkoutRecord {
  if (session.exercises[exerciseIndex]?.exerciseId !== exerciseId) return session;
  let next = session;
  if (edited && next.exercises[exerciseIndex].performed[edited.index]?.done) {
    next = updatePerformedSet(next, exerciseIndex, edited.index, { weight: edited.weight, reps: edited.reps }, now, 'restore');
  }
  for (const { index, weight, reps } of previous) {
    if (next.exercises[exerciseIndex].performed[index]?.done === false) {
      next = updatePerformedSet(next, exerciseIndex, index, { weight, reps }, now, 'restore');
    }
  }
  return next;
}

/**
 * A refused or emptied keystroke ends what its burst did (#309 review 2): every set the burst carried
 * returns to exactly what Undo would put back, and the edited set takes `target` (the value it held when
 * the burst began, or 0 for an emptied cell not yet logged). Nothing is left holding a load the screen
 * calls "not saved".
 */
export function revertBurst(
  session: WorkoutRecord,
  exerciseIndex: number,
  exerciseId: string,
  setIndex: number,
  target: Partial<Pick<PerformedSet, 'weight' | 'reps'>>,
  previous: CarryResult['previous'],
  now: string,
): WorkoutRecord {
  if (session.exercises[exerciseIndex]?.exerciseId !== exerciseId) return session;
  const restored = undoCarry(session, exerciseIndex, exerciseId, previous, now);
  return updatePerformedSet(restored, exerciseIndex, setIndex, target, now, 'restore');
}

/**
 * (S15, #522 review 1) Cancel on the edit card: the logged set takes back exactly what it held when the
 * card opened (weight and reps), and every set not yet logged takes back what it held then, so nothing
 * the edit carried stays. No jump check, no carry: a plain restore. `opened` lists the sets not yet
 * logged when the card opened; a set logged since keeps its value.
 */
export function cancelEdit(
  session: WorkoutRecord,
  exerciseIndex: number,
  exerciseId: string,
  setIndex: number,
  from: Pick<PerformedSet, 'weight' | 'reps'>,
  opened: CarryResult['previous'],
  now: string,
): WorkoutRecord {
  if (session.exercises[exerciseIndex]?.exerciseId !== exerciseId) return session;
  const sets = session.exercises[exerciseIndex].performed;
  const differs = (index: number, value: Pick<PerformedSet, 'weight' | 'reps'>) =>
    sets[index] !== undefined && (Math.abs(sets[index].weight - value.weight) > 1e-9 || sets[index].reps !== value.reps);
  let next = undoCarry(session, exerciseIndex, exerciseId, opened.filter((p) => p.index !== setIndex && differs(p.index, p)), now);
  if (differs(setIndex, from)) next = updatePerformedSet(next, exerciseIndex, setIndex, from, now, 'restore');
  return next;
}

/** Confirming the first weight applies it to every set of the exercise not yet logged. */
export function confirmWeight(
  session: WorkoutRecord,
  exerciseIndex: number,
  weight: number,
  now: string,
): WorkoutRecord {
  let next = session;
  session.exercises[exerciseIndex]?.performed.forEach((set, i) => {
    if (!set.done) next = updatePerformedSet(next, exerciseIndex, i, { weight }, now);
  });
  return next;
}

export function updatePerformedSet(
  session: WorkoutRecord,
  exerciseIndex: number,
  setIndex: number,
  patch: Partial<PerformedSet>,
  now: string,
  repEdit: 'entry' | 'step' | 'restore' = 'entry',
): WorkoutRecord {
  const exercise = session.exercises[exerciseIndex];
  const current = exercise?.performed[setIndex];
  if (!current) return session;
  // #103: a logged loaded set at weight 0 reads as "no load" yet drives progression; log, edit and correction all land here.
  // A load or reps the loader would reject is never stored, so a reload cannot lock the app (#101, #109);
  // the #103 check sees the load that stays.
  const weight = patch.weight === undefined || patch.weight > MAX_WEIGHT ? current.weight : cleanNumber(patch.weight);
  const done = patch.done ?? current.done;
  if (done && weight <= 0 && (patch.weight !== undefined || patch.done) && needsLoad(exercise.exerciseId)) return session;
  const reps = patch.reps;
  const cap = repsCap(setUnit(exercise.exerciseId) === 'seconds');
  // Undo restores a stored value. A minus tap can lower a legacy count while it is still above the cap.
  const legacyCap = repEdit === 'restore' ? MAX_REPS : repEdit === 'step' ? Math.max(cap, current.reps - 1) : cap;
  const validReps = reps !== undefined && reps >= 0 && reps <= legacyCap &&
    (repEdit === 'restore' || (Number.isInteger(reps) && (!done || reps > 0)));
  const nextReps = validReps ? reps : current.reps;
  if (patch.done && nextReps <= 0) return session;
  const next = copyRecord(session);
  const set = next.exercises[exerciseIndex].performed[setIndex];
  set.weight = weight;
  set.reps = nextReps;
  if (patch.done !== undefined) {
    set.done = patch.done;
    if (patch.done) set.completedAt = patch.completedAt ?? now;
    else set.completedAt = null;
  } else if (patch.completedAt !== undefined) {
    set.completedAt = patch.completedAt;
  }
  return next;
}

export function addPerformedSet(session: WorkoutRecord, exerciseIndex: number): WorkoutRecord {
  if (!session.exercises[exerciseIndex]) return session;
  const next = copyRecord(session);
  const exercise = next.exercises[exerciseIndex];
  const lastPlanned = exercise.planned[exercise.planned.length - 1] ?? { weight: 0, reps: 10 };
  const lastPerformed = exercise.performed[exercise.performed.length - 1];
  exercise.planned.push({ ...lastPlanned });
  exercise.performed.push({
    weight: lastPerformed?.weight ?? lastPlanned.weight,
    reps: lastPerformed?.reps ?? lastPlanned.reps,
    done: false,
    completedAt: null,
  });
  return next;
}

export function removePerformedSet(
  session: WorkoutRecord,
  exerciseIndex: number,
  setIndex: number,
): WorkoutRecord {
  const exercise = session.exercises[exerciseIndex];
  if (!exercise || exercise.planned.length <= 1 || !exercise.performed[setIndex]) return session;
  const next = copyRecord(session);
  next.exercises[exerciseIndex].planned.splice(setIndex, 1);
  next.exercises[exerciseIndex].performed.splice(setIndex, 1);
  return next;
}

/**
 * What the UI proposes for the remaining work. Loads come from the
 * replacement's own prescription or history, never from the exercise it
 * replaces; with no history the weight is 0 so nothing is invented.
 */
export interface SwapCandidate {
  exerciseId: string;
  name: string;
  weight: number;
  reps: number;
}

/**
 * The latest set actually completed for an exercise in the still-open
 * session, across every segment a swap may have split it into. Same variant
 * only: the recorded values never cross to another exercise.
 */
export function latestDoneSet(
  session: WorkoutRecord,
  exerciseId: string,
): { weight: number; reps: number } | null {
  let latest: { weight: number; reps: number } | null = null;
  for (const exercise of session.exercises) {
    if (exercise.exerciseId !== exerciseId) continue;
    for (const set of exercise.performed) {
      if (set.done) latest = { weight: set.weight, reps: set.reps };
    }
  }
  return latest;
}

/**
 * The exercise with work still to log: the first one that is neither skipped
 * nor fully completed. `-1` means nothing is left to log today, which the
 * trainer shows as an honest review state rather than a silent next exercise.
 */
export function pendingExerciseIndex(session: WorkoutRecord): number {
  return session.exercises.findIndex(
    (exercise) => !exercise.skipped && exercise.performed.some((set) => !set.done),
  );
}

/**
 * Skip one exercise's pending work for this session. Only the marker changes:
 * no set is marked done, no planned set is removed, no target is reduced, and
 * completed sets keep their values and timestamps. Calling it twice, or on an
 * exercise with nothing pending, returns the session unchanged, so a repeated
 * click or a stale callback cannot touch logged work.
 */
export function skipExercise(session: WorkoutRecord, exerciseIndex: number): WorkoutRecord {
  const exercise = session.exercises[exerciseIndex];
  if (!exercise || exercise.skipped) return session;
  if (!exercise.performed.some((set) => !set.done)) return session;
  const next = copyRecord(session);
  // (#88) A skipped half sends its partner straight; Return brings it back straight too.
  next.exercises = unpair(next.exercises, exerciseIndex);
  next.exercises[exerciseIndex].skipped = true;
  // A skipped exercise ends its rest, so no end-of-rest cue follows.
  next.restStartedAt = null;
  next.restPausedAt = null;
  return next;
}

/**
 * Bring a skipped exercise back, restoring exactly the sets that were pending.
 * Nothing is re-prescribed and no other logged work is touched.
 */
export function unskipExercise(session: WorkoutRecord, exerciseIndex: number): WorkoutRecord {
  const exercise = session.exercises[exerciseIndex];
  if (!exercise || !exercise.skipped) return session;
  const next = copyRecord(session);
  delete next.exercises[exerciseIndex].skipped;
  return next;
}

/**
 * (#557) Add back a skipped exercise: it goes to the end of today's list with its sets untouched, so the
 * exercise on screen does not change under the lifter's thumb. A skip dissolves a pair, so it always returns
 * straight. The last one keeps its place.
 */
export function addBackExercise(session: WorkoutRecord, exerciseIndex: number): WorkoutRecord {
  const exercise = session.exercises[exerciseIndex];
  if (!exercise || !exercise.skipped) return session;
  const restored = unskipExercise(session, exerciseIndex);
  if (exerciseIndex === session.exercises.length - 1) return restored;
  const [entry] = restored.exercises.splice(exerciseIndex, 1);
  restored.exercises.push(entry);
  return restored;
}

/**
 * Swap one exercise's remaining work. Completed sets stay under their original
 * exercise with their values and completion timestamps, exactly once; the
 * replacement inherits exactly the pending working-set budget, never its own
 * default set count. An exercise with nothing pending is returned unchanged,
 * so a stale swap callback cannot overwrite a set logged while the sheet was
 * open.
 *
 * Both split segments carry the slot's original prescribed set count, so
 * progression judges the original requirement instead of the shrunken
 * remainder: swapping away unfinished sets must not earn a load increase.
 * The replacement also carries `swappedFrom` (#247): it is judged on the sets
 * the slot still owed, so logging them all finishes it.
 */
export function swapPendingExercise(
  session: WorkoutRecord,
  exerciseIndex: number,
  candidate: SwapCandidate,
): WorkoutRecord {
  const original = session.exercises[exerciseIndex];
  if (!original) return session;
  const pending = original.performed.filter((set) => !set.done);
  if (pending.length === 0) return session;
  const slotRequirement = original.originalPlannedSets ?? Math.max(1, original.planned.length);

  const keptIndices: number[] = [];
  original.performed.forEach((set, setIndex) => {
    if (set.done) keptIndices.push(setIndex);
  });

  // (#88) Neither the done half nor the replacement keeps the pair, and the partner goes straight.
  const next = copyRecord(session);
  next.exercises = unpair(next.exercises, exerciseIndex);
  const originalEntry: WorkoutExercise | null
    = keptIndices.length > 0
      ? {
          exerciseId: original.exerciseId,
          name: original.name,
          originalPlannedSets: slotRequirement,
          // (#247) A replacement split again keeps the link it was swapped in with.
          ...(original.swappedFrom ? { swappedFrom: { ...original.swappedFrom } } : {}),
          ...(original.setup ? { setup: original.setup } : {}),
          // (#372) The note stays with the exercise it was written on; the replacement starts without one.
          ...(original.note ? { note: original.note } : {}),
          planned: keptIndices.map((setIndex) => original.planned[setIndex]),
          performed: keptIndices.map((setIndex) => original.performed[setIndex]),
        }
      : null;

  const plannedSets = Array.from({ length: pending.length }, () => ({
    weight: candidate.weight,
    reps: candidate.reps,
  }));
  const replacement: WorkoutExercise = {
    exerciseId: candidate.exerciseId,
    name: candidate.name,
    originalPlannedSets: slotRequirement,
    // (#247) The explicit link: which entry this took over, and the sets the slot still owed.
    // A replacement swapped again links to the exercise its own link names, so the link always names the slot's.
    swappedFrom: { exerciseId: original.swappedFrom?.exerciseId ?? original.exerciseId, owedSets: pending.length },
    // A swap runs on the same setup as the sets it replaces (#188).
    ...(original.setup ? { setup: original.setup } : {}),
    planned: plannedSets,
    performed: plannedSets.map((set) => ({
      weight: set.weight,
      reps: set.reps,
      done: false,
      completedAt: null,
    })),
  };

  if (originalEntry) next.exercises.splice(exerciseIndex, 1, originalEntry, replacement);
  else next.exercises.splice(exerciseIndex, 1, replacement);
  return next;
}

export interface SessionProgress {
  total: number;
  done: number;
  /** Pending sets on exercises the user skipped today. */
  skipped: number;
  /** Pending sets still on offer, including a session finished early. */
  pending: number;
  volume: number;
  /** Every set logged. Skipped work means this stays false, honestly. */
  complete: boolean;
}

export function sessionProgress(session: WorkoutRecord): SessionProgress {
  let total = 0;
  let done = 0;
  let skipped = 0;
  let pending = 0;
  let volume = 0;
  for (const exercise of session.exercises) {
    for (const set of exercise.performed) {
      total += 1;
      if (set.done) {
        done += 1;
        volume += set.weight * set.reps;
      } else if (exercise.skipped) {
        skipped += 1;
      } else {
        pending += 1;
      }
    }
  }
  return { total, done, skipped, pending, volume, complete: total > 0 && done === total };
}

/**
 * Turning a session into a completed record is idempotent at the state level:
 * `applyFinish` only accepts the currently active session id, and only
 * prepends history when that id is not already present.
 */
export function completeSession(
  session: WorkoutRecord,
  options: { early: boolean; now: string; endedAt?: string },
): WorkoutRecord {
  const next = copyRecord(session);
  const progress = sessionProgress(next);
  next.status = 'completed';
  next.endedAt = options.endedAt ?? options.now;
  next.completedEarly = options.early || !progress.complete;
  for (const exercise of next.exercises) {
    for (const set of exercise.performed) {
      if (set.done && !set.completedAt) set.completedAt = options.now;
    }
  }
  return next;
}

export function applyFinish(
  state: AppState,
  sessionId: string,
  options: { early: boolean; now: string; endedAt?: string },
): AppState {
  if (!state.current || state.current.id !== sessionId) return state;
  const completed = completeSession(state.current, options);
  const alreadyStored = state.history.some((workout) => workout.id === completed.id);
  const next: AppState = {
    ...state,
    history: alreadyStored ? state.history : [completed, ...state.history],
    current: null,
  };
  // Explicit completion with work advances the program sequence exactly once. A described
  // day (#193) has no slot link, so it moves nothing; Today goes back to the planned day.
  return completed.slotSeq === undefined ? withoutCustomDay(next) : advanceAfterFinish(next, completed);
}

export function applyCancel(state: AppState, sessionId: string): AppState {
  if (!state.current || state.current.id !== sessionId) return state;
  return { ...state, current: null };
}

export function applyCorrection(
  state: AppState,
  workoutId: string,
  exerciseIndex: number,
  setIndex: number,
  patch: Partial<PerformedSet>,
  now: string,
): AppState {
  const workout = state.history.find((item) => item.id === workoutId);
  if (!workout) return state;
  const corrected = updatePerformedSet(workout, exerciseIndex, setIndex, patch, now);
  if (corrected === workout) return state;
  return {
    ...state,
    history: state.history.map((item) => (item.id === workoutId ? corrected : item)),
  };
}

/* ------------------------------------------------------------------------------------------------
 * (#430) Active, suspended, expired. Derived on read from timestamps, never stored: status stays
 * `active` until a finish or an expiry save. Every function takes the clock as an argument.
 * ---------------------------------------------------------------------------------------------- */

/** Ten minutes without a real action (after any running rest's planned end) suspends a workout. */
export const SUSPEND_AFTER_MS = 10 * 60_000;
/** Six hours idle, or idle past local midnight, expires it into history. */
export const EXPIRE_AFTER_MS = 6 * 60 * 60_000;
/** Activity more than this far in the future (a clock change) reads as suspended and never expires. */
export const FUTURE_SLACK_MS = 5 * 60_000;

export type IdleState = 'active' | 'suspended' | 'expired';

function stampMs(value: string | null | undefined): number {
  return value ? Date.parse(value) : Number.NaN;
}

/**
 * When the lifter last did something real. `lastActiveAt` wins when present; older records derive it
 * from the latest done set, the rest start and the start date. NaN when nothing parses.
 */
export function lastActiveMs(workout: WorkoutRecord): number {
  const stamped = stampMs(workout.lastActiveAt);
  if (Number.isFinite(stamped)) return stamped;
  let best = Number.NaN;
  const consider = (ms: number) => {
    if (Number.isFinite(ms) && !(ms <= best)) best = ms;
  };
  consider(stampMs(workout.date));
  consider(stampMs(workout.restStartedAt));
  for (const exercise of workout.exercises) {
    for (const set of exercise.performed) if (set.done) consider(stampMs(set.completedAt));
  }
  return best;
}

/** Last activity, pushed to the planned end of a running, unpaused rest: resting is not idling. */
export function idleFromMs(workout: WorkoutRecord): number {
  const last = lastActiveMs(workout);
  const restStart = stampMs(workout.restStartedAt);
  if (Number.isFinite(restStart) && !workout.restPausedAt) {
    const plannedEnd = restStart + (workout.restSeconds ?? 75) * 1000 + (workout.restPausedMs ?? 0);
    if (Number.isFinite(plannedEnd) && !(plannedEnd <= last)) return plannedEnd;
  }
  return last;
}

export function idleState(workout: WorkoutRecord, nowMs: number): IdleState {
  const from = idleFromMs(workout);
  if (!Number.isFinite(from) || !Number.isFinite(nowMs)) return 'suspended';
  const idle = nowMs - from;
  if (idle < -FUTURE_SLACK_MS) return 'suspended';
  if (idle < SUSPEND_AFTER_MS) return 'active';
  if (idle >= EXPIRE_AFTER_MS || dayKey(new Date(from)) !== dayKey(new Date(nowMs))) return 'expired';
  return 'suspended';
}

/**
 * The end time a save writes: last activity, never later than now and never before the start, so
 * duration, recap and recovery leave out the time away.
 */
export function lastActiveIso(workout: WorkoutRecord, nowMs: number): string {
  const started = stampMs(workout.date);
  let at = lastActiveMs(workout);
  if (!Number.isFinite(at)) at = nowMs;
  if (Number.isFinite(nowMs)) at = Math.min(at, nowMs);
  if (Number.isFinite(started)) at = Math.max(at, started);
  return new Date(at).toISOString();
}

/** Stamp a real action with the clock of the update that made it. */
export function touch(workout: WorkoutRecord, now: string): WorkoutRecord {
  return { ...workout, lastActiveAt: now };
}

/**
 * (#430) A Resume tap, held in memory until the first real action. Opening the workout writes nothing, so
 * opening and closing it without acting leaves it suspended. `gapMs` is the time away up to the tap.
 */
export interface PendingResume {
  id: string;
  atMs: number;
  gapMs: number;
}

/** The pending Resume for a tap at `nowMs`, or null when the workout is still active (no time away). */
export function pendingResumeFor(workout: WorkoutRecord, nowMs: number): PendingResume | null {
  if (idleState(workout, nowMs) === 'active') return null;
  const gap = nowMs - idleFromMs(workout);
  return { id: workout.id, atMs: nowMs, gapMs: Number.isFinite(gap) && gap > 0 ? gap : 0 };
}

/** The Resume still waits on its first action: same workout, and nothing stamped since the tap. */
function resumeWaiting(workout: WorkoutRecord, pending: PendingResume | null | undefined): pending is PendingResume {
  return Boolean(pending && pending.id === workout.id && !(lastActiveMs(workout) >= pending.atMs));
}

/** The time away of a waiting Resume added to `pausedMs`, capped so the loader keeps it. */
export function withResumeGap(workout: WorkoutRecord, pending: PendingResume | null | undefined): WorkoutRecord {
  if (!resumeWaiting(workout, pending)) return workout;
  return { ...workout, pausedMs: Math.min(MAX_PAUSE_MS, (workout.pausedMs ?? 0) + pending.gapMs) };
}

/**
 * What the logger shows after a Resume tap with no action yet: the clock leaves the time away out and the
 * workout reads active from the tap. Display only; never stored.
 */
export function resumedView(workout: WorkoutRecord, pending: PendingResume | null | undefined): WorkoutRecord {
  if (!resumeWaiting(workout, pending)) return workout;
  return { ...withResumeGap(workout, pending), lastActiveAt: new Date(pending.atMs).toISOString() };
}

/**
 * Wrap a state update caused by a real action: when it changed the same open workout, stamp it. The first
 * action after a Resume tap also books that Resume's time away into `pausedMs` (once: the stamp it writes
 * is later than the tap). Ticks, views, Ask and Preview never pass through here, so they never write.
 */
export function withActivity(prev: AppState, next: AppState, now: string, pending?: PendingResume | null): AppState {
  const before = prev.current;
  const after = next.current;
  if (!before || !after || before.id !== after.id || before === after) return next;
  const booked = resumeWaiting(before, pending)
    ? { ...after, pausedMs: Math.min(MAX_PAUSE_MS, (after.pausedMs ?? 0) + pending.gapMs) }
    : after;
  return { ...next, current: touch(booked, now) };
}

/**
 * An explicit Resume committed at once: time away (from idle start to now) goes into `pausedMs`, capped so
 * the loader keeps it, so elapsed time, recap and totals exclude it. An active workout only gets the stamp.
 * The app defers this to the first action (`pendingResumeFor` + `withActivity`); the sum is the same.
 */
export function resumeSession(workout: WorkoutRecord, nowMs: number): WorkoutRecord {
  let pausedMs = workout.pausedMs ?? 0;
  if (idleState(workout, nowMs) !== 'active') {
    const gap = nowMs - idleFromMs(workout);
    if (Number.isFinite(gap) && gap > 0) pausedMs = Math.min(MAX_PAUSE_MS, pausedMs + gap);
  }
  return { ...workout, pausedMs, lastActiveAt: new Date(nowMs).toISOString() };
}

/** Any exercise carries the lifter's own note. */
export function hasNotes(workout: WorkoutRecord): boolean {
  return workout.exercises.some((exercise) => typeof exercise.note === 'string' && exercise.note.trim() !== '');
}

/**
 * The expiry save path (D1). Not `completeSession`: no `completedAt` is stamped, so every set stays
 * byte-identical, and `endedAt` is last activity. Completed early unless every set was done.
 */
export function closeAsSaved(workout: WorkoutRecord, nowMs: number): WorkoutRecord {
  return {
    ...workout,
    status: 'completed',
    completedEarly: !sessionProgress(workout).complete,
    endedAt: lastActiveIso(workout, nowMs),
  };
}

export type ExpiryOutcome = 'saved' | 'closed' | 'cancelled' | 'already-saved';

/**
 * Expire the open workout when its time is up. Never advances the plan. Idempotent by id: a workout
 * another tab already saved just leaves `current`. Null when nothing changes (not expired, or empty with
 * notes and still the same local day as its last activity).
 */
export function expireOpenWorkout(
  state: AppState,
  nowMs: number,
): { state: AppState; outcome: ExpiryOutcome; sets: number } | null {
  const workout = state.current;
  if (!workout) return null;
  if (state.history.some((item) => item.id === workout.id)) {
    return { state: { ...state, current: null }, outcome: 'already-saved', sets: 0 };
  }
  if (idleState(workout, nowMs) !== 'expired') return null;
  const sets = sessionProgress(workout).done;
  if (sets > 0) {
    return {
      state: { ...state, history: [closeAsSaved(workout, nowMs), ...state.history], current: null },
      outcome: 'saved',
      sets,
    };
  }
  if (!hasNotes(workout)) return { state: { ...state, current: null }, outcome: 'cancelled', sets: 0 };
  // Empty with notes (D4): stays offered until local midnight, counted from its last activity.
  const last = lastActiveMs(workout);
  if (Number.isFinite(last) && dayKey(new Date(last)) === dayKey(new Date(nowMs))) return null;
  return { state: { ...state, current: null }, outcome: 'closed', sets: 0 };
}

/** The plan link a new session carries (`slotLinkFor`). */
export interface SlotLink {
  slotId?: string;
  slotSeq?: number;
  planRevision?: number;
}

/**
 * (#430, ruling 4a) Starting the workout that is already open just resumes it: same name, same length and
 * same setup under the same plan, and either the same plan slot or, for a described day (no slot on either
 * side), the same movements. A described day is not keyed by today's override, because Switch and Short
 * on time write the override before Start; the movements are what the person would actually train. A
 * different slot, a planned day against a described one, other movements, another length or other gear is
 * a different workout and reaches the start-conflict sheet (whose Back resumes without a write).
 */
export function isSameWorkout(
  open: WorkoutRecord,
  link: SlotLink,
  next: { name: string; minutes: number; setup?: SetupChoice; exerciseIds?: readonly string[] },
): boolean {
  if (open.planRevision !== link.planRevision) return false;
  if (open.slotSeq === undefined || link.slotSeq === undefined) {
    if (open.slotSeq !== undefined || link.slotSeq !== undefined) return false;
    if (!sameIds(open.exercises.map((exercise) => exercise.exerciseId), next.exerciseIds)) return false;
  } else if (open.slotSeq !== link.slotSeq) return false;
  if (open.name !== next.name) return false;
  if (open.durationMin !== undefined && open.durationMin !== next.minutes) return false;
  const openSetup = open.exercises.find((exercise) => exercise.setup)?.setup ?? 'home';
  return openSetup === (next.setup ?? 'home');
}

function sameIds(a: readonly string[], b: readonly string[] | undefined): boolean {
  if (!b || a.length === 0 || a.length !== b.length) return false;
  const right = new Set(b);
  return new Set(a).size === right.size && a.every((id) => right.has(id));
}

/**
 * (#430) Save-and-start: when the new workout is the same plan slot the saved one just advanced past, it
 * starts unlinked (plan revision only), so the plan can never advance twice for one slot.
 */
export function unlinkedIfSameSlot(link: SlotLink, open: WorkoutRecord): SlotLink {
  if (link.slotSeq === undefined || open.slotSeq === undefined) return link;
  if (link.slotSeq !== open.slotSeq || link.planRevision !== open.planRevision) return link;
  return link.planRevision === undefined ? {} : { planRevision: link.planRevision };
}

/**
 * (#430) The user's own Save (row `...`, Finish from Ask, Save-and-start): the normal finish, which
 * advances the plan once, with the end time set to last activity so time away is left out.
 */
export function saveOpenWorkout(state: AppState, sessionId: string, nowMs: number): AppState {
  const open = state.current;
  if (!open || open.id !== sessionId) return state;
  return applyFinish(state, sessionId, {
    early: false,
    now: new Date(nowMs).toISOString(),
    endedAt: lastActiveIso(open, nowMs),
  });
}

/**
 * (#430) The app's Save. From the menu (`atLastActivity`) it ends at last activity, which already leaves
 * the time away out, so a waiting Resume adds nothing. The logger's Finish ends now, so a Resume's time
 * away not yet booked goes into `pausedMs` first. Never both: time away is subtracted once.
 */
export function finishOpenWorkout(
  state: AppState,
  sessionId: string,
  nowMs: number,
  options: { atLastActivity: boolean; early: boolean; pending?: PendingResume | null },
): AppState {
  if (options.atLastActivity) return saveOpenWorkout(state, sessionId, nowMs);
  const booked = state.current?.id === sessionId
    ? { ...state, current: withResumeGap(state.current, options.pending) }
    : state;
  return applyFinish(booked, sessionId, { early: options.early, now: new Date(nowMs).toISOString() });
}
