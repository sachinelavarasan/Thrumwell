import { Injectable, Logger, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { createPartFromBase64, createUserContent, GoogleGenAI, type Content, type Schema } from '@google/genai';
import {
  aiItemEstimateSchema,
  aiPhotoAnalysisSchema,
  type AiItemEstimate,
  type AiPhotoAnalysis,
} from '@thrumwell/shared';
import type { ZodType, ZodTypeDef } from 'zod';
import { AppConfigService } from '../config/app-config.service.js';
import { ITEM_INSTRUCTION, itemResponseSchema, PHOTO_INSTRUCTION, photoResponseSchema } from './gemini.prompts.js';

const STRICT_RETRY =
  'Your previous answer was not valid JSON for the schema. Return ONLY one JSON object matching the schema, without markdown fences or commentary.';

/** Below this, an item is flagged as uncertain even if the model didn't say so. */
const LOW_ITEM_CONFIDENCE = 0.5;

/**
 * Thin, stateless wrapper around Gemini. Never logs prompts, hints, images or
 * model output (they can describe a person's meals); only token counts and
 * failure kinds.
 */
@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly ai: GoogleGenAI | null;
  readonly model: string;

  constructor(config: AppConfigService) {
    const key = config.get('GEMINI_API_KEY');
    this.model = config.get('GEMINI_MODEL');
    this.ai = key ? new GoogleGenAI({ apiKey: key, httpOptions: { timeout: config.get('GEMINI_TIMEOUT_MS') } }) : null;
  }

  async analyzePhoto(imageBase64: string, mimeType: string, hint?: string): Promise<AiPhotoAnalysis> {
    const prompt = hint ? `Analyse this meal photo. Context from the user: ${hint}` : 'Analyse this meal photo.';
    const analysis = await this.generateValidated(
      (p) => createUserContent([p, createPartFromBase64(imageBase64.replace(/\s/g, ''), mimeType)]),
      prompt,
      PHOTO_INSTRUCTION,
      photoResponseSchema,
      aiPhotoAnalysisSchema,
      { code: 'ANALYSIS_FAILED', message: 'Could not read a nutrition estimate from that photo. Try another photo or log the food manually.' },
    );
    return normalizeAnalysis(analysis);
  }

  async estimateItem(name: string, grams: number): Promise<AiItemEstimate> {
    return this.generateValidated(
      (p) => createUserContent([p]),
      `Food: ${name}\nPortion: ${grams} g`,
      ITEM_INSTRUCTION,
      itemResponseSchema,
      aiItemEstimateSchema,
      { code: 'ANALYSIS_FAILED', message: 'Could not estimate that item. Enter the values manually.' },
    );
  }

  /** One normal attempt + one stricter retry on invalid output, then 422. */
  private async generateValidated<T>(
    build: (prompt: string) => Content,
    prompt: string,
    systemInstruction: string,
    responseSchema: Schema,
    validator: ZodType<T, ZodTypeDef, unknown>,
    failure: { code: string; message: string },
  ): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const text = await this.call(build(attempt === 0 ? prompt : `${prompt}\n\n${STRICT_RETRY}`), systemInstruction, responseSchema);
      const parsed = validator.safeParse(parseJson(text));
      if (parsed.success) return parsed.data;
      this.logger.warn(`Gemini output failed validation (attempt ${attempt + 1})`);
    }
    throw new UnprocessableEntityException(failure);
  }

  private async call(contents: Content, systemInstruction: string, responseSchema: Schema): Promise<string> {
    if (!this.ai) {
      throw new ServiceUnavailableException({ code: 'AI_UNAVAILABLE', message: 'AI analysis is not configured on this server.' });
    }
    try {
      const res = await this.ai.models.generateContent({
        model: this.model,
        contents,
        config: { systemInstruction, responseMimeType: 'application/json', responseSchema, temperature: 0.2 },
      });
      const u = res.usageMetadata;
      if (u) this.logger.log(`Gemini tokens: prompt ${u.promptTokenCount ?? '?'}, output ${u.candidatesTokenCount ?? '?'}`);
      return res.text ?? '';
    } catch (err) {
      // Quota, timeout, network or 5xx from Google: the user can retry later.
      this.logger.warn(`Gemini call failed: ${err instanceof Error ? err.name : 'unknown error'}`);
      throw new ServiceUnavailableException({ code: 'AI_UNAVAILABLE', message: 'The AI service is unavailable right now. Try again shortly.' });
    }
  }
}

function parseJson(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

/** Enforce invariants the model sometimes forgets. */
export function normalizeAnalysis(a: AiPhotoAnalysis): AiPhotoAnalysis {
  if (a.noFoodDetected || a.items.length === 0) {
    return { ...a, items: [], noFoodDetected: true };
  }
  const shaky = a.items.some((i) => i.confidence < LOW_ITEM_CONFIDENCE);
  return { ...a, lowConfidence: a.lowConfidence || shaky };
}
