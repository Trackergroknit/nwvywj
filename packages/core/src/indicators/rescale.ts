// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import type { IndicatorOutput } from './definitions.js';

/**
 * An indicator's output with every value in it moved through `f` — its lines, levels, zero and
 * graphics (marks at a price, labels, lines, boxes, candles, polylines) — and no fixed range: what
 * an indicator over the candles on its own scale is drawn with (its values as prices there).
 */
export function rescaleOutput(o: IndicatorOutput, f: (v: number) => number): IndicatorOutput {
  const values = (a: Float64Array) => {
    const out = new Float64Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = f(a[i]!);
    return out;
  };
  const { range: _range, scale: _scale, graphics: g, ...rest } = o;
  return {
    ...rest,
    series: o.series.map((s) => ({ ...s, values: values(s.values) })),
    ...(o.levels ? { levels: o.levels.map((l) => (typeof l === 'number' ? f(l) : { ...l, value: f(l.value) })) } : {}),
    zero: f(o.zero ?? 0),
    ...(g
      ? {
          graphics: {
            ...g,
            ...(g.shapes ? { shapes: g.shapes.map((s) => (s.price ? { ...s, price: values(s.price) } : s)) } : {}),
            ...(g.labels ? { labels: g.labels.map((l) => (l.price !== undefined ? { ...l, price: f(l.price) } : l)) } : {}),
            ...(g.lines ? { lines: g.lines.map((l) => ({ ...l, y1: f(l.y1), y2: f(l.y2) })) } : {}),
            ...(g.boxes ? { boxes: g.boxes.map((b) => ({ ...b, top: f(b.top), bottom: f(b.bottom) })) } : {}),
            ...(g.candles ? { candles: g.candles.map((k) => ({ ...k, open: values(k.open), high: values(k.high), low: values(k.low), close: values(k.close) })) } : {}),
            ...(g.polylines ? { polylines: g.polylines.map((p) => ({ ...p, points: p.points.map((q) => ({ x: q.x, y: f(q.y) })) })) } : {}),
          },
        }
      : {}),
  };
}
