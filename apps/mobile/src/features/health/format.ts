/** "Synced 5 min ago" style label for the last Health Connect sync. */
export function syncedAgo(at: number, now = Date.now()): string {
  if (!at) return 'Never synced';
  const min = Math.round((now - at) / 60_000);
  if (min < 1) return 'Synced just now';
  if (min < 60) return `Synced ${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `Synced ${h} h ago`;
  return `Synced ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}
