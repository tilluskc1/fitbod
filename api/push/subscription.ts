/**
 * (S10) POST /api/push/subscription saves or updates one phone's subscription and reminder plan.
 * DELETE /api/push/subscription removes it. Body shapes are in src/lib/push.ts (the client API).
 */
import { cleanPlan, cleanSubscription, isPushEndpoint, isTimeZone } from '../_lib/reminders.js';
import { crossOrigin, json, readJson } from '../_lib/http.js';
import { deleteSubscription, saveSubscription } from '../_lib/store.js';

export async function POST(request: Request): Promise<Response> {
  if (crossOrigin(request)) return json(403, { error: 'forbidden' });
  const read = await readJson(request);
  if ('error' in read) return read.error;
  const input = (read.body ?? {}) as { subscription?: unknown; timeZone?: unknown; hour?: unknown; plan?: unknown};
  const subscription = cleanSubscription(input.subscription);
  const plan = cleanPlan(input.plan);
  const hour = input.hour;
  if (!subscription || !plan || !isTimeZone(input.timeZone) || !Number.isInteger(hour) || (hour as number) < 0 || (hour as number) > 23) {
    return json(400, { error: 'invalid' });
  }
  try {
    const saved = await saveSubscription({ ...subscription, timeZone: input.timeZone, hour: hour as number, plan });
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
