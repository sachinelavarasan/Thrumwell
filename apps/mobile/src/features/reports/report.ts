/** What a shared report says. Pure: the image, the PDF and the print-out are all drawn from this. */
import type { WeightUnit, WorkoutSummary } from '@thrumwell/db';
import { isOnTarget, type DayData, type PeriodSummary, type Targets } from '@thrumwell/nutrition-core';

import { formatChange, shortDate, weekday } from '@/features/progress/format';
import { formatDuration, monthLabel, workoutTitle } from '@/features/workouts/format';
import { Colors } from '@/theme/tokens';

export interface ReportData {
  /** "Weekly report" */
  title: string;
  /** "21–27 Dec 2026" */
  period: string;
  /** For the file name: "2026-12-21". */
  key: string;
  today: string;
  summary: PeriodSummary;
  days: readonly DayData[];
  /** Each day's own targets; null when not known. */
  targetsFor: (localDate: string) => Targets | null;
  workouts: readonly WorkoutSummary[];
  records: readonly { exerciseName: string; localDate: string }[];
  unit: WeightUnit;
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** The headline numbers. Weight is left out unless the user asked for it. */
export function reportFacts(r: ReportData, withWeight: boolean): { label: string; value: string }[] {
  const s = r.summary;
  return [
    { label: 'Average per day', value: s.average ? `${fmt(s.average.calories)} kcal` : '—' },
    { label: 'Average protein', value: s.average ? `${fmt(s.average.proteinG)} g` : '—' },
    { label: 'Days logged', value: `${s.daysLogged} of ${s.daysElapsed}` },
    { label: 'Days on target', value: s.daysWithTarget > 0 ? `${s.daysOnTarget} of ${s.daysWithTarget}` : '—' },
    { label: 'Workouts', value: String(s.workouts) },
    { label: 'Workout time', value: formatDuration(s.workoutMinutes) },
    ...(withWeight && s.weight ? [{ label: 'Weight trend', value: formatChange(s.weight.changeKg, r.unit) }] : []),
    ...(r.records.length > 0
      ? [{ label: 'New records', value: `${new Set(r.records.map((x) => x.exerciseName)).size}` }]
      : []),
  ];
}

export const reportDays = (r: ReportData) => r.days.filter((d) => d.localDate <= r.today);

/** More bars than this don't fit side by side on a phone. */
const MAX_BARS = 31;

/** Calories as bars: each day, or the average per logged day by week or month when there are too many days. */
export function calorieBars(all: readonly DayData[], today: string) {
  const by = all.length <= MAX_BARS ? 'day' : all.length <= MAX_BARS * 7 ? 'week' : 'month';
  const groups = new Map<string, DayData[]>();
  all.forEach((d, i) => {
    const key = by === 'day' ? d.localDate : by === 'week' ? String(Math.floor(i / 7)) : d.localDate.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), d]);
  });
  const sameMonth = all[0]?.localDate.slice(0, 7) === all.at(-1)?.localDate.slice(0, 7);
  return {
    by,
    title: by === 'day' ? 'Daily calories' : 'Average daily calories',
    caption: by === 'day' ? 'Calories each day' : `Average per logged day, by ${by}`,
    data: [...groups.values()].map((g) => {
      const first = g[0]!.localDate;
      const logged = g.filter((d) => d.calories > 0 && d.localDate <= today);
      return {
        label: by === 'month' ? monthLabel(first.slice(0, 7)).slice(0, 3) : by === 'day' && sameMonth ? String(Number(first.slice(8))) : shortDate(first),
        value: logged.length ? Math.round(logged.reduce((n, d) => n + d.calories, 0) / logged.length) : 0,
      };
    }),
  } as const;
}

/** Names come from the user, so they never go into the page as markup. */
export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const table = (head: readonly string[], rows: readonly (readonly string[])[]) =>
  `<table><thead><tr>${head.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((row) => `<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;

