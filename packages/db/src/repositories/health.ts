import { and, eq, gte, inArray, lte } from 'drizzle-orm';
import type { Db } from '../client.js';
import { toLocalDate } from '../dates.js';
import { newId } from '../ids.js';
import { activityLogs, type ActivityKind, healthSyncRecords, workouts, workoutSets } from '../schema.js';

const PLATFORM = 'health_connect' as const;
const SOURCE = 'health_connect' as const;

/** One exercise session read from Health Connect, already mapped to our catalogue. */
export interface ImportedSession {
  /** Health Connect record id (metadata.id). */
  externalId: string;
  startedAt: number;
  endedAt: number;
  /** 'cardio' sessions carry an exercise; 'strength' sessions have no sets. */
  type: 'cardio' | 'strength';
  /** Cardio exercise id (e.g. ex:running). Required for cardio. */
  exerciseId: string | null;
  title: string | null;
  distanceKm: number | null;
  avgHeartRate: number | null;
  /** Calories for the session (from the platform, else a MET estimate). */
  kcal: number;
}

export type ImportOutcome = 'created' | 'updated' | 'duplicate' | 'dismissed';

export interface DailyHealthValues {
  steps?: number | null;
  distanceKm?: number | null;
  activeKcal?: number | null;
}

interface ManualCandidate {
  id: string;
  localDate: string;
  startedAt: number;
  durationMin: number | null;
  type: string;
  exerciseIds: string[];
}

const MIN = 60_000;

/**
 * Whether a manually logged workout is probably the same session a watch/phone
 * recorded: same day, compatible kind, and either close in time or of similar
 * length. Manual workouts are often logged after the fact, so start times are
 * only roughly comparable — hence the generous slack.
 */
export function looksLikeSameWorkout(manual: ManualCandidate, s: ImportedSession): boolean {
  if (manual.localDate !== toLocalDate(s.startedAt)) return false;
  const sameKind =
    (s.type === 'strength' && manual.type === 'strength') ||
    (s.type === 'cardio' && manual.type === 'cardio' && (s.exerciseId == null || manual.exerciseIds.includes(s.exerciseId)));
  if (!sameKind) return false;
  const sessionMin = Math.max(1, Math.round((s.endedAt - s.startedAt) / MIN));
  const manualMin = manual.durationMin ?? sessionMin;
  const manualEnd = manual.startedAt + manualMin * MIN;
  const slack = 90 * MIN;
  const nearInTime = manual.startedAt <= s.endedAt + slack && manualEnd >= s.startedAt - slack;
  const similarLength = Math.abs(manualMin - sessionMin) <= Math.max(10, sessionMin * 0.25);
  return nearInTime || similarLength;
}

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/**
 * Health Connect import (plan §13). Everything imported is tagged
 * `source = 'health_connect'` and mapped in `health_sync_records`, so a re-sync
 * updates rather than duplicates, a session the user deleted stays deleted,
 * and data stays on the device after disconnecting.
 */
