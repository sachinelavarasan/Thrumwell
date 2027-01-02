import { useMutation } from '@tanstack/react-query';
import { useRef, useState, type RefObject } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText, BottomSheet, BrandMark, Button, IconButton, ToggleRow } from '@/components/ui';
import { printReport, shareImage, sharePdf } from '@/services/share-report';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

import { calorieBars, reportDays, reportFacts, reportHtml, type ReportData } from './report';

const PLOT = 72;

/** The picture itself, shown as the preview: what you see is what is shared. */
function SummaryCard({ report, withWeight, ref }: { report: ReportData; withWeight: boolean; ref: RefObject<View | null> }) {
  const { colors } = useTheme();
  const bars = calorieBars(reportDays(report), report.today);
  const max = Math.max(1, ...bars.data.map((b) => b.value));
  return (
    <View ref={ref} collapsable={false} style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.row}>
        <BrandMark width={22} />
        <AppText variant="bodyStrong">Thrumwell</AppText>
      </View>
      <View>
        <AppText variant="h2">{report.title}</AppText>
        <AppText variant="bodySecondary">{report.period}</AppText>
      </View>
      <View style={styles.bars} accessible={false}>
        {bars.data.map((b) => (
          <View
            key={b.label}
            style={[
              styles.bar,
              {
                height: b.value > 0 ? Math.max(4, (b.value / max) * PLOT) : 4,
                backgroundColor: b.value > 0 ? colors.calories : colors.surfaceMuted,
              },
            ]}
          />
        ))}
      </View>
      <AppText variant="caption">{bars.caption}</AppText>
      <View style={styles.facts}>
        {reportFacts(report, withWeight).map((f) => (
          <View key={f.label} style={styles.fact}>
            <AppText variant="caption">{f.label}</AppText>
            <AppText variant="h3" numeric>
              {f.value}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

type Action = 'image' | 'pdf' | 'print';

/** Header button that opens the share sheet for a report. */
export function ShareReport({ report }: { report: ReportData }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [withWeight, setWithWeight] = useState(false);
  const card = useRef<View>(null);
  const name = `Thrumwell-${report.title.toLowerCase().replace(/\s+/g, '-')}-${report.key}`;
  const run = useMutation({
    mutationFn: async (action: Action) => {
      if (action === 'image') return shareImage(card, name);
      const html = reportHtml(report, withWeight);
      return action === 'pdf' ? sharePdf(html, name) : printReport(html);
    },
  });
  const busy = (a: Action) => run.isPending && run.variables === a;
  const act = (a: Action) => {
    if (!run.isPending) run.mutate(a);
  };
  return (
    <>
      <IconButton
        icon="share-variant-outline"
        label="Share report"
        onPress={() => {
          run.reset();
          // Asked every time: weight is never shared because of an earlier choice.
          setWithWeight(false);
          setOpen(true);
        }}
      />
      <BottomSheet visible={open} title="Share report" onClose={() => setOpen(false)}>
        <ScrollView contentContainerStyle={styles.content} style={styles.scroll}>
          <View style={[styles.frame, { borderColor: colors.border }]}>
            <SummaryCard ref={card} report={report} withWeight={withWeight} />
          </View>
          {report.summary.weight ? (
            <ToggleRow label="Include weight trend" hint="Off unless you turn it on." value={withWeight} onChange={setWithWeight} />
          ) : null}
          <AppText variant="caption">
            The PDF adds averages, workouts and every day. Both are made on this phone, without your name, and go only where you send them.
          </AppText>
          {run.isError ? (
            <AppText variant="bodySecondary" color="negative">
              Couldn’t make the report. Nothing was shared. Try again.
            </AppText>
          ) : null}
          <Button label="Share image" icon="image-outline" onPress={() => act('image')} loading={busy('image')} fullWidth />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label="Share PDF" icon="file-pdf-box" variant="secondary" onPress={() => act('pdf')} loading={busy('pdf')} fullWidth />
            </View>
            <View style={styles.flex}>
              <Button label="Print" icon="printer-outline" variant="secondary" onPress={() => act('print')} loading={busy('print')} fullWidth />
            </View>
          </View>
        </ScrollView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexShrink: 1 },
  content: { gap: Space.lg, paddingBottom: Space.sm },
  frame: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  card: { padding: Space.xl, gap: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: PLOT },
  bar: { flex: 1, borderRadius: 3 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Space.md },
  fact: { width: '50%' },
});
