import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createProfileEntry, loadProfilesState, saveProfilesState } from '@/database/profiles';
import { clearAllData } from '@/services/backup/backup-service';
import { resetFileSystem } from '@/test/mocks/expo-file-system';
import { mockNet } from '@/test/network-mocks';
import { createTestDatabase } from '@/test/render';

jest.mock('@/services/ai/token', () => require('@/test/network-mocks').tokenMock);

describe('erase all data', () => {
  beforeEach(() => {
    resetFileSystem();
    mockNet.token = 'shared-token';
  });

  it('keeps the AI token other accounts on this phone still use', async () => {
    saveProfilesState(createProfileEntry(loadProfilesState(), 'Arun', 'arun').state);
    const { db, repositories } = createTestDatabase();
    await clearAllData(db, repositories);
    expect(mockNet.token).toBe('shared-token');
  });

  it('removes the AI token when this is the only account', async () => {
    const { db, repositories } = createTestDatabase();
    await clearAllData(db, repositories);
    expect(mockNet.token).toBeNull();
  });
});
