import { ACCESSORY_ONLY, EXERCISES, areIncompatible, samePrimaryMuscle } from '../data/exercises.ts';
import type { Exercise, Profile } from '../types.ts';
import { canPerform, capabilitiesFor } from './capabilities.ts';
import { patternsOf } from './feasibility.ts';

const CORE_PATTERNS = new Set(['core_flexion', 'core_stability']);
/** (#489) A jump's landing load is not a squat's: a plyometric move only ever swaps for another. */
const plyometric = (exercise: Exercise) => exercise.pattern === 'plyometric';
/** (#489) One way: a pullover (a chest/lat stretch) is never offered for anything but a pullover, but a
 *  pullover may swap to a real pull or row (safe, and it trains more). */
const offersPullover = (candidate: Exercise, exercise: Exercise) => candidate.pattern !== 'pullover' || exercise.pattern === 'pullover';
/** (#504, Coach 2026-12-02) An accessory only: never offered for a main lift (a row, pulldown, pull-up,
 *  pullover, press, squat or hinge), though replacing it may offer a real row. */
const MAIN_PATTERNS: ReadonlySet<string> = new Set(['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull',
  'pullover', 'squat', 'lunge', 'hinge', 'hip_extension']);
const offersAccessory = (candidate: Exercise, exercise: Exercise) => !ACCESSORY_ONLY.has(candidate.id) || !MAIN_PATTERNS.has(exercise.pattern);
/** (#504, Coach 2026-12-02) The no-bar pulls fill the row slot only: never offered for a pull-up, pulldown
 *  or pullover. One way: replacing them may still offer a real row or pull. */
const NO_BAR_PULLS: ReadonlySet<string> = new Set(['door-frame-row', 'prone-y-t-w-raise']);
const offersNoBarPull = (candidate: Exercise, exercise: Exercise) =>
  !NO_BAR_PULLS.has(candidate.id) || (exercise.pattern !== 'vertical_pull' && exercise.pattern !== 'pullover');

/**
 * Equal scores: an exercise added from /admin first (#360: Replace offers it), then the built-ins in catalog
 * order (the core lifts first: Seated Cable Row before a niche pulley row), then id. Read live, since additions join
 * EXERCISES after load.
 */
const tieOrder = (exercise: Exercise) => (exercise.id.startsWith('add-') ? -1 : EXERCISES.indexOf(exercise));

/**
 * Swap candidates for one exercise, best match first. Same primary muscle,
 * performable with the saved gear, not excluded, not already in the day,
 * not incompatible with it, and not pushing a movement past the day's cap
 * (two of a pattern, one core move; the generator's own rule, #177).
 * Ties break as `tieOrder` says, so the list never reorders itself.
 */
export function rankedReplacements(
  exercise: Exercise,
  profile: Profile,
  inDay: Exercise[] = [],
  limit = 5,
): Exercise[] {
  const caps = capabilitiesFor(profile);
  const excluded = new Set(profile.exclusions);
  const others = inDay.filter((item) => item.id !== exercise.id);
  const mine = new Set(patternsOf(exercise));
  const patternCount = new Map<string, number>();
  for (const item of others) patternCount.set(item.pattern, (patternCount.get(item.pattern) ?? 0) + 1);
  const fitsCap = (candidate: Exercise) =>
    (patternCount.get(candidate.pattern) ?? 0) < (CORE_PATTERNS.has(candidate.pattern) ? 1 : 2);

  const score = (candidate: Exercise): number =>
    (candidate.pattern === exercise.pattern ? 4 : 0) +
    (patternsOf(candidate).some((pattern) => mine.has(pattern)) ? 2 : 0) +
    candidate.muscles.filter((muscle) => exercise.muscles.includes(muscle)).length +
    (candidate.equipment === exercise.equipment ? 1 : 0) -
    // A near tie goes to the closer match: Seated Cable Row (Back, Biceps) over a cable row that adds Shoulders.
    0.1 * candidate.muscles.filter((muscle) => !exercise.muscles.includes(muscle)).length;

  const ranked = EXERCISES.filter(
    (candidate) =>
      candidate.id !== exercise.id &&
      samePrimaryMuscle(candidate, exercise) &&
      plyometric(candidate) === plyometric(exercise) &&
      offersPullover(candidate, exercise) &&
      offersAccessory(candidate, exercise) &&
      offersNoBarPull(candidate, exercise) &&
      canPerform(profile, candidate, caps) &&
      !excluded.has(candidate.id) &&
      !others.some((item) => item.id === candidate.id || areIncompatible(item.id, candidate.id)) &&
      fitsCap(candidate),
  )
    .sort((a, b) => score(b) - score(a) || tieOrder(a) - tieOrder(b) || a.id.localeCompare(b.id));
  // (ship-fix, P1-10) The two closest matches stay first; then the best match for each other kind of gear, so a
  // lifter with dumbbells, cables and kettlebells sees a row for each, not six barbell rows. Rank order holds
  // within each group, and a bodyweight stand-in (a door-frame row) never takes a gear slot from a loaded one.
  const head = ranked.slice(0, Math.min(2, limit));
  const seen = new Set<string>(head.map((candidate) => candidate.equipment));
  const firsts: Exercise[] = [];
  const rest: Exercise[] = [];
  for (const candidate of ranked.slice(head.length)) {
    (seen.has(candidate.equipment) ? rest : firsts).push(candidate);
    seen.add(candidate.equipment);
  }
  const bodyweight = firsts.filter((candidate) => candidate.equipment === 'Bodyweight');
  return [...head, ...firsts.filter((candidate) => candidate.equipment !== 'Bodyweight'), ...bodyweight, ...rest].slice(0, limit);
}
