import { createElement, Fragment, useEffect, type ReactNode } from 'react';
import { AppRegistry } from 'react-native';

/** Longest the opening link waits, so a start can never hang on this. */
const LIMIT = 500;

let done: () => void = () => {};
const mounted = new Promise<void>((resolve) => {
  done = resolve;
});

/** Resolves once the app's root is on screen. */
export function firstMount(): Promise<void> {
  return Promise.race([mounted, new Promise<void>((resolve) => setTimeout(resolve, LIMIT))]);
}

export function MountSignal({ children }: { children?: ReactNode }) {
  useEffect(() => done(), []);
  return createElement(Fragment, null, children);
}

/** Wraps the root so `firstMount` knows when it has mounted. Must run before the router registers the app. */
export function watchFirstMount() {
  AppRegistry.setWrapperComponentProvider(() => MountSignal);
}
