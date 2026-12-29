import { desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { newId } from '../ids.js';
import { waterLogs } from '../schema.js';

export function createWaterRepository(db: Db) {
  return {
    /** Millilitres drunk on a local date. */
    dayTotalMl(localDate: string): number {
      const row = db
        .select({ ml: sql<number>`COALESCE(SUM(${waterLogs.amountMl}), 0)` })
        .from(waterLogs)
        .where(eq(waterLogs.localDate, localDate))
        .get();
      return row?.ml ?? 0;
    },

    add(input: { localDate: string; amountMl: number; loggedAt: number }): string {
      if (!Number.isInteger(input.amountMl) || input.amountMl <= 0) throw new Error('Water amount must be a positive whole number of ml');
      const id = newId();
      db.insert(waterLogs).values({ id, ...input, createdAt: Date.now() }).run();
      return id;
    },

    /** Undo: remove the most recently added drink of the day. No-op on an empty day. */
    removeLast(localDate: string): void {
      const last = db
        .select({ id: waterLogs.id })
        .from(waterLogs)
        .where(eq(waterLogs.localDate, localDate))
        // rowid breaks ties between drinks added within the same millisecond.
        .orderBy(desc(waterLogs.createdAt), desc(sql`rowid`))
        .limit(1)
        .get();
      if (last) db.delete(waterLogs).where(eq(waterLogs.id, last.id)).run();
    },
  };
}

export type WaterRepository = ReturnType<typeof createWaterRepository>;
