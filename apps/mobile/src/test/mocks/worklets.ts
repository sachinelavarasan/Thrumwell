/** There is one thread in tests: run it here. */
export const scheduleOnRN = <A extends unknown[]>(fn: (...args: A) => void, ...args: A) => fn(...args);
