import { setUnit } from '../data/flagship.ts';
import type { WorkoutRecord } from '../types.ts';
import { dayKey, exerciseInWorkout } from './plan.ts';
import { exercisePerformances } from './progression.ts';
import { setCallout } from './setCallout.ts';
import { composeWeek } from './weekRotation.ts';
import {
  addDays,
  countedSession,
  firstTrainedMonday,
  mondayOf,
  plannedCount,
  plannedWeekdays,
  weekSummary,
  WEEKDAY_SHORT,
} from './weeklyStreak.ts';

/**
 * (#519, S12) The Sunday weekly review. Nothing here is stored: every review is derived from history,
 * so a session logged later changes that week's numbers everywhere at once. Sessions and sets come
 * only from `weekSummary` (S11), the same numbers Today's This week card reads. PRs reuse S9's
 * "New best" (`setCallout`), never a new definition. The only device memory is which weeks were
 * dismissed (`reviewedWeeks.ts`).
 */

/** A stored load as the lifter reads it (`plannedLoad`), per exercise. Absent: kilograms as stored. */
export type ShowLoadFor = (exerciseId: string) => (kg: number) => string;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export interface CoachLineInput {
  sessions: number;
  planned: number;
  sets: number;
  prs: number;
  /** No counted session before this week. */
  firstWeek: boolean;
  /** The planner shortened or eased a counted session this week (rule 4). */
  reducedLoad: boolean;
  /** This week's sets reach 1.2 × the recent weekly average (rule 6). */
  highVolume: boolean;
}

/** The coach sentence, rules signed off by Coach (2026-12-02): the first matching rule wins. Facts only. */
export function reviewCoachLine({ sessions, planned, sets, prs, firstWeek, reducedLoad, highVolume }: CoachLineInput): string {
  const n = plural(sessions, 'session');
  const s = plural(sets, 'set');
  if (firstWeek) return `First week logged: ${n}, ${s}. Welcome in.`;
  if (sessions === 0) return 'No sessions logged this week. Next week starts fresh.';
  if (sessions < planned * 0.5) return `A short week: ${n}, ${s}. Back on plan next week.`;
  if (reducedLoad) return `A lighter week: ${n} and ${s}. Rest counts too.`;
  if (sessions >= planned && prs > 0) return `Strong week: ${n}, ${s}, ${plural(prs, 'PR')}.`;
  if (sessions >= planned && highVolume) return `Full week: ${n}, ${s} logged.`;
  if (sessions >= planned) return `On plan: ${n}, ${s} logged.`;
  // Product default (owner can override): between half and the plan, a neutral line.
  return `This week: ${n}, ${s} logged.`;
}

/** Counted sessions in the week starting `monday`, oldest first. */
function weekSessions(history: WorkoutRecord[], monday: Date): WorkoutRecord[] {
  const start = monday.getTime();
  const end = addDays(monday, 7).getTime();
  return history
    .filter((workout) => {
      if (!countedSession(workout)) return false;
      const at = Date.parse(workout.date);
      return Number.isFinite(at) && at >= start && at < end;
    })
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

const KG: (kg: number) => string = (kg) => String(kg);

/**
 * PRs in a week: each exercise in a counted session that logged an S9 "New best" (a set heavier than
 * every earlier completed session of it on that setup, and every earlier set that day, or the same load
 * for more reps). Product default (owner can override): one PR per exercise per session, however many
 * of its sets beat the best. The first-ever session of an exercise sets no PR, as S9 shows no line there.
 */
export function weekPrs(history: WorkoutRecord[], week: string | Date, showLoadFor?: ShowLoadFor): number {
  const monday = typeof week === 'string' ? mondayOfKey(week) : mondayOf(week);
  if (!monday) return 0;
  const loads = new Map<string, (kg: number) => string>();
  const showLoad = (id: string) => {
    let fn = loads.get(id);
    if (!fn) {
      fn = showLoadFor ? showLoadFor(id) : KG;
      loads.set(id, fn);
    }
    return fn;
  };
  let prs = 0;
  for (const session of weekSessions(history, monday)) {
    const at = Date.parse(session.date);
    // The same history S9 judges against: counted sessions only (completed with logged work).
    const earlier = history.filter((workout) => workout.id !== session.id && countedSession(workout) && Date.parse(workout.date) < at);
    const ids = [...new Set(session.exercises.map((exercise) => exercise.exerciseId))];
    for (const id of ids) {
      const found = exerciseInWorkout(session, id);
      if (!found || found.done.length === 0) continue;
      const setup = found.segments.find((segment) => segment.performed.some((set) => set.done))?.setup ?? 'home';
      const sessions = exercisePerformances(earlier, id, setup);
      const best = found.done.some((set, ordinal) => setCallout({
        name: found.segments[0].name,
        set,
        ordinal,
        earlierToday: found.done.slice(0, ordinal),
        sessions,
        showLoad: showLoad(id),
        unitLabel: '',
        holds: setUnit(id) === 'seconds',
        prefix: false,
        now: new Date(at),
      })?.kind === 'best');
      if (best) prs += 1;
    }
  }
  return prs;
}

/** A `YYYY-MM-DD` key's week Monday, or null when it does not parse. */
function mondayOfKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key.trim());
  if (!match) return null;
  const at = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(at.getTime()) ? null : mondayOf(at);
}

/**
 * Rule 6, product default (owner can override): this week's sets reach 1.2 × the average weekly sets of
 * the up-to-4 calendar weeks before it, counting only those with a session, and at least 2 such weeks.
 */
