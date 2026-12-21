import type { WeekPlan, WorkoutRecord } from '../types.ts';
import { sessionProgress } from './session.ts';
import { isPartialSession } from './sequence.ts';
import { countedSession, plannedCount, plannedWeekdays, weekDays } from './weeklyStreak.ts';

/**
 * (#512, D3 · Krishna 2026-12-02) Today knows when the day is done. A counted workout (completed, with
 * a logged set: the week ring's own rule) on today's local date, and no workout open. The hero chip then
 * reads "Done · Upper A · 23 sets · Next: Lower A Tue" and the dock steps aside.
 * The weekday is the next planned, untrained day later this week; past this week it is left out rather
 * than guessed, because next week's plan is composed on Monday.
 */
export interface DoneToday {
  name: string;
  sets: number;
  label: string;
  /** (design P1) Today's hero line under "<name> done": "14 sets logged. Next: Push on Saturday". */
  line: string;
}

export interface DoneTodayInput {
  history: WorkoutRecord[];
  now: Date;
  daysPerWeek: number;
  week: WeekPlan | null | undefined;
  /** The plan's day up next (Today's hero), or empty when there is none. */
  nextName: string | null | undefined;
  /** A workout is open: never Done while one is (the resume row carries it). */
  open: boolean;
}

const sameLocalDay = (iso: string, now: Date): boolean => {
  const at = new Date(iso);
  return !Number.isNaN(at.getTime())
    && at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
};

export function doneToday({ history, now, daysPerWeek, week, nextName, open }: DoneTodayInput): DoneToday | null {
  if (open) return null;
  const today = history
    .filter((workout) => countedSession(workout) && sameLocalDay(workout.date, now))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  // A partial session (under half its sets) did not move the plan: Today still offers the day, as "Train more today".
  if (!today || isPartialSession(today)) return null;
  const name = today.name?.trim() || 'Workout';
  const sets = sessionProgress(today).done;
  const count = `${sets} ${sets === 1 ? 'set' : 'sets'}`;
  const parts = ['Done', name, count];
  let line = `${count} logged.`;
  const next = nextName?.trim();
  if (next) {
    const days = weekDays(history, now, plannedWeekdays(week, plannedCount(daysPerWeek)));
    const todayIndex = days.find((day) => day.today)?.index ?? 7;
    const day = days.find((d) => d.index > todayIndex && d.marker === 'plan');
    parts.push(`Next: ${next}${day ? ` ${day.short}` : ''}`);
    line += ` Next: ${next}${day ? ` on ${day.long}` : ''}`;
  }
  return { name, sets, label: parts.join(' · '), line };
}

/** (batch1-4) The name of today's finished (not partial) session, or null: the plan's slot has moved past it. */
export function doneTodayName(history: WorkoutRecord[], now: Date): string | null {
  const today = history
    .filter((workout) => countedSession(workout) && sameLocalDay(workout.date, now))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return today && !isPartialSession(today) ? today.name?.trim() || null : null;
}

/** Today's latest counted session is a partial one (under half its sets), so the dock reads "Train more today". */
export function partialToday(history: WorkoutRecord[], now: Date): boolean {
  const today = history
    .filter((workout) => countedSession(workout) && sameLocalDay(workout.date, now))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return Boolean(today && isPartialSession(today));
}
