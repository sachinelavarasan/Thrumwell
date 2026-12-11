import type { FoodRecord, FoodRepository, LogItemInput, Verification } from '@thrumwell/db';
import { normalizeQuery } from '@thrumwell/db';
import type { AiItemEstimate, AiPhotoAnalysis, AiPhotoItem } from '@thrumwell/shared';
import type { Macros } from '@thrumwell/nutrition-core';

/**
 * Editable review of an AI photo analysis (pure logic, UI-agnostic).
 *
 * Every item keeps nutrition *per 100 g* so changing grams rescales it. When
 * the name matches the local food database the database values are used
 * (plan §8: "calculate nutrition using the local food database where
 * possible"); the AI estimate stays available to switch back to.
 */

export type ItemSource = 'database' | 'ai' | 'none';

export interface ReviewItem {
  key: string;
  name: string;
  grams: number;
  /** AI's human portion, e.g. "3 pieces" (informational). */
  portion: string;
  description: string;
  /** AI confidence 0–1 (null for items the user added). */
  confidence: number | null;
  source: ItemSource;
  /** Matched local food, when source is 'database' (or available to switch to). */
  food: FoodRecord | null;
  /** AI estimate per 100 g, when we have one. */
  aiPer100g: Macros | null;
}

export const LOW_CONFIDENCE = 0.5;

const ZERO: Macros = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
const r1 = (n: number) => Math.round(n * 10) / 10;

const foodPer100g = (f: FoodRecord): Macros => ({
  calories: f.kcalPer100g,
  proteinG: f.proteinPer100g,
  carbsG: f.carbsPer100g,
  fatG: f.fatPer100g,
  fiberG: f.fiberPer100g,
});

/** Convert whole-portion values to per 100 g. */
export function toPer100g(m: Macros, grams: number): Macros | null {
  if (!(grams > 0)) return null;
  const f = 100 / grams;
  return { calories: m.calories * f, proteinG: m.proteinG * f, carbsG: m.carbsG * f, fatG: m.fatG * f, fiberG: m.fiberG * f };
}

export function per100gOf(item: ReviewItem): Macros | null {
  if (item.source === 'database' && item.food) return foodPer100g(item.food);
  if (item.source === 'ai') return item.aiPer100g;
  return null;
}

/** Nutrition for the item's current grams (rounded like stored entries). */
export function nutritionOf(item: ReviewItem): Macros {
  const per = per100gOf(item);
  if (!per || !(item.grams > 0)) return ZERO;
  const f = item.grams / 100;
  return {
    calories: Math.round(per.calories * f),
    proteinG: r1(per.proteinG * f),
    carbsG: r1(per.carbsG * f),
    fatG: r1(per.fatG * f),
    fiberG: r1(per.fiberG * f),
  };
}

export function totalsOf(items: readonly ReviewItem[]): Macros {
  return items.reduce<Macros>((acc, it) => {
    const n = nutritionOf(it);
    return {
      calories: acc.calories + n.calories,
      proteinG: r1(acc.proteinG + n.proteinG),
      carbsG: r1(acc.carbsG + n.carbsG),
      fatG: r1(acc.fatG + n.fatG),
      fiberG: r1(acc.fiberG + n.fiberG),
    };
  }, ZERO);
}

const words = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

/**
 * Best local match for a dish name, or null. Only accepts a result whose name
 * or local names contain the whole phrase at a word start ("rice" → "Rice,
 * white, cooked", but not "Lemon rice" for "rice" unless nothing better).
 */
export function matchFood(foods: Pick<FoodRepository, 'search'>, name: string): FoodRecord | null {
  const tokens = normalizeQuery(name);
  if (tokens.length === 0) return null;
  const phrase = ` ${tokens.join(' ').replace(/[^a-z0-9 ]+/g, ' ')}`;
  const [top] = foods.search(name, 5);
  if (!top) return null;
  const haystack = `${words(top.name)}${words(top.altNames)}`;
  return haystack.includes(phrase) ? top : null;
}

let seq = 0;
const nextKey = () => `item-${Date.now().toString(36)}-${(seq += 1)}`;

export function itemFromAi(ai: AiPhotoItem, foods: Pick<FoodRepository, 'search'>): ReviewItem {
  const food = matchFood(foods, ai.name);
  const aiPer100g = toPer100g(ai, ai.grams);
  return {
    key: nextKey(),
    name: ai.name,
    grams: Math.round(ai.grams),
    portion: ai.portion,
    description: ai.description,
    confidence: ai.confidence,
    food,
    aiPer100g,
    source: food ? 'database' : aiPer100g ? 'ai' : 'none',
  };
}

export function draftFromAnalysis(analysis: AiPhotoAnalysis, foods: Pick<FoodRepository, 'search'>): ReviewItem[] {
  return analysis.items.map((i) => itemFromAi(i, foods));
}

/** A food the user typed on the review screen. */
export function manualItem(name: string, grams: number, foods: Pick<FoodRepository, 'search'>): ReviewItem {
  const food = matchFood(foods, name);
  return {
    key: nextKey(),
    name: name.trim(),
    grams,
    portion: '',
    description: '',
    confidence: null,
    food,
    aiPer100g: null,
    source: food ? 'database' : 'none',
  };
}

/** Rename: re-match the database; keep the AI estimate as fallback. */
export function renameItem(item: ReviewItem, name: string, foods: Pick<FoodRepository, 'search'>): ReviewItem {
  const food = matchFood(foods, name);
  return { ...item, name: name.trim(), food, source: food ? 'database' : item.aiPer100g ? 'ai' : 'none' };
}

export function switchSource(item: ReviewItem, source: 'database' | 'ai'): ReviewItem {
  if (source === 'database' && !item.food) return item;
  if (source === 'ai' && !item.aiPer100g) return item;
  return { ...item, source };
}

export function withAiEstimate(item: ReviewItem, estimate: AiItemEstimate, grams: number): ReviewItem {
  const aiPer100g = estimate.unknownFood ? null : toPer100g(estimate, grams);
  return {
    ...item,
    aiPer100g,
    confidence: estimate.unknownFood ? item.confidence : estimate.confidence,
    source: item.source === 'database' ? 'database' : aiPer100g ? 'ai' : 'none',
  };
}

export const needsNutrition = (item: ReviewItem) => item.source === 'none';
export const isUncertain = (item: ReviewItem) => item.source === 'ai' && (item.confidence ?? 1) < LOW_CONFIDENCE;

/** What the review screen saves. Throws if any item has no nutrition. */
export function toLogItems(items: readonly ReviewItem[]): LogItemInput[] {
  return items.map((it) => {
    if (needsNutrition(it)) throw new Error(`"${it.name}" has no nutrition`);
    const n = nutritionOf(it);
    const fromDb = it.source === 'database' && it.food;
    const verification: Verification = fromDb ? it.food!.verification : 'estimated';
    return {
      foodItemId: fromDb ? it.food!.id : null,
      name: it.name,
      quantity: it.grams,
      unit: 'g',
      grams: it.grams,
      ...n,
      confidence: it.source === 'ai' ? it.confidence : null,
      verification,
    };
  });
}
