/**
 * Turns a spoken sentence into foods from the phone's own list:
 * "two idlis, half a bowl of sambar and coffee". Pure, offline, no AI. It
 * never guesses: what it can't place is handed back as `unknown`.
 */
import type { FoodRecord, MealType, Portion } from '@thrumwell/db';
import type { FoodWeightUnit } from '@thrumwell/nutrition-core';

import { defaultPortion, MAX_GRAMS } from './portion';

export interface SpokenFood {
  food: FoodRecord;
  /** Null when no amount was said. */
  portion: Portion | null;
}
export interface Spoken {
  foods: SpokenFood[];
  unknown: string[];
  /** "for lunch" */
  meal: MealType | null;
}

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  half: 0.5, quarter: 0.25, couple: 2, dozen: 12, '½': 0.5, '¼': 0.25, '¾': 0.75,
};
const UNITS: Record<string, string> = {
  g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', ml: 'g', kg: 'kg', kilo: 'kg', kilos: 'kg', litre: 'kg', liter: 'kg',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  bowl: 'bowl', bowls: 'bowl', katori: 'bowl', cup: 'cup', cups: 'cup', glass: 'glass', glasses: 'glass', tumbler: 'glass',
  plate: 'plate', plates: 'plate', serving: 'serving', servings: 'serving',
  piece: 'piece', pieces: 'piece', slice: 'slice', slices: 'slice', handful: 'handful', handfuls: 'handful',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', spoon: 'tbsp', spoons: 'tbsp', tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
};
const SPOON_GRAMS: Record<string, number> = { tbsp: 15, tsp: 5 };
const MEALS: Record<string, MealType> = {
  breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner', supper: 'dinner', snack: 'snack', snacks: 'snack',
};
const words = (s: string) => new Set(s.split(' '));
/** Ends one food and starts the next. */
const BREAKS = words(', . and plus then also');
const FILLER = words(
  'i i’ve ive have had having ate eaten eat drank drink took add log please for my me some of the in on at with just about around today ' +
    'more was were it is to small medium large big little spicy hot cold fresh homemade this morning evening afternoon night',
);
/** Say nothing about which food it is when they stand alone: "water" must not become coconut water. */
const VAGUE = words('water curry masala fry veg vegetable plain boiled cooked raw juice sweet green red white black brown whole gravy dry no lean flour cream');
/** What people mean by the short name. */
const USUAL: Record<string, string> = {
  rice: 'white rice', egg: 'egg boiled', milk: 'milk toned', dal: 'toor dal', coffee: 'filter coffee', chapati: 'chapati plain',
  roti: 'chapati roti plain', potato: 'potato boiled',
};

/** Spellings that sound alike get the same key: idly/idli, chapathi/chapati, sambhar/sambar, dosas/dosa. */
export function soundKey(word: string): string {
  return word
    .replace(/ies$/, 'y')
    .replace(/oes$/, 'o')
    .replace(/([^s])s$/, '$1')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/([tdbkgp])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/(.)\1+/g, '$1')
    .replace(/(.)y$/, '$1i')
    .replace(/(.)ai$/, '$1a');
}
const split = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const keysOf = (s: string) => split(s).filter((w) => w !== 'with').map(soundKey);

interface Entry {
  food: FoodRecord;
  name: string[];
  all: Set<string>;
  known: boolean;
}

/** `known`: foods logged lately win a tie. */
function indexFoods(foods: readonly FoodRecord[], known: (id: string) => boolean): Entry[] {
  return foods.map((food) => {
    // "(whole milk)" describes the food; it isn't what it is called.
    const name = keysOf(food.name.replace(/\(.*?\)/g, ' '));
    return { food, name, all: new Set([...name, ...keysOf(food.altNames)]), known: known(food.id) };
  });
}

function bestFood(index: readonly Entry[], said: readonly string[], inOrder: boolean): FoodRecord | null {
  if (said.length === 1 && VAGUE.has(said[0]!)) return null;
  const keys = said.map(soundKey);
  const usual = keys.length === 1 ? Object.entries(USUAL).find(([w]) => soundKey(w) === keys[0])?.[1] : undefined;
  let best: { food: FoodRecord; score: number } | null = null;
  for (const e of index) {
    if (!keys.every((k) => e.all.has(k))) continue;
    if (inOrder && !keys.every((k, i) => i === 0 || e.name.indexOf(k) > e.name.indexOf(keys[i - 1]!))) continue;
    const inName = keys.filter((k) => e.name.includes(k)).length;
    // Fewer words left over is closer; an alternative name counts a little less.
    let score = (e.name.length - inName) * 2 + (keys.length - inName) - (e.known ? 1 : 0);
    if (e.name.length === inName && inName === keys.length) score = -10;
    else if (usual && keysOf(usual).every((k) => e.name.includes(k))) score = -5;
    if (!best || score < best.score) best = { food: e.food, score };
  }
  return best?.food ?? null;
}

function toPortion(food: FoodRecord, quantity: number, unit: string | null, weight: FoodWeightUnit): Portion | null {
  const grams = (q: number): Portion => ({ quantity: Math.round(q * 10) / 10, unit: 'g' });
  const serving = food.servingUnit;
  let p: Portion;
  if (unit === 'g') p = grams(quantity);
  else if (unit === 'kg') p = grams(quantity * 1000);
  else if (unit === 'oz') p = { quantity, unit: 'oz' };
  else if (unit && unit in SPOON_GRAMS && unit !== serving) p = grams(quantity * SPOON_GRAMS[unit]!);
  else if (serving === 'g') {
    const one = defaultPortion(food, weight);
    p = { quantity: Math.round(one.quantity * quantity * 10) / 10, unit: one.unit };
  } else p = { quantity, unit: serving };
  const weighs = p.unit === 'g' ? p.quantity : p.unit === 'oz' ? p.quantity * 28.35 : p.quantity * food.servingGrams;
  return weighs > 0 && weighs <= MAX_GRAMS ? p : null;
}

