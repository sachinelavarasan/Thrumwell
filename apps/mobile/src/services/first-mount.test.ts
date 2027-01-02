import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { createElement } from 'react';

import { redirectSystemPath } from '@/app/+native-intent';

import { MountSignal } from './first-mount';

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

it('holds the opening link until the app has mounted, and later links not at all', async () => {
  const opened = jest.fn();
  void redirectSystemPath({ path: 'thrumwell://food', initial: true }).then(opened);
  expect(await redirectSystemPath({ path: 'thrumwell://track', initial: false })).toBe('thrumwell://track');
  expect(opened).not.toHaveBeenCalled();

  render(createElement(MountSignal));
  await Promise.resolve();
  await jest.advanceTimersByTimeAsync(0);
  expect(opened).toHaveBeenCalledWith('thrumwell://food');
});
