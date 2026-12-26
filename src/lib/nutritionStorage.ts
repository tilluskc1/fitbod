import {
  EMPTY_NUTRITION,
  LIMITS,
  MACRO_KEYS,
  NUTRITION_KEY,
  NUTRITION_VERSION,
  hasNutritionData,
  prune,
  type FavoriteMeal,
  type FoodEntry,
  type MacroSet,
  type MacroTargets,
  type NutritionGoal,
  type NutritionState,
  type RecipeItem,
} from './nutrition.ts';

/** Where an unreadable nutrition blob is kept before anything replaces it. */
export const NUTRITION_CORRUPT_KEY = `${NUTRITION_KEY}-corrupt`;
export const NUTRITION_SAVE_FAILED = "Couldn't save nutrition on this phone.";

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const amount = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
const GOALS: NutritionGoal[] = ['cut', 'maintain', 'leanBulk'];
const SOURCES = ['quick', 'favorite', 'custom', 'copy', 'voice'] as const;

/** Only valid macros survive: a negative, NaN or huge value is dropped rather than shown. */
function readMacros(value: Record<string, unknown>): MacroSet {
  const out: MacroSet = {};
  for (const key of MACRO_KEYS) {
    const raw = value[key];
    if (amount(raw, key === 'kcal' ? LIMITS.entryKcal * 20 : LIMITS.macroG * 20)) out[key] = raw;
  }
  return out;
}

function readEntry(value: unknown): FoodEntry | null {
  if (!isRecord(value) || !isText(value.id) || !isDay(value.day) || !isText(value.at) || Number.isNaN(Date.parse(value.at))) return null;
  if (!isText(value.name) || !amount(value.servings, 20) || value.servings <= 0) return null;
  const source = SOURCES.find((item) => item === value.source) ?? 'custom';
  const entry: FoodEntry = { id: value.id, day: value.day, at: value.at, name: value.name, servings: value.servings, source, ...readMacros(value) };
  if (isText(value.servingLabel)) entry.servingLabel = value.servingLabel;
  if (isText(value.favoriteId)) entry.favoriteId = value.favoriteId;
  if (value.kcalFromMacros === true) entry.kcalFromMacros = true;
  return entry;
}

function readItem(value: unknown): RecipeItem | null {
  if (!isRecord(value) || !isText(value.id) || !isText(value.name)) return null;
  return { id: value.id, name: value.name, ...readMacros(value) };
}

function readFavorite(value: unknown): FavoriteMeal | null {
  if (!isRecord(value) || !isText(value.id) || !isText(value.name) || !isRecord(value.perServing)) return null;
  if (!isText(value.createdAt) || !isText(value.updatedAt)) return null;
  const favorite: FavoriteMeal = {
    id: value.id,
    name: value.name,
    servingLabel: isText(value.servingLabel) ? value.servingLabel : '1 serving',
    perServing: readMacros(value.perServing),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    useCount: amount(value.useCount, Number.MAX_SAFE_INTEGER) ? Math.floor(value.useCount) : 0,
  };
  if (isText(value.lastUsedAt)) favorite.lastUsedAt = value.lastUsedAt;
  if (Array.isArray(value.items)) {
    const items = value.items.map(readItem).filter((item): item is RecipeItem => item !== null);
    if (items.length > 0) {
      favorite.items = items;
      favorite.recipeServings = amount(value.recipeServings, 1000) && value.recipeServings >= 1 ? value.recipeServings : 1;
    }
  }
  return favorite;
}

function readTargets(value: unknown): MacroTargets | undefined {
  if (!isRecord(value)) return undefined;
  const { kcal, proteinG, carbsG, fatG } = value;
  return amount(kcal, 8000) && amount(proteinG, 1000) && amount(carbsG, 1000) && amount(fatG, 1000)
    ? { kcal, proteinG, carbsG, fatG }
    : undefined;
}

/**
 * Forgiving read, like the body log: malformed entries and saved meals are dropped one by one and the rest
 * loads. Null only when the value is not a nutrition record at all. Duplicate ids keep the first.
 */
export function normaliseNutrition(value: unknown): NutritionState | null {
  if (!isRecord(value)) return null;
  const unique = <T extends { id: string }>(list: (T | null)[]) => {
    const seen = new Set<string>();
    return list.filter((item): item is T => item !== null && !seen.has(item.id) && Boolean(seen.add(item.id)));
  };
  const state: NutritionState = {
    version: NUTRITION_VERSION,
    revision: amount(value.revision, Number.MAX_SAFE_INTEGER) ? Math.floor(value.revision) : 0,
    enabled: value.enabled === true,
    entries: unique(Array.isArray(value.entries) ? value.entries.map(readEntry) : []),
    favorites: unique(Array.isArray(value.favorites) ? value.favorites.map(readFavorite) : []),
  };
  if (value.offerDismissed === true) state.offerDismissed = true;
  const goal = GOALS.find((item) => item === value.goal);
  if (goal) state.goal = goal;
  const override = readTargets(value.targetOverride);
  if (override) state.targetOverride = override;
  return state;
}

