/**
 * (S10, #517) When Today asks to turn on reminders, and the reminder choices kept on this phone. Pure
 * rules plus a small device-local record (never part of the backup or the synced record).
 *
 * Ask policy (product, Piper approved):
 * - Never on first open: only once a workout is finished.
 * - After "Not now", not again until BOTH 7 days have passed AND 3 more workouts are finished.
 * - At most 2 asks in total; after that, Settings only.
 * - The phone's permission prompt refused (or blocked already): never again.
 * - Reminders already on, or a browser that cannot send them: never.
 */
import type { PushAvailability } from './push.ts';

export const PUSH_ASK_KEY = 'fitbod-clone-v1:push-reminders';
export const SNOOZE_DAYS = 7;
export const SNOOZE_WORKOUTS = 3;
export const MAX_ASKS = 2;
/** The server's own default for a new phone (api/push/subscription). */
export const DEFAULT_HOUR = 7;
const DAY_MS = 86_400_000;

/** One "Not now": when, and how many workouts were finished by then. */
export type AskRecord = { at: string; workouts: number };

export interface PushAskState {
  v: 1;
  /** Each answered ask that did not turn reminders on, oldest first; never more than MAX_ASKS. */
  asks: AskRecord[];
  /** The permission prompt was refused here: the card never shows again. */
  denied: boolean;
  /** The reminder hour (0-23, local) last picked in Settings; absent means the server's default. */
  hour?: number;
  /** Missed-day nudge. Kept on this phone only: the server has no field for it. Absent means on. */
  nudge?: boolean;
}

export const EMPTY_ASK: PushAskState = { v: 1, asks: [], denied: false };

const isHour = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 23;

/** A stored value read back, or the empty record when it is missing, unreadable or another shape. */
export function parseAskState(raw: string | null): PushAskState {
  if (!raw) return EMPTY_ASK;
  try {
    const value = JSON.parse(raw) as Partial<PushAskState> | null;
    if (!value || value.v !== 1 || !Array.isArray(value.asks)) return EMPTY_ASK;
    const asks = value.asks
      .filter((ask): ask is AskRecord => Boolean(ask) && typeof ask.at === 'string' && !Number.isNaN(Date.parse(ask.at)) && Number.isInteger(ask.workouts))
      .slice(0, MAX_ASKS);
    return {
      v: 1,
      asks,
      denied: value.denied === true,
      ...(isHour(value.hour) ? { hour: value.hour } : {}),
      ...(typeof value.nudge === 'boolean' ? { nudge: value.nudge } : {}),
    };
  } catch {
    return EMPTY_ASK;
  }
}

type KeyStore = Pick<Storage, 'getItem' | 'setItem'>;

function store(): KeyStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readAskState(from: KeyStore | null = store()): PushAskState {
  try {
    return parseAskState(from?.getItem(PUSH_ASK_KEY) ?? null);
  } catch {
    return EMPTY_ASK;
  }
}

/** Best effort: storage refused only means the card may ask once more. */
export function writeAskState(state: PushAskState, to: KeyStore | null = store()): void {
  try {
    to?.setItem(PUSH_ASK_KEY, JSON.stringify(state));
  } catch {
    // Storage refused.
  }
}

/** Should Today show the Allow reminders card now? `availability` null means not known yet. */
export function shouldAsk({
  availability,
  completedWorkouts,
  state,
  now,
}: {
  availability: PushAvailability | null;
  completedWorkouts: number;
  state: PushAskState;
  now: Date;
}): boolean {
  if (availability !== 'off' && availability !== 'needs-install') return false;
  if (state.denied || completedWorkouts < 1) return false;
  if (state.asks.length >= MAX_ASKS) return false;
  const last = state.asks.at(-1);
  if (!last) return true;
  const waited = now.getTime() - Date.parse(last.at) >= SNOOZE_DAYS * DAY_MS;
  const trained = completedWorkouts - last.workouts >= SNOOZE_WORKOUTS;
  return waited && trained;
}

/**
 * The ask record made sound against today: an ask dated more than a day in the future (a clock set
 * back; App's own clock may lag a few hours, so nearer is normal) counts from now, and a workout baseline above the history's count (Start over, a restore) drops to it, so the
 * snooze can still run out. Returns `state` itself when nothing needs fixing, so App can store the
 * fix during render without looping.
 */
export function normalizeAskState(state: PushAskState, now: Date, completedWorkouts: number): PushAskState {
  const nowIso = now.toISOString();
  let changed = false;
  const asks = state.asks.map((record) => {
    const future = Date.parse(record.at) > now.getTime() + DAY_MS;
    const above = record.workouts > completedWorkouts;
    if (!future && !above) return record;
    changed = true;
    return { at: future ? nowIso : record.at, workouts: above ? Math.max(0, completedWorkouts) : record.workouts };
  });
  return changed ? { ...state, asks } : state;
}

/** "Not now" (or "Got it" on the install steps): one more ask spent, snoozed from here. */
export function recordNotNow(state: PushAskState, now: Date, completedWorkouts: number): PushAskState {
  return { ...state, asks: [...state.asks, { at: now.toISOString(), workouts: completedWorkouts }].slice(0, MAX_ASKS) };
}

/** The permission prompt was refused: the card is done for good. */
export function recordDenied(state: PushAskState): PushAskState {
  return { ...state, denied: true };
}

/** "7 AM", "12 PM": the reminder hour as Settings shows it. */
export function hourLabel(hour: number): string {
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** (S10) The blocked note in Settings: where to turn notifications back on. The web cannot open those settings. */
export function blockedNote({ userAgent, touchPoints }: { userAgent: string; touchPoints: number }): { title: string; path: string } {
  const apple = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
  if (apple) return { title: 'Blocked in iPhone Settings.', path: 'Open Settings › Notifications › Home Strength and turn on Allow Notifications.' };
  return { title: 'Blocked in this browser.', path: 'Open this site’s settings from the address bar and allow Notifications.' };
}
