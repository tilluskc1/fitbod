import { EXERCISES } from '../data/exercises.ts';
import { gymItem } from '../data/gymItems.ts';
import type {
  Alternative,
  Capability,
  CoverageRequirement,
  CoverageResult,
  Exercise,
  Feasibility,
  GymItemId,
  MovementPattern,
  MuscleGroup,
  PlanDay,
  Profile,
} from '../types';
import {
  canPerform,
  capabilitiesFor,
  capabilityLabel,
  equipmentForCapability,
  missingCapabilities,
  missingStations,
  provides,
  stationListed,
  supportForCapability,
} from './capabilities.ts';

const PRESS: CoverageRequirement = {
  id: 'press',
  label: 'Pressing',
  anyOf: ['horizontal_push', 'vertical_push'],
};

const PULL: CoverageRequirement = {
  id: 'pull',
  label: 'Pulling',
  anyOf: ['horizontal_pull', 'vertical_pull'],
};

const SQUAT: CoverageRequirement = {
  id: 'squat',
  label: 'Squat or lunge',
  anyOf: ['squat', 'lunge'],
};

const HINGE: CoverageRequirement = {
  id: 'hinge',
  label: 'Hip hinge',
  anyOf: ['hinge', 'hip_extension'],
};

const TRICEPS: CoverageRequirement = {
  id: 'triceps',
  label: 'Triceps extension',
  anyOf: ['elbow_extension'],
};

const BICEPS: CoverageRequirement = {
  id: 'biceps',
  label: 'Biceps curls',
  anyOf: ['elbow_flexion'],
};

const CALF: CoverageRequirement = {
  id: 'calf',
  label: 'Calf work',
  anyOf: ['calf_raise'],
};

const CORE: CoverageRequirement = {
  id: 'core',
  label: 'Core work',
  anyOf: ['core_flexion', 'core_stability'],
};

const FOCUS_REQUIREMENTS: { muscles: MuscleGroup[]; requirement: CoverageRequirement }[] = [
  { muscles: ['Chest', 'Shoulders', 'Triceps'], requirement: PRESS },
  { muscles: ['Back', 'Biceps'], requirement: PULL },
  { muscles: ['Quads'], requirement: SQUAT },
  { muscles: ['Hamstrings', 'Glutes'], requirement: HINGE },
  { muscles: ['Calves'], requirement: CALF },
  { muscles: ['Core'], requirement: CORE },
];

function deriveFromFocus(focus: MuscleGroup[]): CoverageRequirement[] {
  const out: CoverageRequirement[] = [];
  for (const entry of FOCUS_REQUIREMENTS) {
    if (entry.muscles.some((m) => focus.includes(m)) && !out.some((r) => r.id === entry.requirement.id)) {
      out.push(entry.requirement);
    }
  }
  return out;
}

/**
 * What a day has to train to be a real session. These are movement families,
 * not muscle tags: a day with six exercises that are all core work does not
 * cover a leg day.
 */
export function requirementsForDay(day: PlanDay): CoverageRequirement[] {
  const name = day.name.toLowerCase();
  if (name.startsWith('push')) return [PRESS, TRICEPS];
  if (name.startsWith('pull')) return [PULL, BICEPS];
  if (name.startsWith('legs')) return [SQUAT, HINGE, CALF];
  if (name.startsWith('upper')) return [PRESS, PULL, TRICEPS];
  if (name.startsWith('lower')) return [SQUAT, HINGE, CALF];
  // Full Body B's focus has no Core, so nothing could ever meet a core requirement there (#196).
  if (name.startsWith('full body')) {
    return name.endsWith('b') ? [PRESS, PULL, HINGE] : [PRESS, PULL, SQUAT, HINGE];
  }
  return deriveFromFocus(day.focus);
}

export function patternsOf(exercise: Exercise): MovementPattern[] {
  return [exercise.pattern, ...(exercise.secondaryPatterns ?? [])];
}

export function matchesRequirement(exercise: Exercise, requirement: CoverageRequirement): boolean {
  return patternsOf(exercise).some((pattern) => requirement.anyOf.includes(pattern));
}

const PULLING: ReadonlySet<MovementPattern> = new Set(['horizontal_pull', 'vertical_pull', 'pullover', 'shoulder_horizontal_abduction']);

export function isRelevantToDay(exercise: Exercise, day: PlanDay): boolean {
  if (exercise.swapOnly) return false;
  // Primary muscle only. Matching any secondary tag is what let a Goblet Squat
  // (Quads/Glutes/Core) appear on a Pull day through its Core tag.
  // A hinge loads hamstrings and glutes whatever its tag says (Deadlift is
  // tagged Back), so it belongs on exactly the days that train the hinge (#120, #131).
  if (patternsOf(exercise).includes('hinge')) return requirementsForDay(day).includes(HINGE);
  // (ship-fix, P1-5) A Push day is presses and triceps: an upright row (Shoulders-first) or a pullover
  // pulls, as does a rear-delt raise, so none belong there however their muscles are tagged. Shoulders still get their press.
  if (day.name.toLowerCase().startsWith('push') && PULLING.has(exercise.pattern)) return false;
  return day.focus.includes(exercise.muscles[0]);
}