export interface LoadedNutrition {
  status: 'ok' | 'empty' | 'corrupt' | 'unavailable';
  state: NutritionState;
}

/** Read the nutrition key. Never touches the workout record. An unreadable blob is copied aside first. */
export function loadNutrition(store: Store | null = defaultStore()): LoadedNutrition {
  if (!store) return { status: 'unavailable', state: EMPTY_NUTRITION };
  let raw: string | null;
  try {
    raw = store.getItem(NUTRITION_KEY);
  } catch {
    return { status: 'unavailable', state: EMPTY_NUTRITION };
  }
  if (raw === null) return { status: 'empty', state: EMPTY_NUTRITION };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const state = isRecord(parsed) && parsed.version === NUTRITION_VERSION ? normaliseNutrition(parsed) : null;
  if (state) return { status: 'ok', state };
  keepCorrupt(store, raw);
  return { status: 'corrupt', state: EMPTY_NUTRITION };
}

/** True when the unreadable original is safely under the corrupt key. */
function keepCorrupt(store: Store, raw: string): boolean {
  try {
    if (store.getItem(NUTRITION_CORRUPT_KEY) !== raw) store.setItem(NUTRITION_CORRUPT_KEY, raw);
    return store.getItem(NUTRITION_CORRUPT_KEY) === raw;
  } catch {
    return false;
  }
}

export type NutritionSave = { ok: true; state: NutritionState } | { ok: false; reason: 'stale' | 'unavailable'; error: string };

/**
 * Write with an expected revision: a newer stored revision (another tab) is refused, not overwritten. The
 * saved copy is pruned (400 days, 200 entries a day) and its revision moves up by one. An unreadable stored
 * blob is only replaced once a copy of it is kept.
 */
export function saveNutrition(
  state: NutritionState,
  expectedRevision: number,
  today: string,
  store: Store | null = defaultStore(),
): NutritionSave {
  if (!store) return { ok: false, reason: 'unavailable', error: NUTRITION_SAVE_FAILED };
  try {
    const raw = store.getItem(NUTRITION_KEY);
    if (raw !== null) {
      let stored: unknown = null;
      try {
        stored = JSON.parse(raw);
      } catch {
        stored = null;
      }
      const current = isRecord(stored) && stored.version === NUTRITION_VERSION ? normaliseNutrition(stored) : null;
      if (!current && !keepCorrupt(store, raw)) return { ok: false, reason: 'unavailable', error: NUTRITION_SAVE_FAILED };
      if (current && current.revision > expectedRevision) {
        return { ok: false, reason: 'stale', error: 'Nutrition changed in another tab.' };
      }
    }
    const next: NutritionState = { ...prune(state, today), version: NUTRITION_VERSION, revision: Math.max(expectedRevision, state.revision) + 1 };
    const text = JSON.stringify(next);
    store.setItem(NUTRITION_KEY, text);
    if (store.getItem(NUTRITION_KEY) !== text) return { ok: false, reason: 'unavailable', error: NUTRITION_SAVE_FAILED };
    return { ok: true, state: next };
  } catch {
    return { ok: false, reason: 'unavailable', error: NUTRITION_SAVE_FAILED };
  }
}

/** What a backup file carries: everything but the revision counter. Undefined when there is nothing. */
export function nutritionForExport(state: NutritionState): Omit<NutritionState, 'revision'> | undefined {
  if (!hasNutritionData(state)) return undefined;
  const { revision: _revision, ...rest } = state;
  return rest;
}

/**
 * The optional `nutrition` sibling of a backup file. Null when the file has none or it is malformed, so an
 * old backup (or a bad section) restores the workouts unchanged and leaves this phone's nutrition alone.
 */
export function readBackupNutrition(text: string): NutritionState | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!isRecord(parsed) || !('nutrition' in parsed)) return null;
    return normaliseNutrition(parsed.nutrition);
  } catch {
    return null;
  }
}

/**
 * Restore: entries join by id (the backup's copy wins a shared id), saved meals join by id (the newer
 * `updatedAt` wins). The backup's picked goal and override win when it has them. On stays on.
 */
export function mergeNutrition(local: NutritionState, imported: NutritionState): NutritionState {
  const importedIds = new Set(imported.entries.map((entry) => entry.id));
  const entries = [...local.entries.filter((entry) => !importedIds.has(entry.id)), ...imported.entries];
  const favorites = new Map(local.favorites.map((item) => [item.id, item]));
  for (const item of imported.favorites) {
    const mine = favorites.get(item.id);
    if (!mine || item.updatedAt > mine.updatedAt) favorites.set(item.id, item);
  }
  const goal = imported.goal ?? local.goal;
  const targetOverride = imported.targetOverride ?? local.targetOverride;
  return {
    version: NUTRITION_VERSION,
    revision: local.revision,
    // Showing it on Today is this phone's choice once it has its own nutrition data.
    enabled: hasNutritionData(local) ? local.enabled : imported.enabled,
    ...(local.offerDismissed || imported.offerDismissed ? { offerDismissed: true } : {}),
    ...(goal ? { goal } : {}),
    ...(targetOverride ? { targetOverride } : {}),
    entries,
    favorites: [...favorites.values()],
  };
}
