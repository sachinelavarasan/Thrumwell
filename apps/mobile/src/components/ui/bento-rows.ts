/** How many columns fit: large text or a very narrow window gets fewer, so nothing is squeezed or cut off. */
export function columnsFor(columns: number, { width, fontScale }: { width: number; fontScale: number }): number {
  return fontScale >= 1.3 || width < 340 ? Math.max(1, Math.floor(columns / 2)) : columns;
}

/**
 * Splits spans into rows of at most `columns`, keeping their order. Returns the
 * indexes in each row. A row that isn't full is stretched by the layout, so
 * there is never a hole.
 */
export function packRows(spans: readonly number[], columns: number): number[][] {
  const rows: number[][] = [];
  let used = columns;
  spans.forEach((wanted, i) => {
    const span = Math.min(Math.max(1, wanted), columns);
    if (used + span > columns) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1]!.push(i);
    used += span;
  });
  return rows;
}
