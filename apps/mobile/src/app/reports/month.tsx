import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { DateSelector } from '@/features/calendar/date-selector';
import { todayLocal } from '@/features/food/format';
import { PeriodReport } from '@/features/reports/period-report';
import { monthLabel, monthOf, monthRange } from '@/features/workouts/format';

const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v);

/** Monthly report (plan §12). */
export default function MonthlyReportScreen() {
  const params = useLocalSearchParams<{ month?: string }>();
  const current = monthOf(todayLocal());
  const [month, setMonth] = useState(isMonth(params.month) && params.month <= current ? params.month : current);
  return (
    <PeriodReport title="Monthly report" period={monthLabel(month)} fileKey={month} {...monthRange(month)} inPeriod="this month">
      <DateSelector unit="month" value={month} onChange={setMonth} />
    </PeriodReport>
  );
}
