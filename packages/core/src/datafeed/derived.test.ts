// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { fallbackResolution } from '../chart.js';
import type { Bar, BarsRequest, Datafeed, Resolution, SymbolInfo } from '../types.js';
import { derivedBase, groupBars, withDerivedResolutions } from './derived.js';

const H = 3_600_000;
const D = 86_400_000;
const NATIVE: Resolution[] = ['1', '5', '15', '60', '240', '1D', '1W', '1M'];
const info = { symbol: 'X', name: 'X', supportedResolutions: NATIVE } as SymbolInfo;
const bar = (time: number, o: number, h: number, l: number, c: number, v = 1): Bar => ({ time, open: o, high: h, low: l, close: c, volume: v });

describe('derived intervals', () => {
  it('picks the largest supported interval that divides the one asked for', () => {
    expect(derivedBase('120', NATIVE)).toBe('60');
    expect(derivedBase('3', NATIVE)).toBe('1');
    expect(derivedBase('45', NATIVE)).toBe('15');
    expect(derivedBase('480', NATIVE)).toBe('240');
    expect(derivedBase('2D', NATIVE)).toBe('1D');
    expect(derivedBase('2W', NATIVE)).toBe('1W');
    expect(derivedBase('2M', NATIVE)).toBe('1M');
    // Supported already, or the feed says nothing: none needed.
    expect(derivedBase('60', NATIVE)).toBeNull();
    expect(derivedBase('120', undefined)).toBeNull();
    // Nothing divides it.
    expect(derivedBase('7', ['5', '15'])).toBeNull();
    // The chart keeps such an interval instead of falling back.
    expect(fallbackResolution('120', NATIVE)).toBe('120');
    expect(fallbackResolution('7', ['5', '15'])).toBe('5');
  });

  it('2시간: hours grouped on even UTC hours — open first, close last, highs, lows and volumes', () => {
    const t0 = Date.UTC(2026, 10, 24, 0);
    const hours = [bar(t0, 10, 12, 9, 11), bar(t0 + H, 11, 15, 10, 14), bar(t0 + 2 * H, 14, 14, 8, 9), bar(t0 + 3 * H, 9, 10, 7, 8, 5)];
    expect(groupBars(hours, '120').bars).toEqual([bar(t0, 10, 15, 9, 14, 2), bar(t0 + 2 * H, 14, 14, 7, 8, 6)]);
  });

  // As TradingView (and Binance's web chart) counts them: from the start of each year.
  const daily = (from: number, to: number, stamp = 0) => {
    const out: Bar[] = [];
    for (let t = from; t <= to; t += D) out.push(bar(t + stamp, 1, 2, 0, 1));
    return out;
  };
  const starts = (bars: Bar[]) => bars.map((b) => new Date(b.time + D / 2).toISOString().slice(0, 10));

  it('n일: counted from 1월 1일 each year (TradingView: 2025-08-28 is in the 3-day candle from 08-26)', () => {
    const days = daily(Date.UTC(2025, 7, 20), Date.UTC(2025, 8, 2));
    expect(starts(groupBars(days, '3D').bars)).toContain('2025-08-26');
    expect(starts(groupBars(days, '3D').bars)).not.toContain('2025-08-27');
    // A year's last candle is cut short at 12-31; the next starts on 01-01.
    const turn = daily(Date.UTC(2025, 11, 25), Date.UTC(2026, 0, 6));
    expect(starts(groupBars(turn, '4D').bars)).toEqual(['2025-12-25', '2025-12-27', '2025-12-31', '2026-01-01', '2026-01-05']);
    // Days stamped at local midnight (00:00 KST = 15:00 UTC the day before) count as their own date.
    const kst = daily(Date.UTC(2025, 7, 20), Date.UTC(2025, 8, 2), -9 * H);
    expect(starts(groupBars(kst, '3D').bars)).toEqual(starts(groupBars(days, '3D').bars));
  });

  it('n주: from the first Monday of the year; the week holding 1월 1일 ends the previous year', () => {
    // Opens TradingView shows on BINANCE:BTCUSDT (date → 2W, 3W, 4W).
    const seen: [string, string, string, string][] = [
      ['2023-01-02', '2023-01-02', '2023-01-02', '2023-01-02'],
      ['2024-01-01', '2024-01-01', '2024-01-01', '2024-01-01'],
      ['2025-01-06', '2025-01-06', '2025-01-06', '2025-01-06'],
      ['2025-12-29', '2025-12-22', '2025-12-29', '2025-12-08'],
      ['2026-01-12', '2026-01-05', '2026-01-05', '2026-01-05'],
      ['2026-06-01', '2026-05-25', '2026-06-01', '2026-05-25'],
      ['2026-11-23', '2026-11-23', '2026-11-16', '2026-11-09'],
    ];
    for (const [date, ...opens] of seen) {
      const at = Date.parse(date);
      // The week's candle and the ones before it, back far enough to hold the whole period.
      const weeks = [0, 1, 2, 3, 4, 5].map((k) => bar(at - k * 7 * D, 1, 2, 0, 1));
      (['2W', '3W', '4W'] as const).forEach((r, i) => expect([date, r, starts(groupBars(weeks, r).bars).at(-1)]).toEqual([date, r, opens[i]]));
    }
  });

  it('n개월: from 1월; a market that doesn’t open every day counts trading days', () => {
    const months = [0, 1, 2, 3, 4, 5, 6].map((m) => bar(Date.UTC(2025, 9 + m, 1), 1, 2, 0, 1));
    expect(starts(groupBars(months, '5M').bars)).toEqual(['2025-10-01', '2025-11-01', '2026-01-01']) // 1–5월, 6–10월, 11–12월;
    // Weekdays only (2026-01-01 is a Thursday): 01-01, 01-02 | 01-05, 01-06 | 01-07, 01-08 …
    const weekdays = daily(Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 14)).filter((b) => ![0, 6].includes(new Date(b.time).getUTCDay()));
    expect(starts(groupBars(weekdays, '2D', false).bars)).toEqual(['2026-01-01', '2026-01-05', '2026-01-07', '2026-01-09', '2026-01-13']);
  });

  it('serves history and live candles through the base interval', async () => {
    const t0 = Date.UTC(2026, 10, 24, 0);
    const asked: [Resolution, BarsRequest][] = [];
    let live: ((b: Bar) => void) | null = null;
    const feed: Datafeed = {
      resolveSymbol: async () => info,
      getBars: async (_i, resolution, req) => {
        asked.push([resolution, req]);
        return { bars: [0, 1, 2, 3].map((i) => bar(t0 + i * H, 1, 2, 0, 1)), noMoreData: true };
      },
      subscribeBars: (_i, _r, onBar) => {
        live = onBar;
        return () => {};
      },
      searchSymbols: async () => [],
    };
    const wrapped = withDerivedResolutions(feed);
    const r = await wrapped.getBars(info, '120', { from: 0, to: t0 + 4 * H, countBack: 2 });
    expect(asked[0]![0]).toBe('60');
    expect(asked[0]![1].countBack).toBe(6);
    expect(r.bars.map((b) => b.time)).toEqual([t0, t0 + 2 * H]);
    // A new hour in the last 2-hour candle updates it; the next one opens a new candle.
    const got: Bar[] = [];
    wrapped.subscribeBars(info, '120', (b) => got.push(b));
    live!(bar(t0 + 3 * H, 1, 9, 0, 5));
    live!(bar(t0 + 4 * H, 5, 6, 4, 6));
    expect(got.map((b) => [b.time, b.high, b.close])).toEqual([
      [t0 + 2 * H, 9, 5],
      [t0 + 4 * H, 6, 6],
    ]);
    // Search and the rest still reach the feed.
    expect(await wrapped.searchSymbols!('')).toEqual([]);
  });
});
