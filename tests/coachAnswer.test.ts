import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { coachReply, exerciseWords, looksLikeQuestion, whenPhrase } from '../src/lib/coachAnswer.ts';
import type { CoachContext } from '../src/lib/coachAnswer.ts';
import type { WorkoutRecord } from '../src/types.ts';

// (ship-fix, P0-1) The coach answers from the lifter's own data and says plainly what it cannot do.

const done = (weight: number, reps: number) => ({ weight, reps, done: true, completedAt: '2026-12-08T10:00:00.000Z' });
const workout = (id: string, date: string, name: string, exercises: WorkoutRecord['exercises']): WorkoutRecord => ({
  id, date, name, dayIndex: 0, status: 'completed', completedEarly: false, endedAt: date, exercises,
});
const KG_135 = 61.235; // 135 lb
const history: WorkoutRecord[] = [
  workout('b', '2026-12-18T10:00:00', 'Push', [
    { exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', planned: [], performed: [done(KG_135, 8), done(KG_135, 8), done(KG_135, 7)] },
  ]),
  workout('a', '2026-12-10T10:00:00', 'Push', [
    { exerciseId: 'barbell-bench-press', name: 'Barbell Bench Press', planned: [], performed: [done(56.7, 8)] },
    { exerciseId: 'back-squat', name: 'Back Squat', planned: [], performed: [done(80, 5), done(100, 3)] },
  ]),
];
const context = (over: Partial<CoachContext> = {}): CoachContext => ({
  history, now: new Date('2026-12-20T09:00:00'), unit: 'lb', daysPerWeek: 3, plannedName: 'Pull',
  today: [{ name: 'Barbell Row', sets: 4, reps: 8 }, { name: 'Lat Pulldown', sets: 3, reps: 10 }], todayMinutes: 40, ...over,
});
const text = (reply: ReturnType<typeof coachReply>) => `${reply?.title}\n${reply?.lines.join('\n')}`;

test('"how much did I bench last time?" gives the last logged sets, date and weight', () => {
  const reply = coachReply('how much did I bench last time?', context());
  assert.equal(reply?.kind, 'answer');
  assert.match(text(reply), /Last Barbell Bench Press/);
  assert.match(text(reply), /2 days ago \(Dec 18\)/);
  assert.match(text(reply), /135 lb × 8, 135 lb × 8, 135 lb × 7/);
});

test('"last squat" and "my best squat" read the same history; the best is the heaviest set, not an estimate', () => {
  assert.match(text(coachReply('last squat', context())), /Back Squat[\s\S]*2 sets/);
  const best = coachReply("what's my best squat", context());
  assert.match(text(best), /Your best Back Squat/);
  assert.match(text(best), /220 lb × 3|220\.\d* lb × 3/);
  assert.match(text(best), /not an estimate/);
});

test('an exercise with no logged sets says so, by name; an unknown word is not guessed at', () => {
  assert.match(text(coachReply('last deadlift', context())), /No Deadlift logged yet/);
  assert.match(text(coachReply('how much did I bench last time?', context({ history: [] }))), /No Barbell Bench Press logged yet/);
  assert.match(text(coachReply('last xyzzy', context())), /couldn't match "xyzzy"/);
});

test('"what should I train today?" explains today\'s planned day from the plan on screen', () => {
  for (const question of ['what should I train today?', "what's today's workout", 'what do I do today']) {
    const reply = coachReply(question, context());
    assert.equal(reply?.kind, 'answer', question);
    assert.match(text(reply), /Today's plan: Pull/);
    assert.match(text(reply), /2 exercises, 7 sets, about 40 min/);
    assert.match(text(reply), /Barbell Row: 4 × 8/);
  }
});

test('progress questions count this week from the log', () => {
  const reply = coachReply('how many workouts this week?', context({ now: new Date('2026-12-18T20:00:00') }));
  assert.equal(reply?.kind, 'answer');
  assert.match(text(reply), /This week: 1 workout on 1 day, 3 sets\. Your plan is 3 days a week\./);
  assert.match(text(coachReply('how many workouts this week?', context({ history: [] }))), /no logged workouts yet/);
});

test('"how do I do a deadlift?" reads the catalog steps, nothing invented', () => {
  const reply = coachReply('how do I do a deadlift?', context());
  assert.equal(reply?.kind, 'answer');
  assert.match(text(reply), /How to: Deadlift/);
  assert.match(text(reply), /hinge at the hips/);
});

test('gibberish and questions it cannot answer say what the coach can and cannot do', () => {
  for (const message of ['asdf qwerty', 'how much protein should I eat?', 'is creatine safe?', 'tell me a joke']) {
    const reply = coachReply(message, context());
    assert.equal(reply?.kind, 'unsure', message);
    assert.equal(reply?.title, "I can't answer that");
    assert.match(text(reply), /no AI chat connected/);
    assert.match(text(reply), /30 min, sore legs/);
    assert.match(text(reply), /last logged sets/);
  }
  assert.match(text(coachReply('how much protein should I eat?', context())), /doctor, physio or dietitian/);
  // Voice keeps "Didn't catch that" for noise that is not a question.
  assert.equal(coachReply('asdf qwerty', context())?.asked, false);
  assert.equal(coachReply('how much protein should I eat?', context())?.asked, true);
});

test('"swap squats, my knee hurts" is read as a swap and a pain mention, never built around', () => {
  const reply = coachReply('swap squats, my knee hurts', context());
  assert.equal(reply?.kind, 'swap');
  assert.match(text(reply), /I can work around soreness, not pain/);
  assert.match(text(reply), /doctor or physio/);
  assert.match(text(reply), /tap the exercise on Today and choose Replace/i);
  assert.equal(coachReply('replace barbell row', context())?.kind, 'swap');
  assert.doesNotMatch(text(coachReply('replace barbell row', context())), /pain/);
});

test('plan requests are not answered: time, soreness, focus, gear and plain pain go on to build or stop as before', () => {
  for (const message of ['make today 20 minutes', '30 min, legs are sore, upper body.', 'dumbbells only', 'legs', 'my knee hurts',
    'what should I train today, 30 min, legs sore']) {
    assert.equal(coachReply(message, context()), null, message);
  }
  assert.equal(coachReply('   ', context()), null);
});

test('review fixes: the app\'s own plan words still reach the planner; time words and past tense do not break a lookup', () => {
  for (const message of ['push day', 'pull', 'quick workout', 'tired today', 'legs, my best effort']) assert.equal(coachReply(message, context()), null, message);
  for (const message of ['how much did I bench last week?', 'last time I benched', 'how heavy was my bench yesterday']) {
    assert.match(text(coachReply(message, context())), /Last Barbell Bench Press/, message);
  }
  assert.equal(coachReply('asdf qwerty', context())?.kind, 'unsure');
});

test('no model, key or network call sits behind the coach', () => {
  const source = readFileSync(new URL('../src/lib/coachAnswer.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|api[_-]?key|openai|anthropic|\/api\//i);
});

test('helpers: question shape, exercise words, relative dates', () => {
  assert.equal(looksLikeQuestion('what should I train today'), true);
  assert.equal(looksLikeQuestion('legs?'), true);
  assert.equal(looksLikeQuestion('30 min legs'), false);
  assert.deepEqual(exerciseWords('how much did I bench last time?'), ['bench']);
  assert.deepEqual(exerciseWords('last db row'), ['dumbbell', 'row']);
  const now = new Date('2026-12-20T09:00:00');
  assert.equal(whenPhrase('2026-12-20T07:00:00', now), 'today');
  assert.equal(whenPhrase('2026-12-19T07:00:00', now), 'yesterday');
  assert.equal(whenPhrase('2026-12-10T07:00:00', now), '10 days ago (Dec 10)');
});
