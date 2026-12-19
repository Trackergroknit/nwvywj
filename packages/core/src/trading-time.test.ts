// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { barsKeepSession, tradingClock } from './trading-time.js';

const H = 3_600_000;
const D = 24 * H;
/** UTC ms of a KST wall-clock time. */
const kst = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h - 9, mi);
/** UTC ms of a New York wall-clock time in December (EST, UTC-5). */
const est = (y: number, mo: number, d: number, h = 0, mi = 0) => Date.UTC(y, mo - 1, d, h + 5, mi);
/** Bar times on the given December 2026 days at the given [hour, minute]s, in `at`'s zone. */
const barsOn = (at: typeof kst, days: number[], tods: [number, number][]) => days.flatMap((d) => tods.map(([h, m]) => at(2026, 12, d, h, m)));
const KRX_HOURS: [number, number][] = [9, 10, 11, 12, 13, 14, 15].map((h) => [h, 0]);
// 2026-12-07 … 11 is Monday … Friday.
const WEEK = [7, 8, 9, 10, 11];

describe('tradingClock', () => {
  const friday3pm = kst(2026, 12, 11, 15);
  const krxHour = barsOn(kst, WEEK, KRX_HOURS);

  it('counts a KRX hour chart in its session, weekdays only', () => {
    const c = tradingClock('0900-1530', 'Asia/Seoul', H, krxHour)!;
    const at = (k: number) => c.timeAt(c.barsAt(friday3pm) + k);
    expect(at(1)).toBe(kst(2026, 12, 14, 9)); // Monday's open, not Friday 16:00
    expect(at(7)).toBe(kst(2026, 12, 14, 15));
    expect(at(8)).toBe(kst(2026, 12, 15, 9));
    expect(at(-6)).toBe(kst(2026, 12, 11, 9));
    expect(at(-7)).toBe(kst(2026, 12, 10, 15));
    // A week out is 35 bars (5 days × 7), not 168.
    expect(c.barsAt(kst(2026, 12, 18, 15)) - c.barsAt(friday3pm)).toBe(35);
    // The night and the weekend take no room: they count as the next open.
    expect(c.barsAt(kst(2026, 12, 13, 12))).toBe(c.barsAt(kst(2026, 12, 14, 9)));
    // The last bar of the day is 15:00–15:30: 15:15 is half of it.
    expect(c.barsAt(kst(2026, 12, 11, 15, 15)) - c.barsAt(friday3pm)).toBeCloseTo(0.5);
  });

  it('counts a day chart in trading days at the bars’ time of day', () => {
    const fridayMidnight = kst(2026, 12, 11);
    const days = barsOn(kst, WEEK, [[0, 0]]);
    const c = tradingClock('0900-1530', 'Asia/Seoul', D, days)!;
    expect(c.timeAt(c.barsAt(fridayMidnight) + 1)).toBe(kst(2026, 12, 14));
    expect(c.timeAt(c.barsAt(fridayMidnight) + 5)).toBe(kst(2026, 12, 18));
    expect(c.timeAt(c.barsAt(fridayMidnight) - 5)).toBe(kst(2026, 12, 4));
    // Two days a bar.
    const two = tradingClock('0900-1530', 'Asia/Seoul', 2 * D, days)!;
    expect(two.barsAt(kst(2026, 12, 18)) - two.barsAt(fridayMidnight)).toBe(2.5);
  });

  it('puts a time at the same place on an hour chart and a day chart', () => {
    // Two weeks after the last bar, mid-Wednesday: 7 hour bars to a day bar either way.
    const hour = tradingClock('0900-1530', 'Asia/Seoul', H, krxHour)!;
    const day = tradingClock('0900-1530', 'Asia/Seoul', D, barsOn(kst, WEEK, [[0, 0]]))!;
    const t = kst(2026, 12, 23, 12, 15);
    const hours = hour.barsAt(t) - hour.barsAt(kst(2026, 12, 11, 9));
    const days = day.barsAt(t) - day.barsAt(kst(2026, 12, 11));
    expect(Math.floor(hours / 7)).toBe(Math.floor(days));
  });

  it('keeps a US hour grid with extended hours as the feed has it', () => {
    // Pre-market on the hour, the regular session on :30, after-hours on the hour; and today's
    // live bar stamped 09:57 (one day only: not part of the day).
    const tods: [number, number][] = [
      ...[4, 5, 6, 7, 8, 9].map((h): [number, number] => [h, 0]),
      ...[9, 10, 11, 12, 13, 14, 15].map((h): [number, number] => [h, 30]),
      ...[16, 17, 18, 19].map((h): [number, number] => [h, 0]),
    ];
    const times = [...barsOn(est, WEEK, tods), est(2026, 12, 14, 4), est(2026, 12, 14, 9, 57)];
    const c = tradingClock('0400-2000', 'America/New_York', H, times)!;
    const last = est(2026, 12, 11, 19);
    const at = (k: number) => c.timeAt(c.barsAt(last) + k);
    expect(at(1)).toBe(est(2026, 12, 14, 4));
    expect(at(6)).toBe(est(2026, 12, 14, 9));
    expect(at(7)).toBe(est(2026, 12, 14, 9, 30));
    expect(at(14)).toBe(est(2026, 12, 14, 16));
    expect(at(17)).toBe(est(2026, 12, 14, 19));
    expect(at(18)).toBe(est(2026, 12, 15, 4));
    // 17 bars a day; the 09:00 pre-market bar is half an hour.
    expect(c.barsAt(est(2026, 12, 18, 19)) - c.barsAt(last)).toBe(85);
    expect(c.barsAt(est(2026, 12, 14, 9, 15)) - c.barsAt(est(2026, 12, 14, 9))).toBeCloseTo(0.5);
  });

  it('cuts the session from its open when too few days are loaded', () => {
    const tenAm = est(2026, 12, 11, 10);
    const c = tradingClock('0930-1600', 'America/New_York', H, [tenAm])!;
    const at = (k: number) => c.timeAt(c.barsAt(tenAm) + k);
    expect(at(-1)).toBe(est(2026, 12, 11, 9, 30));
    expect(at(5)).toBe(est(2026, 12, 11, 15));
    expect(at(6)).toBe(est(2026, 12, 14, 9, 30));
    expect(at(7)).toBe(est(2026, 12, 14, 10));
  });

  it('round-trips', () => {
    const fiveMinutes = barsOn(kst, WEEK, Array.from({ length: 144 }, (_, i): [number, number] => [8 + Math.floor(i / 12), (i % 12) * 5]));
    const c = tradingClock('0800-2000', 'Asia/Seoul', 5 * 60_000, fiveMinutes)!;
    for (const k of [-5000.25, -13.5, 0, 0.75, 1, 144, 999.5]) {
      const b = c.barsAt(friday3pm) + k;
      expect(c.barsAt(c.timeAt(b))).toBeCloseTo(b, 6);
    }
  });

  it('leaves round-the-clock markets and long bars to the calendar', () => {
    expect(tradingClock('24x7', 'UTC', H, [0])).toBeNull();
    expect(tradingClock('0900-1530', 'Asia/Seoul', 7 * D, [0])).toBeNull();
  });
});

describe('barsKeepSession', () => {
  it('tells session bars from round-the-clock ones', () => {
    const start = kst(2026, 12, 7, 9);
    const session: number[] = [];
    for (let d = 0; d < 5; d++) for (let h = 0; h < 7; h++) session.push(start + d * D + h * H);
    expect(barsKeepSession(session, '0900-1530', 'Asia/Seoul', H)).toBe(true);
    const roundTheClock = Array.from({ length: 24 * 7 }, (_, i) => start + i * H);
    expect(barsKeepSession(roundTheClock, '0900-1530', 'Asia/Seoul', H)).toBe(false);
  });
});
