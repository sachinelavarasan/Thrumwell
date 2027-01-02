import type { WeightUnit, WorkoutDetail } from '@thrumwell/db';
import { estimateStrengthCalories } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ConfirmationDialog,
  ErrorState,
  ErrorToast,
  Icon,
  IconButton,
  InputField,
  LoadingState,
  Surface,
  showToast,
} from '@/components/ui';
import { DateSelector } from '@/features/calendar/date-selector';
import { useRepositories } from '@/database/context';
import { eatenAtFor, parsePositive, todayLocal } from '@/features/food/format';
import { useSettings } from '@/features/settings/use-settings';
import { AlarmTip } from '@/features/workouts/alarm-access';
import { ExercisePicker } from '@/features/workouts/components';
import { blocksFromWorkout, draftToSets, emptySet, newBlock, type DraftBlock, type DraftSet } from '@/features/workouts/format';
import {
  blockSuggestion,
  DEFAULT_REST_SEC,
  doneBlocks,
  lastSetsText,
  liveMinutes,
  nextSet,
  planText,
  startWorkout,
  suggestionText,
  type LiveWorkout,
  type Rest,
} from '@/features/workouts/live';
import { useSaveStrength, useWorkout } from '@/features/workouts/queries';
import { RestBar } from '@/features/workouts/rest-bar';
import { useReadLive, useStoreLive } from '@/features/workouts/routine-queries';
import { useCurrentWeightKg } from '@/features/profile/queries';
import { goBackOr } from '@/lib/navigation';
import { cancelRestOver } from '@/services/notifications/rest-timer';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, TouchTarget } from '@/theme/tokens';

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default function StrengthWorkoutScreen() {
  const params = useLocalSearchParams<{ id?: string; date?: string; routineId?: string; live?: string }>();
  const id = typeof params.id === 'string' && params.id ? params.id : undefined;
  const settings = useSettings();
  const weight = useCurrentWeightKg();
  const existing = useWorkout(id ?? '');
  const loading = !settings.data || weight.data === undefined || (id != null && existing.data === undefined);
  const today = todayLocal();
  const initialDate = isDate(params.date) && params.date <= today ? params.date : today;

  const [footer, setFooter] = useState<ReactNode>(null);
  const isLive = !id && Boolean(params.routineId || params.live);

  return (
    <ScreenContainer footer={footer}>
      <StackHeader title={id ? 'Edit strength workout' : 'Strength workout'} />
      {loading ? (
        <LoadingState />
      ) : id && (!existing.data || existing.data.type !== 'strength') ? (
        <ErrorState title="Workout not found" message="It may have been deleted." />
      ) : isLive ? (
        <LiveForm
          unit={settings.data!.weightUnit}
          bodyweightKg={weight.data!}
          routineId={params.routineId}
          fresh={params.live === 'new'}
          setFooter={setFooter}
        />
      ) : (
        <StrengthForm
          unit={settings.data!.weightUnit}
          bodyweightKg={weight.data!}
          existing={id ? existing.data! : null}
          initialDate={existing.data?.localDate ?? initialDate}
        />
      )}
    </ScreenContainer>
  );
}

/**
 * A workout being done now. An unfinished one is always picked up again: the
 * screens that start a new one clear it first, after asking.
 */
function LiveForm({
  unit,
  bodyweightKg,
  routineId,
  fresh,
  setFooter,
}: {
  unit: WeightUnit;
  bodyweightKg: number;
  routineId?: string;
  fresh: boolean;
  setFooter: (node: ReactNode) => void;
}) {
  const { workouts, routines } = useRepositories();
  const read = useReadLive();
  const [live] = useState(() => {
    const unfinished = read();
    if (unfinished) return unfinished;
    const routine = routineId ? routines.get(routineId) : null;
    return routine || fresh ? startWorkout(routine, (id) => workouts.lastSets(id), unit, Date.now()) : null;
  });
  if (!live) {
    return routineId ? (
      <ErrorState title="Routine not found" message="It may have been deleted." />
    ) : (
      <ErrorState title="No workout in progress" message="It was finished or discarded." />
    );
  }
  return (
    <StrengthForm
      unit={unit}
      bodyweightKg={bodyweightKg}
      existing={null}
      initialDate={todayLocal()}
      live={live}
      setFooter={setFooter}
    />
  );
}

function DoneTick({ label, done, onPress }: { label: string; done: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: done }}
      onPress={onPress}
      hitSlop={4}
      style={styles.tick}>
      <Icon name={done ? 'check-circle' : 'checkbox-blank-circle-outline'} size={28} color={done ? 'accent' : 'textTertiary'} />
    </Pressable>
  );
}