/** A self-contained A4 page: no scripts, no links, nothing loaded from elsewhere. */
export function reportHtml(r: ReportData, withWeight: boolean): string {
  const s = r.summary;
  const days = reportDays(r);
  const bars = calorieBars(days, r.today);
  const max = Math.max(1, ...bars.data.map((b) => b.value));
  const t = s.averageTargets;
  const nutrients = s.average
    ? (
        [
          ['Calories', 'calories', 'kcal'],
          ['Protein', 'proteinG', 'g'],
          ['Carbs', 'carbsG', 'g'],
          ['Fat', 'fatG', 'g'],
          ['Fiber', 'fiberG', 'g'],
        ] as const
      ).map(([label, key, unit]) => [label, `${fmt(s.average![key])} ${unit}`, t && t[key] > 0 ? `${fmt(t[key])} ${unit}` : '—'])
    : [];
  const dayRows = days.map((d) => {
    const target = r.targetsFor(d.localDate)?.calories ?? 0;
    const ate = d.calories > 0;
    return [
      `${weekday(d.localDate)} ${shortDate(d.localDate)}`,
      ate ? fmt(d.calories) : '—',
      target > 0 ? `${fmt(target)}${isOnTarget(d.calories, target) ? ' ✓' : ''}` : '—',
      ate ? fmt(d.proteinG) : '—',
      ate ? fmt(d.carbsG) : '—',
      ate ? fmt(d.fatG) : '—',
      d.workouts ? String(d.workouts) : '',
    ];
  });
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(`${r.title} ${r.period}`)}</title><style>
@page { size: A4; margin: 16mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 12px/1.45 sans-serif; color: ${Colors.text}; margin: 0; }
h1 { font-size: 24px; margin: 0; } h2 { font-size: 15px; margin: 22px 0 8px; }
p { margin: 4px 0; } .muted { color: ${Colors.textSecondary}; }
.facts { display: flex; flex-wrap: wrap; margin-top: 16px; border-top: 1px solid ${Colors.borderStrong}; }
.fact { width: 25%; padding: 10px 8px 10px 0; } .fact b { display: block; font-size: 17px; }
.bars { display: flex; align-items: flex-end; height: 90px; gap: 3px; } .bars div { flex: 1; background: ${Colors.calories}; border-radius: 3px 3px 0 0; }
table { width: 100%; border-collapse: collapse; } th, td { text-align: right; padding: 5px 6px; border-bottom: 1px solid ${Colors.border}; }
th { color: ${Colors.textSecondary}; font-weight: 600; } th:first-child, td:first-child { text-align: left; padding-left: 0; }
tr, .facts, .bars { break-inside: avoid; } h2 { break-after: avoid; } thead { display: table-header-group; }
</style></head><body>
<p class="muted">Thrumwell</p><h1>${escapeHtml(r.title)}</h1><p class="muted">${escapeHtml(r.period)}${
    s.to > r.today ? `, up to ${shortDate(r.today)}` : ''
  }</p>
<div class="facts">${reportFacts(r, withWeight)
    .map((f) => `<div class="fact"><span class="muted">${f.label}</span><b>${escapeHtml(f.value)}</b></div>`)
    .join('')}</div>
${
  nutrients.length
    ? `<h2>${bars.title}</h2><div class="bars">${bars.data.map((b) => `<div style="height:${Math.round((b.value / max) * 100)}%"></div>`).join('')}</div>${bars.by === 'day' ? '' : `<p class="muted">${bars.caption}</p>`}
<h2>Average per logged day</h2>${table(['', 'Average', 'Target'], nutrients)}`
    : '<p>No food logged in this period.</p>'
}
${
  r.workouts.length
    ? `<h2>Workouts</h2>${table(
        ['Workout', 'Day', 'Time', 'Sets'],
        [...r.workouts].reverse().map((w) => [workoutTitle(w), shortDate(w.localDate), formatDuration(w.durationMin), w.type === 'strength' && w.setCount ? String(w.setCount) : '—']),
      )}`
    : ''
}
${r.records.length ? `<h2>New personal records</h2><p>${escapeHtml([...new Set(r.records.map((x) => x.exerciseName))].join(', '))}</p>` : ''}
<h2>Day by day</h2>${table(['Day', 'kcal', 'Target', 'Protein g', 'Carbs g', 'Fat g', 'Workouts'], dayRows)}
<p class="muted">✓ means within 10% of that day’s target. A dash means nothing was logged or no target was recorded. Food values can be estimates. This is a personal log, not medical advice.</p>
</body></html>`;
}
