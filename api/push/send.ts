/**
 * (S10) POST /api/push/send: the scheduler's entry point (.github/workflows/push-reminders.yml calls it
 * hourly with `Authorization: Bearer <CRON_SECRET>`). Each subscriber gets at most one push per local
 * day, at their hour; the rules live in ../_lib/reminders.ts. Gone subscriptions (404/410) are deleted.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { sendNotification } from 'web-push';
import { dueReminder } from '../_lib/reminders.js';
import { json } from '../_lib/http.js';
import { deleteSubscriptionById, listSubscriptions, markFailed, markSent, prune } from '../_lib/store.js';

const BATCH = 10;
/** Stop starting new batches after this long; vercel.json gives the function 60 s. Rows never sent come first, so a cut-off run is fair and the next hourly run finishes it. */
const BUDGET_MS = 40_000;
/** A morning reminder that arrives after lunch is worse than none. */
const TTL_SECONDS = 4 * 60 * 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${secret}`));
}

export async function POST(request: Request): Promise<Response> {
  if (!authorized(request)) return json(401, { error: 'unauthorized' });
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return json(503, { error: 'push not configured' });
  const vapidDetails = { subject: process.env.VAPID_SUBJECT || 'https://fitbod-chi.vercel.app', publicKey, privateKey };

  const started = Date.now();
  const now = new Date(started);
  const counts = { checked: 0, due: 0, sent: 0, removed: 0, failed: 0, pruned: 0, deferred: 0 };
  counts.pruned = await prune(started).catch(() => 0);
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

  const suspects: string[] = [];
  for (let i = 0; i < due.length; i += BATCH) {
    if (Date.now() - started > BUDGET_MS) {
      counts.deferred = due.length - i;
      break;
    }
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
            // Only a refusal of this subscription counts against it; timeouts, 429 and 5xx are the service's problem.
            if (status === 400 || status === 401 || status === 403 || status === 413) suspects.push(sub.id);
          }
        }
      }),
    );
  }
  // Most sends refused at once points at us (a bad VAPID key), not at the subscriptions: count nothing.
  const attempted = counts.sent + counts.failed + counts.removed;
  if (suspects.length && suspects.length * 2 <= attempted) {
    await Promise.all(suspects.map((id) => markFailed(id).catch(() => undefined)));
  }
  return json(200, counts);
}
