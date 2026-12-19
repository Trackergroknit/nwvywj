// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { IndicatorManager } from './manager.js';
import { rescaleOutput } from './rescale.js';

describe('위치 · 눈금 (placement and scale)', () => {
  it('RSI moved onto the candles: no pane, its own scale; back again', () => {
    const m = new IndicatorManager();
    const rsi = m.add('rsi');
    const ma = m.addOn('ma', {}, { id: rsi })!;
    expect(m.panes.map((c) => c.id)).toEqual([rsi]);
    m.update(rsi, { placement: 'main' });
    expect(m.panes).toEqual([]);
    expect(m.overlays.map((c) => c.id)).toEqual([rsi, ma]);
    expect(m.scaleOf(m.list[0]!)).toBe('own');
    // What sits on it goes with it, on its scale.
    expect(m.scaleOf(m.list[1]!)).toBe('own');
    m.update(rsi, { scale: 'left' });
    expect(m.scaleOf(m.list[1]!)).toBe('left');
    m.update(rsi, { placement: 'pane' });
    expect(m.list[0]!.placement).toBeUndefined();
    expect(m.panes.map((c) => c.id)).toEqual([rsi]);
    expect(m.scaleOf(m.list[0]!)).toBe('price');
  });

  it('a moving average into a pane of its own; its type’s own place is never stored', () => {
    const m = new IndicatorManager();
    const ma = m.add('ma');
    m.update(ma, { placement: 'main' });
    expect(m.list[0]!.placement).toBeUndefined();
    expect(m.scaleOf(m.list[0]!)).toBe('price');
    m.update(ma, { placement: 'pane' });
    expect(m.panes.map((c) => c.id)).toEqual([ma]);
  });

  it('what the output asks for (a script’s indicator({ scale })) counts unless its settings say', () => {
    const m = new IndicatorManager();
    const ma = m.add('ma');
    expect(m.scaleOf(m.list[0]!, 'own')).toBe('own');
    m.update(ma, { scale: 'price' });
    expect(m.scaleOf(m.list[0]!, 'own')).toBe('price');
    // In a pane, no scale to ask for.
    const rsi = m.add('rsi');
    expect(m.scaleOf(m.list.find((c) => c.id === rsi)!, 'left')).toBe('price');
  });

  it('survives a save and restore; nonsense is dropped', () => {
    const m = new IndicatorManager();
    const rsi = m.add('rsi');
    m.update(rsi, { placement: 'main', scale: 'left' });
    const again = new IndicatorManager();
    again.set(m.snapshot());
    expect(again.list[0]).toMatchObject({ placement: 'main', scale: 'left' });
    again.set([{ id: 'x', type: 'rsi', params: {}, placement: 'up' as never, scale: 'wide' as never }]);
    expect(again.list[0]!.placement).toBeUndefined();
    expect(again.list[0]!.scale).toBeUndefined();
  });

  it('rescaling moves lines, levels, zero and graphics, and drops the fixed range', () => {
    const out = rescaleOutput(
      {
        series: [{ key: 'v', label: 'RSI', values: Float64Array.from([30, 70]), color: '#000', width: 1, visible: true, kind: 'line' }],
        levels: [30, { value: 70 }],
        range: [0, 100],
        precision: 2,
        graphics: { lines: [{ x1: 0, y1: 10, x2: 1, y2: 20, color: '#000', width: 1, style: 'solid', extend: 'none' }] },
      },
      (v) => v * 10,
    );
    expect(Array.from(out.series[0]!.values)).toEqual([300, 700]);
    expect(out.levels).toEqual([300, { value: 700 }]);
    expect(out.zero).toBe(0);
    expect(out.range).toBeUndefined();
    expect(out.graphics!.lines![0]).toMatchObject({ y1: 100, y2: 200 });
  });
});
