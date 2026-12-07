import { describe, expect, it } from 'vitest';

import { toDate, toTimestamp } from '../src/timestamp.js';

const date = new Date('2026-12-07T09:00:00.123Z');

describe('toTimestamp et toDate', () => {
  it('convertissent à la milliseconde près', () => {
    expect(toTimestamp(date)).toStrictEqual({ nanos: 123_000_000, seconds: 1_796_634_000 });
    expect(toDate(toTimestamp(date))).toStrictEqual(date);
  });

  it('gardent nanos positif avant 1970', () => {
    const before1970 = new Date('1969-12-31T23:59:59.500Z');

    expect(toTimestamp(before1970)).toStrictEqual({ nanos: 500_000_000, seconds: -1 });
    expect(toDate(toTimestamp(before1970))).toStrictEqual(before1970);
  });

  it('ignorent les nanosecondes sous la milliseconde', () => {
    expect(toDate({ nanos: 123_999_999, seconds: 1_796_634_000 })).toStrictEqual(date);
  });

  it('acceptent null et undefined', () => {
    // proto-loader rend null pour un message absent : c'est ce cas qu'on teste.
    // eslint-disable-next-line unicorn/no-null
    const absentValues = [null, undefined];

    for (const value of absentValues) {
      expect(toTimestamp(value)).toBeUndefined();
      expect(toDate(value)).toBeUndefined();
    }
  });

  it('refusent une date invalide', () => {
    expect(() => toTimestamp(new Date('pas une date'))).toThrow(RangeError);
  });
});
