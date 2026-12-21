import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import type { WeekPlan } from '../src/types.ts';

// #476 WeekStrip: the one component both the split screen (full) and the plan screen (compact) read,
// so a day type never has two different words on two screens.

const WEEK: WeekPlan = {
  weekStart: '2026-11-30',
  builtAt: '2026-11-30T09:00:00.000Z',
  days: [
    { date: '2026-11-30', type: 'Upper' },
    { date: '2026-12-01', type: 'Lower', changedByYou: true },
    { date: '2026-12-02', type: 'Rest' },
    { date: '2026-12-03', type: 'Upper', supersets: true },
    { date: '2026-12-04', type: 'Lower' },
    { date: '2026-12-05', type: 'Full' },
    { date: '2026-12-06', type: 'Abs' },
  ],
};

const flatten = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('#476 WeekStrip compact: a short word per day type, today marked, SS and changed badges present', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: WeekStrip } = await server.ssrLoadModule('/src/components/WeekStrip.tsx');
    const now = new Date(2026, 11, 1, 9, 0); // Dec 1: the changed-by-you Lower day.
    const html = renderToStaticMarkup(createElement(WeekStrip, { week: WEEK, now, mode: 'compact' }));
    const text = flatten(html);
    assert.match(text, /Mon Upper/);
    assert.match(text, /Tue Lower/);
    assert.match(text, /Wed Rest/);
    assert.match(text, /Thu Upper SS/, 'Thursday carries the supersets badge');
    assert.match(text, /Sat Full/);
    assert.match(text, /Sun Abs/);
    assert.match(html, /week-strip__day--today/);
    assert.match(html, /aria-current="date"/);
    assert.match(text, /⇄/, 'the changed-by-you day shows its marker');
  } finally {
    await server.close();
  }
});

test('#476 WeekStrip full: every day type in words, not letters', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: WeekStrip } = await server.ssrLoadModule('/src/components/WeekStrip.tsx');
    const now = new Date(2026, 10, 30, 9, 0); // Monday, the week's own start.
    const html = renderToStaticMarkup(createElement(WeekStrip, { week: WEEK, now, mode: 'full' }));
    const text = flatten(html);
    assert.match(text, /Mon Upper/);
    assert.match(text, /Wed Rest/);
    assert.match(text, /Sat Full body/);
    assert.match(text, /Sun Abs/);
  } finally {
    await server.close();
  }
});

test('(design P1) WeekStrip trained: trained days show their name with a tick, earlier untrained days read Rest', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: WeekStrip } = await server.ssrLoadModule('/src/components/WeekStrip.tsx');
    const now = new Date(2026, 11, 3, 9, 0); // Thursday.
    const trained = ['Push', null, 'Pull', null, null, null, null];
    const html = renderToStaticMarkup(createElement(WeekStrip, { week: WEEK, now, mode: 'compact', trained }));
    const text = flatten(html);
    assert.match(text, /Mon Push ✓/);
    assert.match(text, /Tue Rest/, 'a planned day with nothing trained reads Rest once it has passed');
    assert.match(text, /Wed Pull ✓/);
    assert.match(text, /Thu Upper/, 'today and later keep the plan');
    assert.equal(html.match(/week-strip__day--done/g)?.length, 2);
  } finally {
    await server.close();
  }
});
