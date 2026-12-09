import { FIREBASE } from './firebase.ts';
import { dayKey } from './plan.ts';
import { appVersion, testerId } from './sendFeedback.ts';
import { STORAGE_KEY } from './storage.ts';
// Type-only: the lists live in eventSchema.ts, which only /admin and the tests load.
import type { DAY_TYPES, EVENT_NAMES } from './eventSchema.ts';

/**
 * (#359) Anonymous usage events. One small record per event, with exactly the fields in
 * EVENT_FIELDS and nothing else, ever: no names, loads, reps, notes, body data or pain answers.
 * Records wait in one stored queue (OUTBOX_KEY, capped) and go to Firestore one createDocument each (batch1-2),
 * on open and when the phone comes back online. Nothing here ever throws into training.
 */
export type EventName = (typeof EVENT_NAMES)[number];
export type DayType = (typeof DAY_TYPES)[number];

export interface UsageEvent {
  testerId: string;
  event: EventName;
  dayType: DayType | null;
  appVersion: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** When it happened, ISO-8601 UTC. */
  createdAt: string;
}

/** The one stored key this story adds (owner-approved): unsent events, oldest first. */
export const OUTBOX_KEY = `${STORAGE_KEY}:events-outbox`;
export const OUTBOX_CAP = 500;

/**
 * The day's type, read from its whole name: a planned split day ("Push", "Legs A", "Full Body B") or a
 * Switch preset ("Full body"). Anything else was picked, including "Legs + Core" (#359 review 1).
 */
export function dayTypeOf(name: string): DayType {
  const match = /^(push|pull|legs|upper|lower|full body)(?: [ab])?$/i.exec(name.trim());
  return match ? (match[1].toLowerCase().replace(' ', '-') as DayType) : 'picked';
}

export function usageEvent(event: EventName, dayType: DayType | null, id: string, version: string, now: Date): UsageEvent {
  return { testerId: id, event, dayType, appVersion: version.slice(0, 40), date: dayKey(now), createdAt: now.toISOString() };
}

const str = (stringValue: string) => ({ stringValue });

/** Firestore's typed-field JSON for one event: exactly EVENT_FIELDS. */
export function eventFields(event: UsageEvent) {
  return {
    testerId: str(event.testerId),
    event: str(event.event),
    dayType: event.dayType === null ? { nullValue: null } : str(event.dayType),
    appVersion: str(event.appVersion),
    date: str(event.date),
    createdAt: { timestampValue: event.createdAt },
  };
}

