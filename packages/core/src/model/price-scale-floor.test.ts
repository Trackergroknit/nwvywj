// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { PriceScale } from './price-scale.js';

/** A 거래량 pane: 0 – 1000 over 100 px, its floor at 0. */
const volume = () => {
  const s = new PriceScale({ top: 0, bottom: 0 });
  s.height = 100;
  s.setRange(0, 1000);
  s.floor = 0;
  return s;
};

describe('a pane with a floor (거래량: 0)', () => {
  it('swiped up, its bottom stops at 0 — the bars sit on the pane bottom, nothing under them', () => {
    const s = volume();
    s.pan(-50);
    expect(s.min).toBe(0);
    expect(s.max).toBe(1000);
    s.pan(-500);
    expect(s.min).toBe(0);
  });

  it('swiped down it moves, and back up only as far as 0', () => {
    const s = volume();
    s.pan(30);
    expect(s.min).toBeCloseTo(300);
    expect(s.max).toBeCloseTo(1300);
    s.pan(-50);
    expect(s.min).toBe(0);
    expect(s.max).toBeCloseTo(1000);
  });

  it('stretched (축 끌기), it grows from 0 up instead of around the middle', () => {
    const s = volume();
    s.zoom(2);
    expect(s.min).toBe(0);
    expect(s.max).toBeCloseTo(2000);
    // Squeezed while on the floor: from 0 too (the bars keep their feet on the bottom).
    s.zoom(0.5);
    expect(s.min).toBe(0);
    expect(s.max).toBeCloseTo(1000);
    // Moved up off the floor first: around the middle, as before.
    s.pan(20);
    s.zoom(0.5);
    expect(s.min).toBeCloseTo(450);
    expect(s.max).toBeCloseTo(950);
  });

  it('no floor: moves anywhere, as before', () => {
    const s = volume();
    s.floor = null;
    s.pan(-50);
    expect(s.min).toBeCloseTo(-500);
  });
});
