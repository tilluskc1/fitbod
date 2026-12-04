import type { UsageEvent } from './events.ts';

/**
 * Beta retention (friends beta): of testers whose first completed workout is at least seven full days
 * old, how many logged a second distinct completed workout inside those seven days?
 *
 * Reads only the anonymous usage events (#359): tester id, event name, time. No workout details.
 *  - Completed = `workout-finished`. `workout-started` (a draft) and `workout-cut-short` never count.
 *  - Duplicate saves: no workout id exists, so two finishes by one tester within DUPLICATE_MS are one workout.
 *  - Test accounts: ids (or id prefixes, as the admin page shows 8 characters) passed in `exclude` are dropped.
 *  - Every other tester lands in exactly one group, so nobody disappears from the report.
 * Pure: the caller passes `now`.
 */
export const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const DUPLICATE_MS = 30 * 60 * 1000;

export interface BetaReport {
  /** Testers with at least one event, after exclusions. */
  testers: number;
  /** Never saved a completed workout. */
  noFirstWorkout: number;
  /** First completed workout is under seven days old: too early to judge. */
  inWindow: number;
  /** First completed workout is a full seven days old or more: the denominator. */
  eligible: number;
  /** Of the eligible, how many saved a second distinct workout inside the window. */
  repeated: number;
  /** repeated / eligible as a whole percent, or null with nobody eligible. */
  ratePercent: number | null;
}

function excluded(id: string, exclude: readonly string[]): boolean {
  return exclude.some((entry) => entry !== '' && id.startsWith(entry));
}

/** Completed-workout times for one tester, oldest first, with duplicate saves merged into the first. */
export function completedTimes(times: number[]): number[] {
  const kept: number[] = [];
  for (const time of [...times].sort((a, b) => a - b)) {
    if (kept.length === 0 || time - kept[kept.length - 1] >= DUPLICATE_MS) kept.push(time);
  }
  return kept;
}

export function betaReport(events: UsageEvent[], now: Date, exclude: readonly string[] = []): BetaReport {
  const byTester = new Map<string, number[]>();
  for (const event of events) {
    if (excluded(event.testerId, exclude)) continue;
    const list = byTester.get(event.testerId) ?? [];
    if (event.event === 'workout-finished') {
      const time = Date.parse(event.createdAt);
      if (Number.isFinite(time)) list.push(time);
    }
    byTester.set(event.testerId, list);
  }
  let noFirstWorkout = 0;
  let inWindow = 0;
  let eligible = 0;
  let repeated = 0;
  for (const times of byTester.values()) {
    const done = completedTimes(times);
    if (done.length === 0) {
      noFirstWorkout += 1;
    } else if (now.getTime() - done[0] < WINDOW_MS) {
      inWindow += 1;
    } else {
      eligible += 1;
      if (done.length > 1 && done[1] - done[0] <= WINDOW_MS) repeated += 1;
    }
  }
  return {
    testers: byTester.size,
    noFirstWorkout,
    inWindow,
    eligible,
    repeated,
    ratePercent: eligible === 0 ? null : Math.round((repeated / eligible) * 100),
  };
}

export function formatBetaReport(report: BetaReport): string {
  const rate = report.ratePercent === null ? 'no one is past seven days yet' : `${report.ratePercent}%`;
  return [
    'Second workout within 7 days of the first',
    `  ${report.repeated} of ${report.eligible} testers, ${rate}`,
    '',
    'Not in that rate (counted here so nobody disappears):',
    `  ${report.inWindow} still inside their seven days (first workout under 7 days ago)`,
    `  ${report.noFirstWorkout} have not saved a first completed workout`,
    '',
    `${report.testers} testers seen in total. A 5-10 person beta is a learning signal, not proof of retention.`,
  ].join('\n');
}

export interface TesterRow {
  /** First 8 characters of the tester id, as /admin shows it. */
  id: string;
  workouts: number;
  firstWorkout: string | null;
  group: 'eligible' | 'in-window' | 'no-workout';
}

/** Every tester, one row each, so a person can pick which ids are test accounts to exclude. */
export function testerRows(events: UsageEvent[], now: Date): TesterRow[] {
  const byTester = new Map<string, number[]>();
  for (const event of events) {
    const list = byTester.get(event.testerId) ?? [];
    const time = Date.parse(event.createdAt);
    if (event.event === 'workout-finished' && Number.isFinite(time)) list.push(time);
    byTester.set(event.testerId, list);
  }
  return [...byTester.entries()].map(([id, times]) => {
    const done = completedTimes(times);
    const group: TesterRow['group'] = done.length === 0 ? 'no-workout' : now.getTime() - done[0] < WINDOW_MS ? 'in-window' : 'eligible';
    return { id: id.slice(0, 8), workouts: done.length, firstWorkout: done.length ? new Date(done[0]).toISOString().slice(0, 10) : null, group };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

export function formatTesterRows(rows: TesterRow[]): string {
  return [
    'Testers (first 8 characters of the id). Pass the test accounts to --exclude id,id:',
    ...rows.map((r) => `  ${r.id}  ${r.workouts} workouts  first ${r.firstWorkout ?? 'none'}  ${r.group}`),
  ].join('\n');
}
