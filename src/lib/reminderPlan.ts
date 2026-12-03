/**
 * (S10, #517) The small plan the phone sends the reminder server (see api/_lib/reminders.ts), and the
 * consent card's example notification. Pure, so it is unit-tested.
 *
 * Names come from the same source as Today's header ("Planned today · Lower A"): the program sequence
 * (`slotAt`), never the week rotation's day types (product, #517). The sequence has no dates, so the
 * planned days are the This week card's (#518 `plannedWeekdays`: `daysPerWeek` of the #476 week's
 * training days): the first one from today on gets the slot Today offers, the next ones the slots
 * after it, in order. A missed day before today names the slot still waiting, since the cursor only
 * moves on a finish or a skip.
 */
import type { AppState, WeekPlan, WorkoutRecord } from '../types.ts';
import type { PlannedDay, ReminderPlan } from './push.ts';
import { dayKey } from './plan.ts';
import { planSlots, slotAt } from './sequence.ts';
import { composeWeek, currentWeekPlan } from './weekRotation.ts';
import { plannedWeekdays } from './weeklyStreak.ts';

export const PLAN_BACK_DAYS = 2;
export const PLAN_AHEAD_DAYS = 13;
const DONE_LIMIT = 14;
/** The server refuses a longer title (api/_lib/reminders.ts LIMITS.title). */
const TITLE_MAX = 40;
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** What the plan reads from the app's saved state. */
export type ReminderSource = Pick<AppState, 'plan' | 'planRevision' | 'programCursor' | 'history' | 'weekPlan'>;

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

/** Local day of a finished workout: when it ended, else when it started. */
function finishedOn(workout: WorkoutRecord): string | null {
  const at = Date.parse(workout.endedAt ?? '') || Date.parse(workout.date);
  return Number.isNaN(at) ? null : dayKey(new Date(at));
}

const fit = (name: string): string => {
  const trimmed = name.trim();
  return trimmed.length > TITLE_MAX ? `${trimmed.slice(0, TITLE_MAX - 1).trimEnd()}…` : trimmed;
};

/**
 * Is `date` a planned day? The same pick as the This week card (#518): `daysPerWeek` of the #476
 * week's training days. Weeks after this one are composed from history, as Plan will compose them.
 */
function trainingDays(state: ReminderSource, now: Date, daysPerWeek: number): (date: Date) => boolean {
  const current = currentWeekPlan(state.weekPlan, state.history, now);
  const weeks = new Map<string, WeekPlan>([[current.weekStart, current]]);
  return (date) => {
    const key = dayKey(date);
    const own = [...weeks.values()].find((plan) => plan.days.some((day) => day.date === key));
    const plan = own ?? composeWeek(state.history, date);
    weeks.set(plan.weekStart, plan);
    const index = plan.days.findIndex((day) => day.date === key);
    return index !== -1 && plannedWeekdays(plan, daysPerWeek).includes(index);
  };
}

export function reminderPlan({
  state,
  now,
  minutes,
  daysPerWeek,
  nudge = true,
}: {
  state: ReminderSource;
  now: Date;
  minutes: number;
  /** The profile's days a week: how many of the week's training days are planned (#518). */
  daysPerWeek: number;
  /** Missed-day nudge off: past days are left out, so the server has no missed day to nudge about. */
  nudge?: boolean;
}): ReminderPlan {
  const today = dayKey(now);
  const slots = planSlots(state.plan);
  const up = slotAt(state.plan, state.planRevision, state.programCursor);
  const length = Math.min(240, Math.max(1, Math.round(minutes)));
  const days: PlannedDay[] = [];
  if (up && slots.length > 0) {
    const training = trainingDays(state, now, daysPerWeek);
    let ahead = 0;
    for (let offset = -PLAN_BACK_DAYS; offset <= PLAN_AHEAD_DAYS; offset += 1) {
      const date = addDays(now, offset);
      const key = dayKey(date);
      if (!nudge && key < today) continue;
      if (!training(date)) continue;
      // Before today: the slot still waiting. From today on: the slot Today offers, then the next ones.
      const slot = key < today ? up : slots[(up.index + ahead++) % slots.length];
      days.push({ date: key, title: fit(slot.name), minutes: length });
    }
  }
  const finished = state.history
    .filter((workout) => workout.status === 'completed')
    .map(finishedOn)
    .filter((date): date is string => date !== null && date <= today);
  const done = [...new Set(finished)].sort().slice(-DONE_LIMIT);
  return { days, done };
}

/**
 * The consent card's example notification: on a training day the server's own words ("Lower A today
 * · 60 min"); on a rest day the next planned day and its weekday ("Lower A · Thu").
 */
export function reminderExample(plan: ReminderPlan, today: string): string | null {
  const next = plan.days.find((day) => day.date >= today);
  if (!next) return null;
  if (next.date === today) return next.minutes ? `${next.title} today · ${next.minutes} min` : `${next.title} today`;
  return `${next.title} · ${WEEKDAY[new Date(`${next.date}T12:00:00`).getDay()]}`;
}

/** "Tue · Thu · Fri": this week's planned weekdays (the This week card's pick), for the Settings Time row. */
export function plannedWeekdayNames(week: WeekPlan, daysPerWeek: number): string {
  return plannedWeekdays(week, daysPerWeek)
    .map((index) => week.days[index])
    .filter(Boolean)
    .map((day) => WEEKDAY[new Date(`${day.date}T12:00:00`).getDay()])
    .join(' · ');
}
