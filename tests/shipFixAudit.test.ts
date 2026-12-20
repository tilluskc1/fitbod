import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
import { exerciseById } from '../src/data/exercises.ts';
import { ABOUT_HOSTING, ABOUT_RECEIVE, ABOUT_REMINDERS, ABOUT_USAGE, ABOUT_VOICE, ABOUT_WORKOUTS } from '../src/lib/about.ts';
import { buildPlan, generateWorkout } from '../src/lib/generator.ts';
import { rankedReplacements } from '../src/lib/replacements.ts';
import { applyCorrection, cancelEdit, createSession, editSet, logSet, setRemaining, updatePerformedSet } from '../src/lib/session.ts';
import { EMPTY_STATE } from '../src/lib/storage.ts';
import { typedReps } from '../src/lib/units.ts';
import { MAX_HOLD_SECONDS, MAX_SET_REPS, repsCap } from '../src/lib/validate.ts';
import type { Profile } from '../src/types.ts';

// Audit 2026-12-20 ship fixes (P0-2, P0-3, P1-5, P1-6, P1-7, P1-10). The coach (P0-1) is in coachAnswer.test.ts,
// the usage-event outbox (P1-1) in events359.test.ts, the dock (P1-2) in today.test.ts and the Plan strip (P1-3)
// in weekStripSequence.test.ts.

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const KITS = {
  gym: { equipment: ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Kettlebell'], support: ['Bench', 'Rack', 'Pull-up bar', 'Dip bars', 'Box', 'Ab wheel'] },
  home: { equipment: ['Dumbbell'], support: ['Bench'] },
  dumbbells: { equipment: ['Dumbbell'], support: [] },
  barbellRack: { equipment: ['Barbell'], support: ['Bench', 'Rack'] },
  machines: { equipment: ['Machine', 'Cable'], support: [] },
  kettlebell: { equipment: ['Kettlebell'], support: [] },
  bodyweight: { equipment: [], support: [] },
} as const;
const profileOf = (kit: keyof typeof KITS, experience: Profile['experience'], daysPerWeek: number, sessionMinutes: number) =>
  ({ goal: 'Build Muscle', experience, daysPerWeek, ...KITS[kit], exclusions: [], loads: {}, sessionMinutes }) as unknown as Profile;

test('P1-5: every Push day, in every kit, length and level, is presses and triceps: no pulling work, always a triceps move', () => {
  const pulling = new Set(['horizontal_pull', 'vertical_pull', 'pullover', 'shoulder_horizontal_abduction']);
  let days = 0;
  for (const kit of Object.keys(KITS) as (keyof typeof KITS)[]) {
    for (const experience of ['Beginner', 'Intermediate', 'Advanced'] as const) {
      for (const minutes of [15, 20, 30, 45, 60, 90]) {
        for (const daysPerWeek of [3, 5, 6]) {
          const profile = profileOf(kit, experience, daysPerWeek, minutes);
          buildPlan(profile).forEach((day, index) => {
            if (!day.name.startsWith('Push')) return;
            const list = generateWorkout(profile, day, index, []).exercises.map((item) => exerciseById(item.exerciseId)!);
            const label = `${kit} ${experience} ${minutes} min ${day.name}: ${list.map((item) => item.id).join(', ')}`;
            days += 1;
            assert.deepEqual(list.filter((item) => pulling.has(item.pattern)).map((item) => item.id), [], label);
            if (list.length > 0) assert.ok(list.some((item) => item.muscles[0] === 'Triceps'), `a triceps move: ${label}`);
          });
        }
      }
    }
  }
  assert.ok(days > 400, `${days} Push days checked`);
});

test('P1-5: the audit\'s own profile (Intermediate, 3 days, full gym) gets a Push day without the upright row or pullover', () => {
  const profile = profileOf('gym', 'Intermediate', 3, 35);
  const ids = generateWorkout(profile, buildPlan(profile)[0], 0, []).exercises.map((item) => item.exerciseId);
  assert.ok(ids.includes('barbell-bench-press') && ids.includes('overhead-press'));
  assert.ok(ids.includes('triceps-pushdown'));
  assert.ok(!ids.some((id) => /upright|pullover/.test(id)), ids.join(', '));
});

test('P1-10: Replace for Barbell Row offers a row for each kind of gear the lifter owns', () => {
  const row = exerciseById('barbell-row')!;
  const gym = rankedReplacements(row, profileOf('gym', 'Intermediate', 3, 45), [], 6);
  const gear = new Set(gym.map((item) => item.equipment));
  for (const kind of ['Dumbbell', 'Cable', 'Machine', 'Kettlebell', 'Barbell'] as const) assert.ok(gear.has(kind), `${kind} row offered: ${gym.map((item) => `${item.name} (${item.equipment})`).join(', ')}`);
  assert.ok(gym.some((item) => item.id === 'dumbbell-row' || item.id === 'bent-over-two-dumbbell-row'));
  assert.ok(gym.some((item) => item.id === 'seated-cable-row'), 'the plain seated cable row, not a niche pulley variant');
  // Only the gear owned is offered.
  const dumbbellsOnly = rankedReplacements(row, { ...profileOf('dumbbells', 'Intermediate', 3, 45), equipment: ['Dumbbell', 'Cable'] }, [], 6);
  assert.ok(dumbbellsOnly.every((item) => ['Dumbbell', 'Cable', 'Bodyweight'].includes(item.equipment)), dumbbellsOnly.map((item) => item.name).join(', '));
  const profile = profileOf('gym', 'Intermediate', 3, 45);
  const withoutSmith = rankedReplacements(row, { ...profile, gymItems: ['barbell', 'dumbbells', 'cable-stack', 'leg-press'] }, [], 6);
  assert.ok(!withoutSmith.some((item) => item.equipment === 'Machine'), 'a different machine does not unlock a Smith row');
  const withSmith = rankedReplacements(row, { ...profile, gymItems: ['barbell', 'dumbbells', 'cable-stack', 'smith-machine'] }, [], 6);
  assert.ok(withSmith.some((item) => item.id === 'smith-machine-bent-over-row'));
  const pull = buildPlan(profile).find((day) => day.name === 'Pull')!;
  assert.ok(!generateWorkout(profile, pull, 1, []).exercises.some((item) => item.exerciseId === 'smith-machine-bent-over-row'));
});

test('P1-7: reps take 1 to 100 (a hold up to 600 s); 0, negative, fractional or 1000 never reach a set or its neighbours', () => {
  assert.equal(MAX_SET_REPS, 100);
  assert.equal(repsCap(false), 100);
  assert.equal(repsCap(true), MAX_HOLD_SECONDS);
  assert.deepEqual(typedReps('1000', 8, repsCap(false)), { reps: 8, refused: true });
  assert.deepEqual(typedReps('101', 8, repsCap(false)), { reps: 8, refused: true });
  assert.deepEqual(typedReps('100', 8, repsCap(false)), { reps: 100, refused: false });
  assert.deepEqual(typedReps('0', 8, repsCap(false)), { reps: 0, refused: false }, '0 is a draft the Log button refuses (a set never logs at 0)');
  assert.deepEqual(typedReps('-5', 8, repsCap(false)), { reps: 8, refused: true });
  assert.deepEqual(typedReps('90', 30, repsCap(true)), { reps: 90, refused: false });
  assert.deepEqual(typedReps('601', 30, repsCap(true)), { reps: 30, refused: true });

  const now = '2026-12-20T10:00:00.000Z';
  const session = createSession({
    id: 's', name: 'Push', dayIndex: 0, now,
    exercises: [{
      exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press',
      planned: Array.from({ length: 5 }, () => ({ weight: 45, reps: 8 })),
      performed: Array.from({ length: 5 }, () => ({ weight: 45, reps: 8, done: false, completedAt: null })),
    }],
  });
  // State level: a rejected value leaves the set, and so the carry into later sets, untouched.
  for (const reps of [1000, 101, -1]) {
    const typed = updatePerformedSet(session, 0, 0, { reps }, now);
    assert.equal(typed.exercises[0].performed[0].reps, 8, `${reps} is not stored`);
    const logged = logSet(typed, 0, 0, now);
    assert.deepEqual(logged.exercises[0].performed.map((set) => set.reps), [8, 8, 8, 8, 8], `${reps} does not copy to the remaining sets`);
  }
  const ok = logSet(updatePerformedSet(session, 0, 0, { reps: 12 }, now), 0, 0, now);
  assert.deepEqual(ok.exercises[0].performed.map((set) => set.reps), [12, 12, 12, 12, 12], 'a real change still carries');
  // "Set all remaining sets to": an over-cap value is not stored on any set.
  const all = setRemaining(session, 0, { weight: 45, reps: 1000 }, now);
  assert.deepEqual(all.session.exercises[0].performed.map((set) => set.reps), [8, 8, 8, 8, 8]);
  // A backup written before the cap (reps up to 1000) still loads whole.
  const loader = read('src/lib/validate.ts');
  assert.match(loader, /finiteNumber\(raw\.reps, `\$\{path\}\.reps`, MAX_REPS\)/);
});

test('a legacy rep count steps down one at a time without carrying above the cap, and Cancel restores it', () => {
  const now = '2026-12-20T10:00:00.000Z';
  const performed = [102, 102, 8].map((reps) => ({ weight: 45, reps, done: false, completedAt: null }));
  const session = createSession({
    id: 'legacy', name: 'Push', dayIndex: 0, now,
    exercises: [{ exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', planned: performed, performed }],
  });
  const readReps = (record: typeof session) => record.exercises[0].performed.map((set) => set.reps);
  assert.deepEqual(readReps(editSet(session, 0, 0, { reps: 101 }, now).session), [102, 102, 8]);
  const lowered = editSet(session, 0, 0, { reps: 101 }, now, undefined, true).session;
  assert.deepEqual(readReps(lowered), [101, 102, 8]);
  assert.deepEqual(readReps(editSet(lowered, 0, 0, { reps: 102 }, now, undefined, true).session), [101, 102, 8]);
  const atCap = editSet(lowered, 0, 0, { reps: 100 }, now, undefined, true).session;
  assert.deepEqual(readReps(atCap), [100, 102, 8]);
  assert.deepEqual(readReps(cancelEdit(atCap, 0, 'barbell-bench-press', 0, performed[0], [], now)), [102, 102, 8]);
});

test('history rejects invalid reps and preserves a logged rep count when the field is cleared', () => {
  const now = '2026-12-20T10:00:00.000Z';
  const planned = [{ weight: 45, reps: 8 }, { weight: 45, reps: 8 }];
  const performed = planned.map((set) => ({ ...set, done: true, completedAt: now }));
  const workout = createSession({
    id: 'logged', name: 'Push', dayIndex: 0, now,
    exercises: [{ exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', planned, performed }],
  });
  const state = { ...EMPTY_STATE, history: [workout] };
  for (const invalid of ['12.5', 'abc', '-5', '1000', '99999']) {
    assert.deepEqual(typedReps(invalid, 8, MAX_SET_REPS), { reps: 8, refused: true }, invalid);
  }
  for (const reps of [0, -5, 12.5, 1000, 99999, NaN]) {
    const corrected = applyCorrection(state, workout.id, 0, 0, { reps }, now);
    assert.deepEqual(corrected.history[0].exercises[0].performed, performed, String(reps));
  }
  const startedEdit = applyCorrection(state, workout.id, 0, 0, { done: false, reps: 0 }, now);
  assert.equal(applyCorrection(startedEdit, workout.id, 0, 0, { done: true }, now), startedEdit);
});

test('the second click of a Replace double tap cannot activate a newly rendered swap option', () => {
  const sheets = read('src/screens/Sheets.tsx');
  assert.match(sheets, /if \(event\.detail <= 1\) onPick\(option\.id\);/);
});

test('a recognized voice transcript takes the same answer path as typed text', () => {
  assert.match(read('src/components/TodayTalk.tsx'), /onAnswer=\{answerFor\}/);
});

test('P1-6: an exercise without a photo says so in words in the demo player, and the note names what is missing', async () => {
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom' });
  try {
    const { default: HowTo } = await server.ssrLoadModule('/src/components/ui/HowTo.tsx');
    const media = JSON.parse(read('src/data/media.json')) as Record<string, { frames?: string[] }>;
    assert.ok(!media['close-grip-ez-bar-curl'], 'the catalog has no photo for it: nothing is borrowed from another exercise');
    const html = renderToStaticMarkup(createElement(HowTo, { exerciseId: 'close-grip-ez-bar-curl', name: 'Close-Grip EZ Bar Curl', onClose: () => {} }));
    assert.match(html, /No photo yet/);
    const withPhoto = renderToStaticMarkup(createElement(HowTo, { exerciseId: 'barbell-curl', name: 'Barbell Curl', onClose: () => {} }));
    assert.doesNotMatch(withPhoto, /No photo yet/);
    // The Instructions and demo sheet (where the audit saw the bare icon) carries the same words.
    assert.match(read('src/screens/Sheets.tsx'), /<Demo exerciseId=\{exerciseId\} name=\{exerciseName\} className="lib-photo" fallbackLabel="No photo yet" \/>/);
  } finally {
    await server.close();
  }
});

test('P1-8: a long unbroken name wraps inside the greeting instead of running off the screen', () => {
  const css = read('src/index.css');
  assert.match(css, /\.today__greeting > div:first-child \{\s*min-width: 0;/);
  assert.match(css, /\.today__name \{\s*overflow-wrap: anywhere;/);
  assert.match(css, /\.today__name-btn \{[^}]*max-width: 100%;/);
  assert.match(css, /\.settings-profile__name button \{[^}]*overflow-wrap: anywhere;/);
});

test('P1-9: the "Workout saved." toast keeps clear of the first-backup offer on the recap', () => {
  assert.match(read('src/components/ui/Notices.tsx'), /const FLOORS = '[^']*\.recap-backup'/);
});

test('P0-2: the first screen no longer says nothing leaves the browser, and Privacy says what is sent', () => {
  const splash = read('src/screens/SplashScreen.tsx');
  assert.doesNotMatch(splash, /Nothing leaves/i);
  assert.match(splash, /No account\. Your workouts stay on this phone; only anonymous usage counts are sent\./);
  const privacy = read('public/privacy.html');
  const plain = privacy.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ');
  for (const line of [ABOUT_WORKOUTS, ABOUT_RECEIVE, ABOUT_USAGE, ABOUT_REMINDERS, ABOUT_VOICE, ABOUT_HOSTING]) {
    assert.ok(plain.includes(line), `the Privacy page says: ${line.slice(0, 60)}...`);
  }
});

test('P1-4: the first screen describes the program as it is, and never claims one full-body program', () => {
  const splash = read('src/screens/SplashScreen.tsx');
  assert.doesNotMatch(splash, /full-body program/i);
  assert.match(splash, /plan split across your week/);
});

test('P0-3: the first screen explains the product; /privacy, /terms, robots and the share image exist', () => {
  const splash = read('src/screens/SplashScreen.tsx');
  assert.match(splash, /A strength coach for your phone/);
  assert.match(splash, /splash__steps/);
  assert.doesNotMatch(splash, /\$\d|per month|free trial|testimonial|users/i, 'no invented price, proof or user count');
  assert.match(splash, /href="\/privacy"/);
  assert.match(splash, /href="\/terms"/);

  for (const page of ['public/privacy.html', 'public/terms.html']) {
    const html = read(page);
    assert.match(html, /<title>[^<]+ \| Home Strength<\/title>/);
    assert.ok(html.replace(/<[^>]+>/g, ' ').split(/\s+/).length > 150, `${page} has real content`);
  }
  assert.match(read('public/terms.html'), /Not medical advice/);
  assert.match(read('public/robots.txt'), /User-agent: \*\s+Allow: \//);

  const config = JSON.parse(read('vercel.json')) as { cleanUrls?: boolean };
  assert.equal(config.cleanUrls, true, 'privacy.html serves at /privacy and terms.html at /terms');

  const png = readFileSync(new URL('../public/og.png', import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);

  const html = read('index.html');
  for (const tag of ['og:title', 'og:description', 'og:image', 'og:type', 'og:url']) assert.match(html, new RegExp(`property="${tag}"`), tag);
  for (const tag of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) assert.match(html, new RegExp(`name="${tag}"`), tag);
  assert.match(html, /og:image" content="https:\/\/fitbod-chi\.vercel\.app\/og\.png"/);
  assert.ok(existsSync(new URL('../public/og.png', import.meta.url)));
});

test('P0-3: the service worker never answers the policy pages with, or caches them as, the app shell', () => {
  const sw = read('public/sw.js');
  const branch = sw.indexOf("url.pathname === '/privacy' || url.pathname === '/terms'");
  const shell = sw.indexOf("if (request.mode === 'navigate') {");
  assert.ok(branch > 0 && shell > branch, 'the policy branch runs before the app-shell navigation branch');
});
