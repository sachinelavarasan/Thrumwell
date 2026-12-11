import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import { useHealthOwnership } from '@/database/profiles-context';
import { settingsKeys } from '@/features/settings/use-settings';
import {
  grantedRecordTypes,
  healthAvailability,
  requestHealthPermissions,
  syncHealthConnect,
  type HealthRecordType,
} from '@/services/health/health-connect';

export const healthKeys = {
  root: ['health'] as const,
  status: ['health', 'status'] as const,
  summary: ['health', 'summary'] as const,
};

export interface HealthStatus {
  availability: Awaited<ReturnType<typeof healthAvailability>>;
  granted: Set<HealthRecordType>;
}

export function useHealthStatus() {
  return useQuery({
    queryKey: healthKeys.status,
    queryFn: async (): Promise<HealthStatus> => {
      const availability = await healthAvailability();
      const granted =
        availability === 'available'
          ? await grantedRecordTypes().catch(() => new Set<HealthRecordType>())
          : new Set<HealthRecordType>();
      return { availability, granted };
    },
    staleTime: 0,
  });
}

export function useHealthSummary() {
  const { health } = useRepositories();
  return useQuery({ queryKey: healthKeys.summary, queryFn: () => health.summary() });
}

/** Everything an import can change. */
function useInvalidateImported() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [healthKeys.root, settingsKeys.all, ['activity'], ['workouts'], ['reports'], ['exercises']].map((queryKey) =>
        qc.invalidateQueries({ queryKey }),
      ),
    );
}

export function useHealthSync() {
  const repos = useRepositories();
  const invalidate = useInvalidateImported();
  return useMutation({
    mutationFn: async () => {
      const kg = repos.profile.currentWeightKg() ?? repos.settings.get('defaultBodyweightKg');
      return syncHealthConnect(repos, { bodyweightKg: kg });
    },
    onSettled: invalidate,
  });
}

/**
 * Ask for permissions; on any grant, turn import on, make this account the
 * phone's Health Connect importer, and run a first sync.
 */
export function useConnectHealth() {
  const repos = useRepositories();
  const invalidate = useInvalidateImported();
  const { claim } = useHealthOwnership();
  return useMutation({
    mutationFn: async () => {
      const granted = await requestHealthPermissions();
      if (granted.size === 0) return { granted, synced: null };
      repos.settings.set('healthConnectEnabled', true);
      claim();
      const kg = repos.profile.currentWeightKg() ?? repos.settings.get('defaultBodyweightKg');
      const synced = await syncHealthConnect(repos, { bodyweightKg: kg });
      return { granted, synced };
    },
    onSettled: invalidate,
  });
}

/** Stop syncing. Imported data stays (plan §13); revoking is done in Health Connect. */
export function useDisconnectHealth() {
  const { settings } = useRepositories();
  const invalidate = useInvalidateImported();
  const { release } = useHealthOwnership();
  return useMutation({
    mutationFn: async () => {
      settings.set('healthConnectEnabled', false);
      release();
    },
    onSettled: invalidate,
  });
}

export function useRemoveImportedHealthData() {
  const { health, settings } = useRepositories();
  const invalidate = useInvalidateImported();
  return useMutation({
    mutationFn: async () => {
      health.removeAll();
      settings.set('healthLastSyncAt', 0);
    },
    onSettled: invalidate,
  });
}
