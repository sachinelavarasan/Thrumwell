import type { MeasurementInput } from '@thrumwell/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import { profileKeys } from '@/features/profile/queries';

/**
 * Everything body-related lives under ['body'] (weigh-ins and measurements);
 * report rows under ['reports'] and are refreshed by diary/workout changes
 * through the shared roots below.
 */
export const progressKeys = {
  /** Under the workouts root, so saving or deleting a workout refreshes it. */
  milestones: ['workouts', 'milestones'] as const,
  body: ['body'] as const,
  weighIns: (from: string, to: string) => ['body', 'weigh-ins', from, to] as const,
  weighIn: (id: string) => ['body', 'weigh-in', id] as const,
  measurements: ['body', 'measurements'] as const,
  measurement: (id: string) => ['body', 'measurement', id] as const,
  reports: ['reports'] as const,
  days: (from: string, to: string) => ['reports', 'days', from, to] as const,
  records: (from: string, to: string) => ['workouts', 'records-between', from, to] as const,
};

/** Weigh-ins in [from, to]; from '' = all time. */
export function useWeighIns(from: string, to: string) {
  const { body } = useRepositories();
  return useQuery({ queryKey: progressKeys.weighIns(from, to), queryFn: () => body.between(from || '0000-00-00', to) });
}

export function useWeighIn(id: string) {
  const { body } = useRepositories();
  return useQuery({ queryKey: progressKeys.weighIn(id), queryFn: () => body.get(id) });
}

export function useMeasurements() {
  const { body } = useRepositories();
  return useQuery({ queryKey: progressKeys.measurements, queryFn: () => body.measurements() });
}

export function useMeasurement(id: string) {
  const { body } = useRepositories();
  return useQuery({ queryKey: progressKeys.measurement(id), queryFn: () => body.getMeasurement(id) });
}

export function useWorkoutMilestones() {
  const { reports } = useRepositories();
  return useQuery({ queryKey: progressKeys.milestones, queryFn: () => reports.milestones() });
}

/** Report rows. Not cached across edits: staleTime 0 so returning to a report refreshes it. */
export function useReportDays(from: string, to: string) {
  const { reports } = useRepositories();
  return useQuery({ queryKey: progressKeys.days(from, to), queryFn: () => reports.days(from, to), staleTime: 0 });
}

export function useRecordsBetween(from: string, to: string) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: progressKeys.records(from, to), queryFn: () => workouts.recordsBetween(from, to) });
}

function useInvalidateBody() {
  const qc = useQueryClient();
  return () =>
    Promise.all([qc.invalidateQueries({ queryKey: progressKeys.body }), qc.invalidateQueries({ queryKey: profileKeys.root })]);
}

export function useUpdateWeight() {
  const { body } = useRepositories();
  const invalidate = useInvalidateBody();
  return useMutation({
    mutationFn: async ({ id, ...v }: { id: string; weightKg: number; measuredAt: number; note?: string | null }) =>
      body.updateWeight(id, v),
    onSuccess: invalidate,
  });
}

export function useDeleteWeight() {
  const { body } = useRepositories();
  const invalidate = useInvalidateBody();
  return useMutation({ mutationFn: async (id: string) => body.delete(id), onSuccess: invalidate });
}

export function useSaveMeasurement() {
  const { body } = useRepositories();
  const invalidate = useInvalidateBody();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: MeasurementInput }) => body.saveMeasurement(input, id),
    onSuccess: invalidate,
  });
}

export function useDeleteMeasurement() {
  const { body } = useRepositories();
  const invalidate = useInvalidateBody();
  return useMutation({ mutationFn: async (id: string) => body.deleteMeasurement(id), onSuccess: invalidate });
}
