import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { buildPlan } from '../src/lib/generator.ts';
import { planSlots, todayProgram } from '../src/lib/sequence.ts';
import { adaptWorkout, todayGlance } from '../src/lib/adapt.ts';
import { defaultConstraints } from '../src/lib/constraints.ts';
import type { Profile, WeekPlan } from '../src/types.ts';

// #476 Plan's additive week strip, "why today" line, superset card and up-next card: all optional,
// so an older state with no composed week (`week` absent) still renders exactly as #297 built it.

const gym = { name: 'K', goal: 'Build Muscle', experience: 'Intermediate', daysPerWeek: 4,
  equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable'], support: ['Bench', 'Rack', 'Pull-up bar'],
  exclusions: [], loads: {}, unit: 'kg', sessionMinutes: 30 } as unknown as Profile;

const NOW = new Date(2026, 11, 1, 9, 0); // Tuesday.
const todayKey = '2026-12-01';

const WEEK: WeekPlan = {
  weekStart: '2026-11-30',
  builtAt: '2026-11-30T09:00:00.000Z',
  days: [
    { date: '2026-11-30', type: 'Upper' },
    { date: todayKey, type: 'Lower', changedByYou: true },
    { date: '2026-12-02', type: 'Rest' },
    { date: '2026-12-03', type: 'Upper', supersets: true },
    { date: '2026-12-04', type: 'Lower' },
    { date: '2026-12-05', type: 'Full' },
    { date: '2026-12-06', type: 'Abs' },
  ],
};

const flatten = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

async function renderPlan(extra: Record<string, unknown>) {
  const slots = planSlots(buildPlan(gym));
  const upper = slots.find((slot) => slot.name.startsWith('Upper'))!;
  const program = todayProgram(gym, upper, []);
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: Plan } = await server.ssrLoadModule('/src/screens/PlanScreen.tsx');
    const noop = () => {};
    const html = renderToStaticMarkup(createElement(Plan, {
      profile: gym,
      upcoming: slots.slice(1).map((day) => ({ id: day.id, name: day.name, focus: day.focus, exercises: 6, sets: 20, minutes: 28, approx: false, status: 'ok' as const })),
      focus: upper.focus,
      program,
      today: todayGlance(adaptWorkout(program, defaultConstraints(gym), [], gym.goal), null),
      history: [],
      unit: 'kg',
      onOpenSettings: noop, onViewDay: noop, onOpenLibrary: noop, onOpenExercises: noop,
      now: NOW,
      ...extra,
    }));
    return flatten(html);
  } finally {
    await server.close();
  }
}

test('#476 no week prop: the three new cards stay hidden, #297 still renders as before', async () => {
  const text = await renderPlan({});
  assert.doesNotMatch(text, /Up next/);
  assert.doesNotMatch(text, /Change my rotation/);
  assert.match(text, /Your usual: Gym · 30 min · 4 days a week Edit/);
});

test('#476 a composed week shows the compact strip, the "why today" line and the up-next card', async () => {
  const text = await renderPlan({ week: WEEK, onOpenSplit: () => {} });
  // (design P1) Day types in short words; an earlier day with nothing trained reads Rest.
  assert.match(text, /Mon Rest/);
  assert.match(text, /Tue Lower/);
  assert.match(text, /Lower today — you changed it\./);
  assert.match(text, /Up next Tomorrow: Rest/);
  assert.match(text, /Change my rotation/);
  assert.doesNotMatch(text, /UP NEXT|AFTER THAT|Your selected equipment/);
});

test('#476 today\'s real supersets (an Intermediate, 30 min day) show the SS card with "Rest 90s after both"', async () => {
  const text = await renderPlan({});
  assert.match(text, /Rest 90s after both\./);
});
