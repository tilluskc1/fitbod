import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { FULL_BODY_A } from '../src/data/flagship.ts';
import { adaptWorkout } from '../src/lib/adapt.ts';
import { liveAdapted, liveExercises } from '../src/lib/liveProgression.ts';
import type { Profile } from '../src/types.ts';

// (batch1-5) Plan's "View" sheet carries the same primary as Today's preview: Start workout, or
// Resume workout when one is open. Without onStart (nothing wired) it keeps only Close.
const profile: Profile = {
  name: 'K', goal: 'Build Muscle', experience: 'Beginner', daysPerWeek: 3,
  equipment: ['Dumbbell'], support: [], exclusions: [], loads: { Dumbbell: [10, 15, 18] }, unit: 'kg',
};
const adapted = liveAdapted(adaptWorkout(FULL_BODY_A, { minutes: 35, equipment: 'home', loads: [10, 15, 18] }, [], undefined), profile, []);
const exercises = liveExercises(adapted, profile, []);

async function sheet(props: object) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { DaySheet } = await server.ssrLoadModule('/src/screens/Sheets.tsx');
    return renderToStaticMarkup(createElement(DaySheet as never, { name: 'Full body A', minutes: 35, exercises, unit: 'kg', onClose: () => {}, ...props }));
  } finally {
    await server.close();
  }
}

test('the day sheet offers Start workout when wired, Resume workout when told, and only Close otherwise', async () => {
  assert.match(await sheet({ onStart: () => {} }), /<button class="primary"[^>]*>Start workout<\/button>/);
  assert.match(await sheet({ onStart: () => {}, startLabel: 'Resume workout' }), /<button class="primary"[^>]*>Resume workout<\/button>/);
  assert.doesNotMatch(await sheet({}), /Start workout|Resume workout/);
});
