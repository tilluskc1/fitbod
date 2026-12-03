/**
 * (S10) POST /api/push/move: the service worker's `pushsubscriptionchange` handler moves a saved plan from
 * the old endpoint to the browser's new subscription. Body: { from: oldEndpoint, subscription }.
 * Holding the old endpoint is the proof of ownership, the same as for DELETE /api/push/subscription.
 */
import { cleanSubscription, isPushEndpoint } from '../_lib/reminders.js';
import { callerOf, crossOrigin, json, readJson } from '../_lib/http.js';
import { allowWrite, moveSubscription } from '../_lib/store.js';

export async function POST(request: Request): Promise<Response> {
  if (crossOrigin(request)) return json(403, { error: 'forbidden' });
  const read = await readJson(request);
  if ('error' in read) return read.error;
  const input = (read.body ?? {}) as { from?: unknown; subscription?: unknown };
  const subscription = cleanSubscription(input.subscription);
  if (!subscription || !isPushEndpoint(input.from)) return json(400, { error: 'invalid' });
  try {
    if (!(await allowWrite(callerOf(request), Date.now()))) return json(429, { error: 'slow down' });
    return (await moveSubscription(input.from, subscription)) ? json(200, { ok: true }) : json(404, { error: 'not found' });
  } catch (error) {
    console.error('push move failed', (error as Error).message);
    return json(503, { error: 'unavailable' });
  }
}
