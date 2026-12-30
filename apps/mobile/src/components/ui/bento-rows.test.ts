import { describe, expect, it } from '@jest/globals';

import { columnsFor, packRows } from './bento-rows';

describe('packRows', () => {
  it('fills rows in order', () => {
    expect(packRows([1, 1, 1, 1], 2)).toEqual([[0, 1], [2, 3]]);
    expect(packRows([], 2)).toEqual([]);
  });

  it('gives a wide item its own row and never reorders to fill the gap', () => {
    expect(packRows([1, 2, 1], 2)).toEqual([[0], [1], [2]]);
    expect(packRows([2, 1, 1, 2], 3)).toEqual([[0, 1], [2, 3]]);
  });

  it('caps a span at the columns available', () => {
    expect(packRows([3, 1], 1)).toEqual([[0], [1]]);
  });
});

describe('columnsFor', () => {
  it('halves the columns for large text or a narrow window', () => {
    expect(columnsFor(2, { width: 411, fontScale: 1 })).toBe(2);
    expect(columnsFor(2, { width: 411, fontScale: 1.5 })).toBe(1);
    expect(columnsFor(3, { width: 320, fontScale: 1 })).toBe(1);
    expect(columnsFor(4, { width: 411, fontScale: 2 })).toBe(2);
  });
});
