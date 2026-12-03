/**
 * (S10) POST /api/push/send: the scheduler's entry point (.github/workflows/push-reminders.yml calls it
 * hourly with `Authorization: Bearer <CRON_SECRET>`). Each subscriber gets at most one push per local
 * day, at their hour; the rules live in ../_lib/reminders.ts. Gone subscriptions (404/410) are deleted.
 */
import { timingSafeEqual } from 'node:crypto';
import { sendNotification } from 'web-push';
import { dueReminder } from '../_lib/reminders.js';
import { json } from '../_lib/http.js';
import { deleteSubscriptionById, listSubscriptions, markSent } from '../_lib/store.js';

const BATCH = 10;
/** A morning reminder that arrives after lunch is worse than none. */
const TTL_SECONDS = 4 * 60 * 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get('authorization') ?? '';
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(request: Request): Promise<Response> {
  if (!authorized(request)) return json(401, { error: 'unauthorized' });
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return json(503, { error: 'push not configured' });
  const vapidDetails = { subject: process.env.VAPID_SUBJECT || 'https://fitbod-chi.vercel.app', publicKey, privateKey };

  const now = new Date();
  const counts = { checked: 0, due: 0, sent: 0, removed: 0, failed: 0 };
  let subscriptions;
  try {
    subscriptions = await listSubscriptions();
  } catch (error) {
    console.error('push send: store read failed', (error as Error).message);
    return json(503, { error: 'unavailable' });
  }
  counts.checked = subscriptions.length;

  const due = subscriptions.flatMap((sub) => {
    try {
      const hit = dueReminder(sub, now);
      return hit ? [{ sub, ...hit }] : [];
    } catch {
      return [];
    }
  });
  counts.due = due.length;

  for (let i = 0; i < due.length; i += BATCH) {
    await Promise.all(
      due.slice(i, i + BATCH).map(async ({ sub, date, reminder }) => {
        try {
          await sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify(reminder),
            { vapidDetails, TTL: TTL_SECONDS, urgency: 'normal', topic: reminder.kind, timeout: 8000 },
          );
          await markSent(sub.id, date);
          counts.sent += 1;
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await deleteSubscriptionById(sub.id).catch(() => undefined);
            counts.removed += 1;
          } else {
            console.error('push send failed', status ?? (error as Error).message);
            counts.failed += 1;
          }
        }
      }),
    );
  }
  return json(200, counts);
}
