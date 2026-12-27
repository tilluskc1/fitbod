import type { WeekPlan, WorkoutRecord } from '../types.ts';
import { dayKey, hasWork } from './plan.ts';
import { doneSets } from './progressTotals.ts';
import { isPartialSession } from './sequence.ts';

/**
 * (#518, S11) The weekly commitment and the kept-weeks streak.
 *
 * Product defaults (owner can override): a week is Monday to Sunday in local time, the same week as
 * `WeekPlan.weekStart`. A session counts when it is completed with at least one logged set. The ring
 * and the keep rule count distinct trained days, so two sessions on one day are one day. A week is
 * kept when its trained days reach `keepThreshold(daysPerWeek)`.
 *
 * `weekSummary` is the one calculation of a week's numbers: Today's card (S11) and the Sunday
 * weekly review (S12) both read it. Nothing here is stored; every figure is derived from history.
 */

export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WEEKDAY_LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** How many past weeks the Recent weeks strip shows next to "Now". */
export const RECENT_WEEKS = 5;

/** A session that counts toward a week: completed, with at least one logged set. */
export function countedSession(workout: WorkoutRecord): boolean {
  return workout.status === 'completed' && hasWork(workout);
}

/** Local calendar date of an ISO timestamp, or null when it does not parse. */
function localDate(iso: string): Date | null {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** The Monday (local midnight) of the week holding `date`. */
export function mondayOf(date: Date): Date {
  const back = (date.getDay() + 6) % 7;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - back);
}

/** `YYYY-MM-DD` of the Monday of the week holding `date`. */
export function weekKeyOf(date: Date): string {
  return dayKey(mondayOf(date));
}

/** A `YYYY-MM-DD` key as a local-midnight date, or null when it does not parse. */
function fromKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key.trim());
  if (!match) return null;
  const at = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(at.getTime()) ? null : at;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Monday = 0 … Sunday = 6. */
function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** Trained days needed to keep a week: one fewer than planned, never below one. */
export function keepThreshold(daysPerWeek: number): number {
  return Math.max(1, plannedCount(daysPerWeek) - 1);
}

/** The planned count, made safe: a whole number from 1 to 7 (a bad value falls back to 3). */
export function plannedCount(daysPerWeek: number): number {
  if (!Number.isFinite(daysPerWeek)) return 3;
  return Math.min(7, Math.max(1, Math.round(daysPerWeek)));
}

export interface WeekSummary {
  /** Monday `YYYY-MM-DD` of the week. */
  weekStart: string;
  /** Distinct local days with a counted session. */
  daysTrained: number;
  /** Counted sessions. */
  sessions: number;
  /** Logged sets across the counted sessions (`doneSets`). */
  sets: number;
  /** `YYYY-MM-DD` of each trained day, ascending. */
  trainedDates: string[];
}

/** One week's numbers (Monday to Sunday, local): the single source for S11's card and S12's review. */
export function weekSummary(history: WorkoutRecord[], weekStartMonday: string | Date): WeekSummary {
  // Any day of the week (a key or a date) names that week's Monday; a key that does not parse is an empty week.
  const day = typeof weekStartMonday === 'string' ? fromKey(weekStartMonday) : weekStartMonday;
  if (!day || Number.isNaN(day.getTime())) {
    return { weekStart: String(weekStartMonday), daysTrained: 0, sessions: 0, sets: 0, trainedDates: [] };
  }
  const monday = mondayOf(day);
  const weekStart = dayKey(monday);
  const start = monday.getTime();
  const end = addDays(monday, 7).getTime();
  const days = new Set<string>();
  let sessions = 0;
  let sets = 0;
  for (const workout of history) {
    if (!countedSession(workout)) continue;
    const at = localDate(workout.date);
    if (!at || at.getTime() < start || at.getTime() >= end) continue;
    sessions += 1;
    sets += doneSets(workout);
    days.add(dayKey(at));
  }
  const trainedDates = [...days].sort();
  return { weekStart, daysTrained: trainedDates.length, sessions, sets, trainedDates };
}

