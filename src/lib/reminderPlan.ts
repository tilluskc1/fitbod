/**
 * (S10, #517) The small plan the phone sends the reminder server (see api/_lib/reminders.ts): the
 * week rotation's planned days (#476, rest days left out) from two days ago to about two weeks ahead,
 * and the recent dates with a finished workout. Pure, so it is unit-tested.
 */
import type { DayType, WeekPlan, WorkoutRecord } from '../types.ts';
import type { PlannedDay, ReminderPlan } from './push.ts';
import { dayKey } from './plan.ts';
import { composeWeek } from './weekRotation.ts';

export const PLAN_BACK_DAYS = 2;
export const PLAN_AHEAD_DAYS = 13;
const DONE_LIMIT = 14;

/** The words a reminder names a day by: "Upper body today · 35 min", "Lower body is still waiting". */
export const REMINDER_TITLE: Record<Exclude<DayType, 'Rest'>, string> = {
  Upper: 'Upper body',
  Lower: 'Lower body',
  Full: 'Full body',
  Abs: 'Abs',
};

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

/** Local day of a finished workout: when it ended, else when it started. */
function finishedOn(workout: WorkoutRecord): string | null {
  const at = Date.parse(workout.endedAt ?? '') || Date.parse(workout.date);
  return Number.isNaN(at) ? null : dayKey(new Date(at));
}

export function reminderPlan({
  week,
  history,
  now,
  minutes,
  nudge = true,
}: {
  /** This week's rotation, as Plan shows it (App's `currentWeekPlan`). */
  week: WeekPlan;
  history: WorkoutRecord[];
  now: Date;
  minutes: number;
  /** Missed-day nudge off: past days are left out, so the server has no missed day to nudge about. */
  nudge?: boolean;
}): ReminderPlan {
  const today = dayKey(now);
  const weeks = new Map<string, WeekPlan>([[week.weekStart, week]]);
  const typeOn = (date: Date): DayType | undefined => {
    const key = dayKey(date);
    const own = [...weeks.values()].find((plan) => plan.days.some((day) => day.date === key));
    const plan = own ?? composeWeek(history, date);
    weeks.set(plan.weekStart, plan);
    return plan.days.find((day) => day.date === key)?.type;
  };
  const length = Math.min(240, Math.max(1, Math.round(minutes)));
  const days: PlannedDay[] = [];
  for (let offset = -PLAN_BACK_DAYS; offset <= PLAN_AHEAD_DAYS; offset += 1) {
    const date = addDays(now, offset);
    const key = dayKey(date);
    if (!nudge && key < today) continue;
    const type = typeOn(date);
    if (!type || type === 'Rest') continue;
    days.push({ date: key, title: REMINDER_TITLE[type], minutes: length });
  }
  const finished = history
    .filter((workout) => workout.status === 'completed')
    .map(finishedOn)
    .filter((date): date is string => date !== null && date <= today);
  const done = [...new Set(finished)].sort().slice(-DONE_LIMIT);
  return { days, done };
}

/** "Tue · Thu · Fri": this week's planned weekdays, for the Settings Time row. */
export function plannedWeekdays(week: WeekPlan): string {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return week.days
    .filter((day) => day.type !== 'Rest')
    .map((day) => names[new Date(`${day.date}T12:00:00`).getDay()])
    .join(' · ');
}
