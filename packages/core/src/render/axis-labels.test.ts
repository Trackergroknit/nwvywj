// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { placeAxisLabels } from './axis-labels.js';

const H = 20;
const pane = { top: 0, bottom: 400 };
const overlaps = (a: number, b: number, h = H) => Math.abs(a - b) < h;

describe('프라이스 스케일 라벨 배치', () => {
  it('values above the price stay above its badge, in order, even when they have to stack up', () => {
    // 75,345 · 74,788 well above; 71,850 · 71,230 · 70,940 just above the price (badge at 300).
    const labels = [150, 170, 285, 290, 295].map((y) => ({ ...pane, y }));
    const out = placeAxisLabels(labels, [{ y: 300, height: H }], H);
    expect(out.every((l) => l.y + H / 2 <= 300 - H / 2)).toBe(true);
    for (let i = 1; i < out.length; i++) expect(out[i]!.y - out[i - 1]!.y).toBeGreaterThanOrEqual(H);
  });

  it('moving averages bunched at the price stay out from under its badge and each other', () => {
    // Zoomed out: three averages within a few px of the last price (badge at 200).
    const labels = [198, 201, 203].map((y, i) => ({ ...pane, y, text: `ma${i}` }));
    const out = placeAxisLabels(labels, [{ y: 200, height: H }], H);
    for (const l of out) expect(overlaps(l.y, 200)).toBe(false);
    for (let i = 1; i < out.length; i++) expect(out[i]!.y - out[i - 1]!.y).toBeGreaterThanOrEqual(H);
    // The one above the price goes above its badge; the others below.
    expect(out[0]!.y).toBeLessThan(200);
    expect(out[1]!.y).toBeGreaterThan(200);
  });

  it('with no room under a badge at the bottom, they go above it', () => {
    const labels = [385, 390].map((y) => ({ ...pane, y }));
    const out = placeAxisLabels(labels, [{ y: 390, height: H }], H);
    for (const l of out) {
      expect(overlaps(l.y, 390)).toBe(false);
      expect(l.y).toBeLessThanOrEqual(400 - H / 2);
    }
    expect(out[1]!.y - out[0]!.y).toBeGreaterThanOrEqual(H);
  });

  it('a taller badge (price with its countdown) is kept clear too; other panes are left alone', () => {
    const out = placeAxisLabels([{ ...pane, y: 215 }, { top: 400, bottom: 500, y: 410 }], [{ y: 208, height: 36 }], H);
    expect(out[0]!.y).toBeGreaterThanOrEqual(208 + 18 + H / 2);
    expect(out[1]!.y).toBe(410);
  });

  it('labels far from any badge stay where their lines are', () => {
    const out = placeAxisLabels([{ ...pane, y: 50 }, { ...pane, y: 120 }], [{ y: 300, height: H }], H);
    expect(out.map((l) => l.y)).toEqual([50, 120]);
  });
});
