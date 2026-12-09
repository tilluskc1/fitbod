import assert from 'node:assert/strict';
import test from 'node:test';
import { betaReport, formatBetaReport, testerRows, formatTesterRows, DUPLICATE_MS, WINDOW_MS } from '../src/lib/betaRetention.ts';
import type { UsageEvent } from '../src/lib/events.ts';

const NOW = new Date('2026-12-20T12:00:00Z');
const hours = (n: number) => n * 60 * 60 * 1000;
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const ev = (testerId: string, event: UsageEvent['event'], createdAt: string): UsageEvent =>
  ({ testerId, event, dayType: 'push', appVersion: 'x', date: createdAt.slice(0, 10), createdAt });
const done = (id: string, msAgo: number) => ev(id, 'workout-finished', ago(msAgo));
const DAY = hours(24);

test('repeat inside seven days counts, repeat after day seven does not', () => {
  const report = betaReport([
    done('aaaaaaaa1', 12 * DAY), done('aaaaaaaa1', 9 * DAY), // second on day 3: counts
    done('bbbbbbbb2', 12 * DAY), done('bbbbbbbb2', 3 * DAY), // second on day 9: no
    done('cccccccc3', 10 * DAY), // never repeated
  ], NOW);
  assert.equal(report.eligible, 3);
  assert.equal(report.repeated, 1);
  assert.equal(report.ratePercent, 33);
});

test('duplicate saves collapse into one workout', () => {
  const report = betaReport([done('aaaaaaaa1', 10 * DAY), done('aaaaaaaa1', 10 * DAY - 60_000), done('aaaaaaaa1', 10 * DAY - DUPLICATE_MS + 1)], NOW);
  assert.equal(report.eligible, 1);
  assert.equal(report.repeated, 0);
  const real = betaReport([done('aaaaaaaa1', 10 * DAY), done('aaaaaaaa1', 10 * DAY - hours(26))], NOW);
  assert.equal(real.repeated, 1);
});

test('testers inside their seven days or with no first workout are reported apart, not in the rate', () => {
  const report = betaReport([
    done('aaaaaaaa1', 10 * DAY), done('aaaaaaaa1', 8 * DAY),
    done('bbbbbbbb2', 2 * DAY), done('bbbbbbbb2', 1 * DAY), // window still open
    done('cccccccc3', WINDOW_MS - 1000), // 1 s short of seven days
    ev('dddddddd4', 'workout-started', ago(9 * DAY)), // draft only
    ev('eeeeeeee5', 'workout-cut-short', ago(9 * DAY)), // cut short is not completed
  ], NOW);
  assert.deepEqual(report, { testers: 5, noFirstWorkout: 2, inWindow: 2, eligible: 1, repeated: 1, ratePercent: 100 });
  assert.equal(report.noFirstWorkout + report.inWindow + report.eligible, report.testers);
});

test('exactly seven days old is eligible; nobody eligible gives no rate', () => {
  assert.equal(betaReport([done('aaaaaaaa1', WINDOW_MS)], NOW).eligible, 1);
  const none = betaReport([done('aaaaaaaa1', DAY)], NOW);
  assert.equal(none.ratePercent, null);
  assert.match(formatBetaReport(none), /0 of 0 testers, no one is past seven days yet/);
});

test('test accounts are excluded by id or prefix', () => {
  const events = [done('aaaaaaaa1', 10 * DAY), done('aaaaaaaa1', 9 * DAY), done('zzzzzzzz9', 10 * DAY)];
  assert.equal(betaReport(events, NOW).testers, 2);
  const report = betaReport(events, NOW, ['zzzzzzzz']);
  assert.equal(report.testers, 1);
  assert.equal(betaReport(events, NOW, ['']).testers, 2);
});

test('report text shows count and rate', () => {
  const text = formatBetaReport(betaReport([done('a1111111', 10 * DAY), done('a1111111', 9 * DAY), done('b2222222', 10 * DAY)], NOW));
  assert.match(text, /1 of 2 testers, 50%/);
  assert.match(text, /learning signal, not proof/);
});

test('testerRows lists every tester by 8-character id with workouts and group', () => {
  const rows = testerRows([
    done('aaaaaaaa1111', 12 * DAY), done('aaaaaaaa1111', 9 * DAY),
    done('bbbbbbbb2222', 2 * DAY),
    ev('cccccccc3333', 'workout-started', ago(DAY)),
  ], NOW);
  assert.deepEqual(rows.map((r) => [r.id, r.workouts, r.group]), [
    ['aaaaaaaa', 2, 'eligible'], ['bbbbbbbb', 1, 'in-window'], ['cccccccc', 0, 'no-workout'],
  ]);
  assert.match(formatTesterRows(rows), /aaaaaaaa.*2 workouts/);
});
