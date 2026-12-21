import { hasWork } from './plan.ts';
import type { Goal, WorkoutRecord } from '../types.ts';

/**
 * (S8) The goal line on Today and the Coach tab: "Building muscle, week 3".
 * Wording and week rule signed off by Coach (2026-12-02): week 1 starts at the first completed workout,
 * week N = whole weeks since that start + 1, and a gap of 4+ weeks with no completed workout starts the
 * count again at week 1 (from the next completed workout; while the gap is open it reads week 1).
 */
const DAY = 86_400_000;
const RESET_DAYS = 28;

function dayOf(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
}

export function programWeek(history: WorkoutRecord[], now: Date): number {
  const days = history
    .filter((workout) => workout.status === 'completed' && hasWork(workout))
    .map((workout) => dayOf(new Date(workout.date)))
    .filter((day) => Number.isFinite(day))
    .sort((a, b) => a - b);
  if (days.length === 0) return 1;
  let start = days[0];
  for (let i = 1; i < days.length; i += 1) {
    if (days[i] - days[i - 1] >= RESET_DAYS) start = days[i];
  }
  const today = dayOf(now);
  if (today - days[days.length - 1] >= RESET_DAYS) return 1;
  return Math.max(1, Math.floor((today - start) / 7) + 1);
}

const DOING: Record<Goal, string> = {
  'Build Muscle': 'Building muscle',
  'Lose Fat': 'Losing fat',
  'Get Stronger': 'Getting stronger',
  'General Fitness': 'General fitness',
};

export function goalLine(goal: Goal, history: WorkoutRecord[], now: Date): string {
  return `${DOING[goal] ?? goal}, week ${programWeek(history, now)}`;
}
