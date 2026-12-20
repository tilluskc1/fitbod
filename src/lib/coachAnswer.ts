import { EXERCISES } from '../data/exercises.ts';
import { setUnit } from '../data/flagship.ts';
import type { Unit, WorkoutRecord } from '../types.ts';
import { dayKey, hasWork } from './plan.ts';
import { PAIN_CHECK } from './safety.ts';
import { talkParse } from './todayTalk.ts';
import { formatActualWeight } from './units.ts';
import { weeklyStreak } from './weeklyStreak.ts';

/**
 * (ship-fix, P0-1) What the coach can answer, and the honest "I can't" for the rest.
 *
 * There is no AI behind the Ask box: no model, no API key, nothing sent. Typed and spoken text is read by
 * rules, and the answers come only from this phone's own data: the lifter's logged sets and today's plan.
 * Anything else gets a plain statement of what the coach can and cannot do, never a made-up answer and
 * never a workout built from words it did not understand. Text that is a plan request (time, sore areas,
 * what to train, gear) returns null and goes on to build today's day exactly as before.
 */
export interface CoachReply {
  /** `answer`: from local data. `swap`: a swap or replace request. `unsure`: could not be answered. */
  kind: 'answer' | 'swap' | 'unsure';
  /** The text was shaped like a question (so a voice transcript of it is never "Didn't catch that"). */
  asked: boolean;
  title: string;
  lines: string[];
}

export interface CoachContext {
  history: WorkoutRecord[];
  now: Date;
  unit: Unit;
  daysPerWeek: number;
  /** The planned day on offer today, e.g. "Push". */
  plannedName: string;
  /** Today's workout as Today shows it. */
  today: { name: string; sets: number; reps: number | string }[];
  /** Minutes Today promises, when known. */
  todayMinutes?: number;
}

const WHAT_I_CAN_DO = [
  'I can build today\'s workout from how long you have, what\'s sore, what to train and your gear (try "30 min, sore legs").',
  'I can look up your last logged sets for an exercise (try "last bench"), tell you today\'s plan, and count your workouts this week.',
];

const norm = (text: string) => text.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const QUESTION_START = /^(?:what|what's|whats|which|how|why|when|where|who|is|are|does|did|should|was|were|will|am|have|has)\b/;
/** A question by its shape: a question mark or a question word first. A bare "do" or "can" can start a plan request. */
export function looksLikeQuestion(text: string): boolean {
  const clean = norm(text);
  return clean.includes('?') || QUESTION_START.test(clean);
}

const SWAP = /\b(?:swap|swapping|replace|replacing|substitute|switch out|switch (?:the )?\w+ (?:for|with))\b/;
const PAINISH = /\b(?:pain|painful|hurts?|hurting|injur(?:ed|y|ies)|tweaked|pulled|strained)\b/;
const LAST = /\b(?:last|previous|previously|latest|most recent|recently)\b/;
const BEST = /\b(?:pr|personal (?:record|best)|best|heaviest|max|one rep max|1rm)\b/;
const LIFT_QUESTION = /^(?:how (?:much|many|heavy|often)|what|when|which)\b.*\b(?:did i|have i|was my|were my|is my|my)\b/;
const TODAY_QUESTION =
  /^(?:what|what's|whats|which)\b.*\b(?:train|training|workout|work out|lift|lifting|exercise|exercises|do|doing|plan|planned|session|on)\b.*\b(?:today|now|next|tonight)\b|(?:today's|todays) (?:workout|plan|session)|^(?:what|what's|whats) (?:should i|do i|am i|is my|is the) (?:train|training|do|doing|lift|lifting|workout|plan|next)\b|^what(?:'s| is) (?:my )?(?:workout|plan|next)\b/;
const PROGRESS = /\b(?:how many (?:workouts|sessions|days|times)|streak|how (?:often|consistent)|this week|last week|did i (?:train|work ?out|lift)|workouts? (?:have i|did i)|how am i doing|my progress)\b/;
const PLAN_WORDS = /\b(?:push|pull|legs?|upper|lower|full|workout|session|short|quick|long|harder|easier|tired|bis|tris|arms?|shoulders?|chest|back|core|abs)\b/;
const MEDICAL = /\b(?:pain|injur\w*|doctor|physio|medic\w*|diet|protein|calories?|supplements?|creatine|nutrition|eat|eating|sleep|weight loss|lose weight)\b/;

/** The words that carry no exercise name in a question like "how much did I bench last time?". */
const STOP = new Set(
  ('how much many heavy did i do does my the a an on for of in at to is was were are what when which last time previous previously latest most recent '
    + 'recently should properly correctly form perform technique safely lift lifted lifting weight weights reps rep sets set use used with and or it that this me you can tell show give ago workout session '
    + 'week weeks yesterday today tonight monday tuesday wednesday thursday friday saturday sunday month ago pr best max heaviest personal record personal one 1rm please about get got have has had often from since there any').split(' '),
);
const SYNONYMS: Record<string, string[]> = { db: ['dumbbell'], bb: ['barbell'], ohp: ['overhead', 'press'], rdl: ['romanian', 'deadlift'], kb: ['kettlebell'] };

const stem = (word: string) => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);
// "benched" and "squatted" name the lift: strip the past-tense ending (and a doubled consonant).
const past = (word: string) => (word.length > 5 && word.endsWith('ed') ? word.slice(0, -2).replace(/([^aeiou])\1$/, '$1') : word);
const wordsOf = (text: string): string[] => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(past).map(stem);

