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

const DAY_TYPE_LETTER: Record<DayType, string> = { Upper: 'U', Lower: 'L', Full: 'F', Rest: 'R', Abs: 'A' };
// Always the 3-letter weekday, in both modes: a single weekday letter is ambiguous (Tue/Thu, Sat/Sun)
// and "compact" only ever means the day-*type* label shrinks to a letter, never the weekday.
// Exported so Plan's "Up next" card (#476) can name the day after next without a second list.
export const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Props {
  week: WeekPlan;
  now: Date;
  /**
   * 'full' names every day in words; 'compact' is one letter each. Both the split and plan screens
   * use 'compact' (the default) — a single slim row is a hard requirement on both (map/strip visible
   * without scrolling at 360/390), and full words don't fit that row's height budget. 'full' exists
   * for a future wider layout that can afford it.
   */
  mode?: 'full' | 'compact';
  /** Seven per-day labels (Monday first) that replace the day-type words: null reads as a rest dash. */
  labels?: (string | null)[];
}

/**
 * (#476) The Monday-through-Sunday rotation, shared between the split and plan screens so both read
 * the exact same stored `WeekPlan` instead of two components each deciding their own label for a
 * day type (lesson 33).
 */
export default function WeekStrip({ week, now, mode = 'compact', labels }: Props) {
  const todayKey = dayKey(now);
  return (
    <div className={`week-strip week-strip--${mode}`} role="list" aria-label="This week's rotation">
      {week.days.map((day, index) => {
        const isToday = day.date === todayKey;
        return (
          <div
            key={day.date}
            role="listitem"
            aria-current={isToday ? 'date' : undefined}
            className={`week-strip__day${isToday ? ' week-strip__day--today' : ''}`}
          >
            <span className="week-strip__weekday">{WEEKDAY_SHORT[index % 7]}</span>
            <span className="week-strip__type">
              {labels ? labels[index] ?? '–' : mode === 'full' ? DAY_TYPE_WORD[day.type] : DAY_TYPE_LETTER[day.type]}
            </span>
            {(!labels || isToday) && day.supersets && <span className="week-strip__badge" title="Paired into supersets">SS</span>}
            {!labels && day.changedByYou && <span className="week-strip__changed" title="Changed by you">⇄</span>}
          </div>
        );
      })}
    </div>
  );
}
