import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { targetPrescription, targetReason } from '../src/lib/liveProgression.ts';
import { describePrescription, fmtDate, type Prescription, type ProgressionBasis } from '../src/lib/progression.ts';
import type { Profile, SetupChoice, WorkoutRecord } from '../src/types.ts';

// Review fixes for "How your targets work": Last time is the plan's own session, the reason reads as last
// time, the rule strip never contradicts the target, and no reason carries an em dash.
const profile: Profile = {
  name: 'Sam', goal: 'Build Muscle', experience: 'Beginner', daysPerWeek: 3,
  equipment: ['Dumbbell'], support: [], exclusions: [], loads: { Dumbbell: [10, 15, 18] }, unit: 'kg',
};
const ID = 'dumbbell-floor-press';
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};

function record(id: string, date: string, sets: [number, number][], setup?: SetupChoice): WorkoutRecord {
  return {
    id, name: 'Full Body A', date, status: 'completed',
    exercises: [{ exerciseId: ID, name: 'Floor press', ...(setup ? { setup } : {}),
      planned: sets.map(([weight, reps]) => ({ weight, reps })),
      performed: sets.map(([weight, reps]) => ({ weight, reps, done: true })) }],
  } as unknown as WorkoutRecord;
}

async function render(props: Record<string, unknown>) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { WhySheet } = await server.ssrLoadModule('/src/screens/Sheets.tsx');
    return plain(renderToStaticMarkup(createElement(WhySheet as never, { exerciseId: ID, exerciseName: 'Floor press',
      planned: [{ weight: 18, reps: 8 }], unit: 'kg', loads: profile.loads, onClose: noop, ...props })));
  } finally { await server.close(); }
}

test('Last time shows the same session the target came from, not a newer one on another setup', async () => {
  const home = '2026-12-04T10:00:00.000Z';
  // Newest first: a travel-gym session after the home one. A home day plans from the home session.
  const history = [record('b', '2026-12-06T10:00:00.000Z', [[10, 8], [10, 8], [10, 8]], 'hotel'), record('a', home, [[15, 10], [15, 10], [15, 10]])];
  const reason = targetReason(ID, profile, history, 'kg', false, 'home');
  assert.ok(reason?.startsWith(`${fmtDate(home)}: `), reason ?? 'no reason');
  const text = await render({ history, reason, setup: 'home' });
  assert.match(text, new RegExp(`Last time ${fmtDate(home)} Sets 10, 10, 10 reps`));
  assert.match(text, /Weight 15 kg each/);
  assert.doesNotMatch(text, new RegExp(fmtDate('2026-12-06T10:00:00.000Z')));
  assert.doesNotMatch(text, /8, 8, 8 reps|10 kg each/);
});

/** The sheet as App opens it: reason and prescription from the same calculation, on today's setup. */
async function asOpened(history: WorkoutRecord[], setup: SetupChoice, who: Profile = profile) {
  return render({ history, setup, loads: who.loads, reason: targetReason(ID, who, history, 'kg', false, setup),
    prescription: targetPrescription(ID, who, history, false, setup) });
}

test('on a today-only setup that plans from a newer home session, Last time is that home session', async () => {
  const home = '2026-12-10T10:00:00.000Z';
  const history = [record('h', home, [[15, 10], [15, 10], [15, 10]]), record('t', '2026-12-01T10:00:00.000Z', [[10, 8], [10, 8], [10, 8]], 'hotel')];
  const text = await asOpened(history, 'hotel');
  assert.match(text, /Last time: 3 sets at 10 reps \(top of 8–10\), 15 kg\./);
  assert.match(text, new RegExp(`Last time ${fmtDate(home)} Sets 10, 10, 10 reps`));
  assert.doesNotMatch(text, /8, 8, 8 reps/);
  assert.doesNotMatch(text, new RegExp(`${fmtDate('2026-12-01T10:00:00.000Z')}(?!\\d)`));
});

test('a today-only rack that lowers the load hides the usual rules', async () => {
  const owned: Profile = { ...profile, loads: { Dumbbell: [10, 20, 30, 40] } };
  const history = [record('h', '2026-12-04T10:00:00.000Z', [[40, 8], [40, 8], [40, 8]])];
  const prescription = targetPrescription(ID, owned, history, false, 'hotel');
  assert.ok(prescription?.uncapped !== undefined, 'the hotel rack caps the load');
  const text = await asOpened(history, 'hotel', owned);
  assert.doesNotMatch(text, /Weight stays the same|Weight goes up one step|Finish every set/);
  assert.match(await asOpened(history, 'home', owned), /Stop early Weight stays the same/);
});

