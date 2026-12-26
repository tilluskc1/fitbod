import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { createServer } from 'vite';
import { EXERCISES } from '../src/data/exercises.ts';
import { exercisePhoto } from '../src/lib/media.ts';

// Design pass (insight group): the Exercises count line and the targets sheet read in plain words.
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const noop = () => {};

test('Exercises counts the list and the ones with photos from the catalog itself', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: Library } = await server.ssrLoadModule('/src/screens/LibraryScreen.tsx');
    const profile = { exclusions: [], preferences: {} };
    const text = plain(renderToStaticMarkup(createElement(Library, { profile, onSave: noop, onBack: noop })));
    const photos = EXERCISES.filter((exercise) => exercisePhoto(exercise.id)).length;
    assert.ok(photos > 0 && photos < EXERCISES.length);
    assert.match(text, new RegExp(`Exercises ${EXERCISES.length} in your plan\\. ${photos} have photos so far\\.`));
    assert.match(text, /Marked by you/);
  } finally { await server.close(); }
});

test('the targets sheet leads with "5 sets of 6 reps" and says plainly there is no history for a first time', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { WhySheet } = await server.ssrLoadModule('/src/screens/Sheets.tsx');
    const planned = Array.from({ length: 5 }, () => ({ weight: 0, reps: 6 }));
    const text = plain(renderToStaticMarkup(createElement(WhySheet, {
      exerciseId: 'push-up', exerciseName: 'Push-Up', planned, history: [], unit: 'lb', onClose: noop })));
    assert.match(text, /How your targets work/);
    assert.match(text, /How your targets work Today’s target 5 sets of 6 reps/);
    assert.match(text, /Last time You have not logged Push-Up yet/);
    assert.doesNotMatch(text, /—|·|inventory|increment|model/);
  } finally { await server.close(); }
});
