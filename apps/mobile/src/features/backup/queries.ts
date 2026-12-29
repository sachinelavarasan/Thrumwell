import type { Backup, RestoreMode } from '@thrumwell/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';

import { useDatabase, useRepositories } from '@/database/context';
import { settingsKeys } from '@/features/settings/use-settings';
import {
  applyRestore,
  backupFileName,
  buildBackupText,
  cleanUpPhotos,
  clearAllData,
  csvFiles,
  saveFilesToFolder,
  storageUsage,
} from '@/services/backup/backup-service';

export const storageKeys = { usage: ['storage', 'usage'] as const };

/** Let the pending state paint before CPU-heavy work (encryption, base64). */
const yieldToUi = () => new Promise((r) => setTimeout(r, 30));

export function useStorageUsage() {
  const { db } = useDatabase();
  return useQuery({ queryKey: storageKeys.usage, queryFn: () => storageUsage(db), staleTime: 0 });
}

export function useCreateBackup() {
  const { db, schemaVersion, repositories } = useDatabase();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (opts: { includePhotos: boolean; passphrase?: string }) => {
      const encrypted = !!opts.passphrase;
      // Folder first (user interaction), then the heavy lifting.
      return saveFilesToFolder([
        {
          name: backupFileName(new Date(), encrypted),
          mime: 'application/json',
          get text() {
            return buildBackupText(db, schemaVersion, {
              ...opts,
              ...(Constants.expoConfig?.version ? { appVersion: Constants.expoConfig.version } : {}),
            });
          },
        },
      ]).then(([name]) => name!);
    },
    // Only after the file is written: Profile shows this as the last backup.
    onSuccess: () => {
      repositories.settings.set('lastBackupAt', Date.now());
      return qc.invalidateQueries({ queryKey: settingsKeys.all });
    },
  });
}

export function useExportCsv() {
  const { db } = useDatabase();
  return useMutation({
    mutationFn: async () => {
      const files = csvFiles(db);
      await saveFilesToFolder(files);
      return files.map((f) => ({ name: f.name, rows: f.rows }));
    },
  });
}

export function useCleanUpPhotos() {
  const { db } = useDatabase();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await yieldToUi();
      return cleanUpPhotos(db);
    },
    onSettled: () => qc.invalidateQueries(),
  });
}

export function useRestore() {
  const { db } = useDatabase();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ backup, mode }: { backup: Backup; mode: RestoreMode }) => {
      await yieldToUi();
      return applyRestore(db, backup, mode);
    },
    // Everything may have changed (including onboarding state).
    onSettled: () => qc.invalidateQueries(),
  });
}

export function useClearAllData() {
  const { db } = useDatabase();
  const repos = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => clearAllData(db, repos),
    onSettled: () => qc.resetQueries(),
  });
}
