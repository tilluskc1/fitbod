import { partnerOf } from './supersets.ts';
import type { WorkoutRecord } from '../types.ts';

/** (#557) A set's Undo shows for this long; an exercise-done Undo lasts until the lifter taps Next. */
export const UNDO_SET_MS = 8000;

/**
 * What one Log tap changed, kept in memory only: the session before and after the log, for the one
 * exercise it touched. Nothing here reaches the stored record's shape.
 */
export interface LogUndo {
  sessionId: string;
  exerciseIndex: number;
  /** 1-based, for the strip's wording. */
  setNumber: number;
  before: WorkoutRecord;
  after: WorkoutRecord;
  at: number;
  /** The log finished the exercise: no clock, Undo lasts until Next. */
  exerciseDone: boolean;
}

/** The exercise the screen holds on "Exercise done" until Next is tapped. In memory only. */
export interface DoneHold {
  sessionId: string;
  exerciseIndex: number;
}

const pending = (session: { exercises: WorkoutRecord['exercises'] }, index: number) =>
  Boolean(session.exercises[index]) && !session.exercises[index].skipped && session.exercises[index].performed.some((set) => !set.done);

/** Whether logging `setIndex` of `index` finishes it: its last open set, and in a pair the partner is finished too. */
export function completesExercise(session: WorkoutRecord, index: number, setIndex: number, pairs: [number, number][]): boolean {
  const entry = session.exercises[index];
  if (!entry || entry.performed[setIndex]?.done) return false;
  if (entry.performed.some((set, i) => i !== setIndex && !set.done)) return false;
  const partner = partnerOf(pairs, index);
  return partner === undefined || !pending(session, partner);
}

export function captureLogUndo(before: WorkoutRecord, after: WorkoutRecord, exerciseIndex: number, setIndex: number,
  at: number, exerciseDone: boolean): LogUndo | null {
  if (after === before) return null;
  return { sessionId: before.id, exerciseIndex, setNumber: setIndex + 1, before, after, at, exerciseDone };
}

/** Whole seconds left on a set's Undo; null when it has no clock. */
export function undoSecondsLeft(undo: LogUndo, now: number): number | null {
  if (undo.exerciseDone) return null;
  return Math.max(0, Math.ceil((undo.at + UNDO_SET_MS - now) / 1000));
}

const same = (a: WorkoutRecord, b: WorkoutRecord, index: number) => JSON.stringify(a.exercises[index]) === JSON.stringify(b.exercises[index]);

/** Undo is offered while its clock runs and nothing else has changed the exercise it logged. */
export function undoShows(undo: LogUndo | null, current: WorkoutRecord | null, now: number): boolean {
  if (!undo || !current || current.id !== undo.sessionId) return false;
  if (!undo.exerciseDone && now >= undo.at + UNDO_SET_MS) return false;
  return same(current, undo.after, undo.exerciseIndex);
}

/** The session with the logged exercise and the rest timer back as they were before the log, or null. */
export function undoLog(current: WorkoutRecord, undo: LogUndo): WorkoutRecord | null {
  if (current.id !== undo.sessionId || !same(current, undo.after, undo.exerciseIndex)) return null;
  const { before } = undo;
  return {
    ...current,
    exercises: current.exercises.map((entry, i) => (i === undo.exerciseIndex ? before.exercises[i] : entry)),
    restStartedAt: before.restStartedAt,
    restSeconds: before.restSeconds,
    restPausedAt: before.restPausedAt,
    restPausedMs: before.restPausedMs,
  };
}

/** The hold a log starts: only a log that finishes the exercise holds the screen. */
export function nextHold(log: {
  before: WorkoutRecord; after: WorkoutRecord; exerciseIndex: number; setIndex: number; pairs: [number, number][];
}): DoneHold | null {
  if (log.after === log.before) return null;
  return completesExercise(log.before, log.exerciseIndex, log.setIndex, log.pairs)
    ? { sessionId: log.before.id, exerciseIndex: log.exerciseIndex } : null;
}

/** A hold is live while its exercise is still fully logged in this session. */
export function holdLive(hold: DoneHold | null, session: WorkoutRecord | null): boolean {
  if (!hold || !session || session.id !== hold.sessionId) return false;
  const entry = session.exercises[hold.exerciseIndex];
  return Boolean(entry) && !entry.skipped && entry.performed.length > 0 && entry.performed.every((set) => set.done);
}

/**
 * (#557) The hold after a reload, read from the stored session (nothing new is stored): the exercise whose
 * last logged set started the rest that is still on record, when it is fully logged. null when the stored
 * rest came from another exercise, or the exercise is not finished.
 */
export function restoredHold(session: WorkoutRecord | null, pairs: [number, number][]): DoneHold | null {
  if (!session?.restStartedAt) return null;
  const index = session.exercises.findIndex((entry) => !entry.skipped && entry.performed.length > 0
    && entry.performed.every((set) => set.done)
    && entry.performed.some((set) => set.completedAt === session.restStartedAt));
  if (index < 0) return null;
  const partner = partnerOf(pairs, index);
  if (partner !== undefined && pending(session, partner)) return null;
  return { sessionId: session.id, exerciseIndex: index };
}
