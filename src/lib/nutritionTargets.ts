import type { BodyEntry, Goal, Profile, Unit } from '../types.ts';
import { fmt, latestEntry, weightOut } from './bodyLog.ts';
import { parseAmount, type MacroTargets, type NutritionGoal, type NutritionState } from './nutrition.ts';

/** The training goal's default nutrition goal. A goal the lifter picked is never changed by it. */
export function nutritionGoalFor(goal: Goal | undefined): NutritionGoal {
  if (goal === 'Lose Fat') return 'cut';
  if (goal === 'Build Muscle') return 'leanBulk';
  return 'maintain';
}

export const GOAL_LABEL: Record<NutritionGoal, string> = { cut: 'Cut', maintain: 'Maintain', leanBulk: 'Lean bulk' };
const TRAINING_LABEL: Record<Goal, string> = {
  'Lose Fat': 'Lose fat',
  'Build Muscle': 'Build muscle',
  'Get Stronger': 'Get stronger',
  'General Fitness': 'General fitness',
};

export function activityFactor(daysPerWeek: number): number {
  if (daysPerWeek >= 5) return 32;
  if (daysPerWeek >= 3) return 30;
  return 28;
}

const GOAL_FACTOR: Record<NutritionGoal, number> = { cut: 0.8, maintain: 1, leanBulk: 1.1 };
const PROTEIN_PER_KG: Record<NutritionGoal, number> = { cut: 2.2, maintain: 1.8, leanBulk: 2.0 };
const to5 = (value: number) => Math.round(value / 5) * 5;
const to10 = (value: number) => Math.round(value / 10) * 10;
export const KCAL_FLOOR = 1200;

/**
 * Weight-only starting estimate (no height, age or sex): kcal = kg × activity factor × goal factor, to 10,
 * floored at 1,200. Protein by goal per kg, fat 0.8 g/kg but at least 20% of kcal, carbs the rest (never
 * below 0; fat drops to its 20% floor first).
 */
export function estimateTargets(weightKg: number, goal: NutritionGoal, daysPerWeek: number): MacroTargets {
  const kcal = Math.max(KCAL_FLOOR, to10(weightKg * activityFactor(daysPerWeek) * GOAL_FACTOR[goal]));
  const proteinG = to5(weightKg * PROTEIN_PER_KG[goal]);
  const fatFloor = to5((kcal * 0.2) / 9);
  let fatG = Math.max(to5(weightKg * 0.8), fatFloor);
  let left = kcal - proteinG * 4 - fatG * 9;
  if (left < 0) {
    fatG = fatFloor;
    left = kcal - proteinG * 4 - fatG * 9;
  }
  return { kcal, proteinG, fatG, carbsG: Math.max(0, to5(left / 4)) };
}

export interface TargetBasis {
  weightKg: number;
  goal: NutritionGoal;
  /** True when the goal came from the training goal, not a pick. */
  derived: boolean;
  trainingGoal?: Goal;
  daysPerWeek: number;
}

export type ResolvedTargets =
  | { source: 'override'; targets: MacroTargets; basis: TargetBasis | null }
  | { source: 'estimate'; targets: MacroTargets; basis: TargetBasis };

/**
 * Today's targets: the manual override when set, otherwise the estimate from the latest weigh-in. Null when
 * there is neither (the card asks for a weight). Recomputed on every read, so a new weigh-in moves them.
 */
export function resolveTargets(
  nutrition: Pick<NutritionState, 'goal' | 'targetOverride'>,
  profile: Pick<Profile, 'goal' | 'daysPerWeek'> | null,
  bodyLog: BodyEntry[] | undefined,
): ResolvedTargets | null {
  const last = latestEntry(bodyLog);
  const basis: TargetBasis | null = last
    ? {
        weightKg: last.weightKg,
        goal: nutrition.goal ?? nutritionGoalFor(profile?.goal),
        derived: nutrition.goal === undefined,
        ...(profile?.goal ? { trainingGoal: profile.goal } : {}),
        daysPerWeek: profile?.daysPerWeek ?? 3,
      }
    : null;
  if (nutrition.targetOverride) return { source: 'override', targets: nutrition.targetOverride, basis };
  if (!basis) return null;
  return { source: 'estimate', targets: estimateTargets(basis.weightKg, basis.goal, basis.daysPerWeek), basis };
}

/** "Based on 176.4 lb · Lose fat → Cut · 4 days/week". */
export function basisLine(basis: TargetBasis, unit: Unit): string {
  const goal = basis.derived && basis.trainingGoal
    ? `${TRAINING_LABEL[basis.trainingGoal]} → ${GOAL_LABEL[basis.goal]}`
    : GOAL_LABEL[basis.goal];
  return `Based on ${fmt(weightOut(basis.weightKg, unit))} ${unit} · ${goal} · ${basis.daysPerWeek} days/week`;
}

export const TARGET_BOUNDS = { kcal: { min: 800, max: 8000 }, macro: { min: 0, max: 1000 } } as const;

export interface TargetDraft {
  kcal: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
}

export function targetDraft(targets: MacroTargets | null): TargetDraft {
  return targets
    ? { kcal: String(targets.kcal), proteinG: String(targets.proteinG), carbsG: String(targets.carbsG), fatG: String(targets.fatG) }
    : { kcal: '', proteinG: '', carbsG: '', fatG: '' };
}

export type TargetResult = { ok: true; targets: MacroTargets } | { ok: false; field: keyof TargetDraft; message: string };

/** All four targets, whole numbers in bounds. Letters, signs and blanks are refused. */
export function readTargets(draft: TargetDraft): TargetResult {
  const out: Partial<MacroTargets> = {};
  for (const key of ['kcal', 'proteinG', 'carbsG', 'fatG'] as const) {
    const { min, max } = key === 'kcal' ? TARGET_BOUNDS.kcal : TARGET_BOUNDS.macro;
    const value = parseAmount(draft[key]);
    if (value === null || value === 'invalid' || value < min || value > max) {
      const what = key === 'kcal' ? 'calories' : key === 'proteinG' ? 'protein' : key === 'carbsG' ? 'carbs' : 'fat';
      return { ok: false, field: key, message: `Enter ${what} from ${min.toLocaleString('en-US')} to ${max.toLocaleString('en-US')}.` };
    }
    out[key] = Math.round(value);
  }
  return { ok: true, targets: out as MacroTargets };
}

/** True when P×4 + C×4 + F×9 is more than 10% away from the calorie target. */
export function macrosDisagree(targets: MacroTargets): boolean {
  const fromMacros = targets.proteinG * 4 + targets.carbsG * 4 + targets.fatG * 9;
  return Math.abs(fromMacros - targets.kcal) > targets.kcal * 0.1;
}
