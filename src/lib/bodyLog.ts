import type { BodyEntry, Unit } from '../types.ts';
import { dayKey } from './plan.ts';
import { KG_PER_LB } from './units.ts';
import { weekKeyOf } from './weeklyStreak.ts';
import { BODY_LIMITS } from './bodyLimits.ts';

/**
 * (#520, S13) Body weight and measurements. Stored in kg and cm; shown in the profile's unit (lb with inches,
 * kg with centimetres). Changing units converts the display only. Product defaults (owner can override): one
 * entry per local day (a second save that day replaces it), no edit or delete of past entries yet, no BMI,
 * body fat or goal weight, and nothing leaves the device.
 */

export const CM_PER_IN = 2.54;

export type BodyMetric = 'weight' | 'waist' | 'chest' | 'arm';
export type LengthUnit = 'in' | 'cm';
export const LENGTH_FIELDS = [
  { metric: 'waist', key: 'waistCm', label: 'Waist', hint: 'Around your navel' },
  { metric: 'chest', key: 'chestCm', label: 'Chest', hint: 'Across the nipple line' },
  { metric: 'arm', key: 'armCm', label: 'Upper arm', hint: 'Flexed, widest point' },
] as const;
export type LengthKey = (typeof LENGTH_FIELDS)[number]['key'];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function lengthUnit(unit: Unit): LengthUnit {
  return unit === 'lb' ? 'in' : 'cm';
}

/** One decimal, as every body number is shown. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function weightOut(kg: number, unit: Unit): number {
  return round1(unit === 'lb' ? kg / KG_PER_LB : kg);
}

export function weightIn(value: number, unit: Unit): number {
  return unit === 'lb' ? value * KG_PER_LB : value;
}

export function lengthOut(cm: number, unit: Unit): number {
  return round1(lengthUnit(unit) === 'in' ? cm / CM_PER_IN : cm);
}

export function lengthIn(value: number, unit: Unit): number {
  return lengthUnit(unit) === 'in' ? value * CM_PER_IN : value;
}

/** Stored precision: enough that a value typed in either unit reads back the same at one decimal. */
const store = (value: number) => Math.round(value * 1000) / 1000;

/** "182.4", "85.0" — always one decimal, so the stepper and the trend read alike. */
export function fmt(value: number): string {
  return value.toFixed(1);
}

/** "Dec 1" in a fixed English form, so copy never depends on the browser's locale. */
export function shortDate(iso: string): string {
  const at = new Date(iso);
  return `${MONTHS[at.getMonth()]} ${at.getDate()}`;
}

export function weightStep(unit: Unit): number {
  return unit === 'lb' ? 0.2 : 0.1;
}

/** The weight stepper: one step, rounded to the display's one decimal. */
export function stepWeight(value: number, unit: Unit, direction: 1 | -1): number {
  return round1(value + direction * weightStep(unit));
}

