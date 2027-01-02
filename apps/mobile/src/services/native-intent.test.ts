import { beforeEach, expect, it, jest } from '@jest/globals';

import { redirectSystemPath } from '@/app/+native-intent';

import { takeHeldLink } from './held-link';

let mockFresh = true;
jest.mock('./first-mount', () => ({ firstMount: async () => {} }));
jest.mock('./today-widget', () => ({
  takeLaunchLink: () => {
    const was = mockFresh;
    mockFresh = false;
    return was;
  },
}));

const link = 'thrumwell://food/add';
beforeEach(() => {
  mockFresh = true;
  takeHeldLink();
});

it('opens Add food from the widget once, not again when the app restarts', async () => {
  expect(await redirectSystemPath({ path: link, initial: true })).toBe(link);
  expect(takeHeldLink()).toBe('/food/add');
  expect(await redirectSystemPath({ path: link, initial: true })).toBe('/');
  expect(takeHeldLink()).toBeNull();
});

it('always follows a link tapped while the app runs', async () => {
  mockFresh = false;
  expect(await redirectSystemPath({ path: link, initial: false })).toBe(link);
  expect(takeHeldLink()).toBe('/food/add');
});
