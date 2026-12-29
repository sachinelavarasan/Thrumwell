import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { closeDatabaseNow, closeDatabaseSoon, keepDatabaseOpen } from './closing';

describe('deferred database close', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps the connection when the effect re-runs at once (Fast Refresh, Strict Mode)', () => {
    const conn = {};
    const close = jest.fn();
    closeDatabaseSoon(conn, 'a.db', close); // cleanup
    keepDatabaseOpen(conn); // setup again
    jest.runAllTimers();
    expect(close).not.toHaveBeenCalled();
  });

  it('closes after a real unmount', () => {
    const close = jest.fn();
    closeDatabaseSoon({}, 'a.db', close);
    expect(close).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('does not let a new connection to the same database keep the old one open', () => {
    const old = {};
    const close = jest.fn();
    closeDatabaseSoon(old, 'a.db', close);
    keepDatabaseOpen({}); // the account remounted with a fresh connection
    jest.runAllTimers();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('closes at once before files are deleted, and only once', () => {
    const close = jest.fn();
    const other = jest.fn();
    closeDatabaseSoon({}, 'a.db', close);
    closeDatabaseSoon({}, 'b.db', other);
    closeDatabaseNow('a.db');
    expect(close).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(close).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(1);
  });
});
