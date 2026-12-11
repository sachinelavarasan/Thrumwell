/** Device-local calendar date `YYYY-MM-DD` — the grouping key for daily records. */
export function toLocalDate(date: Date | number): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
