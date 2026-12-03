/**
 * (S10) The push subscription store: one Turso (libSQL) table on the free Starter plan, reached over its
 * HTTP API so the functions need no database driver. TURSO_DATABASE_URL and TURSO_AUTH_TOKEN come from
 * the Vercel integration; nothing about the database lives in the repo.
 *
 * A row is keyed by the SHA-256 of the push endpoint. The endpoint is an unguessable URL the browser
 * issues, so holding it is what lets a phone update or delete its own row.
 */
import { createHash } from 'node:crypto';
import type { ReminderPlan } from './reminders.js';

export type SubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  timeZone: string;
  hour: number;
  plan: ReminderPlan;
  lastSent: string | null;
};

/** Refuse new rows past this many, so a flood of fake sign-ups cannot push the free plan over its limits. */
export const MAX_SUBSCRIPTIONS = 5000;

type Arg = string | number | null;
type Cell = { type: string; value?: string };
type Result = { cols: { name: string }[]; rows: Cell[][]; affected_row_count: number };

const SCHEMA = `CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  time_zone TEXT NOT NULL,
  hour INTEGER NOT NULL,
  plan TEXT NOT NULL,
  last_sent TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`;

export function subscriptionId(endpoint: string): string {
  return createHash('sha256').update(endpoint).digest('base64url');
}

function arg(value: Arg) {
  if (value === null) return { type: 'null' };
  if (typeof value === 'number') return { type: 'integer', value: String(Math.trunc(value)) };
  return { type: 'text', value };
}

/** Runs the statements in order in one HTTP round trip, the schema first. Throws on any error. */
async function run(statements: { sql: string; args?: Arg[] }[]): Promise<Result[]> {
  const url = process.env.TURSO_DATABASE_URL;
  const token = process.env.TURSO_AUTH_TOKEN;
  if (!url || !token) throw new Error('store not configured');
  const base = url.replace(/^libsql:\/\//, 'https://').replace(/\/$/, '');
  const requests = [{ sql: SCHEMA }, ...statements].map((stmt) => ({
    type: 'execute',
    stmt: { sql: stmt.sql, args: (stmt.args ?? []).map(arg) },
  }));
  const response = await fetch(`${base}/v2/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [...requests, { type: 'close' }] }),
  });
  if (!response.ok) throw new Error(`store ${response.status}`);
  const body = (await response.json()) as { results: { type: string; response?: { result: Result }; error?: { message: string } }[] };
  const results = body.results.slice(1, statements.length + 1);
  const failed = body.results.find((result) => result.type !== 'ok');
  if (failed) throw new Error(`store: ${failed.error?.message ?? 'error'}`);
  return results.map((result) => result.response!.result);
}

function rowsOf(result: Result): Record<string, string | null>[] {
  return result.rows.map((row) => Object.fromEntries(result.cols.map((col, i) => [col.name, row[i]?.type === 'null' ? null : (row[i]?.value ?? null)])));
}

/** Insert or replace one phone's subscription and plan. False when the table is full and the row is new. */
export async function saveSubscription(row: Omit<SubscriptionRow, 'id' | 'lastSent'>): Promise<boolean> {
  const id = subscriptionId(row.endpoint);
  const now = Date.now();
  const [result] = await run([{
    // The count guard only blocks new rows; an existing phone can always update its own.
    sql: `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, time_zone, hour, plan, last_sent, created_at, updated_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?
      WHERE EXISTS (SELECT 1 FROM push_subscriptions WHERE id = ?) OR (SELECT COUNT(*) FROM push_subscriptions) < ?
      ON CONFLICT(id) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, time_zone = excluded.time_zone,
        hour = excluded.hour, plan = excluded.plan, updated_at = excluded.updated_at`,
    args: [id, row.endpoint, row.p256dh, row.auth, row.timeZone, row.hour, JSON.stringify(row.plan), now, now, id, MAX_SUBSCRIPTIONS],
  }]);
  return result.affected_row_count > 0;
}

/**
 * The browser rotated a subscription: carry the old row's time zone, hour, plan and last send over to the
 * new endpoint, then drop the old row. False when there was no old row to move.
 */
export async function moveSubscription(from: string, to: { endpoint: string; p256dh: string; auth: string }): Promise<boolean> {
  const oldId = subscriptionId(from);
  const newId = subscriptionId(to.endpoint);
  if (oldId === newId) return true;
  const now = Date.now();
  const [copied] = await run([
    {
      sql: `INSERT OR REPLACE INTO push_subscriptions (id, endpoint, p256dh, auth, time_zone, hour, plan, last_sent, created_at, updated_at)
        SELECT ?, ?, ?, ?, time_zone, hour, plan, last_sent, created_at, ? FROM push_subscriptions WHERE id = ?`,
      args: [newId, to.endpoint, to.p256dh, to.auth, now, oldId],
    },
    { sql: 'DELETE FROM push_subscriptions WHERE id = ? AND EXISTS (SELECT 1 FROM push_subscriptions WHERE id = ?)', args: [oldId, newId] },
  ]);
  return copied.affected_row_count > 0;
}

export async function deleteSubscription(endpoint: string): Promise<void> {
  await run([{ sql: 'DELETE FROM push_subscriptions WHERE id = ?', args: [subscriptionId(endpoint)] }]);
}

export async function deleteSubscriptionById(id: string): Promise<void> {
  await run([{ sql: 'DELETE FROM push_subscriptions WHERE id = ?', args: [id] }]);
}

export async function markSent(id: string, date: string): Promise<void> {
  await run([{ sql: 'UPDATE push_subscriptions SET last_sent = ? WHERE id = ?', args: [date, id] }]);
}

export async function listSubscriptions(): Promise<SubscriptionRow[]> {
  const [result] = await run([{ sql: 'SELECT id, endpoint, p256dh, auth, time_zone, hour, plan, last_sent FROM push_subscriptions' }]);
  return rowsOf(result).flatMap((row) => {
    try {
      return [
        {
          id: row.id!,
          endpoint: row.endpoint!,
          p256dh: row.p256dh!,
          auth: row.auth!,
          timeZone: row.time_zone!,
          hour: Number(row.hour),
          plan: JSON.parse(row.plan!) as ReminderPlan,
          lastSent: row.last_sent,
        },
      ];
    } catch {
      return [];
    }
  });
}
