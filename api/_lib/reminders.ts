/**
 * (S10) Which reminder, if any, one subscriber gets on one run of the sender. Pure: no clock, no
 * network, no storage, so the rules are unit-tested (tests/pushReminders.test.ts) and the API files
 * only wire them to Turso and web-push.
 *
 * The phone owns the plan (all workout data is local). It sends the server a small window of days
 * (`ReminderPlan`) whenever the plan changes or a workout finishes; the server never reads anything else.
 *
 * Rules (S10, decision D5):
 * - A planned day that is not done yet: one morning reminder at the subscriber's hour.
 * - The day after a missed planned day, when today is not itself planned: one kind nudge.
 * - A rest day (no planned entry) and a done day: nothing.
 * - At most one push per local day (`lastSent`), so a late or repeated scheduler run never doubles up.
 */

export type PlannedDay = { date: string; title: string; minutes?: number };
export type ReminderPlan = { days: PlannedDay[]; done: string[] };
export type Reminder = { kind: 'planned' | 'missed'; title: string; body: string; tag: string; url: string };

export const LIMITS = { days: 21, done: 14, title: 40, minutes: 240 } as const;
/** A scheduler run up to this many hours after the subscriber's hour still sends (GitHub cron runs late). */
export const LATE_HOURS = 2;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The subscriber's local date (YYYY-MM-DD) and hour at `now`. Throws on an unknown time zone. */
export function localClock(now: Date, timeZone: string): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

export function previousDay(date: string): string {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Strict shape check for what a phone sends. Returns a clean copy, or null when anything is off. */
export function cleanPlan(input: unknown): ReminderPlan | null {
  if (!input || typeof input !== 'object') return null;
  const { days, done } = input as { days?: unknown; done?: unknown };
  if (!Array.isArray(days) || days.length > LIMITS.days) return null;
  if (!Array.isArray(done) || done.length > LIMITS.done) return null;
  const cleanDays: PlannedDay[] = [];
  for (const day of days) {
    if (!day || typeof day !== 'object') return null;
    const { date, title, minutes } = day as { date?: unknown; title?: unknown; minutes?: unknown };
    if (typeof date !== 'string' || !DAY.test(date)) return null;
    if (typeof title !== 'string') return null;
    const name = title.trim();
    if (name.length < 1 || name.length > LIMITS.title) return null;
    if (minutes !== undefined && (!Number.isInteger(minutes) || (minutes as number) < 1 || (minutes as number) > LIMITS.minutes)) return null;
    cleanDays.push(minutes === undefined ? { date, title: name } : { date, title: name, minutes: minutes as number });
  }
  if (!done.every((date) => typeof date === 'string' && DAY.test(date))) return null;
  return { days: cleanDays, done: [...(done as string[])] };
}

/** The reminder for `today`, ignoring the hour (see `dueReminder`). */
export function reminderFor(plan: ReminderPlan, today: string): Reminder | null {
  const done = new Set(plan.done);
  const planned = plan.days.find((day) => day.date === today);
  if (planned) {
    if (done.has(today)) return null;
    return {
      kind: 'planned',
      title: planned.minutes ? `${planned.title} today · ${planned.minutes} min` : `${planned.title} today`,
      body: 'Your workout is ready when you are.',
      tag: `planned-${today}`,
      url: '/',
    };
  }
  const yesterday = previousDay(today);
  const missed = plan.days.find((day) => day.date === yesterday);
  if (missed && !done.has(yesterday)) {
    return {
      kind: 'missed',
      title: `${missed.title} is still waiting`,
      body: 'Yesterday slipped by. A short session today keeps the week on track.',
      tag: `missed-${today}`,
      url: '/',
    };
  }
  return null;
}

/** What to send one subscriber at `now`, or null: not their hour, already sent today, or nothing due. */
export function dueReminder(
  sub: { timeZone: string; hour: number; lastSent: string | null; plan: ReminderPlan },
  now: Date,
): { date: string; reminder: Reminder } | null {
  const local = localClock(now, sub.timeZone);
  if (sub.lastSent === local.date) return null;
  if (local.hour < sub.hour || local.hour > sub.hour + LATE_HOURS) return null;
  const reminder = reminderFor(sub.plan, local.date);
  return reminder ? { date: local.date, reminder } : null;
}

/** Push services a subscription may point at. Anything else is refused, so the sender never posts to an arbitrary URL. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^web\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1024) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.port === '' && url.username === '' && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

const KEY = /^[A-Za-z0-9_-]+={0,2}$/;

/** A browser PushSubscription as JSON: an allowed endpoint and its two keys. */
export function cleanSubscription(input: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  if (!input || typeof input !== 'object') return null;
  const { endpoint, keys } = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (!isPushEndpoint(endpoint) || !keys || typeof keys !== 'object') return null;
  const { p256dh, auth } = keys;
  if (typeof p256dh !== 'string' || p256dh.length < 80 || p256dh.length > 100 || !KEY.test(p256dh)) return null;
  if (typeof auth !== 'string' || auth.length < 16 || auth.length > 32 || !KEY.test(auth)) return null;
  return { endpoint, p256dh, auth };
}
