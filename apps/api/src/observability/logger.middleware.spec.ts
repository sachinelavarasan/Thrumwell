import { clientName } from './logger.middleware.js';

it('logs only the app name format, never other text a caller sends', () => {
  expect(clientName('android/2.0.0')).toBe('android/2.0.0');
  for (const bad of [undefined, '', 'curl', 'android/2.0.0\nGET /fake 200', ['android/2.0.0']]) expect(clientName(bad)).toBe('other');
});
