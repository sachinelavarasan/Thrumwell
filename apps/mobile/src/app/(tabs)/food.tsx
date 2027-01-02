import type { FoodRecord, MealType } from '@thrumwell/db';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useDeferredValue, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  LogoTile,
  Reveal,
  SearchInput,
  SegmentedControl,
  showToast,
} from '@/components/ui';
import { DayPicker } from '@/features/calendar/day-picker';
import { LogTiles } from '@/features/food/components';
import { DayTotals, MealCard } from '@/features/food/diary';
import { dateLabel, MEAL_LABELS, todayLocal } from '@/features/food/format';
import { FoodLibrary, SavedMeals, SearchResults } from '@/features/food/library';
import { useCopyMeal, useDay, useTemplates } from '@/features/food/queries';
import { useDayGoal } from '@/features/goals/day-targets';
import { nextMealToLog } from '@/features/today/suggestions';
import { canSpeak } from '@/services/speech';
import { Space } from '@/theme/tokens';

type Section = 'diary' | 'foods' | 'meals';
const SECTIONS: { value: Section; label: string }[] = [
  { value: 'diary', label: 'Diary' },
  { value: 'foods', label: 'Foods' },
  { value: 'meals', label: 'Meals' },
];
const isSection = (v: unknown): v is Section => SECTIONS.some((s) => s.value === v);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (d: string | undefined, today: string) => (d && DATE_RE.test(d) && d <= today ? d : null);

export default function FoodScreen() {
  const today = todayLocal();
  // This screen's own params: the global router isn't ready when the app opens straight on a link.
  const navigation = useNavigation<{ setParams: (p: { date?: string; tab?: string }) => void }>();
  const params = useLocalSearchParams<{ date?: string; tab?: string }>();
  const [date, setDate] = useState(validDate(params.date, today) ?? today);
  const [section, setSection] = useState<Section>(isSection(params.tab) ? params.tab : 'diary');
  // Other screens open a given day or section: follow new params, then clear them so the same link works again.
  const asked = `${params.date ?? ''}|${params.tab ?? ''}`;
  const [seen, setSeen] = useState(asked);
  if (asked !== seen) {
    setSeen(asked);
    const requested = validDate(params.date, today);
    if (requested) setDate(requested);
    if (isSection(params.tab)) setSection(params.tab);
  }
  useEffect(() => {
    if (params.date || params.tab) navigation.setParams({ date: undefined, tab: undefined });
  }, [navigation, params.date, params.tab]);

  return (
    <ScreenContainer page={section}>
      <ScreenHeader title="Food" right={<LogoTile />} />
      <SegmentedControl value={section} options={SECTIONS} onChange={setSection} accessibilityLabel="Food section" />
      {section !== 'diary' && date !== today ? (
        <AppText variant="bodySecondary" align="center">
          Adding to {dateLabel(date)}, the day open in your diary.
        </AppText>
      ) : null}
      {section === 'diary' ? (
        <Diary date={date} today={today} onDate={setDate} />
      ) : section === 'foods' ? (
        <Foods date={date} />
      ) : (
        <Meals date={date} onDiary={() => setSection('diary')} />
      )}
    </ScreenContainer>
  );
}

