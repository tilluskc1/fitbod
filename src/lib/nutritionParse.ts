import { LIMITS, PRESETS, kcalFrom, parseAmount, scaleMacros, type FavoriteMeal, type MacroKey, type MacroSet } from './nutrition.ts';

/**
 * (Nutrition P3) Typed or spoken quick-log, read by local rules only: no model, no network. A match becomes a
 * proposal the lifter confirms with a tap; it is never logged here. Null means "not food": the coach and the
 * planner handle the text exactly as before.
 */
export interface NutritionLogProposal {
  kind: 'proposal';
  name: string;
  /** Per one serving, as a food entry stores it. Absent fields were never given and are never shown as 0. */
  macros: MacroSet;
  servings: number;
  favoriteId?: string;
  servingLabel?: string;
  kcalFromMacros?: boolean;
}

export interface NutritionNotUnderstood {
  kind: 'not-understood';
  message: string;
}

export type NutritionParseResult = NutritionLogProposal | NutritionNotUnderstood;

export const NOT_UNDERSTOOD = "I couldn't read that as food. Try 'log 40g protein' or a saved meal name.";

const notUnderstood: NutritionNotUnderstood = { kind: 'not-understood', message: NOT_UNDERSTOOD };

const VERB = /^(?:i\s+)?(log|add|had|ate|record)\b\s*/;
const QUESTION = /^(?:how|what|why|when|where|which|who|is|are|am|was|were|should|can|could|do|does|did|will|would)\b/;
// Pain, injury and medical words: always the coach's and planner's safety stop, even over a saved meal's name.
// Covers todayTalk.ts PAIN and coachAnswer.ts PAINISH, and more.
const PAIN_WORDS = new RegExp(String.raw`\b(?:sore\w*|hurts?|hurting|pain\w*|injur\w*|tweaked|pulled|strained|sprain\w*|stiff\w*|achy|aching|cramp\w*|spasms?|dizz\w*|tight\w*|covid|nause\w*|faint\w*|concuss\w*|numb\w*|lightheaded|seizures?|surger(?:y|ies)|headaches?|migraines?|sick|ill|flu|fever)\b`);
// Workout, plan, body and time words: never food unless they are a saved meal's exact name ("log chicken legs").
const NOT_FOOD = new RegExp([
  String.raw`\b(?:sets?|reps?|lbs?|kgs?|kilos?|pounds?|mins?|minutes?|hours?|hrs?|seconds?|secs?)\b`,
  String.raw`\b(?:cardio|bench|squats?|deadlifts?|press|presses|curls?|rows?|lunges?|pull-?ups?|push-?ups?|chin-?ups?|dips|plank)\b`,
  String.raw`\b(?:workouts?|exercises?|training|train|lift|lifting|weights?|run|ran|running|walk|walked|miles?|km|steps)\b`,
  String.raw`\b(?:upper|lower|body|plan)\b`,
  // Recovery and time words: "had a rough night, go easy", "log 40g protein yesterday".
  String.raw`\b(?:cold|sleep|slept|nap|tired|rough|stress\w*|rest|deload|easy|light|late|early)\b`,
  String.raw`\b(?:night|day|days|week|weeks|yesterday|tonight|morning|afternoon|evening)\b`,
  // Body areas and session words: "had legs", "had chest", "had a great session", "had a pr", "had shoulder issues".
  String.raw`\b(?:legs?|chest|shoulders?|back|arms?|core|abs|neck|knees?|hamstrings?|quads?|glutes?|hips?|wrists?|elbows?|ankles?|session|pr|issues?)\b`,
  String.raw`\d\s*x\s*\d`,
].join('|'));

