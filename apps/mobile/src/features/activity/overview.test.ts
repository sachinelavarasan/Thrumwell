import { describe, expect, it } from '@jest/globals';

import { trackedSteps } from './overview';

describe('trackedSteps', () => {
  it('reads the steps the tracker saved, and nothing else', () => {
    const t = (notes: string | null, source = 'tracked') => trackedSteps({ notes, source });
    expect(t('Tracked live · 4,950 steps (Health Connect)')).toEqual({ steps: '4,950', partial: false });
    expect(t('Tracked live · 812 steps (while the app was open)')).toEqual({ steps: '812', partial: true });
    expect(t('Tracked live')).toBeNull();
    expect(t(null)).toBeNull();
    expect(t('Tracked live · 4,950 steps', 'manual')).toBeNull();
  });
});
