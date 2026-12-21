import type { DayType, WeekPlan } from '../types';
import { dayKey } from '../lib/plan';

/**
 * (#476) The week rotation's own day-type words, reused verbatim on both screens so "Full" never
 * reads differently in two places.
 */
export const DAY_TYPE_WORD: Record<DayType, string> = {
  Upper: 'Upper',
  Lower: 'Lower',
  Full: 'Full body',
  Rest: 'Rest',
  Abs: 'Abs',
};

// (design P1) Short words, not letters: "U" meant nothing to a first-time lifter. Fits 7 columns at 360 wide.
const DAY_TYPE_SHORT: Record<DayType, string> = { Upper: 'Upper', Lower: 'Lower', Full: 'Full', Rest: 'Rest', Abs: 'Abs' };
// Always the 3-letter weekday, in both modes: a single weekday letter is ambiguous (Tue/Thu, Sat/Sun)
// and "compact" only ever means the day-*type* label shortens ("Full", not "Full body"), never the weekday.
// Exported so Plan's "Up next" card (#476) can name the day after next without a second list.
export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Props {
  week: WeekPlan;
  now: Date;
  /**
   * 'full' names every day in words; 'compact' (the default, both screens) uses the short word
   * ("Full", not "Full body") so one slim row still fits at 360 wide.
   */
  mode?: 'full' | 'compact';
  /** Seven per-day labels (Monday first) that replace the day-type words: null reads as "Rest". */
  labels?: (string | null)[];
  /**
   * (design P1) What was trained each day this week (Monday first, `trainedLabels`): a trained day shows
   * its name with a tick; an earlier day with nothing trained reads "Rest", whatever the plan said.
   */
  trained?: (string | null)[];
}

/**
 * (#476) The Monday-through-Sunday rotation, shared between the split and plan screens so both read
 * the exact same stored `WeekPlan` instead of two components each deciding their own label for a
 * day type (lesson 33).
 */
export default function WeekStrip({ week, now, mode = 'compact', labels, trained }: Props) {
  const todayKey = dayKey(now);
  return (
    <div className={`week-strip week-strip--${mode}`} role="list" aria-label="This week's rotation">
      {week.days.map((day, index) => {
        const isToday = day.date === todayKey;
        const done = trained?.[index] ?? null;
        const past = Boolean(trained) && day.date < todayKey;
        return (
          <div
            key={day.date}
            role="listitem"
            aria-current={isToday ? 'date' : undefined}
            className={`week-strip__day${isToday ? ' week-strip__day--today' : ''}${done ? ' week-strip__day--done' : past ? ' week-strip__day--past' : ''}`}
          >
            <span className="week-strip__weekday">{WEEKDAY_SHORT[index % 7]}</span>
            <span className="week-strip__type">
              {done ?? (past ? 'Rest' : labels ? labels[index] ?? 'Rest' : mode === 'full' ? DAY_TYPE_WORD[day.type] : DAY_TYPE_SHORT[day.type])}
            </span>
            {done && <span className="week-strip__tick" role="img" aria-label="Trained">✓</span>}
            {(!labels || isToday) && day.supersets && <span className="week-strip__badge" title="Paired into supersets">SS</span>}
            {!labels && day.changedByYou && <span className="week-strip__changed" title="Changed by you">⇄</span>}
          </div>
        );
      })}
    </div>
  );
}
