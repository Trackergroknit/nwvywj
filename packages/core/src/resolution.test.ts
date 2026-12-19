// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { isIntradayResolution, resolutionLabel, resolutionToMs, tickCount } from './resolution.js';

describe('resolution', () => {
  it('parses TradingView-style resolutions', () => {
    expect(resolutionToMs('1')).toBe(60_000);
    expect(resolutionToMs('240')).toBe(240 * 60_000);
    expect(resolutionToMs('1D')).toBe(86_400_000);
    expect(resolutionToMs('D')).toBe(86_400_000);
    expect(resolutionToMs('1W')).toBe(7 * 86_400_000);
    expect(isIntradayResolution('60')).toBe(true);
    expect(isIntradayResolution('1D')).toBe(false);
    expect(() => resolutionToMs('abc')).toThrow();
  });
});

describe('fallbackResolution', () => {
  it('keeps supported (or derivable) resolutions and steps down to the nearest shorter one', async () => {
    const { fallbackResolution } = await import('./chart.js');
    const binance = ['1', '5', '15', '60', '240', '1D', '1W', '1M'];
    expect(fallbackResolution('5', binance)).toBe('5');
    // Made from 1M / 15 (datafeed/derived.ts): kept.
    expect(fallbackResolution('3M', binance)).toBe('3M');
    expect(fallbackResolution('30', binance)).toBe('30');
    // Nothing to make them from: the nearest shorter.
    expect(fallbackResolution('7', ['5', '15'])).toBe('5');
    expect(fallbackResolution('3M', ['1D', '1W'])).toBe('1W');
    expect(fallbackResolution('5', undefined)).toBe('5');
    expect(fallbackResolution('1', ['1D', '1W'])).toBe('1D');
  });
});

describe('tick intervals', () => {
  it('reads the trade count of a tick interval, and nothing else as one', () => {
    expect(tickCount('100T')).toBe(100);
    expect(tickCount('10t')).toBe(10);
    expect(tickCount('100')).toBeNull();
    expect(tickCount('1D')).toBeNull();
  });
  it('is intraday, about a second for paging, and labelled in ticks', () => {
    expect(resolutionToMs('100T')).toBe(1000);
    expect(isIntradayResolution('1000T')).toBe(true);
    expect(resolutionLabel('100T', 'ko')).toBe('100틱');
    expect(resolutionLabel('100T', 'en')).toBe('100T');
  });
});