function Diary({ date, today, onDate }: { date: string; today: string; onDate: (localDate: string) => void }) {
  const day = useDay(date);
  const goal = useDayGoal(date);
  const copy = useCopyMeal();

  const nextMeal = date === today && day.data ? nextMealToLog(day.data.meals, new Date().getHours()) : null;

  const logParams = { date, ...(nextMeal ? { meal: nextMeal } : {}) };

  const addTo = (mealType: MealType) => router.push({ pathname: '/food/add', params: { meal: mealType, date } });

  const copyToToday = (mealType: MealType) =>
    copy.mutate(
      { from: { localDate: date, mealType }, to: { localDate: today, mealType } },
      {
        onSuccess: () => showToast({ type: 'success', text1: `${MEAL_LABELS[mealType]} copied to today` }),
        onError: () => showToast({ type: 'error', text1: `Couldn’t copy ${MEAL_LABELS[mealType].toLowerCase()}`, text2: 'Try again.' }),
      },
    );

  return (
    <>
      <DayPicker date={date} today={today} onChange={onDate} />
      {day.isError ? (
        <ErrorState title="Couldn't load your diary" message="Your entries are safe on this device. Try again." />
      ) : !day.data ? (
        <LoadingState />
      ) : (
        <>
          <Reveal index={1}>
            <DayTotals totals={day.data.totals} goal={goal.data} dayKind={goal.kind} unknownTarget={goal.unknown} />
          </Reveal>
          <Reveal index={2}>
            <LogTiles
              actions={[
                {
                  label: 'Snap meal',
                  icon: 'camera-outline',
                  onPress: () => router.push({ pathname: '/analyze', params: logParams }),
                },
                ...(canSpeak
                  ? [
                      {
                        label: 'Speak',
                        spoken: 'Add food by voice',
                        icon: 'microphone-outline' as const,
                        onPress: () => router.push({ pathname: '/food/add', params: { ...logParams, voice: '1' } }),
                      },
                    ]
                  : []),
                {
                  label: 'Barcode',
                  icon: 'barcode-scan',
                  onPress: () => router.push({ pathname: '/analyze/barcode', params: logParams }),
                },
                { label: 'Search', icon: 'magnify', onPress: () => router.push({ pathname: '/food/add', params: logParams }) },
              ]}
            />
          </Reveal>
          <Reveal index={3}>
            <View style={styles.meals}>
              {day.data.meals.map((meal) => (
                <MealCard
                  key={meal.mealType}
                  meal={meal}
                  onAdd={() => addTo(meal.mealType)}
                  onPressItem={(item) => router.push({ pathname: '/food/item/[itemId]', params: { itemId: item.id } })}
                  onCopyToToday={date < today ? () => copyToToday(meal.mealType) : undefined}
                  onSaveAsMeal={() => router.push({ pathname: '/food/save-meal', params: { meal: meal.mealType, date } })}
                />
              ))}
            </View>
          </Reveal>
        </>
      )}
    </>
  );
}

function Foods({ date }: { date: string }) {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const create = () => router.push({ pathname: '/food/custom', params: { date, name: query.trim() } });
  const openFood = (food: FoodRecord) => router.push({ pathname: '/food/[foodId]', params: { foodId: food.id, date } });
  return (
    <>
      <SearchInput value={query} onChangeText={setQuery} placeholder="Search foods" label="Search foods" />
      {deferred.trim() ? (
        <SearchResults query={deferred} onOpen={openFood} onCreate={create} />
      ) : (
        <FoodLibrary
          onOpenFood={openFood}
          onOpenProduct={(p) => router.push({ pathname: '/food/product/[productId]', params: { productId: p.id, date } })}
        />
      )}
      <Button label="Create custom food" icon="plus" variant="secondary" onPress={create} fullWidth />
    </>
  );
}

function Meals({ date, onDiary }: { date: string; onDiary: () => void }) {
  const meals = useTemplates();
  if (meals.isError)
    return <ErrorState title="Couldn't load your saved meals" message="They are safe on this device. Try again." />;
  if (!meals.data) return <LoadingState />;
  if (meals.data.length === 0) {
    return (
      <EmptyState
        icon="bookmark-outline"
        title="No saved meals yet"
        message="Eat the same thing often? In your diary, tap Save as meal under a logged meal, then log it again from here."
        actionLabel="Open diary"
        onAction={onDiary}
      />
    );
  }
  return (
    <SavedMeals
      meals={meals.data}
      onOpen={(t) => router.push({ pathname: '/food/template/[templateId]', params: { templateId: t.id, date } })}
    />
  );
}

const styles = StyleSheet.create({ meals: { gap: Space.md } });