type Token = { word: string; kind: 'break' | 'number' | 'word'; value?: number };

function tokenize(text: string): Token[] {
  const raw = text
    .toLowerCase()
    .replace(/(\d)\s*\/\s*(\d)/g, (_, a: string, b: string) => String(Number(a) / Number(b)))
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .match(/\d+(?:\.\d+)?|[½¼¾]|[\p{L}’']+|[,.;]/gu);
  return (raw ?? []).map((w): Token => {
    const word = w.replace(/^['’]+|['’]+$/g, '').replace(';', ',');
    if (/^\d/.test(word)) return { word, kind: 'number', value: Number(word) };
    if (word in NUMBERS) return { word, kind: 'number', value: NUMBERS[word] };
    return { word, kind: BREAKS.has(word) ? 'break' : 'word' };
  });
}

export function parseSpoken(
  text: string,
  foods: readonly FoodRecord[],
  { weight = 'g', known = () => false }: { weight?: FoodWeightUnit; known?: (id: string) => boolean } = {},
): Spoken {
  const tokens = tokenize(text);
  const index = indexFoods(foods, known);
  const found: (SpokenFood & { said: string; part: number; amount: boolean })[] = [];
  const missing: { words: string[]; part: number }[] = [];
  let meal: MealType | null = null;
  let quantity: number | null = null;
  let unit: string | null = null;
  // A part is what stands between two breaks or amounts: normally one food.
  let part = 0;

  /** "idli two": an amount with nothing after it belongs to the food before. */
  const settle = () => {
    const last = found.at(-1);
    if (quantity !== null && last && !last.amount && last.part === part - 1) {
      last.portion = toPortion(last.food, quantity, unit, weight);
      last.amount = true;
    }
    quantity = null;
    unit = null;
  };

  for (let i = 0; i < tokens.length; ) {
    const t = tokens[i]!;
    const next = tokens[i + 1];
    if (t.kind === 'break') {
      // "one and a half": still the same number.
      const half = next?.word === 'a' ? i + 2 : i + 1;
      if (t.word === 'and' && quantity !== null && unit === null && tokens[i - 1]?.kind === 'number' && /^(half|quarter)$/.test(tokens[half]?.word ?? '')) {
        quantity += tokens[half]!.value!;
        i = half + 1;
        continue;
      }
      settle();
      part++;
      i++;
      continue;
    }
    if (t.kind === 'number') {
      // "half a bowl", "a hundred", "a couple": the article adds nothing.
      if ((t.word === 'a' || t.word === 'an') && quantity !== null) {
        i++;
        continue;
      }
      // "chicken 65" is a name, so it was taken with the food already.
      if (quantity !== null && quantity !== 1 && (t.word === 'hundred' || t.word === 'dozen')) quantity *= t.value!;
      else {
        if (quantity === null) part++;
        quantity = t.value!;
        unit = null;
      }
      i++;
      continue;
    }
    if (UNITS[t.word] && (quantity !== null || next?.word === 'of')) {
      quantity ??= 1;
      unit = UNITS[t.word]!;
      i++;
      continue;
    }
    if (t.word === 'without' || t.word === 'no') {
      i += 2;
      continue;
    }
    // The longest run of words that names a food.
    let match: { food: FoodRecord; end: number; said: string } | null = null;
    {
      // "a little rice" skips the word, "little millet" needs it.
      const filler = FILLER.has(t.word);
      const said: string[] = filler ? [t.word] : [];
      let joined = false;
      for (let j = filler ? i + 1 : i; j < tokens.length && said.length < 6 && tokens[j]!.kind !== 'break'; j++) {
        const w = tokens[j]!;
        if (w.kind === 'number' && !/^\d+$/.test(w.word)) break;
        if (w.word === 'with') {
          joined = true;
          continue;
        }
        if (w.kind === 'word' && FILLER.has(w.word)) continue;
        said.push(w.word);
        const food = bestFood(index, said, joined);
        if (food && (!filler || said.length > 1)) match = { food, end: j + 1, said: said.join(' ') };
      }
    }
    if (match) {
      found.push({
        food: match.food,
        portion: quantity === null ? null : toPortion(match.food, quantity, unit, weight),
        said: match.said,
        part,
        amount: quantity !== null,
      });
      quantity = null;
      unit = null;
      i = match.end;
      continue;
    }
    if (MEALS[t.word]) meal = MEALS[t.word]!;
    else if (t.word === 'with') part++;
    else if (!FILLER.has(t.word)) {
      const last = missing.at(-1);
      if (last?.part === part) last.words.push(t.word);
      else missing.push({ words: [t.word], part });
    }
    i++;
  }
  settle();

  // "paneer tikka" is not paneer: when part of a name is unknown, the whole name is.
  const unsure = new Set(missing.map((m) => m.part));
  const unknown = missing.map((m) =>
    [...found.filter((f) => f.part === m.part).map((f) => f.said), ...m.words].join(' '),
  );
  const result: SpokenFood[] = [];
  for (const { food, portion, part: p } of found) {
    if (unsure.has(p)) continue;
    const same = result.find((r) => r.food.id === food.id);
    if (!same) result.push({ food, portion });
    else if (same.portion && portion && same.portion.unit === portion.unit) {
      same.portion = { ...portion, quantity: same.portion.quantity + portion.quantity };
    }
  }
  return { foods: result, unknown, meal };
}
