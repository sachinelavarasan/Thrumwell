import { and, asc, desc, eq, gte, lte } from 'drizzle-orm';
import type { Db } from '../client.js';
import { toLocalDate } from '../dates.js';
import { newId } from '../ids.js';
import { bodyMeasurements, bodyweightEntries } from '../schema.js';
import { retargetForWeight } from './profile.js';

export type BodyweightEntry = typeof bodyweightEntries.$inferSelect;
export type BodyMeasurement = typeof bodyMeasurements.$inferSelect;

export const MEASUREMENT_SITES = ['waistCm', 'hipCm', 'chestCm', 'armCm', 'thighCm'] as const;
export type MeasurementSite = (typeof MEASUREMENT_SITES)[number];

export interface MeasurementInput extends Partial<Record<MeasurementSite, number | null>> {
  /** Defaults to now. */
  measuredAt?: number;
  note?: string | null;
}

const MIN_CM = 10;
const MAX_CM = 300;

export interface WeighInInput {
  weightKg: number;
  /** Defaults to now. */
  measuredAt?: number;
  note?: string | null;
}

const MIN_KG = 20;
const MAX_KG = 400;

/**
 * Bodyweight log. Logging or deleting a weigh-in re-suggests targets when the
 * goal's targets are `suggested` (they depend on weight); custom targets stay.
 */
export function createBodyRepository(db: Db) {
  const latest = (tx: Db = db): BodyweightEntry | null =>
    tx.select().from(bodyweightEntries).orderBy(desc(bodyweightEntries.measuredAt)).limit(1).get() ?? null;

  return {
    latest: () => latest(),

    /** Weigh-ins measured at or after `fromMs`, oldest first. */
    since(fromMs: number): BodyweightEntry[] {
      return db
        .select()
        .from(bodyweightEntries)
        .where(gte(bodyweightEntries.measuredAt, fromMs))
        .orderBy(asc(bodyweightEntries.measuredAt))
        .all();
    },

    recent(limit = 30): BodyweightEntry[] {
      return db.select().from(bodyweightEntries).orderBy(desc(bodyweightEntries.measuredAt)).limit(limit).all();
    },

    logWeight({ weightKg, measuredAt = Date.now(), note = null }: WeighInInput): { id: string; retargeted: boolean } {
      if (!Number.isFinite(weightKg) || weightKg < MIN_KG || weightKg > MAX_KG) {
        throw new RangeError(`weightKg must be between ${MIN_KG} and ${MAX_KG}`);
      }
      const id = newId();
      let retargeted = false;
      db.transaction((tx) => {
        tx.insert(bodyweightEntries)
          .values({
            id,
            localDate: toLocalDate(measuredAt),
            measuredAt,
            weightKg: Math.round(weightKg * 10) / 10,
            source: 'manual',
            note,
          })
          .run();
        // Only the newest weigh-in drives targets (back-filling an old one doesn't).
        const newest = latest(tx);
        if (newest?.id === id) retargeted = retargetForWeight(tx, newest.weightKg);
      });
      return { id, retargeted };
    },

    /** Weigh-ins with local date in [from, to], oldest first. */
    between(from: string, to: string): BodyweightEntry[] {
      return db
        .select()
        .from(bodyweightEntries)
        .where(and(gte(bodyweightEntries.localDate, from), lte(bodyweightEntries.localDate, to)))
        .orderBy(asc(bodyweightEntries.measuredAt))
        .all();
    },

    get: (id: string): BodyweightEntry | null =>
      db.select().from(bodyweightEntries).where(eq(bodyweightEntries.id, id)).get() ?? null,

    /** Edit a weigh-in. Re-suggests targets if the newest weigh-in changed. */
    updateWeight(id: string, { weightKg, measuredAt, note }: Required<Pick<WeighInInput, 'weightKg' | 'measuredAt'>> & { note?: string | null }): { retargeted: boolean } {
      if (!Number.isFinite(weightKg) || weightKg < MIN_KG || weightKg > MAX_KG) {
        throw new RangeError(`weightKg must be between ${MIN_KG} and ${MAX_KG}`);
      }
      let retargeted = false;
      db.transaction((tx) => {
        const before = latest(tx);
        tx.update(bodyweightEntries)
          .set({ weightKg: Math.round(weightKg * 10) / 10, measuredAt, localDate: toLocalDate(measuredAt), note: note ?? null })
          .where(eq(bodyweightEntries.id, id))
          .run();
        const after = latest(tx);
        if (after && (after.id === id || before?.id === id)) retargeted = retargetForWeight(tx, after.weightKg);
      });
      return { retargeted };
    },

    // ── measurements ──────────────────────────────────────────────

    latestMeasurement: (): BodyMeasurement | null =>
      db.select().from(bodyMeasurements).orderBy(desc(bodyMeasurements.measuredAt)).limit(1).get() ?? null,

    measurements(limit = 100): BodyMeasurement[] {
      return db.select().from(bodyMeasurements).orderBy(desc(bodyMeasurements.measuredAt)).limit(limit).all();
    },

    getMeasurement: (id: string): BodyMeasurement | null =>
      db.select().from(bodyMeasurements).where(eq(bodyMeasurements.id, id)).get() ?? null,

    /** Save a set of measurements (at least one site). Pass `id` to edit. */
    saveMeasurement(input: MeasurementInput, id?: string): string {
      const values: Partial<Record<MeasurementSite, number | null>> = {};
      for (const site of MEASUREMENT_SITES) {
        const v = input[site];
        if (v == null) {
          values[site] = null;
          continue;
        }
        if (!Number.isFinite(v) || v < MIN_CM || v > MAX_CM) throw new RangeError(`${site} must be between ${MIN_CM} and ${MAX_CM} cm`);
        values[site] = Math.round(v * 10) / 10;
      }
      if (MEASUREMENT_SITES.every((s) => values[s] == null)) throw new RangeError('Enter at least one measurement');
      const measuredAt = input.measuredAt ?? Date.now();
      const row = { ...values, measuredAt, localDate: toLocalDate(measuredAt), note: input.note?.trim() || null };
      if (id) {
        db.update(bodyMeasurements).set(row).where(eq(bodyMeasurements.id, id)).run();
        return id;
      }
      const newIdValue = newId();
      db.insert(bodyMeasurements).values({ id: newIdValue, ...row }).run();
      return newIdValue;
    },

    deleteMeasurement(id: string): void {
      db.delete(bodyMeasurements).where(eq(bodyMeasurements.id, id)).run();
    },

    delete(id: string): { retargeted: boolean } {
      let retargeted = false;
      db.transaction((tx) => {
        const wasNewest = latest(tx)?.id === id;
        tx.delete(bodyweightEntries).where(eq(bodyweightEntries.id, id)).run();
        const next = latest(tx);
        if (wasNewest && next) retargeted = retargetForWeight(tx, next.weightKg);
      });
      return { retargeted };
    },
  };
}

export type BodyRepository = ReturnType<typeof createBodyRepository>;
