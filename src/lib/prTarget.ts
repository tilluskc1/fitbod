import { bestCompletedSet } from './plan.ts';
import type { ExercisePerformance, PerformanceSet } from './progression.ts';

/**
 * (S15, #522) The reserved line under the focus card's Log button, before the set is logged. Wording
 * signed off by Coach (2026-12-02). It reads "Log 50 × 6 to beat your PR by 1 rep" only when ALL hold:
 *
 * 1. the exercise has at least one completed past session (with a logged set);
 * 2. the next set, as it stands on the card (the programmed set unless the lifter changed it), beats the
 *    best set so far: every completed past session plus the sets already logged today, so a PR beaten
 *    earlier today is never offered again;
 * 3. it is not a deload (the planner stepped this exercise down);
 * 4. no set logged earlier today on this exercise came in below its matched prior set (the same set
 *    number from the last completed session, that session's last set when it logged fewer: the #509 match);
 * 5. the planner did not pull this exercise back for soreness or the time budget.
 *
 * Otherwise the same line holds the plain prescribed set: no "beat" or "PR" words, same height.
 * Loads compare as the lifter reads them (two stored loads that both show "45" are one load), as in S9.
 */
export type PrTargetKind = 'beat' | 'plain';

export interface PrTarget {
  kind: PrTargetKind;
  text: string;
}

export interface PrTargetInput {
  /** The set about to be logged, in kilograms. */
  set: PerformanceSet;
  /** Completed past sessions of this exercise on this setup, most recent first. */
  sessions: ExercisePerformance[];
  /** This exercise's sets logged earlier today, in the order they were logged. */
  earlierToday: PerformanceSet[];
  /** The planner stepped this exercise down (a deload). */
  deload: boolean;
  /** The planner pulled this exercise back for soreness or the time budget. */
  pulledBack: boolean;
  /** A stored load as the lifter reads it, in their unit (no unit label). */
  showLoad: (kg: number) => string;
  unitLabel: string;
  /** Seconds held rather than reps. */
  holds: boolean;
  /** Nothing to weigh: a reps-only (or seconds-only) row. */
  noWeight?: boolean;
}

const SAME = 0.001;

function trim(value: number): string {
  return String(Math.round(value * 10) / 10);
}

export function prTarget(input: PrTargetInput): PrTarget {
  const { set, sessions, earlierToday, showLoad, unitLabel, holds } = input;
  const read = (kg: number) => {
    const shown = Number(showLoad(kg));
    return Number.isFinite(shown) ? shown : kg;
  };
  const count = (reps: number) => (holds ? `${reps} sec` : `${reps} ${reps === 1 ? 'rep' : 'reps'}`);
  const loaded = !input.noWeight && set.weight > 0;
  // "50 × 6" in the beat line (the unit sits on the delta); the plain line names the unit once.
  const what = loaded ? `${showLoad(set.weight)} × ${holds ? `${set.reps} sec` : set.reps}` : count(set.reps);
  const plain: PrTarget = {
    kind: 'plain',
    text: loaded ? `Planned ${showLoad(set.weight)} ${unitLabel} × ${holds ? `${set.reps} sec` : count(set.reps)}` : `Planned ${count(set.reps)}`,
  };
  if (set.reps <= 0) return plain;

  // 1. At least one completed past session.
  const past = sessions.filter((session) => session.done.length > 0);
  if (past.length === 0) return plain;
  // 3. and 5. The planner's own pull-backs.
  if (input.deload || input.pulledBack) return plain;

  // 4. Every set logged earlier today met or beat its matched prior set.
  const last = past[0];
  const below = earlierToday.some((row, ordinal) => {
    const then = last.done[Math.min(ordinal, last.done.length - 1)];
    const now = read(row.weight);
    const was = read(then.weight);
    return now < was - SAME || (Math.abs(now - was) < SAME && row.reps < then.reps);
  });
  if (below) return plain;

  // 2. The set beats the best so far: heavier, or the same load for more reps (the S9 "new best").
  const best = bestCompletedSet(
    [...past.flatMap((session) => session.done), ...earlierToday]
      .map((row) => ({ weight: read(row.weight), reps: row.reps, done: true, completedAt: null })),
  );
  if (!best) return plain;
  const now = read(set.weight);
  if (now > best.weight + SAME) {
    return { kind: 'beat', text: `Log ${what} to beat your PR by ${trim(now - best.weight)} ${unitLabel}` };
  }
  if (Math.abs(now - best.weight) < SAME && set.reps > best.reps) {
    return { kind: 'beat', text: `Log ${what} to beat your PR by ${count(set.reps - best.reps)}` };
  }
  return plain;
}

/**
 * (S15, #522 review 1, Coach rule) The set the reserved line judges and shows: the set AS PROGRAMMED, never
 * the card's stepped values. A set added past the plan reads like the last planned set; no planned load
 * (a first time) takes the suggested start; nothing planned at all falls back to the card's set.
 */
export function programmedSet(
  planned: readonly PerformanceSet[],
  setIndex: number,
  card: PerformanceSet,
  suggested?: number | null,
): PerformanceSet {
  const row = planned.length > 0 ? planned[Math.min(setIndex, planned.length - 1)] : undefined;
  if (!row) return { weight: card.weight, reps: card.reps };
  return { weight: row.weight > 0 ? row.weight : suggested ?? card.weight, reps: row.reps };
}
