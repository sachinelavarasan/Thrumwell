import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui";
import { dateLabel, todayLocal } from "@/features/food/format";
import { useSettings } from "@/features/settings/use-settings";
import { monthGrid } from "@/features/workouts/format";
import { useTheme } from "@/theme/theme-provider";
import { Radius, TouchTarget, type ColorToken } from "@/theme/tokens";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export interface DayMarks {
  days: ReadonlySet<string>;
  color: ColorToken;
  /** What a dot means, e.g. "food logged". */
  label: string;
}

/** One month of days to tap; the future is out of reach. */
export function MonthGrid({
  month,
  value,
  wholeWeek = false,
  marks,
  onPick,
}: {
  /** 'YYYY-MM' */
  month: string;
  /** The chosen day, or the first day of the chosen week. */
  value: string | null;
  wholeWeek?: boolean;
  marks?: DayMarks;
  onPick: (localDate: string) => void;
}) {
  const { colors } = useTheme();
  const today = todayLocal();
  const startsOn = useSettings().data?.weekStartsOn ?? 1;
  return (
    <View>
      <View
        style={styles.row}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {Array.from({ length: 7 }, (_, i) => (
          <AppText
            key={i}
            variant="caption"
            align="center"
            style={styles.flex}
            maxFontSizeMultiplier={1.4}
          >
            {WEEKDAYS[(i + startsOn) % 7]}
          </AppText>
        ))}
      </View>
      {monthGrid(month, startsOn).map((week, w) => {
        const holds = wholeWeek && value !== null && week.includes(value);
        return (
          <View
            key={w}
            style={[
              styles.row,
              styles.week,
              holds && { backgroundColor: colors.accentMuted },
            ]}
          >
            {week.map((d, i) => {
              if (!d) return <View key={i} style={styles.flex} />;
              const on = !wholeWeek && d === value;
              const future = d > today;
              const marked = !!marks?.days.has(d);
              const ink = on
                ? "onAccent"
                : future
                  ? "textTertiary"
                  : d === today || holds
                    ? "accent"
                    : "text";
              return (
                <Pressable
                  key={d}
                  accessibilityRole="button"
                  accessibilityLabel={`${dateLabel(d, today)}${marked ? `, ${marks!.label}` : ""}`}
                  accessibilityState={{
                    selected: on || holds,
                    disabled: future,
                  }}
                  disabled={future}
                  onPress={() => onPick(d)}
                  style={({ pressed }) => [
                    styles.cell,
                    { opacity: future ? 0.4 : pressed ? 0.6 : 1 },
                  ]}
                >
                  {/* Keyed: Android drops the rounding when a view gains its fill in place. The dot is only drawn when needed for the same reason. */}
                  <View
                    key={on ? "on" : "off"}
                    style={[
                      styles.disc,
                      on && { backgroundColor: colors.accent },
                    ]}
                  >
                    <AppText
                      variant={on || d === today ? "bodyStrong" : "body"}
                      color={ink}
                      numeric
                      maxFontSizeMultiplier={1.3}
                    >
                      {Number(d.slice(8))}
                    </AppText>
                    {marked ? (
                      <View
                        style={[
                          styles.dot,
                          {
                            backgroundColor: on
                              ? colors.onAccent
                              : colors[marks!.color],
                          },
                        ]}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

const DISC = 42;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center" },
  week: { borderRadius: Radius.pill },
  cell: {
    flex: 1,
    height: TouchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    position: "absolute",
    bottom: 4,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
