/**
 * (S10) POST /api/push/subscription saves or updates one phone's subscription and reminder plan.
 * DELETE /api/push/subscription removes it. Body shapes are in src/lib/push.ts (the client API).
 */
import { cleanPlan, cleanSubscription, isPushEndpoint, isTimeZone } from '../_lib/reminders.js';
import { callerOf, crossOrigin, json, readJson } from '../_lib/http.js';
import { allowWrite, deleteSubscription, saveSubscription } from '../_lib/store.js';

export async function POST(request: Request): Promise<Response> {
  if (crossOrigin(request)) return json(403, { error: 'forbidden' });
  const read = await readJson(request);
  if ('error' in read) return read.error;
  const input = (read.body ?? {}) as { subscription?: unknown; timeZone?: unknown; hour?: unknown; plan?: unknown};
  const subscription = cleanSubscription(input.subscription);
  const plan = cleanPlan(input.plan);
  // `hour` left out keeps the saved one (a plan sync must not reset the person's chosen time).
  const hour = input.hour ?? null;
  const hourOk = hour === null || (Number.isInteger(hour) && (hour as number) >= 0 && (hour as number) <= 23);
  if (!subscription || !plan || !isTimeZone(input.timeZone) || !hourOk) {
    return json(400, { error: 'invalid' });
  }
  try {
    if (!(await allowWrite(callerOf(request), Date.now()))) return json(429, { error: 'slow down' });
    const saved = await saveSubscription({ ...subscription, timeZone: input.timeZone, hour: hour as number | null, plan });
    return saved ? json(200, { ok: true }) : json(503, { error: 'full' });
  } catch (error) {
    console.error('push subscription save failed', (error as Error).message);
    return json(503, { error: 'unavailable' });
  }
}

export async function DELETE(request: Request): Promise<Response> {
  if (crossOrigin(request)) return json(403, { error: 'forbidden' });
  const read = await readJson(request);
  if ('error' in read) return read.error;
  const endpoint = (read.body as { endpoint?: unknown } | null)?.endpoint;
  if (!isPushEndpoint(endpoint)) return json(400, { error: 'invalid' });
  try {
    await deleteSubscription(endpoint);
    return json(204, null);
  } catch (error) {
    console.error('push subscription delete failed', (error as Error).message);
    return json(503, { error: 'unavailable' });
  }
}