export function sortedLog(log: BodyEntry[] | undefined): BodyEntry[] {
  return [...(log ?? [])].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

export function latestEntry(log: BodyEntry[] | undefined): BodyEntry | null {
  const sorted = sortedLog(log);
  return sorted[sorted.length - 1] ?? null;
}

/** The entry saved on `now`'s local day, if any: saving again replaces it. */
export function todaysEntry(log: BodyEntry[] | undefined, now: Date): BodyEntry | null {
  const today = dayKey(now);
  return (log ?? []).find((entry) => dayKey(new Date(entry.date)) === today) ?? null;
}

/** Add an entry, replacing any entry on the same local day. Oldest first. */
export function upsertEntry(log: BodyEntry[] | undefined, entry: BodyEntry): BodyEntry[] {
  const day = dayKey(new Date(entry.date));
  return sortedLog([...(log ?? []).filter((item) => dayKey(new Date(item.date)) !== day), entry]);
}

export function weighedThisWeek(log: BodyEntry[] | undefined, now: Date): boolean {
  const week = weekKeyOf(now);
  return (log ?? []).some((entry) => weekKeyOf(new Date(entry.date)) === week);
}

/**
 * Today's Weekly check-in shows when this Monday–Sunday week has no weigh-in, the week was not skipped, and no
 * workout is open.
 */
export function showCheckIn(input: {
  log: BodyEntry[] | undefined;
  skippedWeek: string | undefined;
  now: Date;
  workoutOpen: boolean;
}): boolean {
  if (input.workoutOpen) return false;
  if (input.skippedWeek === weekKeyOf(input.now)) return false;
  return !weighedThisWeek(input.log, input.now);
}

/** "Last week 182.4 lb" when the latest weigh-in was last week, otherwise "Last weigh-in Nov 3: 182.4 lb". */
export function lastWeighIn(log: BodyEntry[] | undefined, now: Date, unit: Unit): { label: string; value: string; weight: number } | null {
  const last = latestEntry(log);
  if (!last) return null;
  const at = new Date(last.date);
  const lastWeek = weekKeyOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
  const weight = weightOut(last.weightKg, unit);
  const label = weekKeyOf(at) === lastWeek ? 'Last week' : weekKeyOf(at) === weekKeyOf(now) ? 'Earlier this week' : `Last weigh-in ${shortDate(last.date)}`;
  return { label, value: `${fmt(weight)} ${unit}`, weight };
}

/** Today's check-in copy. */
export function checkInCopy(log: BodyEntry[] | undefined, now: Date, unit: Unit): string {
  const last = lastWeighIn(log, now, unit);
  const base = 'Add your weight. Waist, chest and arm are optional.';
  return last ? `${base} ${last.label}: ${last.value}.` : base;
}

/** Bounds in the display unit, rounded inward so the shown range is always accepted. */
export function weightBounds(unit: Unit): { min: number; max: number } {
  const { min, max } = BODY_LIMITS.weightKg;
  return unit === 'lb'
    ? { min: Math.ceil((min / KG_PER_LB) * 10) / 10, max: Math.floor((max / KG_PER_LB) * 10) / 10 }
    : { min, max };
}

export function lengthBounds(unit: Unit): { min: number; max: number } {
  const { min, max } = BODY_LIMITS.lengthCm;
  return lengthUnit(unit) === 'in'
    ? { min: Math.ceil((min / CM_PER_IN) * 10) / 10, max: Math.floor((max / CM_PER_IN) * 10) / 10 }
    : { min, max };
}

/** A typed number: digits with at most one decimal point (a comma counts as one). Empty is null. */
export function parseNumber(text: string): number | null | 'invalid' {
  const clean = text.trim().replace(',', '.');
  if (clean === '') return null;
  if (!/^\d*\.?\d*$/.test(clean) || clean === '.') return 'invalid';
  return Number(clean);
}

export interface BodyDraft {
  weight: string;
  waist: string;
  chest: string;
  arm: string;
}

export type DraftResult =
  | { ok: true; entry: Omit<BodyEntry, 'id' | 'date'> }
  | { ok: false; field: 'weight' | 'waist' | 'chest' | 'arm'; message: string };

export function weightMessage(unit: Unit): string {
  const { min, max } = weightBounds(unit);
  return `Enter a weight between ${min} and ${max} ${unit}.`;
}

/** Check the sheet's fields. Only weight is required; empty measurements stay absent. */
export function readDraft(draft: BodyDraft, unit: Unit): DraftResult {
  const weight = parseNumber(draft.weight);
  if (weight === null) return { ok: false, field: 'weight', message: 'Add your weight to save.' };
  const wb = weightBounds(unit);
  if (weight === 'invalid' || weight < wb.min || weight > wb.max) return { ok: false, field: 'weight', message: weightMessage(unit) };
  const entry: Omit<BodyEntry, 'id' | 'date'> = { weightKg: store(weightIn(weight, unit)) };
  const lb = lengthBounds(unit);
  const lu = lengthUnit(unit);
  for (const field of LENGTH_FIELDS) {
    const value = parseNumber(draft[field.metric]);
    if (value === null) continue;
    if (value === 'invalid' || value < lb.min || value > lb.max) {
      return { ok: false, field: field.metric, message: `Enter ${/^[aeiou]/i.test(field.label) ? 'an' : 'a'} ${field.label.toLowerCase()} between ${lb.min} and ${lb.max} ${lu}, or leave it empty.` };
    }
    entry[field.key] = store(lengthIn(value, unit));
  }
  return { ok: true, entry };
}

/** The sheet's starting fields: today's entry when there is one (a save replaces it), else last weight only. */
export function startDraft(log: BodyEntry[] | undefined, now: Date, unit: Unit): BodyDraft {
  const today = todaysEntry(log, now);
  const last = today ?? latestEntry(log);
  const length = (cm: number | undefined) => (today && cm !== undefined ? fmt(lengthOut(cm, unit)) : '');
  return {
    weight: last ? fmt(weightOut(last.weightKg, unit)) : '',
    waist: length(today?.waistCm),
    chest: length(today?.chestCm),
    arm: length(today?.armCm),
  };
}

/** The numpad: one key pressed on the typed text. `fresh` means the first key replaces the prefilled value. */
export function numpadKey(text: string, key: string, fresh: boolean): string {
  if (key === 'back') return fresh ? '' : text.slice(0, -1);
  const base = fresh ? '' : text;
  if (key === '.') {
    if (base.includes('.')) return base;
    return base === '' ? '0.' : `${base}.`;
  }
  if (!/^\d$/.test(key)) return base;
  const [whole, decimals] = base.split('.');
  if (decimals !== undefined) return decimals.length >= 1 ? base : `${base}${key}`;
  if (whole === '0') return key;
  return whole.length >= 3 ? base : `${base}${key}`;
}

/* ---------- Progress trend ---------- */

export const METRICS: { metric: BodyMetric; label: string; title: string }[] = [
  { metric: 'weight', label: 'Weight', title: 'Weight trend' },
  { metric: 'waist', label: 'Waist', title: 'Waist trend' },
  { metric: 'chest', label: 'Chest', title: 'Chest trend' },
  { metric: 'arm', label: 'Arm', title: 'Arm trend' },
];

function valueOf(entry: BodyEntry, metric: BodyMetric, unit: Unit): number | null {
  if (metric === 'weight') return weightOut(entry.weightKg, unit);
  const cm = entry[`${metric}Cm` as LengthKey];
  return cm === undefined ? null : lengthOut(cm, unit);
}

export interface TrendPoint {
  date: string;
  value: number;
  x: number;
  y: number;
}

export interface TrendModel {
  metric: BodyMetric;
  title: string;
  unitLabel: string;
  latest: { value: string; date: string } | null;
  /** "2.6 lb lower than Oct 20 · 7 weigh-ins", only with two or more entries. */
  change: string | null;
  points: TrendPoint[];
  axis: string[];
  ariaLabel: string;
  /** Which selector options have any data. */
  available: Record<BodyMetric, boolean>;
}

export const CHART = { width: 300, height: 130, left: 12, right: 288, top: 20, bottom: 104, base: 120 } as const;

export function availableMetrics(log: BodyEntry[] | undefined): Record<BodyMetric, boolean> {
  const entries = log ?? [];
  return {
    weight: entries.length > 0,
    waist: entries.some((entry) => entry.waistCm !== undefined),
    chest: entries.some((entry) => entry.chestCm !== undefined),
    arm: entries.some((entry) => entry.armCm !== undefined),
  };
}

/** The Progress trend for one measure: latest, change since the first entry, and chart points by entry order. */
export function trend(log: BodyEntry[] | undefined, metric: BodyMetric, unit: Unit): TrendModel {
  const meta = METRICS.find((item) => item.metric === metric) ?? METRICS[0];
  const unitText = metric === 'weight' ? unit : lengthUnit(unit);
  const series = sortedLog(log)
    .map((entry) => ({ date: entry.date, value: valueOf(entry, metric, unit) }))
    .filter((item): item is { date: string; value: number } => item.value !== null);
  const available = availableMetrics(log);
  const noun = metric === 'weight' ? ['weigh-in', 'weigh-ins'] : ['entry', 'entries'];
  const last = series[series.length - 1];
  const first = series[0];
  if (!last || !first) {
    return { metric, title: meta.title, unitLabel: unitText, latest: null, change: null, points: [], axis: [], ariaLabel: `${meta.label}: nothing logged yet`, available };
  }
  const latest = { value: fmt(last.value), date: shortDate(last.date) };
  if (series.length < 2) {
    return { metric, title: meta.title, unitLabel: unitText, latest, change: null, points: [], axis: [], ariaLabel: `${meta.label}: one entry, ${fmt(last.value)} ${unitText} on ${latest.date}`, available };
  }
  const diff = round1(last.value - first.value);
  const direction = diff === 0 ? `Same as ${shortDate(first.date)}` : `${fmt(Math.abs(diff))} ${unitText} ${diff < 0 ? 'lower' : 'higher'} than ${shortDate(first.date)}`;
  const change = `${direction} · ${series.length} ${noun[1]}`;
  const values = series.map((item) => item.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = CHART.right - CHART.left;
  const points = series.map((item, index) => ({
    ...item,
    x: round1(CHART.left + (index * span) / (series.length - 1)),
    y: hi === lo ? (CHART.top + CHART.bottom) / 2 : round1(CHART.top + ((hi - item.value) / (hi - lo)) * (CHART.bottom - CHART.top)),
  }));
  const middle = series[Math.floor((series.length - 1) / 2)];
  const axis = series.length > 2 ? [shortDate(first.date), shortDate(middle.date), shortDate(last.date)] : [shortDate(first.date), shortDate(last.date)];
  const unitWord = unitText === 'lb' ? 'pounds' : unitText === 'kg' ? 'kilograms' : unitText === 'in' ? 'inches' : 'centimetres';
  const ariaLabel =
    `${meta.label}, ${series.length} ${noun[1]} from ${shortDate(first.date)} to ${shortDate(last.date)}: ` +
    `${fmt(first.value)} to ${fmt(last.value)} ${unitWord}, range ${fmt(lo)} to ${fmt(hi)}`;
  return { metric, title: meta.title, unitLabel: unitText, latest, change, points, axis, ariaLabel, available };
}

/**
 * Restore: the backup's entries join this browser's. Same day on both sides: the backup's entry wins, as imported
 * workouts win for the ids they hold ("put me back the way I was"); days only this browser has stay.
 */
export function mergeBodyLogs(local: BodyEntry[] | undefined, imported: BodyEntry[] | undefined): BodyEntry[] | undefined {
  if (local === undefined && imported === undefined) return undefined;
  let merged = sortedLog(local);
  for (const entry of sortedLog(imported)) merged = upsertEntry(merged.filter((item) => item.id !== entry.id), entry);
  return merged;
}