function SetInput({
  label,
  value,
  onChange,
  width,
}: {
  label: string;
  value: string;
  onChange: (t: string) => void;
  width: number;
}) {
  const { colors } = useTheme();
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      keyboardType="decimal-pad"
      selectTextOnFocus
      placeholder="—"
      placeholderTextColor={colors.textTertiary}
      selectionColor={colors.accent}
      style={[styles.setInput, { width, color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
    />
  );
}

function StrengthForm({
  unit,
  bodyweightKg,
  existing,
  initialDate,
  live,
  setFooter,
}: {
  unit: WeightUnit;
  bodyweightKg: number;
  existing: WorkoutDetail | null;
  initialDate: string;
  /** Set when the workout is being done now, to start from. */
  live?: LiveWorkout;
  setFooter?: (node: ReactNode) => void;
}) {
  const { workouts } = useRepositories();
  const save = useSaveStrength();
  const [date, setDate] = useState(initialDate);
  const [blocks, setBlocks] = useState<DraftBlock[]>(() => (existing ? blocksFromWorkout(existing, unit) : (live?.blocks ?? [])));
  const [title, setTitle] = useState(existing?.title ?? live?.title ?? '');
  const [duration, setDuration] = useState(existing?.durationMin ? String(existing.durationMin) : (live?.duration ?? ''));
  const [notes, setNotes] = useState(existing?.notes ?? live?.notes ?? '');
  const [picking, setPicking] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [lastDoneAt, setLastDoneAt] = useState(live?.lastDoneAt ?? null);
  const [rest, setRest] = useState<Rest | null>(live?.rest ?? null);
  /** A tick that was refused: which set, and why. */
  const [refused, setRefused] = useState<{ key: string; error: string } | null>(null);
  const [asking, setAsking] = useState<'finish' | 'discard' | null>(null);
  const storeLive = useStoreLive();
  const finished = useRef(false);

  // Keep the stored copy current, so closing the app mid-workout loses nothing.
  useEffect(() => {
    if (!live || finished.current) return;
    storeLive({ ...live, unit, title, blocks, duration, notes, lastDoneAt, rest });
  }, [live, storeLive, unit, title, blocks, duration, notes, lastDoneAt, rest]);
  const endLive = useCallback(() => {
    finished.current = true;
    void cancelRestOver();
    storeLive(null);
  }, [storeLive]);

  const upNext = live ? nextSet(blocks) : null;
  const nextText = upNext ? `Next: ${upNext.name}, set ${upNext.index + 1}` : 'That was the last set';
  useEffect(() => {
    setFooter?.(rest ? <RestBar rest={rest} next={nextText} onChange={setRest} /> : null);
  }, [setFooter, rest, nextText]);

  const parsed = draftToSets(live ? doneBlocks(blocks) : blocks, unit);
  const unticked = live ? blocks.reduce((n, b) => n + b.sets.filter((s) => !s.done).length, 0) : 0;
  const timedMin = live ? liveMinutes({ startedAt: live.startedAt, lastDoneAt }) : null;
  const durationMin = duration.trim() === '' ? timedMin : parsePositive(duration);
  const durationError =
    duration.trim() !== '' && (durationMin == null || durationMin > 1440 || !Number.isInteger(durationMin))
      ? 'Enter whole minutes (1–1440)'
      : undefined;
  const estimate = estimateStrengthCalories(
    parsed.exercises.map((e) => ({ sets: e.sets.map((s) => ({ reps: s.reps ?? 0, weightKg: s.weightKg ?? 0 })) })),
    bodyweightKg,
    durationMin,
  );
  const hasErrors = Object.keys(parsed.errors).length > 0 || durationError != null;
  const formError = submitted && parsed.setCount === 0 ? (live ? 'Tick the sets you did first.' : 'Add an exercise with at least one set of reps.') : null;

  const updateBlock = (key: string, fn: (b: DraftBlock) => DraftBlock) =>
    setBlocks((bs) => bs.map((b) => (b.key === key ? fn(b) : b)));
  const updateSet = (blockKey: string, setKey: string, field: 'reps' | 'weight' | 'rest', value: string) =>
    updateBlock(blockKey, (b) => ({ ...b, sets: b.sets.map((s) => (s.key === setKey ? { ...s, [field]: value } : s)) }));

  const toggleDone = (b: DraftBlock, s: DraftSet) => {
    const set = (done: boolean) =>
      updateBlock(b.key, (x) => ({ ...x, sets: x.sets.map((y) => (y.key === s.key ? { ...y, done } : y)) }));
    setRefused(null);
    if (s.done) {
      set(false);
      void cancelRestOver();
      setRest(null);
      return;
    }
    const check = draftToSets([{ ...b, sets: [s] }], unit);
    if (check.setCount === 0) {
      setRefused({ key: s.key, error: check.errors[s.key] ?? 'Enter reps' });
      return;
    }
    set(true);
    const now = Date.now();
    setLastDoneAt(now);
    const sec = s.rest.trim() === '' ? DEFAULT_REST_SEC : (check.exercises[0]!.sets[0]!.restSec ?? 0);
    if (sec > 0 && unticked > 1) setRest({ endsAt: now + sec * 1000, totalSec: sec });
    else {
      void cancelRestOver();
      setRest(null);
    }
  };

  const submit = () => {
    setSubmitted(true);
    if (hasErrors || parsed.setCount === 0) return;
    if (unticked > 0) setAsking('finish');
    else store();
  };

  const store = () => {
    finished.current = live != null;
    const startedAt = live ? live.startedAt : existing && existing.localDate === date ? existing.startedAt : eatenAtFor(date);
    save.mutate(
      {
        id: existing?.id,
        input: { startedAt, title, durationMin, notes, exercises: parsed.exercises, bodyweightKg },
        live,
      },
      {
        onError: () => {
          finished.current = false;
        },
        onSuccess: (id) => {
          showToast({ type: 'success', text1: existing ? 'Workout updated' : 'Workout saved' });
          if (live) endLive();
          if (existing) goBackOr({ pathname: '/workout/[workoutId]', params: { workoutId: id } });
          else router.replace({ pathname: '/workout/[workoutId]', params: { workoutId: id, saved: '1' } });
        },
      },
    );
  };

  return (
    <>
      {live ? (
        <>
          <AppText variant="bodySecondary">
            Started {new Date(live.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}. Tick each set when it’s
            done to start the rest timer.
          </AppText>
          <AlarmTip />
        </>
      ) : (
        <DateSelector value={date} onChange={setDate} />
      )}

      {blocks.map((b) => (
        <Surface key={b.key} style={styles.block}>
          <View style={styles.blockHeader}>
            <AppText variant="h3" style={styles.flex}>
              {b.name}
            </AppText>
            <IconButton
              icon="close"
              label={`Remove ${b.name}`}
              onPress={() => setBlocks((bs) => bs.filter((x) => x.key !== b.key))}
            />
          </View>
          <BlockNotes
            block={b}
            unit={unit}
            onUse={(weight, reps) =>
              updateBlock(b.key, (x) => ({ ...x, sets: x.sets.map((s) => (s.done ? s : { ...s, weight, reps })) }))
            }
          />
          <View style={styles.setRow}>
            <AppText variant="caption" style={styles.setLabel}>
              Set
            </AppText>
            <AppText variant="caption" style={styles.colReps}>
              Reps
            </AppText>
            <AppText variant="caption" style={styles.colWeight}>
              {unit}
            </AppText>
            {live ? null : (
              <AppText variant="caption" style={styles.colRest}>
                Rest s
              </AppText>
            )}
          </View>
          {b.sets.map((s, i) => (
            <View key={s.key}>
              <View style={styles.setRow}>
                <AppText variant="bodyStrong" numeric style={styles.setLabel}>
                  {i + 1}
                </AppText>
                <SetInput
                  label={`${b.name} set ${i + 1} reps`}
                  value={s.reps}
                  onChange={(t) => updateSet(b.key, s.key, 'reps', t)}
                  width={64}
                />
                <SetInput
                  label={`${b.name} set ${i + 1} weight (${unit})`}
                  value={s.weight}
                  onChange={(t) => updateSet(b.key, s.key, 'weight', t)}
                  width={84}
                />
                {live ? (
                  <DoneTick label={`${b.name} set ${i + 1} done`} done={s.done ?? false} onPress={() => toggleDone(b, s)} />
                ) : (
                  <SetInput
                    label={`${b.name} set ${i + 1} rest (seconds)`}
                    value={s.rest}
                    onChange={(t) => updateSet(b.key, s.key, 'rest', t)}
                    width={64}
                  />
                )}
                {b.sets.length > 1 ? (
                  <IconButton
                    icon="minus-circle-outline"
                    label={`Remove ${b.name} set ${i + 1}`}
                    color="textSecondary"
                    onPress={() => updateBlock(b.key, (x) => ({ ...x, sets: x.sets.filter((y) => y.key !== s.key) }))}
                  />
                ) : null}
              </View>
              {refused?.key === s.key || (submitted && parsed.errors[s.key]) ? (
                <AppText variant="caption" color="negative">
                  Set {i + 1}: {parsed.errors[s.key] ?? refused?.error}
                </AppText>
              ) : null}
            </View>
          ))}
          <Button
            label="Add set"
            icon="plus"
            variant="ghost"
            onPress={() =>
              updateBlock(b.key, (x) => {
                const last = x.sets[x.sets.length - 1];
                return {
                  ...x,
                  sets: [...x.sets, emptySet(last ? { reps: last.reps, weight: last.weight, rest: last.rest } : {})],
                };
              })
            }
          />
        </Surface>
      ))}

      <Button label="Add exercise" icon="plus" variant="secondary" onPress={() => setPicking(true)} fullWidth />
      <AppText variant="caption">Leave weight empty for bodyweight exercises. {live ? 'Only ticked sets are saved.' : 'Blank sets are ignored.'}</AppText>

      <InputField
        label="Duration (optional)"
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        suffix="min"
        error={durationError}
        placeholder={timedMin ? String(timedMin) : undefined}
        hint={live ? 'Left empty, it’s the time up to your last ticked set.' : undefined}
      />
      <InputField label="Title (optional)" value={title} onChangeText={setTitle} maxLength={80} placeholder="e.g. Push day" />
      <InputField label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={1000} multiline />

      <Surface muted>
        <AppText variant="bodyStrong" accessibilityLabel={estimate.kcal > 0 ? `Estimated ${estimate.kcal} kilocalories burned` : undefined}>
          {estimate.kcal > 0 ? `≈ ${estimate.kcal.toLocaleString('en-US')} kcal (estimate)` : live ? 'Tick sets to see the estimated burn' : 'Add sets to see the estimated burn'}
        </AppText>
        <AppText variant="caption">
          Based on {Math.round(bodyweightKg * 10) / 10} kg body weight, your sets and{' '}
          {durationMin ? 'the duration' : 'about 3 min per set'}. This isn’t added to your food budget.
        </AppText>
      </Surface>

      {formError ? (
        <AppText variant="bodySecondary" color="negative">
          {formError}
        </AppText>
      ) : null}
      {save.isError ? <ErrorToast title="Couldn't save the workout" message="Nothing was saved. Try again." /> : null}
      <Button label={existing ? 'Save changes' : live ? 'Finish workout' : 'Save workout'} onPress={submit} loading={save.isPending} fullWidth />
      {live ? <Button label="Discard workout" variant="danger" onPress={() => setAsking('discard')} fullWidth /> : null}
      <ConfirmationDialog
        visible={asking === 'finish'}
        title="Finish workout?"
        message={`${unticked === 1 ? '1 set isn’t ticked and won’t be saved.' : `${unticked} sets aren’t ticked and won’t be saved.`}`}
        confirmLabel="Finish"
        cancelLabel="Keep going"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          store();
        }}
      />
      <ConfirmationDialog
        visible={asking === 'discard'}
        title="Discard this workout?"
        message="Nothing from it is saved. This can't be undone."
        confirmLabel="Discard"
        cancelLabel="Keep going"
        destructive
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          endLive();
          goBackOr('/activity');
        }}
      />

      <ExercisePicker
        visible={picking}
        kind="strength"
        onClose={() => setPicking(false)}
        onPick={(e) => {
          setPicking(false);
          setBlocks((bs) => [...bs, newBlock(e, workouts.lastSets(e.id, existing?.id), unit)]);
        }}
      />
    </>
  );
}

