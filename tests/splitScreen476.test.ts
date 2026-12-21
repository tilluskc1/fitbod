import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import type { WeekPlan, WorkoutRecord } from '../src/types.ts';

// #476 The split screen: Direction 2's muscle map plus Direction 4's rotation strip, before any
// chip or typed word changes anything (SSR only sees the component's own starting state; the chip
// and text-box reaction is covered by e2e, which can actually click and type).

const WEEK: WeekPlan = {
  weekStart: '2026-11-30',
  builtAt: '2026-11-30T09:00:00.000Z',
  days: [
    { date: '2026-11-30', type: 'Upper' },
    { date: '2026-12-01', type: 'Lower' },
    { date: '2026-12-02', type: 'Rest' },
    { date: '2026-12-03', type: 'Upper' },
    { date: '2026-12-04', type: 'Lower' },
    { date: '2026-12-05', type: 'Full' },
    { date: '2026-12-06', type: 'Abs' },
  ],
};

const NOW = new Date(2026, 11, 1, 9, 0); // Tuesday Dec 1, a Lower day per WEEK.
const flatten = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

async function render(history: WorkoutRecord[], week: WeekPlan = WEEK, now: Date = NOW) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: SplitScreen } = await server.ssrLoadModule('/src/screens/SplitScreen.tsx');
    const noop = () => {};
    const html = renderToStaticMarkup(createElement(SplitScreen, {
      history, week, now, onApply: noop, onChooseMyself: noop, onBack: noop,
    }));
    return flatten(html);
  } finally {
    await server.close();
  }
}

test('#476 the split screen opens on today\'s own rotation, the muscle map as the hero, and a compact week strip', async () => {
  const text = await render([]);
  // (design P1) No kicker; the headline names today's focus plainly and never calls it "your usual".
  assert.doesNotMatch(text, /Your word moves the map|your usual/);
  assert.match(text, /Lower body today\./);
  assert.match(text, /Pick what fits or say it in your words\. Only today and the days after it can change\./);
  assert.match(text, /Legs sore/);
  assert.match(text, /Back tight/);
  assert.match(text, /Short on time/);
  assert.match(text, /Muscle Days since trained/, 'the map has its own column headers');
  for (const muscle of ['Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes', 'Core']) {
    assert.match(text, new RegExp(muscle), muscle);
  }
  assert.match(text, /Never trained/, 'an empty history reads every muscle as never trained');
  assert.doesNotMatch(text, /–/, '(design P1) never-trained rows show no numeral and no dash');
  assert.match(text, /Overdue → Abs added/, 'Core is overdue once the idle-Core Abs day is added');
  // (design P1) The compact strip spells short words; Monday has passed with nothing trained, so it reads Rest.
  assert.match(text, /Mon Rest/);
  assert.match(text, /Tue Lower/);
  assert.match(text, /Sat Full/);
  assert.doesNotMatch(text, /Full body/, 'compact mode keeps the short word');
  assert.match(text, /Start with this plan/);
  assert.match(text, /Choose a split myself/);

  const mapIndex = text.indexOf('Muscle Days since trained');
  const stripIndex = text.indexOf('Mon Rest');
  assert.ok(mapIndex > -1 && stripIndex > -1 && mapIndex < stripIndex, 'the muscle map sits above the week strip');
});

test('#476 a muscle trained today reads "Rested" plus a "0" numeral, not "Never trained"', async () => {
  const history: WorkoutRecord[] = [{
    id: 'r1',
    date: NOW.toISOString(),
    endedAt: NOW.toISOString(),
    name: 'Day',
    dayIndex: 0,
    status: 'completed',
    completedEarly: false,
    exercises: [{
      exerciseId: 'plank',
      name: 'Plank',
      planned: [{ reps: 1, weight: 0 }],
      performed: [{ weight: 0, reps: 1, done: true, completedAt: NOW.toISOString() }],
    }],
  } as unknown as WorkoutRecord];
  const text = await render(history);
  assert.match(text, /Core Rested 0/);
});
