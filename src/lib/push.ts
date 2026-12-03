/**
 * (S10) Push reminders: the client API the consent card and settings will call. No UI here.
 *
 *   pushAvailability()          'unsupported' | 'needs-install' | 'denied' | 'off' | 'on'
 *   enablePush(settings)        asks permission (call it from a tap), subscribes, saves the plan
 *   syncPushPlan(settings)      re-sends the plan when it changes or a workout finishes; no-op when off
 *   disablePush()               unsubscribes here and deletes the server row
 *
 * The phone owns the plan. `settings.plan` lists planned days (rest days left out) from two days ago
 * to about two weeks ahead, and `done` the recent dates with a finished workout. The server sends a
 * morning reminder on a planned day not yet done, and a nudge the day after a missed one; see
 * api/_lib/reminders.ts. iPhone: only from the Home Screen app, iOS 16.4+.
 */
// Types only: never import values from api/ into the app bundle.
import type { ReminderPlan } from '../../api/_lib/reminders.ts';

export type { PlannedDay, ReminderPlan } from '../../api/_lib/reminders.ts';
/** `hour` (0-23, local) only when the person picks it; left out, the server keeps the saved hour (7 for a new phone). */
export type PushSettings = { plan: ReminderPlan; hour?: number; timeZone?: string };
export type PushAvailability = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on';

const ENDPOINT = '/api/push/subscription';

/** The VAPID public key in base64url, as `PushManager.subscribe` wants it (bytes). */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function supported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function iosBrowserTab(): boolean {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function pushAvailability(): Promise<PushAvailability> {
  if (typeof window !== 'undefined' && !('PushManager' in window) && 'serviceWorker' in navigator && iosBrowserTab()) return 'needs-install';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  // (#517) Only 'granted' can be on, so skip the subscription lookup otherwise: it runs on every app
  // open now, and Playwright's WebKit under a fixed clock never settles getSubscription.
  if (Notification.permission !== 'granted') return 'off';
  const subscription = await currentSubscription().catch(() => null);
  return subscription ? 'on' : 'off';
}

async function save(subscription: PushSubscription, settings: PushSettings): Promise<boolean> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription: subscription.toJSON(),
      timeZone: settings.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...(settings.hour === undefined ? {} : { hour: settings.hour }),
      plan: settings.plan,
    }),
  });
  return response.ok;
}

/** Call from a tap: iOS refuses the permission prompt otherwise. */
/**
 * 'dismissed': the prompt closed without an answer (permission still 'default'); the browser may ask
 * again, so it is not a refusal. Only 'denied' is permanent.
 */
export async function enablePush(settings: PushSettings): Promise<'on' | 'denied' | 'dismissed' | 'unsupported' | 'error'> {
  if (!supported()) return 'unsupported';
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'denied') return 'denied';
    if (permission !== 'granted') return 'dismissed';
    // `ready` never settles without a registered worker (dev builds), so bound the wait; on a fresh
    // install the worker may still be activating, which `ready` does wait for.
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000)),
    ]);
    if (!registration) return 'unsupported';
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const key = await fetch('/api/push/key').then((response) => (response.ok ? (response.json() as Promise<{ publicKey: string }>) : null));
      if (!key) return 'error';
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key.publicKey) });
    }
    return (await save(subscription, settings)) ? 'on' : 'error';
  } catch {
    return 'error';
  }
}

/**
 * Safe to call often: call it on app open, when the plan changes and when a workout finishes. Does nothing
 * unless reminders are on. The server drops a phone that has not synced for 60 days.
 */
export async function syncPushPlan(settings: PushSettings): Promise<boolean> {
  if (!supported() || Notification.permission !== 'granted') return false;
  try {
    const subscription = await currentSubscription();
    return subscription ? await save(subscription, settings) : false;
  } catch {
    return false;
  }
}

export async function disablePush(): Promise<boolean> {
  if (!supported()) return true;
  try {
    const subscription = await currentSubscription();
    if (!subscription) return true;
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    const response = await fetch(ENDPOINT, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint }) });
    return response.ok;
  } catch {
    return false;
  }
}
