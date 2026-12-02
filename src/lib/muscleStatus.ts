import type { MuscleGroup, WorkoutRecord } from '../types.ts';
import { musclesWorked } from './recovery.ts';

/**
 * (#476) The seven rows the split screen's muscle map shows: everything but Biceps, Triceps and
 * Calves, which the map folds into the areas a lifter actually talks about (arms ride along with
 * Chest/Back's pressing and pulling; calves with Legs). `daysSinceTrained` still reads every muscle
 * a session worked; this list is only which rows the map renders.
 */
export const MAP_MUSCLES: MuscleGroup[] = ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes', 'Core'];

const DAY_MS = 86_400_000;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Calendar days between `at` and `now` (#476, same calendar-day rule as `recovery.ts`'s `dayLabel`): 0 is today, never negative. */
function calendarDaysSince(at: Date, now: Date): number {
  return Math.max(0, Math.round((startOfDay(now) - startOfDay(at)) / DAY_MS));
}

/**
 * Numeric days since each muscle group was last trained (#476), from the whole history, not a
 * recent window: 0 trained today (same calendar day), null never trained in this history. A legacy
 * record with no readable end time or start date is skipped for that record only, the same way
 * `recovery.ts`'s `endTime` falls back, so one bad record never drops every muscle to null.
 */
export function daysSinceTrained(history: WorkoutRecord[], now: Date): Map<MuscleGroup, number | null> {
  const last = new Map<MuscleGroup, Date>();
  for (const record of history) {
    if (record.status !== 'completed') continue;
    const ended = Date.parse(record.endedAt ?? '');
    const at = Number.isNaN(ended) ? Date.parse(record.date) : ended;
    if (Number.isNaN(at)) continue;
    const clamped = new Date(Math.min(at, now.getTime()));
    for (const muscle of musclesWorked(record)) {
      const existing = last.get(muscle);
      if (!existing || clamped > existing) last.set(muscle, clamped);
    }
  }
  const out = new Map<MuscleGroup, number | null>();
  for (const muscle of MAP_MUSCLES) {
    const at = last.get(muscle);
    out.set(muscle, at ? calendarDaysSince(at, now) : null);
  }
  return out;
}

export type MuscleRowState = 'rested' | 'sore' | 'overdue';

/**
 * (#476) The split screen's per-row tag: "Sore · you said" beats everything else (the lifter's own
 * word on their body), else "Overdue → added" for Core once it has gone `idleDays` or more (or never
 * trained) and the week composer actually added an Abs day for it, else "Rested".
 */
export function muscleRowState(muscle: MuscleGroup, days: number | null, sore: readonly MuscleGroup[], absAdded: boolean): MuscleRowState {
  if (sore.includes(muscle)) return 'sore';
  if (muscle === 'Core' && absAdded && (days === null || days >= 1)) return 'overdue';
  return 'rested';
}
