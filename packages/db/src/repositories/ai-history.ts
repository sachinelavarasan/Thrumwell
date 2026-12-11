import { desc, eq } from 'drizzle-orm';
import type { Db } from '../client.js';
import { newId } from '../ids.js';
import { aiAnalysisHistory, type AiAnalysisKind, type AiAnalysisStatus } from '../schema.js';

export type AiAnalysisRecord = typeof aiAnalysisHistory.$inferSelect;

export interface AiAnalysisInput {
  kind: AiAnalysisKind;
  status: AiAnalysisStatus;
  model?: string | null;
  hintText?: string | null;
  /** The validated gateway response, serialised. */
  response?: unknown;
  /** Error code / short message on failure (never raw server bodies). */
  error?: string | null;
  latencyMs?: number | null;
  photoPath?: string | null;
}

/**
 * Local record of every AI request: lets the review screen reload after the
 * app is backgrounded, links saved meals to the analysis, and feeds the
 * storage/history screens later. Stays on the device.
 */
export function createAiHistoryRepository(db: Db) {
  return {
    record(input: AiAnalysisInput): string {
      const id = newId();
      db.insert(aiAnalysisHistory)
        .values({
          id,
          kind: input.kind,
          status: input.status,
          model: input.model ?? null,
          hintText: input.hintText?.trim() || null,
          responseJson: input.response === undefined ? null : JSON.stringify(input.response),
          error: input.error ?? null,
          latencyMs: input.latencyMs ?? null,
          photoPath: input.photoPath ?? null,
        })
        .run();
      return id;
    },

    get(id: string): AiAnalysisRecord | null {
      return db.select().from(aiAnalysisHistory).where(eq(aiAnalysisHistory.id, id)).get() ?? null;
    },

    /** The stored response parsed as JSON (callers validate its shape), or null. */
    response(id: string): unknown {
      const row = this.get(id);
      if (!row?.responseJson) return null;
      try {
        return JSON.parse(row.responseJson) as unknown;
      } catch {
        return null;
      }
    },

    recent(limit = 20): AiAnalysisRecord[] {
      return db.select().from(aiAnalysisHistory).orderBy(desc(aiAnalysisHistory.createdAt)).limit(limit).all();
    },
  };
}

export type AiHistoryRepository = ReturnType<typeof createAiHistoryRepository>;