test('the reason keeps its words but starts "Last time:" instead of the date', async () => {
  const history = [record('a', '2026-12-04T10:00:00.000Z', [[15, 10], [15, 10], [15, 10]])];
  const reason = targetReason(ID, profile, history, 'kg')!;
  const text = await render({ history, reason });
  assert.match(text, /Today’s target 1 set of 8 reps at 18 kg each Last time: 3 sets at 10 reps \(top of 8–10\), 15 kg\. One step up \(\+3 kg\); reps restart at 8\./);
});

test('mixed loads show the heaviest, as the reason does; one load reads "Weight" with its load mode', async () => {
  const mixed = await render({ history: [record('a', '2026-12-04T10:00:00.000Z', [[15, 10], [18, 10], [15, 10]])] });
  assert.match(mixed, /Heaviest weight 18 kg each/);
  const even = await render({ history: [record('a', '2026-12-04T10:00:00.000Z', [[15, 10], [15, 10]])] });
  assert.match(even, /Weight 15 kg each/);
  assert.doesNotMatch(even, /Heaviest/);
});

test('the rule strip shows the usual rules only when today follows them', async () => {
  const usual = 'Finish every set Reps go up next time Top of the rep range Weight goes up one step Stop early Weight stays the same';
  const history = [record('a', '2026-12-04T10:00:00.000Z', [[15, 10], [15, 10], [15, 10]])];
  const as = (basis: ProgressionBasis) => ({ basis, last: null });
  assert.match(await render({ history, prescription: as('load-increase') }), new RegExp(usual));
  for (const basis of ['deload', 'stalled', 'comeback', 'hold', 'rack-top', 'mixed-load', 'range-reset'] as const) {
    assert.doesNotMatch(await render({ history, prescription: as(basis) }), /Finish every set|Top of the rep range|Stop early/, basis);
  }
  const pushes = [{ ...record('p', '2026-12-04T10:00:00.000Z', [[0, 12], [0, 12], [0, 11]]) }];
  pushes[0].exercises[0].exerciseId = 'push-up';
  const pushPlan = targetPrescription('push-up', profile, pushes);
  assert.equal(pushPlan?.basis, 'rep-increase');
  const bodyweight = await render({ exerciseId: 'push-up', planned: [{ weight: 0, reps: 12 }], history: pushes, prescription: pushPlan });
  assert.match(bodyweight, /Top of the rep range Reps stop there Stop early Target stays the same/);
  const timed = await render({ exerciseId: 'plank', planned: [{ weight: 0, reps: 45 }], history: [] });
  assert.match(timed, /Timed holds Same time every session/);
  assert.doesNotMatch(timed, /Finish every set/);
  // A "Too much" step down: the hero says stepping down, so nothing below says the weight stays or rises.
  const tooMuch = [{ ...record('a', '2026-12-04T10:00:00.000Z', [[15, 10], [15, 10], [15, 10]]), feedback: 'too-much' } as WorkoutRecord];
  const prescription = targetPrescription(ID, profile, tooMuch);
  assert.equal(prescription?.basis, 'deload');
  const text = await render({ history: tooMuch, reason: targetReason(ID, profile, tooMuch, 'kg'), prescription });
  assert.match(text, /Stepping down/);
  assert.doesNotMatch(text, /Weight stays the same|Weight goes up one step/);
});