/** The movement families the day cannot cover, in plain words. */
export function missingFamilies(feasibility: Feasibility): string {
  return joinLabels(feasibility.coverage.filter((item) => !item.satisfied).map((item) => item.label.toLowerCase()), 'or');
}

function coverageFor(requirements: CoverageRequirement[], selected: Exercise[]): CoverageResult[] {
  return requirements.map((requirement) => {
    const exerciseIds = selected
      .filter((exercise) => matchesRequirement(exercise, requirement))
      .map((exercise) => exercise.id);
    return {
      id: requirement.id,
      label: requirement.label,
      satisfied: exerciseIds.length > 0,
      exerciseIds,
    };
  });
}

export function joinLabels(items: string[], conjunction: 'and' | 'or' = 'and'): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} ${conjunction} ${items[items.length - 1]}`;
}

function buildAlternatives(
  profile: Profile,
  day: PlanDay,
  requirements: CoverageRequirement[],
  coverage: CoverageResult[],
  selectedCount: number,
  targetCount: number,
  /** Focus muscles no exercise in this kit can train (#174). */
  openMuscles: MuscleGroup[] = [],
): Alternative[] {
  const caps = capabilitiesFor(profile);
  const excluded = new Set(profile.exclusions);
  const alternatives: Alternative[] = [];
  const offeredCaps = new Set<Capability>();
  const offeredExercises = new Set<string>();
  const missing = requirements.filter(
    (requirement) => !coverage.find((item) => item.id === requirement.id)?.satisfied,
  );
  const countGap = selectedCount < targetCount;

  // Nothing to suggest when the day is already complete and full.
  if (missing.length === 0 && !countGap && openMuscles.length === 0) return [];

  const relevant = EXERCISES.filter((exercise) => isRelevantToDay(exercise, day));

  // 1. Exercises the user excluded that would otherwise be usable.
  for (const exercise of relevant) {
    if (!excluded.has(exercise.id)) continue;
    if (!canPerform(profile, exercise, caps)) continue;
    if (offeredExercises.has(exercise.id)) continue;
    offeredExercises.add(exercise.id);
    const restores = missing.filter((requirement) => matchesRequirement(exercise, requirement));
    alternatives.push({
      kind: 'allow-exercise',
      label: `Allow ${exercise.name}`,
      detail:
        restores.length > 0
          ? `You excluded this exercise. Allowing it restores ${joinLabels(restores.map((requirement) => requirement.label.toLowerCase()))} coverage.`
          : `You excluded this exercise. Allowing it adds an available ${day.name} exercise.`,
      exerciseId: exercise.id,
    });
  }

  // (#357) A gap only the gym list leaves: the first station that hosts it, once per station. Ticking a
  // machine or cable item also turns on its family, so a missing Machine / Cable family is no obstacle.
  const forGapOf = (unlocked: Exercise[]) =>
    missing.length > 0
      ? unlocked.filter((exercise) => missing.some((requirement) => matchesRequirement(exercise, requirement)))
      : !countGap && openMuscles.length > 0
        ? unlocked.filter((exercise) => openMuscles.includes(exercise.muscles[0]))
        : unlocked;
  const byStation = new Map<GymItemId, Exercise[]>();
  for (const exercise of relevant) {
    const stations = missingStations(profile, exercise);
    if (excluded.has(exercise.id) || stations.length === 0) continue;
    const family = gymItem(stations[0]).equipment;
    const absent = missingCapabilities(caps, exercise.needs).filter((cap) => cap !== family?.toLowerCase());
    if (absent.length > 0) continue;
    byStation.set(stations[0], [...(byStation.get(stations[0]) ?? []), exercise]);
  }
  for (const [station, unlocked] of byStation) {
    const forGap = forGapOf(unlocked);
    if (forGap.length === 0) continue;
    const example = forGap[0];
    alternatives.push({
      kind: 'capability',
      label: `Add ${gymItem(station).label}`,
      detail:
        missing.length > 0
          ? `Not on your gym list. Adding it unlocks ${forGap.length} ${forGap.length === 1 ? 'exercise' : 'exercises'} for ${joinLabels(missing.map((requirement) => requirement.label.toLowerCase()))} (e.g. ${example.name}).`
          : `Not on your gym list. Adding it adds ${forGap.length} possible ${day.name} ${forGap.length === 1 ? 'exercise' : 'exercises'} (e.g. ${example.name}).`,
      gymItem: station,
    });
  }

  // 2. Missing capabilities that unlock at least one exercise on their own.
  const blocked = relevant.filter(
    (exercise) => !excluded.has(exercise.id) && !provides(caps, exercise.needs),
  );
  const candidateCaps = new Set<Capability>();
  for (const exercise of blocked) {
    for (const cap of missingCapabilities(caps, exercise.needs)) candidateCaps.add(cap);
  }

  for (const cap of candidateCaps) {
    if (offeredCaps.has(cap)) continue;
    // Only advertise a purchase that actually unlocks something on its own.
    const unlocked = blocked.filter((exercise) => {
      const absent = missingCapabilities(caps, exercise.needs);
      return absent.length === 1 && absent[0] === cap && stationListed(profile, exercise);
    });
    // When a specific movement family is missing, only advertise purchases
    // that actually restore that coverage.
    const forGap = forGapOf(unlocked);
    if (forGap.length === 0) continue;
    offeredCaps.add(cap);
    const example = forGap[0];
    const support = supportForCapability(cap);
    const equipment = equipmentForCapability(cap);
    alternatives.push({
      kind: 'capability',
      label: `Add ${capabilityLabel(cap)}`,
      detail:
        missing.length > 0
          ? `Unlocks ${forGap.length} ${forGap.length === 1 ? 'exercise' : 'exercises'} for ${joinLabels(missing.map((requirement) => requirement.label.toLowerCase()))} (e.g. ${example.name}).`
          : `Adds ${forGap.length} possible ${day.name} ${forGap.length === 1 ? 'exercise' : 'exercises'} (e.g. ${example.name}).`,
      capability: cap,
      support,
      equipment,
    });
  }

  return alternatives.slice(0, 5);
}

/**
 * Evaluate a chosen exercise list against the day's movement requirements.
 * The app uses this for both the dashboard preview and a resumed session.
 */
export function evaluateFeasibility(
  profile: Profile,
  day: PlanDay,
  selected: Exercise[],
  targetCount: number,
): Feasibility {
  const requirements = requirementsForDay(day);
  const coverage = coverageFor(requirements, selected);
  const unsatisfied = coverage.filter((item) => !item.satisfied);
  const availableCount = selected.length;
  // Only a muscle with no performable exercise at all is called impossible;
  // one that merely lost the slot race is not.
  const caps = capabilitiesFor(profile);
  const open = day.focus.filter(
    (muscle) =>
      !selected.some((exercise) => exercise.muscles[0] === muscle) &&
      !EXERCISES.some(
        (exercise) =>
          !exercise.swapOnly &&
          exercise.muscles[0] === muscle &&
          canPerform(profile, exercise, caps) &&
          !profile.exclusions.includes(exercise.id),
      ),
  );
  const openNote =
    open.length > 0
      ? ` No ${joinLabels(open.map((muscle) => muscle.toLowerCase()))} exercise is possible with these constraints.`
      : '';
  // (#504, Coach 2026-12-02) A back day with no bar: the door-frame row fills the row slot, never the
  // vertical pull, so the reason names that gap too.
  const noVerticalPull = requirements.includes(PULL) && !requirements.includes(PRESS) && day.focus[0] === 'Back'
    && !selected.some((exercise) => exercise.pattern === 'vertical_pull')
    && !EXERCISES.some((exercise) => !exercise.swapOnly && exercise.pattern === 'vertical_pull' && canPerform(profile, exercise, caps));
  const pullNote = noVerticalPull ? ' No vertical pull is possible without a pull-up bar.' : '';
  const alternatives = buildAlternatives(
    profile,
    day,
    requirements,
    coverage,
    availableCount,
    targetCount,
    open,
  );

  if (availableCount === 0) {
    return {
      status: 'infeasible',
      reason: `No ${day.name.toLowerCase()} exercise can be performed with the selected equipment and exclusions.`,
      targetCount,
      selectedCount: 0,
      coverage,
      alternatives,
    };
  }

  if (unsatisfied.length > 0) {
    return {
      status: 'limited',
      reason: `Limited session: no ${joinLabels(unsatisfied.map((item) => item.label.toLowerCase().replace(/ work$/, '')))} work is available with these constraints.${openNote}${pullNote}`,
      targetCount,
      selectedCount: availableCount,
      coverage,
      alternatives,
    };
  }

  if (availableCount < targetCount) {
    return {
      status: 'limited',
      reason: `Limited session: ${availableCount} of ${targetCount} exercises are possible without repeating movement patterns.${openNote}${pullNote}`,
      targetCount,
      selectedCount: availableCount,
      coverage,
      alternatives,
    };
  }

  // Full for the time, but a focus muscle has no exercise this kit can do at all: say so, and offer the
  // gear that fixes it, instead of "covering biceps curls" on the strength of a row's secondary work (#174).
  if (open.length > 0) {
    return {
      status: 'limited',
      reason: `Limited session: ${availableCount} exercises fit.${openNote}${pullNote}`,
      targetCount,
      selectedCount: availableCount,
      coverage,
      alternatives,
    };
  }

  return {
    status: 'ok',
    reason: `Full session: ${availableCount} exercises covering ${joinLabels(coverage.map((item) => item.label.toLowerCase()))}.`,
    targetCount,
    selectedCount: availableCount,
    coverage,
    alternatives: [],
  };
}
