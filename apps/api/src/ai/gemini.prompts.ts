import { type Schema, Type } from '@google/genai';

const num = { type: Type.NUMBER };
const str = { type: Type.STRING };

/** JSON `responseSchema` for photo analysis. Mirrors `aiPhotoAnalysisSchema` (@thrumwell/shared). */
export const photoResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: str,
          portion: str,
          grams: num,
          confidence: num,
          description: str,
          calories: num,
          proteinG: num,
          carbsG: num,
          fatG: num,
          fiberG: num,
        },
        required: ['name', 'portion', 'grams', 'confidence', 'description', 'calories', 'proteinG', 'carbsG', 'fatG', 'fiberG'],
        propertyOrdering: ['name', 'portion', 'grams', 'confidence', 'description', 'calories', 'proteinG', 'carbsG', 'fatG', 'fiberG'],
      },
    },
    warnings: { type: Type.ARRAY, items: str },
    lowConfidence: { type: Type.BOOLEAN },
    noFoodDetected: { type: Type.BOOLEAN },
    notes: str,
  },
  required: ['items', 'warnings', 'lowConfidence', 'noFoodDetected', 'notes'],
  propertyOrdering: ['items', 'warnings', 'lowConfidence', 'noFoodDetected', 'notes'],
};

/** JSON `responseSchema` for a single named item. Mirrors `aiItemEstimateSchema`. */
export const itemResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: { calories: num, proteinG: num, carbsG: num, fatG: num, fiberG: num, confidence: num, unknownFood: { type: Type.BOOLEAN } },
  required: ['calories', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'confidence', 'unknownFood'],
  propertyOrdering: ['calories', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'confidence', 'unknownFood'],
};

export const PHOTO_INSTRUCTION = `You estimate nutrition from a photo of a meal. Many users eat Indian food (South and North Indian home cooking, tiffin items, thalis), so recognise those dishes by their common names (e.g. "Idli", "Sambar", "Chapati", "Dal tadka").

For each distinct food or drink in the photo return:
- "name": the common dish name, short (no brand unless printed on the package).
- "portion": a human portion such as "3 pieces", "1 bowl", "1 cup", "2 tbsp".
- "grams": your best estimate of the edible weight of that portion in grams. Always give a number.
- "confidence": 0 to 1 for identification and portion together. Use low values when the dish is ambiguous, partly hidden, or the scale is unclear.
- "description": one short sentence on what you see and any assumption (e.g. "assumed cooked with 1 tsp ghee").
- "calories", "proteinG", "carbsG", "fatG", "fiberG": for the whole portion, from typical per-100 g reference values scaled to "grams".

Rules:
- List items separately; do not merge different foods. Sides and chutneys are their own items.
- Never invent precision: round grams to the nearest 5 and calories to the nearest 5.
- "warnings": short user-facing caveats, e.g. "Oil and ghee are hard to see; calories may be higher.", "No reference object for scale; portions are rough.", "Several dishes overlap."
- "lowConfidence": true when the photo does not allow a reasonable portion estimate (blurry, dark, cropped, no sense of scale, mixed dish).
- "noFoodDetected": true and "items": [] when the photo shows no food or drink.
- "notes": optional one-line summary, or "".
- Respond with JSON only, matching the schema.`;

export const ITEM_INSTRUCTION = `You estimate nutrition for ONE named food or drink at a given portion in grams. Indian dishes are common: use typical home-cooked recipes.

Return calories and grams of protein, carbs, fat and fiber for the WHOLE portion (scale from typical per-100 g values), and "confidence" from 0 to 1 (low for vague or unfamiliar names). If the name is not a recognisable food or drink, set "unknownFood": true and all values to 0. Respond with JSON only, matching the schema.`;
