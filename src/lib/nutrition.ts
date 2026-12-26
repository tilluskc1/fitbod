import { dayKey } from './plan.ts';

/**
 * Nutrition Phase 1: types, day grouping, totals and log/favorite changes. Pure functions over a
 * `NutritionState` that lives under its own localStorage key (`nutritionStorage.ts`), so workout state,
 * its schema version and its merge never change.
 */
export const NUTRITION_KEY = 'fitbod-clone-v1:nutrition';
export const NUTRITION_VERSION = 1;
/** Phase 2 turns this on. Phase 1 ships every feature free. */
export const NUTRITION_GATE = false;

export const LIMITS = { favorites: 100, entriesPerDay: 200, days: 400, macroG: 1000, entryKcal: 8000 } as const;
/** Past days stay editable for a week, today included. */
export const EDIT_DAYS = 7;

export type NutritionGoal = 'cut' | 'maintain' | 'leanBulk';

export interface MacroSet {
  /** Absent means not entered, never 0. */
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  kcal?: number;
}

export interface MacroTargets {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/** `voice`: confirmed from a typed or spoken Ask (Nutrition P3). */
export type EntrySource = 'quick' | 'favorite' | 'custom' | 'copy' | 'voice';

export interface FoodEntry extends MacroSet {
  id: string;
  /** Local calendar day (`dayKey`), fixed when logged. Macros are per one serving. */
  day: string;
  /** ISO time it was logged. */
  at: string;
  name: string;
  servingLabel?: string;
  servings: number;
  source: EntrySource;
  favoriteId?: string;
  kcalFromMacros?: boolean;
}

export interface RecipeItem extends MacroSet {
  id: string;
  name: string;
}

export interface FavoriteMeal {
  id: string;
  name: string;
  servingLabel: string;
  /** Per one serving. With recipe items this is their sum divided by `recipeServings`. */
  perServing: MacroSet;
  items?: RecipeItem[];
  recipeServings?: number;
  createdAt: string;
  updatedAt: string;
  useCount: number;
  lastUsedAt?: string;
}

export interface NutritionState {
  version: 1;
  revision: number;
  enabled: boolean;
  offerDismissed?: boolean;
  /** Absent: derived from the training goal. */
  goal?: NutritionGoal;
  targetOverride?: MacroTargets;
  entries: FoodEntry[];
  favorites: FavoriteMeal[];
}

export const EMPTY_NUTRITION: NutritionState = { version: 1, revision: 0, enabled: false, entries: [], favorites: [] };

export const MACRO_KEYS = ['proteinG', 'carbsG', 'fatG', 'kcal'] as const;
export type MacroKey = (typeof MACRO_KEYS)[number];

export interface Preset {
  id: 'protein25' | 'shake40' | 'kcal250';
  label: string;
  name: string;
  macros: MacroSet;
}

export const PRESETS: readonly Preset[] = [
  { id: 'protein25', label: '+25 g protein', name: 'Protein', macros: { proteinG: 25 } },
  { id: 'shake40', label: '+40 g protein shake', name: 'Protein shake', macros: { proteinG: 40, carbsG: 3, fatG: 1, kcal: 180 } },
  { id: 'kcal250', label: '+250 kcal', name: 'Calories', macros: { kcal: 250 } },
];

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/** 'YYYY-MM-DD' moved by whole local days (noon anchor, so DST never skips or repeats a day). */
export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + delta, 12));
}

