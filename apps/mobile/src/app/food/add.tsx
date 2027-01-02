import { foodKey, productKey, type FoodRecord, type MealTemplate, type MealType, type ProductRecord } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useDeferredValue, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { Button, IconButton, SearchInput, SectionHeader, SegmentedControl, showToast, Surface } from '@/components/ui';
import { loggedToast } from '@/features/food/logged-toast';
import { dateLabel, defaultMealFor, diaryOn, isMealType, MEAL_LABELS, MEAL_OPTIONS, todayLocal } from '@/features/food/format';
import { MyFoods, PickRow, SavedMeals, SearchResults, type Picker } from '@/features/food/library';
import { useDay, useLogItems, usePreviousMeals, useRecentPortions, useTemplates } from '@/features/food/queries';
import {
  foodPick,
  previousMealPick,
  productPick,
  removeLine,
  repeatChoices,
  setPortion,
  templatePick,
  togglePick,
  trayLines,
  traySource,
  type TrayPick,
} from '@/features/food/tray';
import { TrayBar, TrayReview } from '@/features/food/tray-review';
import { parseSpoken } from '@/features/food/spoken';
import { VoiceSheet } from '@/features/food/voice-sheet';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useRepositories } from '@/database/context';
import { leave } from '@/lib/navigation';
import { canSpeak } from '@/services/speech';

