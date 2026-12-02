import type { DayType, MuscleGroup, WeekDayPlan, WeekPlan, WorkoutRecord } from '../types.ts';
import { PRESET_MUSCLES } from './areas.ts';
import { musclesWorked } from './recovery.ts';
import { dayKey } from './plan.ts';
import { daysSinceTrained } from './muscleStatus.ts';

/** (#476) The split screen's five day-type chips, matching `DayType` exactly. */
export const DAY_TYPES: DayType[] = ['Upper', 'Lower', 'Full', 'Rest', 'Abs'];

export const DAY_TYPE_SHORT: Record<DayType, string> = {
  Upper: 'U',
  Lower: 'L',
  Full: 'F',
  Rest: 'R',
  Abs: 'A',
};

/**
 * (#476) The muscles each day type trains, reusing `areas.ts`'s existing preset taxonomy rather
 * than inventing a second one: Upper/Lower/Full read straight off `PRESET_MUSCLES`. Abs is Core
 * alone; Rest trains nothing.
 */
export const DAY_TYPE_MUSCLES: Record<DayType, MuscleGroup[]> = {
  Upper: PRESET_MUSCLES.Upper,
  Lower: PRESET_MUSCLES.Lower,
  Full: PRESET_MUSCLES['Full body'],
  Abs: ['Core'],
  Rest: [],
};

/**
 * (#476) The default Monday-through-Sunday rotation a week starts from before history adjusts it:
 * Upper/Lower alternate so no two training days in a row share a main muscle group, a Full day
 * closes the week's hardest stretch, two Rest days. The issue's own text names only the 5 day-type
 * labels as the real spec; this is one internally consistent, testable template, not a literal
 * read of the mockup's illustrative week.
 */
export const BASE_WEEK: DayType[] = ['Upper', 'Lower', 'Rest', 'Upper', 'Lower', 'Full', 'Rest'];

/** Once Core has gone this many calendar days without training (or has never trained), the composer adds an Abs day. */
export const CORE_IDLE_DAYS = 7;

/** The Monday, in local time, of the week holding `now`. */
function mondayOf(now: Date): Date {
  const day = now.getDay(); // 0 = Sunday .. 6 = Saturday
  const diff = (day + 6) % 7; // days back to Monday
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff);
}

/** Which day type a muscle set best matches, by overlap count; Rest never matches real training, and nothing worked matches nothing. */
function bestDayType(worked: ReadonlySet<MuscleGroup> | MuscleGroup[]): DayType | null {
  const set = worked instanceof Set ? worked : new Set(worked);
  if (set.size === 0) return null;
  let best: DayType | null = null;
  let bestScore = 0;
  for (const type of DAY_TYPES) {
    if (type === 'Rest') continue;
    const score = DAY_TYPE_MUSCLES[type].filter((muscle) => set.has(muscle)).length;
    if (score > bestScore) {
      bestScore = score;
      best = type;
    }
  }
  return best;
}

/** The day type of the most recently completed session at or before `now`, by muscle overlap; null with no matching history. */
function lastTrainedType(history: WorkoutRecord[], now: Date): DayType | null {
  let latest: { at: number; type: DayType } | null = null;
  for (const record of history) {
    if (record.status !== 'completed') continue;
    const ended = Date.parse(record.endedAt ?? '');
    const at = Number.isNaN(ended) ? Date.parse(record.date) : ended;
    if (Number.isNaN(at) || at > now.getTime()) continue;
    const type = bestDayType(musclesWorked(record));
    if (!type) continue;
    if (!latest || at > latest.at) latest = { at, type };
  }
  return latest?.type ?? null;
}

/**
 * (#476) Swap Monday away from repeating the type of the last real session before this week (the
 * rotation's own seam; lesson 14's `fresherDay` is the closest existing precedent for "don't repeat
 * what was just trained"). Only Monday needs this: every day after it inside `BASE_WEEK` already
 * alternates, so no in-week adjustment can create a new adjacent repeat.
 */