/** The exercise words in a question, with short forms spelled out; empty when none is named. */
export function exerciseWords(question: string): string[] {
  return wordsOf(question)
    .filter((word) => !STOP.has(word))
    .flatMap((word) => SYNONYMS[word] ?? [word]);
}

/** Every query word starts some word of the name: "bench" and "barbell bench" both reach Barbell Bench Press. */
const nameMatches = (name: string, query: string[]) => {
  const pool = wordsOf(name);
  return query.length > 0 && query.every((word) => pool.some((item) => item.startsWith(word)));
};

const byNewest = (history: WorkoutRecord[]) =>
  [...history].filter(hasWork).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

const DAY_MS = 24 * 60 * 60 * 1000;
/** "today", "yesterday", "3 days ago (Dec 8)". */
export function whenPhrase(iso: string, now: Date): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return 'on an unknown date';
  const days = Math.round((new Date(dayKey(now)).getTime() - new Date(dayKey(at)).getTime()) / DAY_MS);
  const short = at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago (${short})`;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function setsLine(sets: { weight: number; reps: number }[], seconds: boolean, unit: Unit): string {
  const shown = sets.slice(0, 8).map((set) => {
    const reps = seconds ? `${set.reps}s` : String(set.reps);
    return set.weight > 0 ? `${formatActualWeight(set.weight, unit)} × ${reps}` : seconds ? reps : `${reps} reps`;
  });
  return `${shown.join(', ')}${sets.length > shown.length ? `, and ${sets.length - shown.length} more` : ''}`;
}

/** The last logged sets of the exercise the question names, or what is missing. */
function lastLift(text: string, context: CoachContext): CoachReply {
  const query = exerciseWords(text);
  const wantBest = BEST.test(norm(text));
  const finished = byNewest(context.history);
  if (query.length === 0) {
    const last = finished[0];
    return last
      ? {
          kind: 'answer', asked: true, title: 'Your last workout',
          lines: [
            `${last.name}, ${whenPhrase(last.date, context.now)}.`,
            'Name an exercise to see its sets, like "last bench" or "last squat".',
          ],
        }
      : { kind: 'answer', asked: true, title: 'Nothing logged yet', lines: ['You have no logged workouts yet. Finish one and I can look it up.'] };
  }
  const label = query.join(' ');
  if (wantBest) {
    let best: { weight: number; reps: number; name: string; date: string; id: string } | null = null;
    for (const workout of finished) {
      for (const exercise of workout.exercises) {
        if (!nameMatches(exercise.name, query)) continue;
        for (const set of exercise.performed) {
          if (!set.done) continue;
          if (!best || set.weight > best.weight || (set.weight === best.weight && set.reps > best.reps)) {
            best = { weight: set.weight, reps: set.reps, name: exercise.name, date: workout.date, id: exercise.exerciseId };
          }
        }
      }
    }
    if (best) {
      const seconds = setUnit(best.id) === 'seconds';
      return {
        kind: 'answer', asked: true, title: `Your best ${best.name}`,
        lines: [`${setsLine([best], seconds, context.unit)}, ${whenPhrase(best.date, context.now)}.`, 'This is the heaviest set you have logged, not an estimate.'],
      };
    }
  } else {
    for (const workout of finished) {
      const exercise = workout.exercises.find((item) => nameMatches(item.name, query) && item.performed.some((set) => set.done));
      if (!exercise) continue;
      const done = exercise.performed.filter((set) => set.done);
      const seconds = setUnit(exercise.exerciseId) === 'seconds';
      return {
        kind: 'answer', asked: true, title: `Last ${exercise.name}`,
        lines: [
          `${whenPhrase(workout.date, context.now)}, in ${workout.name}: ${plural(done.length, 'set')}.`,
          setsLine(done, seconds, context.unit),
        ],
      };
    }
  }
  const known = EXERCISES.find((exercise) => nameMatches(exercise.name, query));
  return known
    ? { kind: 'answer', asked: true, title: `No ${known.name} logged yet`, lines: [`You have no logged sets for ${known.name} yet. Once you log some, I can look them up.`] }
    : {
        kind: 'answer', asked: true, title: 'No match',
        lines: [`I couldn't match "${label}" to an exercise in your history or the catalog. Try its name, like "last barbell row".`],
      };
}

