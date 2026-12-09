# Friends beta playbook

Goal: learn why people do or don't come back for a second workout. A 5-10 person beta is a learning signal, not proof of retention. No in-app survey: talk to people.

## The one number

Of testers whose first completed workout is a full 7 days old, how many saved a second distinct completed workout within those 7 days?

    node scripts/beta-report.mjs --token "$(gcloud auth print-access-token)" --exclude <test id prefix>,<test id prefix>

Don't know the test ids? Run the same command with `--list` instead of `--exclude`: it prints every tester (8-character id, workouts, first workout date, group) so you can pick the test accounts, then run it again with `--exclude`.

No token? Export the `events` documents to a JSON file and run `node scripts/beta-report.mjs --file events.json`.
It prints "N of M testers, X%", then two groups kept out of the rate and shown separately: testers still inside their first 7 days, and testers with no completed workout yet.
Source: anonymous usage events only (#359). Counted: `workout-finished`. Ignored: starts (drafts) and cut-short saves. Two finishes by one tester under 30 minutes apart count as one (duplicate save). Test accounts: pass their tester ids (8-character prefixes are fine, as /admin shows them).

## Interview: five questions (Mom Test: ask about their past, not their opinion of our app)

1. Walk me through the last workout you logged.
2. What did you do right before you opened the app, and what did you do right after you finished?
3. What slowed you down or made you stop and think? What did you do about it?
4. When did you last skip a workout you had planned? What happened that day?
5. What did you use before this, or alongside it? What do you still do there?

Probes: "What happened next?", "Can you show me?", "How often does that happen?". Never ask "Would you use...?" or "Do you like...?". Don't pitch or explain features while they talk.

## Notes template (one per tester)

Tester id (8 chars): ____  Date: ____  Workouts saved so far: ____

| Observed behavior (what they did, said they did, or we saw) | Tester comments (their words, in quotes) | Our interpretation (clearly ours, keep apart) |
| --- | --- | --- |
|  |  |  |

Friction seen (where they stalled, backed out, or worked around the app): ____
Commitment (did they agree to something concrete: another session, a follow-up): ____

## First beta review

Put the report next to the notes. Recommend ONE friction point to fix, the one that shows up across the most testers in both the interviews and the drop-off. Write it as a story; anything with a look or flow change goes through the normal design approval.
