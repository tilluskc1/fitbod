import type { WorkoutRecord } from '../types.ts';
import { dayKey } from './plan.ts';
import { countedSession } from './weeklyStreak.ts';

const short = (name: string) => name.split(' ')[0].slice(0, 5);

/**
 * (#7) The strip as the plan's own days: today is the slot the sequence is up to, and the next
 * planned weekdays carry the following slots, in order. Every other day is null (the strip reads "Rest"). `doneName` is
 * today's finished session: the slot has already moved on, so the rotation starts at names[0] after it. `names` is
 * the plan's day names from the slot up next (`todayName`, when set, is a today-only pick shown on today without consuming a slot), so the strip can never disagree with Today or Plan.
 */
export function sequenceLabels(names: string[], todayIndex: number, planned: number[], todayName?: string, doneName?: string): (string | null)[] {
  const out: (string | null)[] = Array(7).fill(null);
  if (names.length === 0 || todayIndex < 0) return out;
  // A today-only pick is not part of the plan's rotation: it labels today and the rotation starts at names[0] after it.
  out[todayIndex] = short(todayName ?? doneName ?? names[0]);
  let next = todayName || doneName ? 0 : 1;
  for (const day of planned) {
    if (day > todayIndex && day < 7) out[day] = short(names[next++ % names.length]);
  }
  return out;
}

/**
 * (design P1) What was actually trained on each day of this week, Monday first, read from history: the
 * latest counted session's name on that date (shortened like the strip's own labels), else null.
 */
export function trainedLabels(history: WorkoutRecord[], dates: string[]): (string | null)[] {
  return dates.map((date) => {
    const found = history
      .filter((workout) => countedSession(workout) && dayKey(new Date(workout.date)) === date)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    return found ? short(found.name?.trim() || 'Workout') : null;
  });
}