function todaysPlan(context: CoachContext): CoachReply {
  const { today, plannedName, now } = context;
  const trainedToday = byNewest(context.history).some((workout) => dayKey(new Date(workout.date)) === dayKey(now));
  if (today.length === 0) {
    return { kind: 'answer', asked: true, title: `Today: ${plannedName}`, lines: ['Nothing fits today\'s gear and time yet. Open "Short on time or gear?" on Today to change it.'] };
  }
  const sets = today.reduce((sum, item) => sum + item.sets, 0);
  const lines = [
    `${plannedName}: ${plural(today.length, 'exercise')}, ${plural(sets, 'set')}${context.todayMinutes ? `, about ${context.todayMinutes} min` : ''}.`,
    ...today.slice(0, 8).map((item) => `${item.name}: ${item.sets} × ${item.reps}`),
  ];
  if (today.length > 8) lines.push(`And ${today.length - 8} more.`);
  if (trainedToday) lines.push('You already logged a workout today. Tap "Train more today" on Today if you want another.');
  return { kind: 'answer', asked: true, title: `Today's plan: ${plannedName}`, lines };
}

function progress(context: CoachContext): CoachReply {
  const { now, history, daysPerWeek } = context;
  const finished = byNewest(history);
  if (finished.length === 0) {
    return { kind: 'answer', asked: true, title: 'Nothing logged yet', lines: ['You have no logged workouts yet. Finish one and the week and streak start counting.'] };
  }
  const streak = weeklyStreak(history, now, daysPerWeek);
  const week = streak.thisWeek;
  const lines = [
    `This week: ${plural(week.sessions, 'workout')} on ${plural(week.daysTrained, 'day')}, ${plural(week.sets, 'set')}. Your plan is ${plural(daysPerWeek, 'day')} a week.`,
    ...(streak.best > 0 ? [`Weeks kept in a row: ${streak.current}. Best run: ${streak.best}.`] : []),
    `Last workout: ${finished[0].name}, ${whenPhrase(finished[0].date, now)}. ${plural(finished.length, 'workout')} logged in total.`,
  ];
  return { kind: 'answer', asked: true, title: 'Your training so far', lines };
}

/** "How do I do a deadlift?": the catalog's own steps, when it knows the exercise. */
function howTo(text: string): CoachReply | null {
  const query = exerciseWords(text);
  const known = EXERCISES.find((exercise) => nameMatches(exercise.name, query));
  return known ? { kind: 'answer', asked: true, title: `How to: ${known.name}`, lines: [known.instructions] } : null;
}

function swapReply(text: string): CoachReply {
  const lines = [
    "I can't swap an exercise from a typed message. Tap the exercise on Today and choose Replace, or during a workout tap More, then Replace for the remaining sets.",
  ];
  if (PAINISH.test(norm(text))) {
    lines.unshift(`You mentioned pain. I can work around soreness, not pain. ${PAIN_CHECK}`);
  }
  return { kind: 'swap', asked: looksLikeQuestion(text), title: 'Swapping an exercise', lines };
}

function unsure(text: string): CoachReply {
  const clean = norm(text);
  const lines = ["There's no AI chat connected to this app, so I only handle a few things.", ...WHAT_I_CAN_DO];
  if (MEDICAL.test(clean)) lines.push('For pain, injuries, food or medical questions, ask a doctor, physio or dietitian.');
  return { kind: 'unsure', asked: looksLikeQuestion(text), title: "I can't answer that", lines };
}

/**
 * The coach's reading of one message. Null means "this is a plan request, build the day from it".
 * Otherwise a reply from the lifter's own data, a swap pointer, or an honest "I can't answer that".
 */
export function coachReply(text: string, context: CoachContext): CoachReply | null {
  const clean = norm(text);
  if (!clean) return null;
  const parsed = talkParse(text);
  const planAsked = ['minutes', 'sore', 'train', 'avoid', 'equipment'].some((key) => key in parsed);

  if (SWAP.test(clean)) return swapReply(text);
  // Pain alone keeps its own stop (nothing is built around it), as it always has.
  if (parsed.pain) return null;
  if (BEST.test(clean) && /\b(?:my|did i|have i)\b/.test(clean) && exerciseWords(text).length > 0 && !planAsked) return lastLift(text, context);
  if (LAST.test(clean) && (LIFT_QUESTION.test(clean) || /^(?:last|previous|my last)\b/.test(clean) || exerciseWords(text).length > 0) && !planAsked) {
    return lastLift(text, context);
  }
  if (/^(?:how (?:much|many|heavy)) .*\b(?:did i|have i|was my|were my)\b/.test(clean) && !PROGRESS.test(clean) && !planAsked) return lastLift(text, context);
  if (TODAY_QUESTION.test(clean) && !planAsked) return todaysPlan(context);
  if (PROGRESS.test(clean) && looksLikeQuestion(text) && !planAsked) return progress(context);
  if (/^how (?:do|to|should|can) /.test(clean) && !planAsked) {
    const steps = howTo(text);
    if (steps) return steps;
  }
  // A question the rules above could not answer, or words with nothing the planner can read in them.
  if (looksLikeQuestion(text) && !planAsked) return unsure(text);
  // Nothing readable, but in the app's own plan words ("push", "quick workout", "tired today"): the planner takes it as before.
  if (Object.keys(parsed).length === 0) return PLAN_WORDS.test(clean) ? null : unsure(text);
  return null;
}