/** A queued event: a random document id (so a resend can never duplicate it) and the record. */
export interface Queued {
  id: string;
  event: UsageEvent;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const ID_SHAPE = /^[A-Za-z0-9]{16,40}$/;
/** What toISOString writes; anything else would make Firestore refuse the whole batch. */
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/;

/**
 * Well-formed enough to send: a doc id, string fields and a real time, so one bad entry can never fail
 * the whole batch. An unknown name or day type is refused by the rules, write by write, and dropped.
 */
function isQueued(value: unknown): value is Queued {
  const { id, event } = (value ?? {}) as Queued;
  return typeof id === 'string' && ID_SHAPE.test(id) && !!event
    && ['testerId', 'event', 'appVersion', 'date'].every((key) => typeof event[key as keyof UsageEvent] === 'string')
    && (event.dayType === null || typeof event.dayType === 'string') && ISO_TIME.test(event.createdAt);
}

/** The queue as stored; anything unreadable or malformed reads as empty, entry by entry. */
export function readOutbox(store: Store | null): Queued[] {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(OUTBOX_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    // One write per document in a batch: a repeated id is kept once.
    const ids = new Set<string>();
    return parsed.filter((item) => isQueued(item) && !ids.has(item.id) && Boolean(ids.add(item.id))).map(({ id, event }) => ({ id, event: pick(event) }));
  } catch {
    return [];
  }
}

/** Only the allowed fields survive a round trip through storage. */
function pick(event: UsageEvent): UsageEvent {
  const { testerId: id, event: name, dayType, appVersion: version, date, createdAt } = event;
  return { testerId: id, event: name, dayType, appVersion: version, date, createdAt };
}

function writeOutbox(store: Store | null, queue: Queued[]): void {
  try {
    store?.setItem(OUTBOX_KEY, JSON.stringify(queue.slice(-OUTBOX_CAP)));
  } catch {
    // Full or blocked storage: the event is lost, training is not.
  }
}

function docId(): string {
  const bytes = new Uint8Array(12);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Add one event to the queue, dropping the oldest past the cap. */
export function enqueue(store: Store | null, event: UsageEvent, id = docId()): void {
  writeOutbox(store, [...readOutbox(store), { id, event }]);
}

const DB = `projects/${FIREBASE.projectId}/databases/(default)/documents`;
/**
 * (batch1-2) One createDocument per event. The REST batchWrite endpoint answers 403 PERMISSION_DENIED
 * to every unauthenticated, rules-gated client (even an empty batch); createDocument is the call the
 * security rules (create on /events, exact fields) actually govern.
 */
export const eventUrl = (id: string) =>
  `https://firestore.googleapis.com/v1/${DB}/events?documentId=${encodeURIComponent(id)}&key=${FIREBASE.apiKey}`;

/** At most this many events leave per flush; the rest wait for the next one. */
export const FLUSH_MAX = 20;
/** HTTP statuses a resend can never fix: the rules or the shape refused it. 409 ALREADY_EXISTS means it landed. */
const DROP = new Set([400, 403, 409]);

interface FlushOptions {
  fetchFn?: typeof fetch;
  online?: boolean;
  timeoutMs?: number;
}

let flushing: Promise<number> | null = null;
let again = false;
/** Set by any 403: nothing more is sent for the rest of this page session, so the console is not spammed. */
let refused = false;
/** Tests only: a fresh page session. */
export function resetEventSession(): void {
  refused = false;
}

/**
 * Send up to FLUSH_MAX queued events, one createDocument each. Offline never tries; a network error, a
 * timeout or a 5xx keeps the queue and stops the flush. Per event: created, already there (409) or
 * refused for good (400, 403) leaves the queue; anything else stays for the next try. After a 403 nothing
 * more is sent this page session. Events queued during the send are kept. Resolves to the number
 * still queued.
 */
export function flushOutbox(store: Store | null, options: FlushOptions = {}): Promise<number> {
  if (flushing) {
    // Queued during a send: one more send once it ends, so the newest event never waits for the next tap.
    again = true;
    return flushing;
  }
  flushing = send(store, options).finally(() => {
    flushing = null;
    if (again) {
      again = false;
      void flushOutbox(store, options).catch(() => undefined);
    }
  });
  return flushing;
}

async function send(store: Store | null, { fetchFn = globalThis.fetch, online, timeoutMs = 15000 }: FlushOptions): Promise<number> {
  const queue = readOutbox(store);
  const isOnline = online ?? (typeof navigator === 'undefined' || navigator.onLine !== false);
  if (queue.length === 0 || !isOnline || refused) return queue.length;
  const done = new Set<string>();
  for (const { id, event } of queue.slice(0, FLUSH_MAX)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchFn(eventUrl(id), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: eventFields(event) }),
        signal: controller.signal,
      });
      if (!response.ok && !DROP.has(response.status)) break;
      done.add(id);
      if (response.status === 403) {
        refused = true;
        break;
      }
    } catch {
      break;
    } finally {
      clearTimeout(timer);
    }
  }
  const left = readOutbox(store).filter((item) => !done.has(item.id));
  writeOutbox(store, left);
  return left.length;
}

function localStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The production host. Previews, LAN and local runs queue but never send, so testing never lands in the counts. */
export const EVENTS_HOST = 'fitbod-chi.vercel.app';

/** Real sends only from production, unless an e2e opts in (its Firestore is mocked). */
function mayFlush(): boolean {
  if (typeof location === 'undefined') return false;
  return location.hostname === EVENTS_HOST || (globalThis as { __eventsTest?: boolean }).__eventsTest === true;
}

/** The app's one call: queue the event and try to send. Never throws, never waits. */
export function track(event: EventName, dayType: DayType | null = null): void {
  try {
    const store = localStore();
    enqueue(store, usageEvent(event, dayType, testerId(store), appVersion(), new Date()));
    if (mayFlush()) void flushOutbox(store).catch(() => undefined);
  } catch {
    // Never in the lifter's way.
  }
}

/** On open and whenever the phone comes back online, send what waited. */
export function startEventSync(): void {
  try {
    if (!mayFlush()) return;
    const go = () => void flushOutbox(localStore()).catch(() => undefined);
    go();
    window.addEventListener('online', go);
  } catch {
    // Never in the lifter's way.
  }
}
