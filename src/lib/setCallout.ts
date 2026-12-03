import { bestCompletedSet } from './plan.ts';
import type { ExercisePerformance, PerformanceSet } from './progression.ts';

/**
 * (S9) The one line under Log that answers "how does this set compare?". Wording signed off by Coach (2026-12-02): facts only, no praise or judgement.
 * The set is compared with the same logged set number from the last completed session of this exercise
 * on the same setup (that session's last set when it logged fewer). A new best beats every earlier
 * completed session and every earlier set today: heavier, or the same load for more reps. No line on
 * the first-ever session of an exercise.
 */
export type CalloutKind = 'best' | 'load' | 'reps' | 'same' | 'below';

export interface SetCallout {
  kind: CalloutKind;
  text: string;
}

export interface CalloutInput {
  /** The exercise's display name, for "New best on …" and the prefix. */
  name: string;
  /** The set just logged, in kilograms. */
  set: PerformanceSet;
  /** Its place among this exercise's logged sets today (0 = the first one logged). */
  ordinal: number;
  /** This exercise's sets logged before it today. */
  earlierToday: PerformanceSet[];
  /** Earlier completed sessions of this exercise on this setup, most recent first. */
  sessions: ExercisePerformance[];
  /** A stored load as the lifter reads it, in their unit (no unit label). */
  showLoad: (kg: number) => string;
  unitLabel: string;
  /** Reps, or seconds for a timed hold. */
  holds: boolean;
  /** Name the exercise first: the line sits on another exercise's card. */
  prefix: boolean;
  now: Date;
}

const SAME = 0.001;

function trim(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function when(date: string, now: Date): string {
  const then = new Date(date);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(then)) / 86_400_000);
  if (days < 1 || days > 6) return 'last time';
  return `last ${then.toLocaleDateString('en-US', { weekday: 'short' })}`;
}

export function setCallout(input: CalloutInput): SetCallout | null {
  const { set, sessions, showLoad, holds } = input;
  const last = sessions[0];
  if (!last || last.done.length === 0) return null;
  const what = (row: PerformanceSet) => {
    const count = holds ? `${row.reps} sec` : row.weight > 0 ? String(row.reps) : `${row.reps} reps`;
    return row.weight > 0 ? `${showLoad(row.weight)} × ${count}` : count;
  };
  const lead = input.prefix ? `${input.name} · ` : '';

  // Loads compare as the lifter reads them: two stored loads that both show "45" are the same load.
  const read = (kg: number) => {
    const shown = Number(showLoad(kg));
    return Number.isFinite(shown) ? shown : kg;
  };
  const now = { weight: read(set.weight), reps: set.reps };
  const before = bestCompletedSet(
    [...sessions.flatMap((session) => session.done), ...input.earlierToday]
      .map((row) => ({ weight: read(row.weight), reps: row.reps, done: true, completedAt: null })),
  );
  if (before && (now.weight > before.weight + SAME
    || (Math.abs(now.weight - before.weight) < SAME && now.reps > before.reps))) {
    return { kind: 'best', text: `${input.prefix ? `New best on ${input.name}` : 'New best'} · ${what(set)}` };
  }

  const then = last.done[Math.min(input.ordinal, last.done.length - 1)];
  const thenWeight = read(then.weight);
  const ago = when(last.date, input.now);
  const sameLoad = Math.abs(now.weight - thenWeight) < SAME;
  if (sameLoad && set.reps === then.reps) {
    return { kind: 'same', text: `${lead}${what(set)} · same as ${ago}` };
  }
  const was = `${ago} ${what(then)}`;
  if (now.weight > thenWeight + SAME) {
    return { kind: 'load', text: `${lead}${what(set)} · ${was} · +${trim(now.weight - thenWeight)} ${input.unitLabel}` };
  }
  if (sameLoad && set.reps > then.reps) {
    return { kind: 'reps', text: `${lead}${what(set)} · ${was} · +${set.reps - then.reps} ${holds ? 'sec' : 'reps'}` };
  }
  return { kind: 'below', text: `${lead}${what(set)} · ${was}` };
}