export function createHealthRepository(db: Db) {
  const mapping = (tx: Db, externalId: string) =>
    tx
      .select()
      .from(healthSyncRecords)
      .where(and(eq(healthSyncRecords.platform, PLATFORM), eq(healthSyncRecords.externalId, externalId)))
      .get() ?? null;

  function writeSession(tx: Db, id: string, s: ImportedSession, isNew: boolean) {
    const durationMin = Math.max(1, Math.round((s.endedAt - s.startedAt) / MIN));
    const now = Date.now();
    const row = {
      localDate: toLocalDate(s.startedAt),
      startedAt: s.startedAt,
      type: s.type,
      title: s.title,
      durationMin,
      estCalories: Math.max(0, Math.round(s.kcal)),
      notes: null,
      source: SOURCE,
      updatedAt: now,
    };
    if (isNew) tx.insert(workouts).values({ id, ...row, createdAt: now }).run();
    else tx.update(workouts).set(row).where(eq(workouts.id, id)).run();
    tx.delete(workoutSets).where(eq(workoutSets.workoutId, id)).run();
    if (s.type === 'cardio' && s.exerciseId) {
      tx.insert(workoutSets)
        .values({
          id: newId(),
          workoutId: id,
          exerciseId: s.exerciseId,
          setIndex: 0,
          durationSec: durationMin * 60,
          distanceKm: s.distanceKm == null ? null : round(s.distanceKm, 2),
          avgHeartRate: s.avgHeartRate == null ? null : Math.round(s.avgHeartRate),
        })
        .run();
    }
  }

  function manualCandidates(tx: Db, localDate: string): ManualCandidate[] {
    const linked = new Set(
      tx
        .select({ id: healthSyncRecords.localId })
        .from(healthSyncRecords)
        .where(eq(healthSyncRecords.localTable, 'workouts'))
        .all()
        .map((r) => r.id),
    );
    const list = tx
      .select()
      .from(workouts)
      // Logged or tracked in the app: either may be the same session another app recorded.
      .where(and(eq(workouts.localDate, localDate), inArray(workouts.source, ['manual', 'tracked'])))
      .all()
      .filter((w) => !linked.has(w.id));
    if (!list.length) return [];
    const sets = tx
      .select({ workoutId: workoutSets.workoutId, exerciseId: workoutSets.exerciseId })
      .from(workoutSets)
      .where(
        inArray(
          workoutSets.workoutId,
          list.map((w) => w.id),
        ),
      )
      .all();
    return list.map((w) => ({
      id: w.id,
      localDate: w.localDate,
      startedAt: w.startedAt,
      durationMin: w.durationMin,
      type: w.type,
      exerciseIds: sets.filter((s) => s.workoutId === w.id).map((s) => s.exerciseId),
    }));
  }

  return {
    /** Upsert or update one session; see ImportOutcome. */
    importSession(s: ImportedSession): ImportOutcome {
      if (s.type === 'cardio' && !s.exerciseId) throw new RangeError('Cardio sessions need an exercise');
      if (!(s.endedAt > s.startedAt)) throw new RangeError('Session must end after it starts');
      let outcome: ImportOutcome = 'created';
      db.transaction((tx) => {
        const existing = mapping(tx, s.externalId);
        if (existing) {
          const local = tx.select().from(workouts).where(eq(workouts.id, existing.localId)).get();
          if (!local) outcome = 'dismissed'; // user deleted it: don't bring it back
          else if (local.source !== SOURCE) outcome = 'duplicate'; // linked to a manual workout
          else {
            writeSession(tx, local.id, s, false);
            outcome = 'updated';
          }
          tx.update(healthSyncRecords).set({ syncedAt: Date.now() }).where(eq(healthSyncRecords.id, existing.id)).run();
          return;
        }
        const match = manualCandidates(tx, toLocalDate(s.startedAt)).find((m) => looksLikeSameWorkout(m, s));
        const localId = match?.id ?? newId();
        if (!match) writeSession(tx, localId, s, true);
        tx.insert(healthSyncRecords)
          .values({
            id: newId(),
            platform: PLATFORM,
            externalId: s.externalId,
            recordType: 'ExerciseSession',
            localTable: 'workouts',
            localId,
            syncedAt: Date.now(),
          })
          .run();
        outcome = match ? 'duplicate' : 'created';
      });
      return outcome;
    },

    /**
     * Sessions removed in Health Connect: drop imported workouts in
     * [fromMs, toMs] whose record wasn't seen in this sync. Manual workouts
     * are never deleted; their link is just forgotten.
     */
    pruneSessions(fromMs: number, toMs: number, seenExternalIds: ReadonlySet<string>): number {
      let removed = 0;
      db.transaction((tx) => {
        const maps = tx
          .select()
          .from(healthSyncRecords)
          .where(and(eq(healthSyncRecords.platform, PLATFORM), eq(healthSyncRecords.localTable, 'workouts')))
          .all()
          .filter((m) => !seenExternalIds.has(m.externalId));
        for (const m of maps) {
          const w = tx.select().from(workouts).where(eq(workouts.id, m.localId)).get();
          if (w && (w.startedAt < fromMs || w.startedAt > toMs)) continue;
          if (!w) continue; // dismissed by the user — keep the tombstone so it stays dismissed
          if (w.source === SOURCE) {
            tx.delete(workouts).where(eq(workouts.id, w.id)).run();
            removed += 1;
          }
          tx.delete(healthSyncRecords).where(eq(healthSyncRecords.id, m.id)).run();
        }
      });
      return removed;
    },

    /** Upsert a day's totals. Zero/empty values clear the stored value. */
    setDaily(localDate: string, values: DailyHealthValues): void {
      const entries: [ActivityKind, number | null | undefined][] = [
        ['steps', values.steps == null ? values.steps : Math.round(values.steps)],
        ['distance_km', values.distanceKm == null ? values.distanceKm : round(values.distanceKm, 2)],
        ['active_kcal', values.activeKcal == null ? values.activeKcal : Math.round(values.activeKcal)],
      ];
      const now = Date.now();
      db.transaction((tx) => {
        for (const [kind, value] of entries) {
          if (value === undefined) continue; // not requested / no permission: leave as is
          const where = and(eq(activityLogs.localDate, localDate), eq(activityLogs.kind, kind), eq(activityLogs.source, SOURCE));
          if (!value || value <= 0) {
            tx.delete(activityLogs).where(where).run();
            continue;
          }
          tx.insert(activityLogs)
            .values({ id: newId(), localDate, kind, value, source: SOURCE, createdAt: now, updatedAt: now })
            .onConflictDoUpdate({
              target: [activityLogs.localDate, activityLogs.kind, activityLogs.source],
              set: { value, updatedAt: now },
            })
            .run();
        }
      });
    },

    /** Counts of imported data, for the settings screen. */
    summary(): { workouts: number; days: number } {
      const w = db.select({ id: workouts.id }).from(workouts).where(eq(workouts.source, SOURCE)).all().length;
      const d = new Set(
        db
          .select({ d: activityLogs.localDate })
          .from(activityLogs)
          .where(eq(activityLogs.source, SOURCE))
          .all()
          .map((r) => r.d),
      ).size;
      return { workouts: w, days: d };
    },

    /** Delete everything imported from Health Connect (manual data untouched). */
    removeAll(): void {
      db.transaction((tx) => {
        tx.delete(workouts).where(eq(workouts.source, SOURCE)).run();
        tx.delete(activityLogs).where(eq(activityLogs.source, SOURCE)).run();
        tx.delete(healthSyncRecords).where(eq(healthSyncRecords.platform, PLATFORM)).run();
      });
    },

    /** Imported daily values between two dates (inclusive). */
    dailyBetween(from: string, to: string) {
      return db
        .select()
        .from(activityLogs)
        .where(and(eq(activityLogs.source, SOURCE), gte(activityLogs.localDate, from), lte(activityLogs.localDate, to)))
        .all();
    },
  };
}

export type HealthRepository = ReturnType<typeof createHealthRepository>;
