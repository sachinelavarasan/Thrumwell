// Reanimated's bundled mock pulls in the native worklets runtime, which can't
// load under Node. This stands in for the surface the app uses (NutritionRing):
// animations resolve instantly to their final value. Wired via moduleNameMapper (see reanimated.ts)
const identity = <T>(x: T): T => x;

export const createAnimatedComponent = identity;
export const useSharedValue = <T>(initial: T) => ({ value: initial });
export const useAnimatedProps = <T>(fn: () => T): T => fn();
export const useAnimatedStyle = <T>(fn: () => T): T => fn();
export const withTiming = identity;
export const Easing = { out: () => identity, in: () => identity, cubic: identity, linear: identity };

export default { createAnimatedComponent };