export function highVolume(history: WorkoutRecord[], monday: Date, sets: number): boolean {
  const earlier = [1, 2, 3, 4]
    .map((back) => weekSummary(history, addDays(monday, -7 * back)))
    .filter((week) => week.sessions > 0);
  if (earlier.length < 2) return false;
  const average = earlier.reduce((sum, week) => sum + week.sets, 0) / earlier.length;
  return sets >= 1.2 * average;
}

/**
 * Rule 4 ("the planner reduced load for soreness or time") needs a mark on the finished session, and
 * none is stored today: `durationMin` also drops when the program caps a long request, the soreness and
 * focus of a described day live on today's override (cleared next day), and the week plan's
 * `supersets` / `changedByYou` marks are kept only for the current week, so a past week's line would
 * change on Monday. Until a session records it, rule 4 does not fire (no stored-data change in S12).
 */
export function reducedLoad(_sessions: WorkoutRecord[]): boolean {
  return false;
}

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Nov 24–30", or "Nov 30–Dec 6" across a month. */
export function weekRange(monday: Date): string {
  const sunday = addDays(monday, 6);
  const from = `${MONTH[monday.getMonth()]} ${monday.getDate()}`;
  return monday.getMonth() === sunday.getMonth()
    ? `${from}–${sunday.getDate()}`
    : `${from}–${MONTH[sunday.getMonth()]} ${sunday.getDate()}`;
}

export interface WeekReview {
  /** Monday `YYYY-MM-DD`. */
  weekStart: string;
  range: string;
  sessions: number;
  planned: number;
  sets: number;
  prs: number;
  firstWeek: boolean;
  line: string;
}

/** One week's review: sessions and sets from `weekSummary`, PRs from S9, the line from `reviewCoachLine`. */
export function weekReview(history: WorkoutRecord[], week: string | Date, daysPerWeek: number, showLoadFor?: ShowLoadFor): WeekReview | null {
  const monday = typeof week === 'string' ? mondayOfKey(week) : mondayOf(week);
  if (!monday) return null;
  const summary = weekSummary(history, monday);
  const planned = plannedCount(daysPerWeek);
  const prs = weekPrs(history, monday, showLoadFor);
  const first = firstTrainedMonday(history, addDays(monday, 6));
  const firstWeek = !first || first.getTime() >= monday.getTime();
  const line = reviewCoachLine({
    sessions: summary.sessions,
    planned,
    sets: summary.sets,
    prs,
    firstWeek,
    reducedLoad: reducedLoad(weekSessions(history, monday)),
    highVolume: highVolume(history, monday, summary.sets),
  });
  return { weekStart: summary.weekStart, range: weekRange(monday), sessions: summary.sessions, planned, sets: summary.sets, prs, firstWeek, line };
}

/** Sunday, local. */
export const isSunday = (now: Date) => now.getDay() === 0;

/**
 * Progress › Weeks: every week from the first counted session's week, newest first. The current week is
 * listed only from its Sunday on (it is "reviewed" on Sunday); weeks before the first session never are.
 */
export function reviewWeeks(history: WorkoutRecord[], now: Date, daysPerWeek: number, showLoadFor?: ShowLoadFor): WeekReview[] {
  const thisMonday = mondayOf(now);
  const first = firstTrainedMonday(history, now);
  if (!first) return [];
  const last = isSunday(now) ? thisMonday : addDays(thisMonday, -7);
  const cache = new Map<string, (kg: number) => string>();
  const cached: ShowLoadFor | undefined = showLoadFor && ((id) => {
    let fn = cache.get(id);
    if (!fn) {
      fn = showLoadFor(id);
      cache.set(id, fn);
    }
    return fn;
  });
  const weeks: WeekReview[] = [];
  for (let monday = last; monday.getTime() >= first.getTime(); monday = addDays(monday, -7)) {
    const review = weekReview(history, monday, daysPerWeek, cached);
    if (review) weeks.push(review);
  }
  return weeks;
}

export interface NextWeek {
  /** "Upper A Tue", one per planned day. */
  items: string[];
  days: number;
  minutes: number;
}

/**
 * Next week's preview: the planned weekdays S11 would pick from next week's composed rotation, named in
 * turn by the plan's day names from the day up next (as the This week card names its days).
 */
export function nextWeekPreview(history: WorkoutRecord[], now: Date, daysPerWeek: number, nextNames: string[], minutes: number): NextWeek {
  const nextMonday = addDays(mondayOf(now), 7);
  const week = composeWeek(history, nextMonday);
  const days = plannedWeekdays(week, daysPerWeek);
  const names = nextNames.map((name) => name.trim()).filter(Boolean);
  return {
    items: days.map((index, order) => (names.length ? `${names[order % names.length]} ${WEEKDAY_SHORT[index]}` : WEEKDAY_SHORT[index])),
    days: days.length,
    minutes,
  };
}

/**
 * Whether Today shows the review card: on Sunday, no workout open, not dismissed this week, and either
 * a counted session this week or not the lifter's first week.
 */
export function showsReviewCard(history: WorkoutRecord[], now: Date, opts: { workoutOpen: boolean; dismissed: string[] }): boolean {
  if (!isSunday(now) || opts.workoutOpen) return false;
  const monday = mondayOf(now);
  if (opts.dismissed.includes(dayKey(monday))) return false;
  if (weekSummary(history, monday).sessions > 0) return true;
  const first = firstTrainedMonday(history, now);
  return first !== null && first.getTime() < monday.getTime();
}
