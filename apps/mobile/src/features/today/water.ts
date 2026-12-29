/** One tap on "+" is one glass. */
export const GLASS_ML = 250;
/** Beyond this the glasses get too thin to read; the card shows a plain bar instead. */
const MAX_GLASSES = 12;

/** 1500 → "1.5", 250 → "0.25", 2000 → "2". */
export const formatLitres = (ml: number) => String(Math.round(ml / 10) / 100);

/** Glasses to draw toward the goal, or null when there is no goal or it needs too many. */
export function waterGlasses(totalMl: number, goalMl: number): { count: number; filled: number } | null {
  if (goalMl <= 0) return null;
  const count = Math.ceil(goalMl / GLASS_ML);
  if (count > MAX_GLASSES) return null;
  // The last glass may be a partial one: fill it only once the goal itself is met.
  const filled = totalMl >= goalMl ? count : Math.floor(totalMl / GLASS_ML);
  return { count, filled: Math.min(filled, count) };
}
