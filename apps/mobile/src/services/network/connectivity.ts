import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';

/**
 * - `online`: connected and the internet is reachable (or not yet known).
 * - `offline`: no connection, or connected but the internet is unreachable.
 * - `unknown`: before the first NetInfo report.
 */
export type ConnectivityStatus = 'online' | 'offline' | 'unknown';

let status: ConnectivityStatus = 'unknown';
const listeners = new Set<() => void>();
let started = false;

function fromState(s: NetInfoState): ConnectivityStatus {
  if (s.isConnected === false) return 'offline';
  if (s.isInternetReachable === false) return 'offline';
  if (s.isConnected === true) return 'online';
  return 'unknown';
}

function set(next: ConnectivityStatus) {
  if (next === status) return;
  status = next;
  for (const l of listeners) l();
}

/** Start the single NetInfo subscription (idempotent). Call once at app start. */
export function startConnectivityMonitor(): void {
  if (started) return;
  started = true;
  NetInfo.addEventListener((s) => set(fromState(s)));
  void NetInfo.fetch().then((s) => set(fromState(s)));
}

export function getConnectivity(): ConnectivityStatus {
  return status;
}

/** Re-probe reachability now (e.g. right before an online-only action). */
export async function refreshConnectivity(): Promise<ConnectivityStatus> {
  set(fromState(await NetInfo.refresh()));
  return status;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Current connectivity; re-renders on change. */
export function useConnectivity(): ConnectivityStatus {
  return useSyncExternalStore(subscribe, getConnectivity, getConnectivity);
}

/** Convenience: true only when we positively know we are offline. */
export function useIsOffline(): boolean {
  return useConnectivity() === 'offline';
}
