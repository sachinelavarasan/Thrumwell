// `react-native-reanimated` → this file; `react-native-reanimated/mock` →
// reanimated-impl.ts. They must be different modules: expo-router's test
// mocks call jest.mock('react-native-reanimated', () => require('…/mock')),
// and mapping both names to one file would make that factory read the very
// module it is constructing (an empty object).
export * from './reanimated-impl';
export { default } from './reanimated-impl';
