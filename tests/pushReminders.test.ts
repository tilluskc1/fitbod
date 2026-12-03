import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanPlan,
  cleanSubscription,
  dueReminder,
  isPushEndpoint,
  isTimeZone,
  localClock,
  previousDay,
  reminderFor,
  type ReminderPlan,
} from '../api/_lib/reminders.ts';

const plan: ReminderPlan = {
  days: [
    { date: '2026-12-01', title: 'Upper A' },
    { date: '2026-12-02', title: 'Lower A', minutes: 58 },
    { date: '2026-12-04', title: 'Upper B', minutes: 45 },
  ],
  done: ['2026-12-01'],
};

test('planned day not done: morning reminder with title and minutes', () => {
  const reminder = reminderFor(plan, '2026-12-02');
  assert.equal(reminder?.kind, 'planned');
  assert.equal(reminder?.title, 'Lower A today · 58 min');
});

test('planned day already done: nothing', () => {
  assert.equal(reminderFor({ ...plan, done: ['2026-12-02'] }, '2026-12-02'), null);
});

test('day after a missed planned day: one nudge', () => {
  const reminder = reminderFor(plan, '2026-12-03');
  assert.equal(reminder?.kind, 'missed');
  assert.match(reminder!.title, /Lower A/);
});

test('rest day after a done day: nothing', () => {
  assert.equal(reminderFor({ days: plan.days, done: ['2026-12-01', '2026-12-02'] }, '2026-12-03'), null);
});

test('rest day two days after the miss: nothing (nudge only once)', () => {
  assert.equal(reminderFor({ days: plan.days.slice(0, 2), done: plan.done }, '2026-12-04'), null);
});

test('planned day right after a miss gets the planned reminder, not two pushes', () => {
  const back2back: ReminderPlan = { days: [{ date: '2026-12-03', title: 'Full' }, { date: '2026-12-04', title: 'Upper B' }], done: [] };
  assert.equal(reminderFor(back2back, '2026-12-04')?.kind, 'planned');
});

test('stale plan (nothing near today): nothing', () => {
  assert.equal(reminderFor(plan, '2027-01-10'), null);
});

test('local clock follows the time zone, DST included', () => {
  assert.deepEqual(localClock(new Date('2026-12-02T15:30:00Z'), 'America/Los_Angeles'), { date: '2026-12-02', hour: 7 });
  assert.deepEqual(localClock(new Date('2026-12-02T15:30:00Z'), 'Asia/Kolkata'), { date: '2026-12-02', hour: 21 });
  assert.deepEqual(localClock(new Date('2026-07-02T14:30:00Z'), 'America/Los_Angeles'), { date: '2026-07-02', hour: 7 });
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
});

test('due only at the hour (or up to 2 hours late) and once a day', () => {
  const sub = { timeZone: 'America/Los_Angeles', hour: 7, lastSent: null, plan };
  assert.equal(dueReminder(sub, new Date('2026-12-02T14:59:00Z')), null); // 6:59
  assert.equal(dueReminder(sub, new Date('2026-12-02T15:07:00Z'))?.date, '2026-12-02'); // 7:07
  assert.equal(dueReminder(sub, new Date('2026-12-02T17:50:00Z'))?.date, '2026-12-02'); // 9:50
  assert.equal(dueReminder(sub, new Date('2026-12-02T18:05:00Z')), null); // 10:05
  assert.equal(dueReminder({ ...sub, lastSent: '2026-12-02' }, new Date('2026-12-02T15:07:00Z')), null);
});

test('plan validation refuses bad shapes and oversize input', () => {
  assert.ok(cleanPlan(plan));
  assert.equal(cleanPlan({ days: [{ date: '2026-12-2', title: 'x' }], done: [] }), null);
  assert.equal(cleanPlan({ days: [{ date: '2026-12-02', title: '' }], done: [] }), null);
  assert.equal(cleanPlan({ days: [{ date: '2026-12-02', title: 'x'.repeat(41) }], done: [] }), null);
  assert.equal(cleanPlan({ days: [{ date: '2026-12-02', title: 'x', minutes: 0 }], done: [] }), null);
  assert.equal(cleanPlan({ days: Array(22).fill({ date: '2026-12-02', title: 'x' }), done: [] }), null);
  assert.equal(cleanPlan({ days: [], done: ['nope'] }), null);
  assert.equal(cleanPlan(null), null);
});

test('time zones: real IANA names only', () => {
  assert.ok(isTimeZone('Europe/London'));
  assert.equal(isTimeZone('Mars/Base'), false);
  assert.equal(isTimeZone(42), false);
});

test('endpoints: known push services over https only', () => {
  assert.ok(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(isPushEndpoint('https://web.push.apple.com/QGx'));
  assert.ok(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x'));
  assert.ok(isPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=x'));
  assert.equal(isPushEndpoint('http://fcm.googleapis.com/fcm/send/abc'), false);
  assert.equal(isPushEndpoint('https://evil.example/fcm.googleapis.com'), false);
  assert.equal(isPushEndpoint('https://fcm.googleapis.com.evil.example/x'), false);
  assert.equal(isPushEndpoint('https://fcm.googleapis.com:8443/x'), false);
  assert.equal(isPushEndpoint('https://user@fcm.googleapis.com/x'), false);
  assert.equal(isPushEndpoint('https://169.254.169.254/latest'), false);
});

test('subscription keys are checked', () => {
  const p256dh = 'B' + 'A'.repeat(86);
  const auth = 'A'.repeat(22);
  assert.ok(cleanSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh, auth } }));
  assert.equal(cleanSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: 'short', auth } }), null);
  assert.equal(cleanSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh, auth: 'a b' } }), null);
  assert.equal(cleanSubscription({ endpoint: 'https://x.example/', keys: { p256dh, auth } }), null);
});

test('client key decoding matches the base64url VAPID key', async () => {
  const { keyBytes } = await import('../src/lib/push.ts');
  const bytes = keyBytes('BAEC_-8');
  assert.deepEqual([...bytes], [4, 1, 2, 255, 239]);
});
