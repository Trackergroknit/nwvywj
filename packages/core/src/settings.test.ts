// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { CHART_THEMES, DEFAULT_CHART_SETTINGS, matchChartTheme, parseChartState, volumeMaOf } from './settings.js';

describe('parseChartState', () => {
  it('takes settings saved under older defaults to the new ones, and keeps newer saves as they are', () => {
    const old = parseChartState({ version: 1, settings: { symbolWatermark: true } });
    expect(old.settings.symbolWatermark).toBe(false);
    expect(old.defaultsRev).toBe(1);
    const now = parseChartState({ version: 1, defaultsRev: 1, settings: { symbolWatermark: true } });
    expect(now.settings.symbolWatermark).toBe(true);
  });

  it('fills defaults and validates fields', () => {
    const s = parseChartState({ version: 1, chartType: 'nope', settings: { volume: false }, view: { barSpacing: 12 } });
    expect(s.chartType).toBe('candles');
    expect(s.settings).toEqual({ ...DEFAULT_CHART_SETTINGS, volume: false });
    expect(s.view).toEqual({ barSpacing: 12, rightOffset: 5 });
    expect(s.drawings).toEqual({});
    expect(s.symbol).toBeNull();
  });

  it('시·고·저·종 값: auto when saved before it or set to something unknown, kept when known', () => {
    const base = { version: 1, symbol: null, resolution: null, chartType: 'candles', indicators: [], drawings: {}, view: { barSpacing: 8, rightOffset: 5 } };
    expect(parseChartState({ ...base, settings: {} }).settings.ohlcValues).toBe('auto');
    expect(parseChartState({ ...base, settings: { ohlcValues: 'off' } }).settings.ohlcValues).toBe('off');
    expect(parseChartState({ ...base, settings: { ohlcValues: 'sometimes' } }).settings.ohlcValues).toBe('auto');
  });
  it('rejects unknown versions and garbage', () => {
    expect(() => parseChartState({ version: 2 })).toThrow();
    expect(() => parseChartState(null)).toThrow();
    expect(() => parseChartState('x')).toThrow();
  });

  it('round-trips through JSON', () => {
    const state = parseChartState({
      version: 1,
      symbol: 'A',
      resolution: '1D',
      chartType: 'area',
      settings: DEFAULT_CHART_SETTINGS,
      indicators: [{ id: 'i', type: 'rsi', params: { period: 14 } }],
      drawings: { A: [{ id: 'd', type: 'horizontal', points: [{ time: 1, price: 2 }] }] },
      view: { barSpacing: 6, rightOffset: -3 },
    });
    expect(parseChartState(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });
});

describe('chart themes', () => {
  it('defaults follow the page theme', () => {
    expect(matchChartTheme(DEFAULT_CHART_SETTINGS)?.id).toBe('default');
  });

  it('recognises an applied preset (any hex case) and nothing for custom colors', () => {
    const midnight = CHART_THEMES.find((t) => t.id === 'midnight')!;
    const applied = { ...DEFAULT_CHART_SETTINGS, ...midnight.colors, upColor: midnight.colors.upColor!.toLowerCase() };
    expect(matchChartTheme(applied)?.id).toBe('midnight');
    expect(matchChartTheme({ ...applied, upColor: '#123456' })).toBeUndefined();
  });

  it('every preset sets all five colors (null = follow) and text as #rrggbb', () => {
    const ids = new Set<string>();
    for (const t of CHART_THEMES) {
      expect(Object.keys(t.colors).sort()).toEqual(['background', 'downColor', 'gridColor', 'textColor', 'upColor']);
      if (t.colors.textColor) expect(t.colors.textColor).toMatch(/^#[0-9a-f]{6}$/i);
      ids.add(t.id);
    }
    expect(ids.size).toBe(CHART_THEMES.length);
  });

  it('older saved states get the new color settings as null', () => {
    const s = parseChartState({ version: 1, settings: { upColor: '#ff0000' } });
    expect(s.settings).toMatchObject({ upColor: '#ff0000', background: null, gridColor: null, textColor: null });
  });
});

describe('volumeMaOf', () => {
  it('keeps whole periods 1–500 with a color or null, five at most, and drops the rest', () => {
    expect(volumeMaOf(undefined)).toEqual([]);
    expect(volumeMaOf([{ period: 20, color: '#ff0000' }, { period: '60' }, { period: 0 }, { period: -3 }, { period: 'x' }, null, { period: 9999, color: 5 }])).toEqual([
      { period: 20, color: '#ff0000' },
      { period: 60, color: null },
      { period: 500, color: null },
    ]);
    expect(volumeMaOf(Array.from({ length: 9 }, (_, i) => ({ period: i + 1 })))).toHaveLength(5);
    expect(parseChartState({ version: 1, settings: { volumeMa: [{ period: 20.4 }, 'nope'] } }).settings.volumeMa).toEqual([{ period: 20, color: null }]);
  });
});