function withoutRepeatingLastSession(types: DayType[], history: WorkoutRecord[], monday: Date): DayType[] {
  const last = lastTrainedType(history, monday);
  if (!last || last !== types[0]) return types;
  const swapped = [...types];
  [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  return swapped;
}

/**
 * (#476) Once Core has gone `CORE_IDLE_DAYS` or more (or never trained) as of `now`, replace the
 * week's last Rest day with Abs. A week that already carries an Abs day (a stored week a today-input
 * edit changed) is left alone.
 */
function withAbsIdleCheck(types: DayType[], history: WorkoutRecord[], now: Date): DayType[] {
  if (types.includes('Abs')) return types;
  const coreDays = daysSinceTrained(history, now).get('Core');
  const idle = coreDays === null || coreDays === undefined || coreDays >= CORE_IDLE_DAYS;
  if (!idle) return types;
  const restIndex = types.lastIndexOf('Rest');
  if (restIndex === -1) return types;
  const withAbs = [...types];
  withAbs[restIndex] = 'Abs';
  return withAbs;
}

/**
 * Compose the Monday-through-Sunday rotation for the week holding `now`, from training history
 * alone (#476). Pure structural decision: today's live soreness/focus input never feeds this, so
 * the same history composes the same week every time (lesson 33) — `withTodayInput` is the only
 * thing allowed to touch one day of an already-composed week afterward.
 */
export function composeWeek(history: WorkoutRecord[], now: Date): WeekPlan {
  const monday = mondayOf(now);
  const weekStart = dayKey(monday);
  let types = [...BASE_WEEK];
  types = withoutRepeatingLastSession(types, history, monday);
  types = withAbsIdleCheck(types, history, now);
  const days: WeekDayPlan[] = types.map((type, index) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    return { date: dayKey(date), type };
  });
  return { weekStart, days, builtAt: now.toISOString() };
}

/** A description of today the split screen collected: sore/focus muscles, and whether today is short on time. */
export interface WeekInput {
  /** Muscle groups the lifter said are sore today; today's type is moved off them when another type avoids them. */
  sore?: MuscleGroup[];
  /** Muscle groups the lifter asked to focus on today; wins outright when they name a day type exactly. */
  focus?: MuscleGroup[];
  /** Short on time today: today gets paired into supersets. */
  shortOnTime?: boolean;
}

/** The day type, among the ones not Rest, whose muscles overlap `sore` least (ties keep the first by DAY_TYPES order); Rest if every real type touches a sore muscle. */
function leastSoreDayType(sore: MuscleGroup[]): DayType {
  let best: DayType = 'Rest';
  let bestOverlap = Infinity;
  for (const type of DAY_TYPES) {
    if (type === 'Rest') continue;
    const overlap = DAY_TYPE_MUSCLES[type].filter((muscle) => sore.includes(muscle)).length;
    if (overlap === 0) return type;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      best = type;
    }
  }
  return bestOverlap === Infinity ? 'Rest' : best;
}

/**
 * Apply today's description onto an already-composed week (#476): a mid-week change, applied once
 * and meant to be persisted, not recomputed on every render (lesson 33's "changed by you" marker).
 * Only the day matching `now`'s date changes; every other day of `week` is returned untouched.
 * A day outside `week` (a stale week from a different Monday) is returned unchanged — the caller
 * is expected to `composeWeek` a fresh one first.
 */
export function withTodayInput(week: WeekPlan, now: Date, input: WeekInput): WeekPlan {
  const today = dayKey(now);
  const index = week.days.findIndex((day) => day.date === today);
  if (index === -1) return week;
  const current = week.days[index];
  const focusType = input.focus && input.focus.length > 0 ? bestDayType(input.focus) : null;
  const sore = input.sore ?? [];
  let type = current.type;
  if (focusType) {
    type = focusType;
  } else if (sore.length > 0 && DAY_TYPE_MUSCLES[current.type].some((muscle) => sore.includes(muscle))) {
    type = leastSoreDayType(sore);
  }
  const changed = type !== current.type || Boolean(input.shortOnTime) !== Boolean(current.supersets) || Boolean(focusType) || sore.length > 0;
  if (!changed) return week;
  const days = [...week.days];
  days[index] = {
    ...current,
    type,
    ...(input.shortOnTime === undefined ? {} : { supersets: input.shortOnTime }),
    changedByYou: true,
  };
  return { ...week, days };
}

/**
 * The week rotation to read right now (#476): the stored week when it is still this week's, else a
 * fresh `composeWeek` (a first-ever plan, or a new Monday). Never mutates or persists anything —
 * the caller decides whether to `setState` the result (lesson 33: reads don't silently write).
 */
export function currentWeekPlan(stored: WeekPlan | null | undefined, history: WorkoutRecord[], now: Date): WeekPlan {
  const weekStart = dayKey(mondayOf(now));
  if (stored && stored.weekStart === weekStart) return stored;
  return composeWeek(history, now);
}