export function kcalFrom(m: MacroSet): number {
  return Math.round((m.proteinG ?? 0) * 4 + (m.carbsG ?? 0) * 4 + (m.fatG ?? 0) * 9);
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export function scaleMacros(m: MacroSet, factor: number): MacroSet {
  const out: MacroSet = {};
  for (const key of MACRO_KEYS) {
    const value = m[key];
    if (value !== undefined) out[key] = key === 'kcal' ? Math.round(value * factor) : round1(value * factor);
  }
  return out;
}

/** One entry's macros for all its servings. */
export function entryMacros(entry: FoodEntry): MacroSet {
  return scaleMacros(entry, entry.servings);
}

export function entriesOn(state: NutritionState, day: string): FoodEntry[] {
  return state.entries.filter((entry) => entry.day === day).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** A day's totals: entered values only, so a protein-only entry adds no calories. */
export function dayTotals(entries: FoodEntry[]): MacroTargets {
  const total: MacroTargets = { proteinG: 0, carbsG: 0, fatG: 0, kcal: 0 };
  for (const entry of entries) {
    const m = entryMacros(entry);
    for (const key of MACRO_KEYS) total[key] += m[key] ?? 0;
  }
  return { proteinG: round1(total.proteinG), carbsG: round1(total.carbsG), fatG: round1(total.fatG), kcal: Math.round(total.kcal) };
}

/** "40 g P · 3 g C · 1 g F · 180 kcal", with "—" for a value never entered. */
export function macroLine(m: MacroSet): string {
  const g = (value: number | undefined) => (value === undefined ? '—' : `${round1(value)} g`);
  return `${g(m.proteinG)} P · ${g(m.carbsG)} C · ${g(m.fatG)} F · ${m.kcal === undefined ? '—' : `${m.kcal.toLocaleString('en-US')} kcal`}`;
}

export interface MacroDraft {
  proteinG: string;
  carbsG: string;
  fatG: string;
  kcal: string;
}

export const EMPTY_DRAFT: MacroDraft = { proteinG: '', carbsG: '', fatG: '', kcal: '' };

export function draftOf(m: MacroSet): MacroDraft {
  const s = (value: number | undefined) => (value === undefined ? '' : String(value));
  return { proteinG: s(m.proteinG), carbsG: s(m.carbsG), fatG: s(m.fatG), kcal: s(m.kcal) };
}

/**
 * Digits with at most one decimal point. Commas in 3-digit groups ("1,500", "12,000.5") are thousands
 * separators; any other single comma is a decimal point ("12,5"). Empty is null; a sign or a letter is invalid.
 */
export function parseAmount(text: string): number | null | 'invalid' {
  const trimmed = text.trim();
  const clean = /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(trimmed) ? trimmed.replaceAll(',', '') : trimmed.replace(',', '.');
  if (clean === '') return null;
  if (!/^\d*\.?\d*$/.test(clean) || clean === '.') return 'invalid';
  const value = Number(clean);
  return Number.isFinite(value) ? value : 'invalid';
}

export type MacroResult =
  | { ok: true; macros: MacroSet; kcalFromMacros: boolean }
  | { ok: false; field: MacroKey; message: string };

const FIELD_NAME: Record<MacroKey, string> = { proteinG: 'protein', carbsG: 'carbs', fatG: 'fat', kcal: 'calories' };

/**
 * Typed amounts to macros. Refuses letters, signs, NaN and out-of-range values. Blank fields stay absent.
 * Blank calories with protein, carbs and fat all given are worked out from them (P×4 + C×4 + F×9) and
 * marked. With any of the three blank, calories stay blank too, so protein alone adds no calories (same
 * as the +25 g protein preset) and re-saving such an entry unchanged never invents calories.
 */
export function readMacros(draft: MacroDraft): MacroResult {
  const macros: MacroSet = {};
  for (const key of MACRO_KEYS) {
    const value = parseAmount(draft[key]);
    const max = key === 'kcal' ? LIMITS.entryKcal : LIMITS.macroG;
    if (value === 'invalid' || (value !== null && value > max)) {
      return { ok: false, field: key, message: `Enter ${FIELD_NAME[key]} as a number from 0 to ${max.toLocaleString('en-US')}.` };
    }
    if (value !== null) macros[key] = key === 'kcal' ? Math.round(value) : round1(value);
  }
  if (!MACRO_KEYS.some((key) => (macros[key] ?? 0) > 0)) {
    return { ok: false, field: 'proteinG', message: 'Enter protein or calories above 0.' };
  }
  if (macros.kcal === undefined && macros.proteinG !== undefined && macros.carbsG !== undefined && macros.fatG !== undefined) {
    return { ok: true, macros: { ...macros, kcal: kcalFrom(macros) }, kcalFromMacros: true };
  }
  return { ok: true, macros, kcalFromMacros: false };
}

/** Servings for one entry: 0.5 to 20 in half steps. */
export function clampServings(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(20, Math.max(0.5, Math.round(value * 2) / 2));
}

export type Change = { ok: true; state: NutritionState; entry?: FoodEntry } | { ok: false; state: NutritionState; error: string };

export interface EntryInput extends MacroSet {
  name?: string;
  servingLabel?: string;
  servings?: number;
  source: EntrySource;
  favoriteId?: string;
  kcalFromMacros?: boolean;
}

/** Log one entry on `day` (default: `now`'s local day). */
export function logEntry(state: NutritionState, input: EntryInput, now: Date, day = dayKey(now)): Change {
  if (state.entries.filter((entry) => entry.day === day).length >= LIMITS.entriesPerDay) {
    return { ok: false, state, error: `A day holds at most ${LIMITS.entriesPerDay} entries.` };
  }
  const entry: FoodEntry = {
    id: newId(),
    day,
    at: now.toISOString(),
    name: input.name?.trim() || 'Quick add',
    servings: clampServings(input.servings ?? 1),
    source: input.source,
  };
  for (const key of MACRO_KEYS) if (input[key] !== undefined) entry[key] = input[key];
  if (input.servingLabel) entry.servingLabel = input.servingLabel;
  if (input.favoriteId) entry.favoriteId = input.favoriteId;
  if (input.kcalFromMacros) entry.kcalFromMacros = true;
  return { ok: true, state: { ...state, entries: [...state.entries, entry] }, entry };
}

export function logPreset(state: NutritionState, preset: Preset, now: Date, day = dayKey(now)): Change {
  return logEntry(state, { ...preset.macros, name: preset.name, source: 'quick' }, now, day);
}

/** One tap on a saved meal: one serving on `day`, and the meal moves up the list. */
export function logFavorite(state: NutritionState, favoriteId: string, now: Date, day = dayKey(now)): Change {
  const favorite = state.favorites.find((item) => item.id === favoriteId);
  if (!favorite) return { ok: false, state, error: 'That saved meal is gone.' };
  const logged = logEntry(
    state,
    { ...favorite.perServing, name: favorite.name, servingLabel: favorite.servingLabel, source: 'favorite', favoriteId },
    now,
    day,
  );
  if (!logged.ok) return logged;
  const at = now.toISOString();
  const favorites = logged.state.favorites.map((item) =>
    item.id === favoriteId ? { ...item, useCount: item.useCount + 1, lastUsedAt: at } : item,
  );
  return { ...logged, state: { ...logged.state, favorites } };
}

export interface EntryPatch extends MacroSet {
  name: string;
  servings: number;
  day: string;
  kcalFromMacros?: boolean;
}

/** Replace an entry's name, servings, macros and day; it keeps its id and logged time. */
export function updateEntry(state: NutritionState, id: string, patch: EntryPatch): NutritionState {
  return {
    ...state,
    entries: state.entries.map((entry) => {
      if (entry.id !== id) return entry;
      const next: FoodEntry = {
        id: entry.id,
        day: patch.day,
        at: entry.at,
        name: patch.name.trim() || entry.name,
        servings: clampServings(patch.servings),
        source: entry.source,
      };
      for (const key of MACRO_KEYS) if (patch[key] !== undefined) next[key] = patch[key];
      if (entry.servingLabel) next.servingLabel = entry.servingLabel;
      if (entry.favoriteId) next.favoriteId = entry.favoriteId;
      if (patch.kcalFromMacros) next.kcalFromMacros = true;
      return next;
    }),
  };
}

export interface Removed {
  entry: FoodEntry;
  index: number;
}

export function deleteEntry(state: NutritionState, id: string): { state: NutritionState; removed: Removed | null } {
  const index = state.entries.findIndex((entry) => entry.id === id);
  if (index === -1) return { state, removed: null };
  return { state: { ...state, entries: state.entries.filter((entry) => entry.id !== id) }, removed: { entry: state.entries[index], index } };
}

/** Undo a delete: back in its old place, unless it came back already. */
export function restoreEntry(state: NutritionState, removed: Removed): NutritionState {
  if (state.entries.some((entry) => entry.id === removed.entry.id)) return state;
  const entries = [...state.entries];
  entries.splice(Math.min(removed.index, entries.length), 0, removed.entry);
  return { ...state, entries };
}

/** Remove entries by id (undo of a log or a copy). */
export function removeEntries(state: NutritionState, ids: string[]): NutritionState {
  const drop = new Set(ids);
  return { ...state, entries: state.entries.filter((entry) => !drop.has(entry.id)) };
}

/** Copy the day before `day` onto `day` as new entries. Count 0 when there is nothing to copy or no room. */
export function copyPreviousDay(state: NutritionState, day: string, now: Date): { state: NutritionState; ids: string[] } {
  const source = entriesOn(state, addDays(day, -1)).reverse();
  const room = LIMITS.entriesPerDay - state.entries.filter((entry) => entry.day === day).length;
  if (source.length === 0 || room < source.length) return { state, ids: [] };
  const at = now.toISOString();
  const copies: FoodEntry[] = source.map((entry) => ({ ...entry, id: newId(), day, at, source: 'copy' }));
  return { state: { ...state, entries: [...state.entries, ...copies] }, ids: copies.map((entry) => entry.id) };
}

/** A recipe's macros per serving: the items summed, divided by the servings it makes. */
export function recipePerServing(items: RecipeItem[], servings: number): MacroSet {
  const total: MacroSet = {};
  for (const item of items) {
    for (const key of MACRO_KEYS) {
      if (item[key] !== undefined) total[key] = (total[key] ?? 0) + (item[key] as number);
    }
  }
  return scaleMacros(total, 1 / Math.max(1, servings));
}

export interface FavoriteInput {
  id?: string;
  name: string;
  servingLabel: string;
  perServing: MacroSet;
  items?: RecipeItem[];
  recipeServings?: number;
}

/** Add or update a saved meal. A new one is refused once there are LIMITS.favorites. */
export function saveFavorite(state: NutritionState, input: FavoriteInput, now: Date): Change {
  const at = now.toISOString();
  const existing = input.id ? state.favorites.find((item) => item.id === input.id) : undefined;
  if (!existing && state.favorites.length >= LIMITS.favorites) {
    return { ok: false, state, error: `You can save up to ${LIMITS.favorites} meals.` };
  }
  const favorite: FavoriteMeal = {
    id: existing?.id ?? newId(),
    name: input.name.trim() || 'Saved meal',
    servingLabel: input.servingLabel.trim() || '1 serving',
    perServing: input.perServing,
    createdAt: existing?.createdAt ?? at,
    updatedAt: at,
    useCount: existing?.useCount ?? 0,
    ...(existing?.lastUsedAt ? { lastUsedAt: existing.lastUsedAt } : {}),
    ...(input.items && input.items.length > 0 ? { items: input.items, recipeServings: Math.max(1, input.recipeServings ?? 1) } : {}),
  };
  const favorites = existing
    ? state.favorites.map((item) => (item.id === existing.id ? favorite : item))
    : [...state.favorites, favorite];
  return { ok: true, state: { ...state, favorites } };
}

export interface RemovedFavorite {
  favorite: FavoriteMeal;
  index: number;
}

export function deleteFavorite(state: NutritionState, id: string): { state: NutritionState; removed: RemovedFavorite | null } {
  const index = state.favorites.findIndex((item) => item.id === id);
  if (index === -1) return { state, removed: null };
  return { state: { ...state, favorites: state.favorites.filter((item) => item.id !== id) }, removed: { favorite: state.favorites[index], index } };
}

/** Undo a saved-meal delete, ingredients and all: back in its old place, unless it is back already or the list is full. */
export function restoreFavorite(state: NutritionState, removed: RemovedFavorite): NutritionState {
  if (state.favorites.some((item) => item.id === removed.favorite.id) || state.favorites.length >= LIMITS.favorites) return state;
  const favorites = [...state.favorites];
  favorites.splice(Math.min(removed.index, favorites.length), 0, removed.favorite);
  return { ...state, favorites };
}

/** Most used first, then most recent. */
export function sortedFavorites(favorites: FavoriteMeal[]): FavoriteMeal[] {
  return [...favorites].sort((a, b) => b.useCount - a.useCount || (b.lastUsedAt ?? b.updatedAt).localeCompare(a.lastUsedAt ?? a.updatedAt));
}

/** Keep LIMITS.days of history from `today` back and at most LIMITS.entriesPerDay per day (the newest). */
export function prune(state: NutritionState, today: string): NutritionState {
  const oldest = addDays(today, -(LIMITS.days - 1));
  const kept = state.entries.filter((entry) => entry.day >= oldest);
  const byDay = new Map<string, FoodEntry[]>();
  for (const entry of kept) byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry]);
  const drop = new Set<string>();
  for (const list of byDay.values()) {
    if (list.length <= LIMITS.entriesPerDay) continue;
    const newestFirst = [...list].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    for (const entry of newestFirst.slice(LIMITS.entriesPerDay)) drop.add(entry.id);
  }
  const entries = kept.filter((entry) => !drop.has(entry.id));
  const favorites = state.favorites.slice(0, LIMITS.favorites);
  return entries.length === state.entries.length && favorites.length === state.favorites.length ? state : { ...state, entries, favorites };
}

/**
 * The one-time "Track protein and calories?" row: off once Nutrition is on or dismissed, after 3 completed
 * workouts, never with a workout open, and never in a week the Weekly check-in shows (the check-in wins).
 */
export function showNutritionOffer(input: {
  enabled: boolean;
  offerDismissed: boolean | undefined;
  completedWorkouts: number;
  workoutOpen: boolean;
  checkInShown: boolean;
}): boolean {
  return !input.enabled && !input.offerDismissed && input.completedWorkouts >= 3 && !input.workoutOpen && !input.checkInShown;
}

/** True when there is anything worth putting in a backup file. */
export function hasNutritionData(state: NutritionState): boolean {
  return state.enabled || Boolean(state.offerDismissed) || state.goal !== undefined || state.targetOverride !== undefined ||
    state.entries.length > 0 || state.favorites.length > 0;
}
