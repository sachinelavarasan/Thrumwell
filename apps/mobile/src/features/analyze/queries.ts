import { newId, type MealType } from '@thrumwell/db';
import { aiPhotoResponseSchema } from '@thrumwell/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import { eatenAtFor } from '@/features/food/format';
import { foodKeys } from '@/features/food/queries';
import { useSettings } from '@/features/settings/use-settings';
import { keepPhoto, type PreparedPhoto } from '@/lib/image';
import { AiError, analyzePhoto, estimateItem, resolveGatewayUrl } from '@/services/ai/gateway';

import { toLogItems, type ReviewItem } from './draft';

export const analyzeKeys = {
  analysis: (id: string) => ['ai', 'analysis', id] as const,
};

/** Gateway base URL (settings override → build default), or null when not set up. */
export function useGatewayUrl(): string | null | undefined {
  const settings = useSettings();
  return settings.data ? resolveGatewayUrl(settings.data.aiGatewayUrl) : undefined;
}

/** A stored analysis + its validated response (null if the stored JSON is unusable). */
export function useAnalysis(id: string) {
  const { aiHistory } = useRepositories();
  return useQuery({
    queryKey: analyzeKeys.analysis(id),
    queryFn: () => {
      const row = aiHistory.get(id);
      if (!row) return null;
      const parsed = aiPhotoResponseSchema.safeParse(aiHistory.response(id));
      return { row, response: parsed.success ? parsed.data : null };
    },
  });
}

/**
 * Send a prepared photo to the gateway. The photo is copied into app storage
 * only once the analysis succeeds, and every attempt is recorded locally.
 * Resolves to the analysis id.
 */
export function useAnalyzePhoto() {
  const { aiHistory } = useRepositories();
  const baseUrl = useGatewayUrl() ?? null;
  return useMutation({
    mutationFn: async ({ photo, hint }: { photo: PreparedPhoto; hint?: string }) => {
      const started = Date.now();
      try {
        const res = await analyzePhoto(baseUrl, { imageBase64: photo.base64, mimeType: 'image/jpeg', hint });
        const photoPath = await keepPhoto(photo.uri, newId());
        return aiHistory.record({
          kind: 'photo',
          status: res.analysis.noFoodDetected ? 'no_food' : 'ok',
          model: res.model,
          hintText: hint,
          response: res,
          latencyMs: Date.now() - started,
          photoPath,
        });
      } catch (e) {
        // Only requests that reached (or tried to reach) the gateway are history.
        if (e instanceof AiError && e.kind !== 'offline' && e.kind !== 'not_configured') {
          aiHistory.record({ kind: 'photo', status: 'error', error: e.kind, hintText: hint, latencyMs: Date.now() - started });
        }
        throw e;
      }
    },
  });
}

export function useEstimateItem() {
  const { aiHistory } = useRepositories();
  const baseUrl = useGatewayUrl() ?? null;
  return useMutation({
    mutationFn: async ({ name, grams }: { name: string; grams: number }) => {
      const started = Date.now();
      try {
        const res = await estimateItem(baseUrl, { name, grams });
        aiHistory.record({
          kind: 'item',
          status: 'ok',
          model: res.model,
          hintText: name,
          response: res,
          latencyMs: Date.now() - started,
        });
        return res.estimate;
      } catch (e) {
        if (e instanceof AiError && e.kind !== 'offline' && e.kind !== 'not_configured') {
          aiHistory.record({ kind: 'item', status: 'error', error: e.kind, hintText: name, latencyMs: Date.now() - started });
        }
        throw e;
      }
    },
  });
}

/** Save the confirmed review as one diary entry. Never called without the user tapping Save. */
export function useSaveAnalyzedMeal() {
  const { diary } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      analysisId: string;
      photoPath: string | null;
      items: ReviewItem[];
      mealType: MealType;
      localDate: string;
    }) =>
      diary.addEntry({
        localDate: v.localDate,
        eatenAt: eatenAtFor(v.localDate),
        mealType: v.mealType,
        source: 'ai',
        aiAnalysisId: v.analysisId,
        photoPath: v.photoPath,
        items: toLogItems(v.items),
      }),
    onSuccess: () =>
      Promise.all([qc.invalidateQueries({ queryKey: foodKeys.diary }), qc.invalidateQueries({ queryKey: foodKeys.food })]),
  });
}
