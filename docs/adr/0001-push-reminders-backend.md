# ADR 0001 · Push reminders backend (S10, #517)

Date: 2026-12-02 · Status: accepted (decision D5: web push only, $0)

## Context

The app keeps all workout data on the phone. S10 needs a morning reminder on planned days and a nudge the
day after a missed one, at each person's own hour, for $0 on the Vercel Hobby plan.

## Decision

- **The phone owns the plan.** It sends a small window (planned days from two days ago to ~2 weeks ahead,
  plus recent done dates) with its subscription; the server keeps nothing else. Rules are pure code in
  `api/_lib/reminders.ts`.
- **Store: Turso (libSQL) Starter, $0**, through the Vercel Marketplace integration already installed on the
  team (resource `fitbod-push-db`, iad1). One table, `push_subscriptions`, keyed by SHA-256 of the endpoint;
  reached over Turso's HTTP API, no driver.
- **Scheduler: GitHub Actions, hourly** (`.github/workflows/push-reminders.yml`, free on this public repo)
  calling `POST /api/push/send` with a bearer secret. Vercel Hobby crons run at most daily, which cannot hit
  each time zone's morning. Each phone still gets at most one push per local day.
- **Sending: `web-push` 4.0.0** with VAPID keys held only in Vercel env.
- **Endpoints:** `GET /api/push/key`, `POST|DELETE /api/push/subscription`, `POST /api/push/move`
  (subscription rotation), `POST /api/push/send` (scheduler only). Holding the endpoint URL is the proof of
  ownership; endpoints must point at a known push service (FCM, Apple, Mozilla, WNS).

## Consequences

- Free-tier ceilings: Vercel Hobby 1M function calls/month (we use ~720 + phone syncs), Turso Starter 500M
  row reads/month, 5,000-row cap enforced in code. Hobby and Starter block rather than bill.
- A workout finished offline can trigger a false "missed" nudge until the phone syncs.
- GitHub may delay scheduled runs; the sender accepts runs up to 2 hours late.
- GitHub disables scheduled workflows after 60 days without repo activity.
- Rest-over pushes while the screen is off (also in S10) need per-second scheduling and are not built here.
- Moving off Hobby, or to another store, touches only `api/_lib/store.ts` and the workflow.

### Hardening after review (Shield, Finn · 2026-12-02)

- Writes limited to 120 per caller IP (IPv6: per /64) per hour (`push_rate` table); rows dropped after 5 failed sends in a row
  or 60 days without a sync (14 days if it never got a push); only 400/401/403/413 count as failures,
  and none count in a run where most sends failed (our key, not their subscription); sender stops starting batches after 40 s (`maxDuration` 60) and serves
  never-sent rows first. Workflow does not retry, so runs cannot overlap.
- A plan sync without `hour` keeps the saved hour.
- Accepted: if a send succeeds but saving `last_sent` fails, the next run inside the 2-hour window can
  repeat it; the notification `tag` collapses the repeat on the phone.
- Rotating VAPID keys breaks every existing subscription (phones must subscribe again) and the public key
  is cached for up to an hour.
- The app must call `syncPushPlan` on open as well as on plan changes, or a quiet phone ages out after 60 days.