// Plan words a bare saved-meal name must never take; keep in step with coachAnswer.ts PLAN_WORDS (which imports this file).
const PLAN_WORDS = /\b(?:push|pull|legs?|upper|lower|full|workout|session|short|quick|long|harder|easier|tired|bis|tris|arms?|shoulders?|chest|back|core|abs|rest|done|help|hi|hello|hey|start|stop|skip|swap|finish|today|tomorrow)\b/;

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const NUM = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)`;
const MACRO_TOKENS: { key: MacroKey; re: RegExp }[] = [
  { key: 'proteinG', re: new RegExp(String.raw`${NUM}\s*(?:g|grams?)?\s*(?:of\s+)?(?:protein|prot)\b|${NUM}\s?p\b`, 'g') },
  { key: 'carbsG', re: new RegExp(String.raw`${NUM}\s*(?:g|grams?)?\s*(?:of\s+)?(?:carbs?|carbohydrates?)\b|${NUM}\s?c\b`, 'g') },
  { key: 'fatG', re: new RegExp(String.raw`${NUM}\s*(?:g|grams?)?\s*(?:of\s+)?fats?\b|${NUM}\s?f\b`, 'g') },
  { key: 'kcal', re: new RegExp(String.raw`${NUM}\s*(?:kcals?|cals?|calories)\b`, 'g') },
];
const UNIT_WORD = /\b(?:protein|prot|carbs?|carbohydrates?|fats?|kcals?|cals?|calories)\b/;
const GRAMS_NAME = new RegExp(String.raw`^${NUM}\s*(?:g|grams?)\s+(?:of\s+)?(.+)$`);
const QUANTITY = new RegExp(String.raw`^(?:${NUM}|(half)(?:\s+an?)?|(double)|(an?))\s+(?:servings?\s+of\s+)?(.+)$`);

/** "1,500" is 1500, "12.5" is 12.5; anything else (sign, NaN, Infinity) is null. */
function amountOf(text: string): number | null {
  const value = parseAmount(text);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

const singular = (word: string) =>
  /(?:sh|ch|x|ss)es$/.test(word) ? word.slice(0, -2)
    : word.endsWith('ies') && word.length > 4 ? `${word.slice(0, -3)}y`
    : word.endsWith('s') && !word.endsWith('ss') && word.length > 2 ? word.slice(0, -1)
    : word;
/** Lower case, letters and digits only, each word singular, filler words dropped. */
const words = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !['a', 'an', 'the', 'my', 'of', 'some'].includes(w)).map(singular);

/** One saved meal by name: the same words first, then (`loose`) the only meal whose name holds every word said ("chicken" → "Chicken bowl"). */
export function matchFavorite(name: string, favorites: FavoriteMeal[], loose = true): FavoriteMeal | null {
  const want = words(name);
  if (want.length === 0) return null;
  const key = want.join(' ');
  const exact = favorites.filter((fav) => words(fav.name).join(' ') === key);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1 || !loose) return null;
  const near = favorites.filter((fav) => {
    const have = words(fav.name);
    // Never the other way: "chicken salad" is not the saved "Chicken", "egg whites" is not "Eggs".
    return have.length > 0 && want.every((w) => have.includes(w));
  });
  return near.length === 1 ? near[0] : null;
}

const titled = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const cleanName = (text: string) => text.replace(/\b(?:and|with|of|for)\b/g, ' ').replace(/[,;:+&]/g, ' ').replace(/\s+/g, ' ').trim();

/** Servings in half steps from 0.5 to 20, the range a food entry keeps. */
const validServings = (value: number) => value >= 0.5 && value <= 20 && Number.isInteger(value * 2);

function withinLimits(macros: MacroSet): boolean {
  const values = Object.entries(macros) as [MacroKey, number][];
  return values.some(([, v]) => v > 0) && values.every(([key, v]) => v >= 0 && v <= (key === 'kcal' ? LIMITS.entryKcal : LIMITS.macroG));
}

function favoriteProposal(fav: FavoriteMeal, servings: number): NutritionParseResult {
  if (!(servings > 0) || servings > 20) return notUnderstood;
  if (validServings(servings)) {
    return { kind: 'proposal', name: fav.name, macros: fav.perServing, servings, favoriteId: fav.id, servingLabel: fav.servingLabel };
  }
  return { kind: 'proposal', name: fav.name, macros: scaleMacros(fav.perServing, servings), servings: 1, favoriteId: fav.id, servingLabel: fav.servingLabel };
}

/** n g of protein from a protein-defined saved meal, else the +40 g shake preset for a shake, scaled to n; else null. */
function proteinFood(n: number, name: string, favorites: FavoriteMeal[]): NutritionLogProposal | null {
  const fav = matchFavorite(name, favorites);
  const favProtein = fav?.perServing.proteinG ?? 0;
  if (fav && favProtein > 0) {
    return { kind: 'proposal', name: fav.name, macros: scaleMacros(fav.perServing, n / favProtein), servings: 1, favoriteId: fav.id, servingLabel: fav.servingLabel };
  }
  const shake = PRESETS.find((preset) => preset.id === 'shake40');
  if (shake && /\bshakes?\b/.test(name) && shake.macros.proteinG) {
    return { kind: 'proposal', name: titled(name), macros: scaleMacros(shake.macros, n / shake.macros.proteinG), servings: 1 };
  }
  return null;
}

/**
 * Read "log 40g whey shake", "add 25g protein", "log 1,500 kcal dinner", "log 45p 60c 20f chicken bowl",
 * "had 2 chicken bowls" or a saved meal's name ("half whey shake"). Workout, plan, body and question text is
 * null. Food intent the rules can't read ("ate a mystery burrito", "log -5g protein") is not-understood,
 * never a guess.
 */
export function parseNutritionLog(text: string, favorites: FavoriteMeal[]): NutritionParseResult | null {
  const raw = text.toLowerCase().replace(/[\u2019']/g, '').replace(/\s+/g, ' ').trim();
  if (!raw || raw.includes('?') || QUESTION.test(raw) || PAIN_WORDS.test(raw)) return null;
  const said = raw.replace(/[.!]+$/, '').trim();
  const verb = VERB.exec(said);
  let rest = (verb ? said.slice(verb[0].length) : said).trim();
  if (!rest) return null;

  // Number words count only before a unit ("ten g protein") or as the quantity ("two eggs").
  rest = rest.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?=\s*(?:g\b|grams?\b|kcal|cal|protein|carb|fat|[pcf]\b))/g, (w) => String(WORDS[w]));
  rest = rest.replace(/^(one|two|three|four|five|six|seven|eight|nine|ten)\b/, (w) => String(WORDS[w]));

  // A saved meal's exact name, said with a verb, wins over the workout and body words: "log chicken legs".
  const named = verb ? QUANTITY.exec(rest) : null;
  const namedServings = named ? (named[1] ? amountOf(named[1]) : named[2] ? 0.5 : named[3] ? 2 : 1) : 1;
  const exact = verb ? matchFavorite(cleanName(named ? named[5] : rest), favorites, false) : null;
  if (exact && namedServings !== null) return favoriteProposal(exact, namedServings);
  if (NOT_FOOD.test(raw)) return null;

  if (!verb) {
    // No verb: only a saved meal by its exact name, with an optional amount. A meal named "push" or "done" never takes the plan word.
    if (PLAN_WORDS.test(rest)) return null;
    const q = QUANTITY.exec(rest);
    const servings = q ? (q[1] ? amountOf(q[1]) : q[2] ? 0.5 : q[3] ? 2 : 1) : 1;
    const fav = matchFavorite(q ? q[5] : rest, favorites, false);
    return fav && servings !== null ? favoriteProposal(fav, servings) : null;
  }

  // A sign or a word for "nothing" next to a number is refused, not dropped.
  if (/(?:^|\s)[-−]\s*\d|\bminus\b|\b(?:nan|infinity)\b/.test(rest)) return notUnderstood;
  // Amounts the rules can't read are refused, never read as 1: "eleven", "a dozen", and "1.500" (1,500 or 1.5?).
  if (/\b(?:eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|dozen|couple|few|several)\b/.test(rest)) return notUnderstood;
  if (/\d\.\d{3}(?!\d)/.test(rest)) return notUnderstood;

  // Macro amounts, in any order: "45p 60c 20f", "25 g protein", "300 kcal".
  const macros: MacroSet = {};
  let left = rest;
  for (const { key, re } of MACRO_TOKENS) {
    for (const match of rest.matchAll(re)) {
      const value = amountOf(match.slice(1).find((part) => part !== undefined) ?? '');
      if (value === null || macros[key] !== undefined) return notUnderstood;
      macros[key] = key === 'kcal' ? Math.round(value) : Math.round(value * 10) / 10;
      left = left.replace(match[0], ' ');
    }
  }
  if (Object.keys(macros).length > 0) {
    const name = cleanName(left);
    if (/\d/.test(name) || UNIT_WORD.test(name) || !withinLimits(macros)) return notUnderstood;
    // "log 40 g protein shake" is the same food as "log 40g shake": full macros, not protein alone.
    const onlyProtein = Object.keys(macros).length === 1 && macros.proteinG !== undefined;
    const food = onlyProtein && /\b(?:whey|shakes?|casein|isolate)\b/.test(name) ? proteinFood(macros.proteinG!, name, favorites) : null;
    if (food) return food;
    const fromMacros = macros.kcal === undefined && macros.proteinG !== undefined && macros.carbsG !== undefined && macros.fatG !== undefined;
    const label = name ? titled(name)
      : Object.keys(macros).length === 1 && macros.proteinG !== undefined ? 'Protein'
      : Object.keys(macros).length === 1 && macros.kcal !== undefined ? 'Calories'
      : 'Quick add';
    return {
      kind: 'proposal',
      name: label,
      macros: fromMacros ? { ...macros, kcal: kcalFrom(macros) } : macros,
      servings: 1,
      ...(fromMacros ? { kcalFromMacros: true } : {}),
    };
  }

  // "40g whey shake": a protein-defined saved meal scaled to 40 g, else the shake preset, else 40 g protein.
  const grams = GRAMS_NAME.exec(rest);
  if (grams) {
    const n = amountOf(grams[1]);
    const name = cleanName(grams[2]);
    if (n === null || n <= 0 || n > LIMITS.macroG || !name || /\d/.test(name)) return notUnderstood;
    // A food's weight is not its protein: "200 g rice" or "5 g creatine" is never read as protein.
    if (!/\b(?:whey|protein|shakes?|casein|isolate)\b/.test(name)) return notUnderstood;
    return proteinFood(n, name, favorites) ?? { kind: 'proposal', name: titled(name), macros: { proteinG: Math.round(n * 10) / 10 }, servings: 1 };
  }

  // "2 chicken bowls", "half chicken bowl", "chicken bowl": a saved meal, so many servings.
  const q = QUANTITY.exec(rest);
  const servings = q ? (q[1] ? amountOf(q[1]) : q[2] ? 0.5 : q[3] ? 2 : 1) : 1;
  const fav = matchFavorite(cleanName(q ? q[5] : rest), favorites);
  if (fav && servings !== null) return favoriteProposal(fav, servings);
  // "ate", a unit with no amount, or "had" with an amount ("had 3 tacos"), and no saved meal: say so. "had" alone
  // ("had a sprain", "had pizza") and "log"/"add" with an unknown name stay with the coach, so its pain stop is never skipped.
  return verb[1] === 'ate' || UNIT_WORD.test(rest) || (verb[1] === 'had' && /^\d/.test(rest)) ? notUnderstood : null;
}

/** "40 g protein · 3 g carbs · 180 kcal" for all servings, with only the values given. */
export function proposalParts(proposal: NutritionLogProposal): string[] {
  const total = scaleMacros(proposal.macros, proposal.servings);
  const g = (value: number) => `${Math.round(value * 10) / 10} g`;
  return [
    total.proteinG !== undefined ? `${g(total.proteinG)} protein` : null,
    total.carbsG !== undefined ? `${g(total.carbsG)} carbs` : null,
    total.fatG !== undefined ? `${g(total.fatG)} fat` : null,
    total.kcal !== undefined ? `${total.kcal.toLocaleString('en-US')} kcal` : null,
  ].filter((part): part is string => part !== null);
}