/**
 * Which weekdays (Monday = 0) are planned this week: an evenly spread pick of `daysPerWeek` from the
 * week plan's training (non-Rest) days, so Today's planned days are always a subset of the Plan
 * screen's week strip. Short of training days, Rest days fill in, in order.
 */
export function plannedWeekdays(week: WeekPlan | null | undefined, daysPerWeek: number): number[] {
  const k = plannedCount(daysPerWeek);
  const types = Array.from({ length: 7 }, (_, index) => week?.days[index]?.type ?? 'Rest');
  const training = types.flatMap((type, index) => (type === 'Rest' ? [] : [index]));
  const rest = types.flatMap((type, index) => (type === 'Rest' ? [index] : []));
  if (k >= training.length) return [...training, ...rest.slice(0, k - training.length)].sort((a, b) => a - b);
  if (k === 1) return [training[0]];
  const n = training.length;
  const picked = new Set<number>();
  for (let i = 0; i < k; i += 1) picked.add(training[Math.round((i * (n - 1)) / (k - 1))]);
  return [...picked].sort((a, b) => a - b);
}

export interface StreakWeek {
  weekStart: string;
  kept: boolean;
}

export interface Streak {
  /** Kept weeks in a row: back from last week, plus this week once it is kept. */
  current: number;
  /** The longest run ever, this week included once kept. */
  best: number;
  /** Kept weeks in a row up to last week (this week not counted). */
  run: number;
  thisWeek: WeekSummary;
  thisWeekKept: boolean;
  /** No counted session before this week: nothing can have been missed yet. */
  firstWeek: boolean;
  /** Last week counted and was not kept. */
  lastWeekMissed: boolean;
  /** Up to `RECENT_WEEKS` past weeks, oldest first, never before the first trained week. */
  recent: StreakWeek[];
}

/**
 * The Monday of the week holding the first counted session, or null. A record dated after the week of
 * `now` says nothing yet and is ignored.
 */
export function firstTrainedMonday(history: WorkoutRecord[], now: Date): Date | null {
  const thisMonday = mondayOf(now);
  let first: Date | null = null;
  for (const workout of history) {
    if (!countedSession(workout)) continue;
    const at = localDate(workout.date);
    if (!at) continue;
    const monday = mondayOf(at);
    if (monday.getTime() > thisMonday.getTime()) continue;
    if (!first || monday.getTime() < first.getTime()) first = monday;
  }
  return first;
}

/**
 * The streak as of `now`. Weeks before the week of the first counted session do not count and are
 * never "missed". An unfinished current week never breaks the run; it adds one once it is kept.
 */