test('no progression reason carries an em dash', () => {
  const bases: ProgressionBasis[] = ['first-time', 'load-increase', 'rep-increase', 'repeat', 'mixed-load', 'hold',
    'go-heavier', 'range-reset', 'rack-top', 'deload', 'stalled', 'comeback'];
  const last = { workoutId: 'a', workoutName: 'A', date: '2026-12-04T10:00:00.000Z', plannedSets: 3, plannedWeight: 15,
    plannedReps: 10, done: [{ weight: 15, reps: 10 }, { weight: 18, reps: 8 }], lead: false };
  for (const basis of bases) {
    for (const equipment of ['Dumbbell', 'Bodyweight'] as const) {
      for (const available of [[], [10, 15, 18]]) {
        for (const done of [last.done, []]) {
          for (const withLast of [true, false]) {
            const prescription = { equipment, weight: 18, reps: 8, sets: 3, basis, range: { min: 8, max: 10 }, increment: 2.5,
              available, typed: [], last: withLast ? { ...last, done } : null } as unknown as Prescription;
            for (const unit of ['kg', 'lb'] as const) {
              const line = describePrescription(prescription, unit, ID);
              assert.doesNotMatch(line, /\u2014/, `${basis} ${equipment} ${unit}: ${line}`);
            }
          }
        }
      }
    }
  }
});

test('the hero badge comes from the basis and the figures on screen, and never shows a wrong number', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { WhySheet } = await server.ssrLoadModule('/src/screens/Sheets.tsx');
    const history = [record('a', '2026-12-04T10:00:00.000Z', [[15, 10], [15, 10], [15, 10]])];
    const last = { date: '2026-12-04T10:00:00.000Z', done: [10, 10, 10].map((reps) => ({ weight: 15, reps })) };
    const three = (weight: number, reps: number) => [0, 1, 2].map(() => ({ weight, reps }));
    // The badge text as rendered, or null when the hero has none.
    const badge = (prescription: unknown, planned = three(18, 8), unit: 'kg' | 'lb' = 'kg', loads = profile.loads) => {
      const html = renderToStaticMarkup(createElement(WhySheet as never, { exerciseId: ID, exerciseName: 'Floor press',
        planned, history, unit, loads, onClose: noop, prescription }));
      return html.match(/class="why-badge[^"]*"[^>]*>([^<]*)</)?.[1] ?? null;
    };
    const as = (basis: ProgressionBasis, withLast = true) => ({ basis, last: withLast ? last : null });
    assert.equal(badge(targetPrescription(ID, profile, history)), '+3 kg');
    assert.equal(badge(as('load-increase')), '+3 kg');
    assert.equal(badge(as('go-heavier'), three(17.5, 8), 'kg', { Dumbbell: [15, 17.5] }), '+2.5 kg');
    assert.equal(badge(as('rep-increase'), three(15, 11)), '+1 rep');
    assert.equal(badge(as('rep-increase'), three(15, 12)), '+2 reps');
    assert.equal(badge(as('first-time')), 'New');
    assert.equal(badge(as('load-increase', false)), 'New');
    assert.equal(badge(as('deload'), three(12.5, 10)), 'Step down');
    assert.equal(badge(as('stalled'), three(12.5, 10)), 'Step down');
    assert.equal(badge(as('hold'), three(15, 10)), 'Hold');
    assert.equal(badge(as('repeat'), three(15, 10)), 'Hold');
    assert.equal(badge(as('comeback'), three(12.5, 10)), 'Comeback');
    // No safe number, no number: an "increase" that is not higher, mixed planned loads; reps up at a new load says only "Reps up".
    assert.equal(badge(as('load-increase'), three(15, 8)), null);
    assert.equal(badge(as('load-increase'), [{ weight: 18, reps: 8 }, { weight: 15, reps: 8 }]), null);
    assert.equal(badge(as('rep-increase'), three(18, 11)), 'Reps up');
    assert.equal(badge(as('rack-top'), three(18, 11)), null);
    assert.equal(badge(as('mixed-load')), null);
    assert.equal(badge(null), null);
    assert.equal(badge(undefined), null);
    // lb: the difference of the two printed loads, the same figures the Last time and Today cards show.
    const lb = badge(as('load-increase'), three(18, 8), 'lb');
    const html = renderToStaticMarkup(createElement(WhySheet as never, { exerciseId: ID, exerciseName: 'Floor press',
      planned: three(18, 8), history, unit: 'lb', loads: profile.loads, onClose: noop, prescription: as('load-increase') }));
    const [lastLb, todayLb] = [...plain(html).matchAll(/([\d.]+) lb each/g)].map((m) => Number(m[1])).filter((n, i, all) => all.indexOf(n) === i).sort((x, y) => x - y);
    assert.equal(lb, `+${Math.round((todayLb - lastLb) * 100) / 100} lb`);
  } finally { await server.close(); }
});
