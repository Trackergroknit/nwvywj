// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import type { Footprint } from '../types.js';
import { amountText, groupRows, imbalances, pocIndex, rowStep } from './footprint-draw.js';

const fp: Footprint = {
  time: 0,
  step: 0.5,
  levels: [
    { price: 100, buy: 1, sell: 2 },
    { price: 100.5, buy: 3, sell: 1 },
    { price: 101, buy: 10, sell: 1 },
    { price: 101.5, buy: 2, sell: 6 },
    { price: 102, buy: 1, sell: 0 },
  ],
};

describe('볼륨 풋프린트 rows', () => {
  it('writes small amounts to two digits, the rest as volumes', () => {
    const compact = (v: number) => `${v}c`;
    expect(amountText(0, compact)).toBe('0');
    expect(amountText(0.00423, compact)).toBe('0.0042');
    expect(amountText(0.51, compact)).toBe('0.51');
    expect(amountText(12.5, compact)).toBe('12.5c');
  });

  it('groups its step into nice multiples tall enough', () => {
    expect(rowStep(0.5, 0.3)).toBe(0.5);
    expect(rowStep(0.5, 0.9)).toBe(1);
    expect(rowStep(0.5, 2)).toBe(2.5);
    expect(rowStep(0.5, 3)).toBe(5);
    expect(rowStep(0.1, 7)).toBeCloseTo(10);
    expect(rowStep(1, 30)).toBe(50);
  });

  it('adds levels up into rows, lowest first', () => {
    expect(groupRows(fp, 0.5).map((r) => r.price)).toEqual([100, 100.5, 101, 101.5, 102]);
    expect(groupRows(fp, 1)).toEqual([
      { price: 100, buy: 4, sell: 3 },
      { price: 101, buy: 12, sell: 7 },
      { price: 102, buy: 1, sell: 0 },
    ]);
  });

  it('finds the busiest row and the diagonal imbalances', () => {
    const rows = groupRows(fp, 0.5);
    expect(pocIndex(rows)).toBe(2);
    const imb = imbalances(rows, 0.5);
    // 101: 10 bought against 1 sold a row below (100.5) → a buy imbalance.
    expect(imb.buy).toEqual([false, false, true, false, false]);
    // 101.5: 6 sold against 1 bought a row above (102) → a sell imbalance; 100: 2 sold against 3 bought above → not.
    expect(imb.sell).toEqual([false, false, false, true, false]);
  });
});