export function weeklyStreak(history: WorkoutRecord[], now: Date, daysPerWeek: number): Streak {
  const threshold = keepThreshold(daysPerWeek);
  const thisMonday = mondayOf(now);
  const thisKey = dayKey(thisMonday);
  // Every per-week figure below is `weekSummary`'s, the one calculation.
  const first = firstTrainedMonday(history, now);
  const thisWeek = weekSummary(history, thisKey);
  const thisWeekKept = thisWeek.daysTrained >= threshold;
  const firstWeek = !first || first.getTime() >= thisMonday.getTime();
  const keptAt = (monday: Date) => weekSummary(history, monday).daysTrained >= threshold;

  // Past weeks, oldest first, from the first trained week to last week.
  const past: StreakWeek[] = [];
  if (first && !firstWeek) {
    for (let monday = first; monday.getTime() < thisMonday.getTime(); monday = addDays(monday, 7)) {
      past.push({ weekStart: dayKey(monday), kept: keptAt(monday) });
    }
  }
  let run = 0;
  for (let index = past.length - 1; index >= 0 && past[index].kept; index -= 1) run += 1;
  let best = 0;
  let streak = 0;
  for (const week of [...past, { weekStart: thisKey, kept: thisWeekKept }]) {
    streak = week.kept ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return {
    current: run + (thisWeekKept ? 1 : 0),
    best,
    run,
    thisWeek,
    thisWeekKept,
    firstWeek,
    lastWeekMissed: past.length > 0 && !past[past.length - 1].kept,
    recent: past.slice(-RECENT_WEEKS),
  };
}

export type DayMarker = 'done' | 'plan' | 'miss' | 'rest';

export interface WeekDay {
  /** Monday = 0 … Sunday = 6. */
  index: number;
  date: string;
  letter: string;
  short: string;
  long: string;
  marker: DayMarker;
  today: boolean;
  planned: boolean;
}

/**
 * The Mon–Sun row. Done: any day with a counted session. Missed: a past planned day with no
 * session, except that each off-plan session day covers the earliest missed planned day. Planned:
 * today if untrained, and later planned days. Everything else rests.
 */
export function weekDays(history: WorkoutRecord[], now: Date, planned: number[]): WeekDay[] {
  const monday = mondayOf(now);
  const todayIndex = weekdayIndex(now);
  const trained = new Set(weekSummary(history, dayKey(monday)).trainedDates);
  const plan = new Set(planned);
  const dates = Array.from({ length: 7 }, (_, index) => dayKey(addDays(monday, index)));
  const offPlan = dates.filter((date, index) => trained.has(date) && !plan.has(index)).length;
  const missed = planned.filter((index) => index < todayIndex && !trained.has(dates[index])).sort((a, b) => a - b);
  const stillMissed = new Set(missed.slice(offPlan));
  return dates.map((date, index) => {
    const marker: DayMarker = trained.has(date)
      ? 'done'
      : stillMissed.has(index)
        ? 'miss'
        : plan.has(index) && index >= todayIndex
          ? 'plan'
          : 'rest';
    return {
      index,
      date,
      letter: WEEKDAY_LETTER[index],
      short: WEEKDAY_SHORT[index],
      long: WEEKDAY_LONG[index],
      marker,
      today: index === todayIndex,
      planned: plan.has(index),
    };
  });
}

export type WeekCardState = 'first' | 'active' | 'kept' | 'broken';

export interface WeekCardModel {
  state: WeekCardState;
  eyebrow: string;
  /** The chip at the top right, or null (first week; broken with no best run). */
  chip: { text: string; tone: 'streak' | 'soft' } | null;
  planned: number;
  threshold: number;
  daysTrained: number;
  /** Ring fill, 0..1. */
  ring: number;
  /** The number in the ring: min(daysTrained, planned). */
  ringCount: number;
  ringLabel: string;
  headline: string;
  body: string;
  /** Part of the body that must not wrap (the mockup's "3 weeks in a row."), appended after `body`. */
  bodyTail: string | null;
  days: WeekDay[];
  daysLabel: string;
  /** "Planned:" (or "Done:" once kept) and its list. */
  listLabel: string;
  list: string;
  /** Show the dashed-circle legend: only while a missed day is on screen. */
  legend: boolean;
  /** Recent weeks: null in the first week, where "How it works" shows instead. */
  recent: {
    weeks: { label: string; kept: boolean; now: boolean }[];
    summary: string;
    label: string;
  } | null;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** "Thu", "Thu and Fri", "Tue, Thu and Fri". */
function andList(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export interface WeekCardInput {
  history: WorkoutRecord[];
  now: Date;
  daysPerWeek: number;
  week: WeekPlan | null | undefined;
  /** The plan's day names in sequence from the day up next (current first), cycled over upcoming days. */
  nextNames?: string[];
}

/** Everything the This week and Recent weeks cards show, copy included. */
export function weekCard({ history, now, daysPerWeek, week, nextNames = [] }: WeekCardInput): WeekCardModel {
  const planned = plannedCount(daysPerWeek);
  const threshold = keepThreshold(daysPerWeek);
  const streak = weeklyStreak(history, now, daysPerWeek);
  const todayIndex = weekdayIndex(now);
  const names = nextNames.map((name) => name.trim()).filter(Boolean);
  // (ISSUE-001) In the first week nothing proves the account existed before its first trained day (or
  // today), so a planned day before that is neither missed nor listed: a new lifter has missed nothing.
  const trainedIndexes = streak.thisWeek.trainedDates.flatMap((key) => {
    const at = fromKey(key);
    return at ? [weekdayIndex(at)] : [];
  });
  const since = streak.firstWeek ? Math.min(todayIndex, ...trainedIndexes) : 0;
  const days = weekDays(history, now, plannedWeekdays(week, planned).filter((index) => index >= since));
  // (ISSUE-001) Plan's strip (sequenceLabels) always shows today as the slot up next, so the card does too.
  if (names.length > 0 && days[todayIndex].marker === 'rest') days[todayIndex] = { ...days[todayIndex], marker: 'plan', planned: true };
  const daysTrained = streak.thisWeek.daysTrained;
  const remaining = Math.max(0, threshold - daysTrained);
  const trainedToday = days[todayIndex].marker === 'done';
  // Days still open for a new trained day: today if untrained, then the rest of the week.
  const openDays = 6 - todayIndex + (trainedToday ? 0 : 1);
  const reachable = remaining <= openDays;
  const missedDays = days.filter((day) => day.marker === 'miss');
  const upcoming = days.filter((day) => day.marker === 'plan');
  const ringCount = Math.min(daysTrained, planned);

  // Names: a done day reads its session's name.
  const doneName = new Map<string, string>();
  for (const workout of [...history].sort((a, b) => a.date.localeCompare(b.date))) {
    const at = countedSession(workout) ? localDate(workout.date) : null;
    if (!at) continue;
    const key = dayKey(at);
    if (!doneName.has(key) && workout.name?.trim()) doneName.set(key, workout.name.trim());
  }
  // Every planned day not done (missed and upcoming alike, in weekday order) takes the plan's names in turn.
  const notDone = days.filter((day) => day.planned && day.marker !== 'done');
  // (batch1-4, ISSUE-001) The same rule as Plan's strip (sequenceLabels): today is the slot up next (or
  // already done), later planned days follow it, and a missed day does not use a slot up.
  // (QA ISSUE-002) A partial session today did not move the plan (todayDone.ts), so today still holds the slot
  // up next and later days start after it, as Plan's strip (sequenceLabels, no doneName) reads it.
  const todayLatest = history
    .filter((workout) => countedSession(workout) && localDate(workout.date)?.toDateString() === now.toDateString())
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const plannedName = new Map<number, string>();
  let order = names.length > 0 && todayLatest && isPartialSession(todayLatest) ? 1 : 0;
  for (const day of notDone) {
    plannedName.set(day.index, names.length ? names[(day.index < todayIndex ? 0 : order++) % names.length] : '');
  }
  const label = (day: WeekDay) => {
    const name = day.marker === 'done' ? doneName.get(day.date) : plannedName.get(day.index);
    return name ? `${name} ${day.short}` : day.short;
  };
  const kept = streak.thisWeekKept;
  const listed = days.filter((day) => (kept ? day.marker === 'done' : day.marker === 'done' || day.planned));

  const state: WeekCardState = kept ? 'kept' : streak.firstWeek ? 'first' : streak.run === 0 ? 'broken' : 'active';
  const daysWord = (count: number) => plural(count, 'day');
  // (ISSUE-001) "N days planned" counts the days the card lists: fewer in a first week joined late, one
  // more when today is an extra slot up next.
  const plannedHere = listed.length;
  const moreDays = `${remaining} more ${remaining === 1 ? 'day' : 'days'}`;
  const doneOf = daysTrained > planned ? `${daysWord(daysTrained)} done, ${planned} planned.` : `${daysTrained} of ${daysWord(planned)} done.`;
  let headline: string;
  let body: string;
  let bodyTail: string | null = null;
  if (state === 'kept') {
    headline = 'Week kept.';
    body = doneOf;
    bodyTail = streak.current === 1 ? 'Your run has started.' : `${plural(streak.current, 'week')} in a row.`;
  } else if (!reachable) {
    headline = state === 'first' ? `${daysWord(plannedHere)} planned` : 'A lighter week.';
    body = state === 'first'
      ? `Your run can start next week: train ${threshold} of ${planned} days.`
      : `Train when you can. Next week, ${threshold} of ${planned} days starts a new run.`;
  } else if (state === 'first') {
    headline = daysTrained === 0 ? `${daysWord(plannedHere)} planned` : `${moreDays} ${remaining === 1 ? 'starts' : 'start'} your run.`;
    body = daysTrained === 0
      ? `Train ${threshold} of ${planned} and your run starts. It builds one kept week at a time.`
      : `${doneOf} Your run builds one kept week at a time.`;
  } else if (state === 'broken') {
    headline = 'A fresh start.';
    body = daysTrained === 0
      ? `Last week was lighter. Train ${threshold} of ${planned} days to start a new run.`
      : `${doneOf} ${moreDays} ${remaining === 1 ? 'starts' : 'start'} a new run.`;
  } else if (missedDays.length > 0) {
    headline = missedDays.length <= 2
      ? `${andList(missedDays.map((day) => day.long))} slipped.`
      : `${missedDays.length} planned days slipped.`;
    body = upcoming.length === remaining
      ? `Train ${andList(upcoming.map((day) => (day.today ? 'today' : day.short)))} to keep your week and your run.`
      : `${moreDays} ${remaining === 1 ? 'keeps' : 'keep'} your week and your ${streak.run}-week run.`;
  } else if (daysTrained === 0) {
    headline = `${daysWord(plannedHere)} planned`;
    body = `Train ${threshold} of ${planned} to keep your week and your ${streak.run}-week run.`;
  } else {
    headline = `${moreDays} ${remaining === 1 ? 'keeps' : 'keep'} your week.`;
    body = `${doneOf} Your ${streak.run}-week run is on.`;
  }

  const chip: WeekCardModel['chip'] = state === 'first'
    ? null
    : state === 'broken'
      ? (streak.best >= 1 ? { text: `Best run: ${plural(streak.best, 'week')}`, tone: 'soft' } : null)
      : { text: `${plural(streak.current || streak.run, 'week')} kept`, tone: 'streak' };

  const markerWord: Record<DayMarker, string> = { done: 'trained', plan: 'planned', miss: 'missed', rest: 'rest' };
  const recent = state === 'first'
    ? null
    : {
        weeks: [
          ...streak.recent.map((item, index, all) => ({ label: `W-${all.length - index}`, kept: item.kept, now: false })),
          { label: 'Now', kept, now: true },
        ],
        summary: state === 'broken' && streak.lastWeekMissed ? 'Last week: not kept' : `${plural(streak.current || streak.run, 'week')} in a row`,
        label: `${streak.recent.length === 0 ? '' : `Last ${plural(streak.recent.length, 'week')}: ${streak.recent.map((item) => (item.kept ? 'kept' : 'missed')).join(', ')}. `}This week: ${kept ? 'kept' : 'in progress'}.`,
      };

  return {
    state,
    eyebrow: state === 'first' ? 'Your first week' : 'This week',
    chip,
    planned,
    threshold,
    daysTrained,
    ring: ringCount / planned,
    ringCount,
    ringLabel: `${ringCount} of ${planned} planned days done this week`,
    headline,
    body,
    bodyTail,
    days,
    daysLabel: days.map((day) => `${day.long}: ${markerWord[day.marker]}${day.today ? ', today' : ''}`).join('; '),
    listLabel: kept ? 'Done:' : 'Planned:',
    list: listed.map(label).join(' · '),
    legend: missedDays.length > 0,
    recent,
  };
}