export default function AddFoodScreen() {
  const params = useLocalSearchParams<{ meal?: string; date?: string; voice?: string }>();
  const date = params.date ?? todayLocal();
  const [meal, setMeal] = useState<MealType>(isMealType(params.meal) ? params.meal : defaultMealFor(new Date().getHours()));
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const templates = useTemplates().data;
  const searching = deferred.trim().length > 0;

  const weight = useFoodUnit();
  const portions = useRecentPortions().data;
  const previous = usePreviousMeals(meal, date).data;
  const day = useDay(date).data;
  const [tray, setTray] = useState<TrayPick[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const log = useLogItems();
  // Once something is picked, rows pick too: opening another page would end in the diary and drop the tray.
  const picking = tray.length > 0;

  const picker: Picker = {
    has: (id) => tray.some((p) => p.id === id),
    toggle: (pick) => setTray((t) => togglePick(t, pick)),
    food: (f) => foodPick(f, portions?.get(foodKey(f.id)), weight),
    product: (p) => productPick(p, portions?.get(productKey(p.id)), weight),
    meal: templatePick,
  };

  const openFood = (food: FoodRecord) =>
    picking
      ? picker.toggle(picker.food(food))
      : router.push({ pathname: '/food/[foodId]', params: { foodId: food.id, meal, date } });
  const openTemplate = (t: MealTemplate) =>
    picking
      ? picker.toggle(picker.meal(t))
      : router.push({ pathname: '/food/template/[templateId]', params: { templateId: t.id, meal, date } });
  const openProduct = (p: ProductRecord) =>
    picking
      ? picker.toggle(picker.product(p))
      : router.push({ pathname: '/food/product/[productId]', params: { productId: p.id, meal, date } });

  const mealName = MEAL_LABELS[meal].toLowerCase();
  const repeats = repeatChoices(previous ?? []).map((c) => ({
    pick: previousMealPick(c.meal, c.usual ? `Your usual ${mealName}` : `Last ${mealName}`),
    foods: c.meal.items.map((it) => it.name).join(', '),
  }));
  const repeat = (pick: TrayPick) => {
    if (!picker.has(pick.id)) picker.toggle(pick);
    setReviewing(true);
  };

  const { foods } = useRepositories();
  // From the Speak button: listen straight away.
  const [listening, setListening] = useState(canSpeak && params.voice === '1');
  const [note, setNote] = useState<string | null>(null);
  const closeVoice = useCallback(() => setListening(false), []);
  const heard = (text: string) => {
    setListening(false);
    const spoken = parseSpoken(text, foods.all(), { weight, known: (id) => portions?.has(foodKey(id)) ?? false });
    if (spoken.meal) setMeal(spoken.meal);
    // Ready to search for what wasn't understood.
    setQuery(spoken.unknown[0] ?? '');
    if (spoken.foods.length === 0) {
      setNote(null);
      showToast({
        type: 'error',
        text1: 'No food found',
        text2: `Heard “${text}”. Try the search, or say it another way.`,
      });
      return;
    }
    const picks = spoken.foods.map(({ food, portion }) => {
      const recent = portions?.get(foodKey(food.id));
      return foodPick(food, portion ? [portion, ...(recent ?? []).filter((p) => p.quantity !== portion.quantity || p.unit !== portion.unit)] : recent, weight);
    });
    setTray((t) => [...t.filter((p) => !picks.some((n) => n.id === p.id)), ...picks]);
    setNote(spoken.unknown.length ? `Not found: ${spoken.unknown.join(', ')}. Close this to search for it.` : null);
    setReviewing(true);
  };

  const remove = (key: string) => {
    const next = removeLine(tray, key);
    setTray(next);
    if (next.length === 0) setReviewing(false);
  };
  const logTray = () =>
    log.mutate(
      {
        localDate: date,
        mealType: meal,
        items: trayLines(tray).map((l) => l.item),
        source: traySource(tray),
        templateIds: tray.flatMap((p) => p.templateId ?? []),
      },
      {
        onSuccess: () => {
          loggedToast(meal, date);
          leave(() => router.dismissTo(diaryOn(date)));
        },
      },
    );
  const createCustom = () => router.push({ pathname: '/food/custom', params: { meal, date, name: query.trim() } });

  return (
    <ScreenContainer ripple footer={picking ? <TrayBar tray={tray} onReview={() => setReviewing(true)} /> : null}>
      <StackHeader
        title={`Add food · ${dateLabel(date)}`}
        right={
          picking ? null : (
            <View style={styles.headerActions}>
              <IconButton
                icon="camera-outline"
                label="Analyze a photo"
                onPress={() => router.push({ pathname: '/analyze', params: { meal, date } })}
              />
              <IconButton
                icon="barcode-scan"
                label="Scan a barcode"
                onPress={() => router.push({ pathname: '/analyze/barcode', params: { meal, date } })}
              />
            </View>
          )
        }
      />
      <SegmentedControl value={meal} options={MEAL_OPTIONS} onChange={setMeal} accessibilityLabel="Meal" />
      <SearchInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search foods"
        label="Search foods"
        onSpeak={canSpeak ? () => setListening(true) : undefined}
      />
      {searching ? (
        <SearchResults query={deferred} onOpen={openFood} onCreate={picking ? undefined : createCustom} picker={picker} />
      ) : (
        <>
          {repeats.length ? (
            <View>
              <SectionHeader title="Log again" />
              <Surface padded={false}>
                {repeats.map(({ pick, foods }, i) => (
                  <PickRow
                    key={pick.id}
                    pick={pick}
                    subtitle={foods}
                    picker={picker}
                    onPress={() => repeat(pick)}
                    last={i === repeats.length - 1}
                  />
                ))}
              </Surface>
            </View>
          ) : null}
          {templates?.length ? (
            <View>
              <SectionHeader title="Saved meals" />
              <SavedMeals meals={templates} onOpen={openTemplate} picker={picker} />
            </View>
          ) : null}
          <MyFoods onOpenFood={openFood} onOpenProduct={openProduct} hasMeals={!!templates?.length} picker={picker} />
        </>
      )}
      {picking ? null : <Button label="Create custom food" icon="plus" variant="secondary" onPress={createCustom} fullWidth />}
      <TrayReview
        visible={reviewing}
        tray={tray}
        mealType={meal}
        dayLabel={dateLabel(date)}
        loggedKcal={day?.localDate === date ? (day.meals.find((m) => m.mealType === meal)?.totals.calories ?? 0) : 0}
        saving={log.isPending}
        failed={log.isError}
        note={note}
        onPortion={(key, portion) => setTray((t) => setPortion(t, key, portion))}
        onRemove={remove}
        onClose={() => {
          setReviewing(false);
          setNote(null);
        }}
        onLog={logTray}
      />
      {canSpeak ? <VoiceSheet visible={listening} onClose={closeVoice} onSentence={heard} /> : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row' },
});
