// Reanimated's bundled mock pulls in the native worklets runtime, which can't
// load under Node. This stands in for the surface the app uses (motion.tsx, NutritionRing):
// animations resolve instantly to their final value. Wired via moduleNameMapper (see reanimated.ts)
import { Text, View } from 'react-native';

const identity = <T>(x: T): T => x;

export const createAnimatedComponent = identity;
export const useSharedValue = <T>(initial: T) => ({
  value: initial,
  set(next: T) {
    this.value = next;
  },
});
export const useAnimatedProps = <T>(fn: () => T): T => fn();
export const useAnimatedStyle = <T>(fn: () => T): T => fn();
export const withTiming = identity;
export const withDelay = <T>(_ms: number, x: T): T => x;
export const Easing = { out: () => identity, in: () => identity, cubic: identity, linear: identity, back: () => identity };

/** Called by react-native-gesture-handler's GestureDetector; our gestures run on the JS thread, so it has nothing to do. */
export const useEvent = () => () => {};

/** Tests run as with "reduce motion" on: every change is immediate. */
export const useReducedMotion = () => true;
export const interpolateColor = (v: number, _input: number[], output: string[]) => output[Math.round(v)];

/** Layout/entering builders: chainable, and do nothing. */
const builder: Record<string, () => unknown> = {};
for (const m of ['duration', 'delay', 'easing', 'withInitialValues']) builder[m] = () => builder;
export const FadeInDown = builder as never as typeof import('react-native-reanimated').FadeInDown;
export const LinearTransition = builder as never as typeof import('react-native-reanimated').LinearTransition;

export default { createAnimatedComponent, Text, View };