/** Under the exercise name: the routine's target, the last session, and what to try now. */
function BlockNotes({
  block,
  unit,
  onUse,
}: {
  block: DraftBlock;
  unit: WeightUnit;
  onUse: (weight: string, reps: string) => void;
}) {
  const last = lastSetsText(block.last ?? [], unit);
  const suggestion = blockSuggestion(block, unit);
  const { plan } = block;
  const weight = suggestion?.kind === 'increase' && suggestion.weight !== null ? String(suggestion.weight) : null;
  if (!plan && !last) return null;
  return (
    <View style={styles.notes}>
      {plan ? <AppText variant="bodySecondary">Target: {planText(plan)}</AppText> : null}
      {last ? <AppText variant="bodySecondary">Last time: {last}</AppText> : null}
      {plan && suggestion ? <AppText variant="bodySecondary">{suggestionText(suggestion, plan, unit)}</AppText> : null}
      {plan && weight && block.sets.some((s) => !s.done && s.weight !== weight) ? (
        <Button label={`Use ${weight} ${unit}`} variant="ghost" onPress={() => onUse(weight, String(plan.repsMin))} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notes: { gap: 2 },
  tick: { width: TouchTarget, height: TouchTarget, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  block: { gap: Space.sm },
  blockHeader: { flexDirection: 'row', alignItems: 'center' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  setLabel: { width: 28 },
  colReps: { width: 64 },
  colWeight: { width: 84 },
  colRest: { width: 64 },
  setInput: {
    height: 44,
    borderWidth: 1,
    borderRadius: Radius.md,
    // Not centred: Android then keeps a drag that starts on the field, and the page doesn't scroll.
    paddingHorizontal: Space.md,
    fontSize: 16,
  },
});
