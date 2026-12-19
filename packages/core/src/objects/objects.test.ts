// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it, vi } from 'vitest';
import { DrawingManager, drawingRegistry, type DrawingDefinition } from './drawings.js';
import { labelOrder, stackLabels, TradingLayer } from './trading.js';
import type { PaneCoords } from './types.js';

/** 1 bar = 10px = 1000ms, price = 1000 - y. */
const coords: PaneCoords = {
  plotWidth: 1000,
  height: 1000,
  timeToX: (t) => t / 100,
  timeToIndex: (t) => t / 1000,
  pointAt: (x, y) => ({ time: Math.round(x / 10) * 1000, price: 1000 - y }),
  priceToY: (p) => 1000 - p,
  yToPrice: (y) => 1000 - y,
  snapPrice: (p) => Math.round(p),
  formatPrice: (p) => String(p),
};

describe('DrawingManager', () => {
  it('아래 칸에 그리기: a drawing remembers its pane, and shows and is picked only there', () => {
    const m = new DrawingManager(() => undefined);
    const shown = new Set(['main', 'macd_1']);
    m.paneOf = (d) => (!d.pane ? 'main' : shown.has(d.pane) ? d.pane : null);
    m.setTool('trendline');
    m.createAt(coords, 100, 500, { pane: 'macd_1', paneType: 'macd' });
    expect(m.draftPane).toBe('macd_1');
    m.createAt(coords, 300, 300);
    m.setTool('horizontal');
    m.createAt(coords, 500, 600, { pane: 'main', paneType: 'main' });
    const [line, level] = m.drawings;
    expect(line).toMatchObject({ pane: 'macd_1', paneType: 'macd' });
    expect(level!.pane).toBeUndefined();
    // Picked on its own pane only.
    m.select(null);
    expect(m.hitTest(coords, 200, 400, 4, 'macd_1')).toMatchObject({ id: line!.id });
    expect(m.hitTest(coords, 200, 400, 4)).toBeNull();
    expect(m.hitTest(coords, 900, 600, 4)).toMatchObject({ id: level!.id });
    // Its pane gone: kept, but neither shown nor picked.
    shown.delete('macd_1');
    expect(m.hitTest(coords, 200, 400, 4, 'macd_1')).toBeNull();
    expect(m.drawings).toHaveLength(2);
  });

  it('수평 맞추기: the trend line being drawn keeps its end at the start price; a selected one is leveled', () => {
    const m = new DrawingManager(() => undefined);
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.previewAt(coords, 200, 400);
    expect(m.level()).toBe(true);
    m.previewAt(coords, 250, 300);
    m.createAt(coords, 300, 200);
    expect(m.drawings[0]!.points.map((p) => p.price)).toEqual([500, 500]);
    // Drawn without it, then leveled once selected.
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 300, 300);
    const id = m.drawings[1]!.id;
    m.select(id);
    expect(m.level()).toBe(true);
    expect(m.drawings[1]!.points.map((p) => p.price)).toEqual([500, 500]);
    // 연속 그리기: the tool stays armed and nothing is selected — the line just drawn is leveled.
    m.select(null);
    m.keepTool = true;
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 300, 250);
    expect(m.selectedId).toBeNull();
    expect(m.level()).toBe(true);
    expect(m.drawings.at(-1)!.points.map((p) => p.price)).toEqual([500, 500]);
    m.keepTool = false;
    m.setTool(null);
    // Not a line (a Fib retracement): nothing.
    m.setTool('fibonacci');
    m.createAt(coords, 100, 500);
    expect(m.level()).toBe(false);
  });

  it('a second click on the same spot is not a point: no drawing of no size', () => {
    const m = new DrawingManager(() => undefined);
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 102, 501);
    expect(m.drawings).toHaveLength(0);
    m.createAt(coords, 300, 300);
    expect(m.drawings).toHaveLength(1);
  });

  it('creates a trendline with click-click and disarms the tool', () => {
    const changes: string[] = [];
    const m = new DrawingManager((c) => changes.push(c));
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.previewAt(coords, 200, 400);
    expect(m.drawings).toHaveLength(0);
    m.createAt(coords, 300, 300);
    expect(m.drawings).toHaveLength(1);
    expect(m.drawings[0]!.points).toEqual([
      { time: 10_000, price: 500 },
      { time: 30_000, price: 700 },
    ]);
    expect(m.tool).toBeNull();
    expect(m.selectedId).toBe(m.drawings[0]!.id);
    expect(changes).toContain('commit');
  });

  it('순서: front / forward / backward / back, and the top one is picked first', () => {
    const m = new DrawingManager(() => {});
    const line = (id: string) => ({ id, type: 'horizontal', points: [{ time: 10_000, price: 500 }] });
    m.set([line('a'), line('b'), line('c')]);
    const order = () => m.drawings.map((d) => d.id).join('');
    expect(m.canReorder('c', 'front')).toBe(false);
    expect(m.reorder('a', 'front')).toBe(true);
    expect(order()).toBe('bca');
    // All three sit on one price: the one drawn last (on top) is the one a click picks.
    expect((m.hitTest(coords, 100, 500, 4) as { id?: string } | null)?.id).toBe('a');
    m.reorder('a', 'backward');
    expect(order()).toBe('bac');
    m.reorder('c', 'back');
    expect(order()).toBe('cba');
    expect(m.reorder('c', 'backward')).toBe(false);
    m.reorder('b', 'forward');
    expect(order()).toBe('cab');
  });

  it('creates with drag-to-draw and a single click for horizontal lines', () => {
    const m = new DrawingManager(() => {});
    m.setTool('fibonacci');
    m.createAt(coords, 100, 500);
    m.previewAt(coords, 150, 450);
    m.releaseAt(coords, 200, 400, true);
    expect(m.drawings[0]!.points[1]).toEqual({ time: 20_000, price: 600 });

    m.setTool('horizontal');
    m.createAt(coords, 500, 250);
    expect(m.drawings).toHaveLength(2);
    expect(m.drawings[1]!.points).toEqual([{ time: 50_000, price: 750 }]);
  });

  it('freehand tools take a point every few px while dragging and finish on release', () => {
    const brush: DrawingDefinition = { type: 'brush', name: { ko: '브러시', en: 'Brush' }, clicks: 2, freehand: true, distance: () => 99, render: () => {} };
    const m = new DrawingManager(() => {}, drawingRegistry([brush]));
    m.setTool('brush');
    m.createAt(coords, 100, 500);
    for (let x = 101; x <= 140; x++) m.previewAt(coords, x, 500);
    expect(m.drawings).toHaveLength(0);
    m.releaseAt(coords, 140, 500, true);
    expect(m.drawings).toHaveLength(1);
    // 100, then one every ≥ 3 px: 103, 106, … 139
    expect(m.drawings[0]!.points.length).toBe(1 + 13);
    expect(m.tool).toBeNull();
  });

  it('a brush starts with the color and width it was last left with', () => {
    const brush: DrawingDefinition = { type: 'brush', name: { ko: 'b', en: 'b' }, clicks: 2, freehand: true, keepArmed: true, distance: () => 99, render: () => {} };
    const m = new DrawingManager(() => {}, drawingRegistry([brush]));
    const stroke = (y: number) => {
      m.createAt(coords, 100, y);
      for (let x = 101; x <= 120; x++) m.previewAt(coords, x, y);
      m.releaseAt(coords, 120, y, true);
    };
    m.setTool('brush');
    stroke(500);
    m.update(m.drawings[0]!.id, { color: '#F04452', style: { width: 4 } });
    stroke(400);
    expect(m.drawings[1]!.color).toBe('#F04452');
    expect(m.drawings[1]!.style?.width).toBe(4);
    // Restored from storage (setDrawingDefaults): the first stroke of the session has it too.
    const again = new DrawingManager(() => {}, drawingRegistry([brush]));
    again.defaults = { brush: { color: '#3182F6' } };
    again.setTool('brush');
    again.createAt(coords, 100, 500);
    for (let x = 101; x <= 120; x++) again.previewAt(coords, x, 500);
    again.releaseAt(coords, 120, 500, true);
    expect(again.drawings[0]!.color).toBe('#3182F6');
  });

  it('keepArmed: a brush stays armed stroke after stroke; transient: a ruler goes with the next clear', () => {
    const brush: DrawingDefinition = { type: 'brush', name: { ko: 'b', en: 'b' }, clicks: 2, freehand: true, keepArmed: true, distance: () => 99, render: () => {} };
    const ruler: DrawingDefinition = { type: 'ruler', name: { ko: 'r', en: 'r' }, clicks: 2, transient: true, distance: () => 99, render: () => {} };
    const m = new DrawingManager(() => {}, drawingRegistry([brush, ruler]));
    m.setTool('brush');
    for (const y of [500, 400]) {
      m.createAt(coords, 100, y);
      for (let x = 101; x <= 120; x++) m.previewAt(coords, x, y);
      m.releaseAt(coords, 120, y, true);
    }
    expect(m.drawings).toHaveLength(2);
    expect(m.tool).toBe('brush');
    m.setTool('ruler');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 200, 400);
    expect(m.tool).toBeNull();
    expect(m.drawings.map((d) => d.type)).toEqual(['brush', 'brush', 'ruler']);
    expect(m.clearTransient()).toBe(true);
    expect(m.drawings.map((d) => d.type)).toEqual(['brush', 'brush']);
    expect(m.selectedId).toBeNull();
    expect(m.clearTransient()).toBe(false);
  });

  it('a text tool placed without text asks for its text; locked or textless drawings never do', () => {
    const note: DrawingDefinition = { type: 'note', name: { ko: '메모', en: 'Note' }, clicks: 1, text: true, distance: () => 0, render: () => {} };
    const changes: string[] = [];
    const m = new DrawingManager((c) => changes.push(c), drawingRegistry([note]));
    m.setTool('note');
    m.createAt(coords, 100, 500);
    expect(changes.slice(-1)).toEqual(['text']);
    expect(m.textEditId).toBe(m.drawings[0]!.id);
    expect(m.textEditable(m.drawings[0]!.id)).toBe(true);
    m.textEditId = null;
    // A trend line has no text; a locked note can't be typed in.
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 200, 500);
    expect(m.textEditable(m.drawings[m.drawings.length - 1]!.id)).toBe(false);
    m.update(m.drawings[0]!.id, { style: { locked: true } });
    expect(m.textEditable(m.drawings[0]!.id)).toBe(false);
  });

  it('moved whole with the magnet on, a drawing keeps its shape: one point snaps, the rest move with it (2026-12-14)', () => {
    // A magnet that puts any point on the nearest multiple of 50 (as candles' OHLC would).
    const magnet: PaneCoords = { ...coords, pointAt: (x, y) => ({ time: Math.round(x / 10) * 1000, price: Math.round((1000 - y) / 50) * 50 }) };
    const m = new DrawingManager(() => {});
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 300, 420);
    const d = m.drawings[0]!;
    expect(d.points.map((p) => p.price)).toEqual([500, 580]);
    m.beginDrag(magnet, d.id, 'body', 110, 497);
    m.dragTo(magnet, 160, 460);
    m.endDrag(true);
    const [a, b] = m.drawings[0]!.points;
    // The grabbed end snapped (500 + 37 → 550); the other moved the same: the 80 between them stays.
    expect(a!.price).toBe(550);
    expect(b!.price - a!.price).toBe(80);
    expect(b!.time - a!.time).toBe(20_000);
  });

  it('locked drawings select but do not drag', () => {
    const m = new DrawingManager(() => {});
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 300, 500);
    const d = m.drawings[0]!;
    m.update(d.id, { style: { locked: true, width: 3, dash: 'dashed' } });
    m.beginDrag(coords, d.id, 'body', 200, 500);
    m.dragTo(coords, 250, 450);
    m.endDrag(true);
    expect(m.drawings[0]!.points[0]).toEqual({ time: 10_000, price: 500 });
    expect(m.selectedId).toBe(d.id);
  });

  it('render context passes style, bars and helpers to the tool', () => {
    const seen: unknown[] = [];
    const tool: DrawingDefinition = {
      type: 'probe',
      name: { ko: '확인', en: 'Probe' },
      clicks: 1,
      distance: () => 99,
      render: (_d, rc) => seen.push([rc.width(2), rc.dash([1, 1]), rc.style.text, rc.bars.length, rc.barIndexAt(5)]),
    };
    const m = new DrawingManager(() => {}, drawingRegistry([tool]));
    m.set([{ id: 'a', type: 'probe', points: [{ time: 0, price: 1 }], style: { width: 3, dash: 'dotted', text: '메모' } }]);
    const painter = { ctx: { save() {}, restore() {} } } as never;
    m.render({ painter, coords, palette: { accent: '#000', background: '#fff' } as never }, [], [{ time: 0, open: 1, high: 1, low: 1, close: 1 }], () => 7);
    expect(seen).toEqual([[3, [1.5, 3], '메모', 1, 7]]);
  });

  it('hit-tests and drags handles and bodies', () => {
    const m = new DrawingManager(() => {});
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 300, 500);
    const id = m.drawings[0]!.id;

    expect(m.hitTest(coords, 200, 503, 5)).toEqual({ kind: 'drawing', id, part: 'body' });
    expect(m.hitTest(coords, 200, 520, 5)).toBeNull();
    expect(m.hitTest(coords, 301, 499, 5)).toEqual({ kind: 'drawing', id, part: 1 });

    m.beginDrag(coords, id, 'body', 200, 500);
    m.dragTo(coords, 250, 450);
    m.endDrag(true);
    expect(m.drawings[0]!.points).toEqual([
      { time: 15_000, price: 550 },
      { time: 35_000, price: 550 },
    ]);
  });

  it('Shift (TradingView): a line goes at a multiple of 45°; an end dragged too; moved whole, only sideways or up and down', () => {
    const m = new DrawingManager(() => {});
    // The line being drawn (private: read only here).
    const next = () => (m as unknown as { draft: { drawing: { points: unknown[] } } }).draft.drawing.points[1];
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    // Nearly flat: level at the first point's price.
    m.previewAt(coords, 300, 480, true);
    expect(next()).toEqual({ time: 30_000, price: 500 });
    // Nearly upright: the first point's time.
    m.previewAt(coords, 110, 300, true);
    expect(next()).toEqual({ time: 10_000, price: 700 });
    // Let go of Shift: free again.
    m.previewAt(coords, 110, 300);
    expect(next()).toEqual({ time: 11_000, price: 700 });
    // Placed near 45°: on a bar, then back on the 45° line from there.
    m.createAt(coords, 305, 280, undefined, true);
    const line = m.drawings[0]!;
    expect(line.points).toEqual([
      { time: 10_000, price: 500 },
      { time: 31_000, price: 710 },
    ]);

    // An end dragged with Shift: level with the other end.
    m.beginDrag(coords, line.id, 1, 310, 290);
    m.dragTo(coords, 330, 470, true);
    m.endDrag(true);
    expect(line.points[1]).toEqual({ time: 33_000, price: 500 });

    // Moved whole: sideways keeps every price, up and down keeps every time.
    m.beginDrag(coords, line.id, 'body', 200, 500);
    m.dragTo(coords, 260, 485, true);
    expect(line.points).toEqual([
      { time: 16_000, price: 500 },
      { time: 39_000, price: 500 },
    ]);
    m.dragTo(coords, 210, 400, true);
    expect(line.points).toEqual([
      { time: 10_000, price: 600 },
      { time: 33_000, price: 600 },
    ]);
    m.endDrag(true);

    // Not a line (a rectangle-like tool, a horizontal line): Shift changes nothing while drawing.
    m.setTool('fibonacci');
    m.createAt(coords, 100, 500);
    m.previewAt(coords, 300, 480, true);
    expect(next()).toEqual({ time: 30_000, price: 520 });
  });

  it('Esc cancels a draft, then deselects', () => {
    const m = new DrawingManager(() => {});
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.cancel();
    expect(m.tool).toBeNull();
    m.createAt(coords, 100, 500); // no tool: ignored
    expect(m.drawings).toHaveLength(0);
  });
});

describe('handles that set settings (dragHandle)', () => {
  it('a knob drag changes options, not points; other handles still move points', () => {
    const knob: DrawingDefinition = {
      type: 'knob-test',
      name: { ko: '노브', en: 'Knob' },
      clicks: 1,
      handles: (g, d) => {
        const [x, y] = g.points[0]!;
        const size = Number(d.style?.options?.size ?? 20);
        return [[x, y], [x + size, y]];
      },
      dragHandle: (g, _d, index, x) => (index === 1 ? { size: Math.round(x - g.points[0]![0]) } : null),
      distance: (g, x, y) => Math.hypot(x - g.points[0]![0], y - g.points[0]![1]),
      render: () => {},
    };
    const m = new DrawingManager(() => {}, new Map([['knob-test', knob]]));
    m.setTool('knob-test');
    m.createAt(coords, 100, 500);
    const d = m.drawings[0]!;
    const at = { ...d.points[0]! };
    m.select(d.id);
    expect(m.hitTest(coords, 120, 500, 3)).toEqual({ kind: 'drawing', id: d.id, part: 1 });
    m.beginDrag(coords, d.id, 1, 120, 500);
    m.dragTo(coords, 160, 470);
    m.endDrag(true);
    expect(m.drawings[0]!.style?.options?.size).toBe(60);
    expect(m.drawings[0]!.points).toEqual([at]);
    m.beginDrag(coords, d.id, 0, 100, 500);
    m.dragTo(coords, 130, 500);
    m.endDrag(true);
    expect(m.drawings[0]!.points[0]!.price).toBe(at.price);
    expect(m.drawings[0]!.points[0]!.time).not.toBe(at.time);
  });
});

describe('TradingLayer orders', () => {
  it('moves an order on drag and reverts when onMove returns false', async () => {
    const layer = new TradingLayer(() => {});
    const onMove = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(undefined);
    const handle = layer.addOrder({ price: 100, quantity: 1, side: 'buy', onMove });

    expect(layer.hitTest((p) => 1000 - p, 500, 902, 5)).toEqual({ kind: 'order', id: handle.id, part: 'line' });

    layer.beginDrag(handle.id);
    layer.dragTo(120);
    layer.endDrag();
    expect(onMove).toHaveBeenCalledWith(120);
    await Promise.resolve();
    await Promise.resolve();
    expect(layer.hitTest((p) => 1000 - p, 500, 900, 2)?.kind).toBe('order'); // reverted to 100

    layer.beginDrag(handle.id);
    layer.dragTo(130);
    layer.endDrag();
    await Promise.resolve();
    await Promise.resolve();
    expect(layer.hitTest((p) => 1000 - p, 500, 870, 2)?.kind).toBe('order'); // kept at 130
  });

  it('is not draggable without onMove', () => {
    const layer = new TradingLayer(() => {});
    layer.addOrder({ price: 100, quantity: 1, side: 'sell' });
    expect(layer.hitTest((p) => 1000 - p, 500, 900, 5)).toBeNull();
  });
});

describe('snapToOhlc', () => {
  it('picks the OHLC value nearest to the pointer', async () => {
    const { snapToOhlc } = await import('./magnet.js');
    const bar = { time: 0, open: 100, high: 120, low: 90, close: 110 };
    const priceToY = (p: number) => 1000 - p * 5; // 120 → 400, 110 → 450, 100 → 500, 90 → 550
    expect(snapToOhlc(bar, 390, priceToY)).toBe(120);
    expect(snapToOhlc(bar, 460, priceToY)).toBe(110);
    expect(snapToOhlc(bar, 540, priceToY)).toBe(90);
  });
});

describe('자석: 약하게 · 강하게', () => {
  it('strong takes the nearest OHLC anywhere; weak only within a few px', async () => {
    const { magnetPrice, WEAK_MAGNET_PX } = await import('./magnet.js');
    const bar = { time: 0, open: 100, high: 120, low: 90, close: 110 };
    const priceToY = (p: number) => 1000 - p * 5; // 120 → 400, 110 → 450, 100 → 500, 90 → 550
    expect(magnetPrice(bar, 425 - 1, priceToY, 'strong')).toBe(120);
    expect(magnetPrice(bar, 425 - 1, priceToY, 'weak')).toBeNull(); // 24px from the high
    expect(magnetPrice(bar, 400 + WEAK_MAGNET_PX - 1, priceToY, 'weak')).toBe(120);
    expect(magnetPrice(bar, 400, priceToY, 'off')).toBeNull();
  });
});

describe('a tool remembers what was last picked for it', () => {
  it('settings (연장 · 로그 · 배경), levels and line style carry to the next drawing; text, lock and 보임 do not', () => {
    const defaults: string[] = [];
    const m = new DrawingManager((c) => c === 'defaults' && defaults.push(c));
    m.setTool('fibonacci');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 300, 300);
    const first = m.drawings[0]!;
    const levels = [{ value: 0, on: true }, { value: 0.5, on: true, color: '#123456' }, { value: 1, on: false }];
    m.update(first.id, {
      color: '#7048E8',
      style: { width: 2, dash: 'dashed', options: { extendLeft: true, extendRight: true, log: true, background: false }, levels, text: 'memo', locked: true, intervals: { minutes: { on: false } } as never },
    });
    expect(defaults).toHaveLength(1);
    // Changing the first one later doesn't reach into what the next one got.
    m.setTool('fibonacci');
    m.createAt(coords, 400, 500);
    m.createAt(coords, 600, 300);
    const second = m.drawings[1]!;
    expect(second.color).toBe('#7048E8');
    expect(second.style).toEqual({ width: 2, dash: 'dashed', options: { extendLeft: true, extendRight: true, log: true, background: false }, levels });
    second.style!.options!.extendLeft = false;
    second.style!.levels![1]!.color = '#000000';
    expect(m.defaults.fibonacci!.style!.options!.extendLeft).toBe(true);
    expect(m.defaults.fibonacci!.style!.levels![1]!.color).toBe('#123456');
    // Another tool keeps its own.
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 300, 300);
    expect(m.drawings[2]!.style).toBeUndefined();
  });

  it('기본 모양으로: color null drops it, and the tool starts plain again', () => {
    const m = new DrawingManager(() => {});
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 300, 300);
    const id = m.drawings[0]!.id;
    m.update(id, { color: '#F04452', style: { width: 3, options: { extendRight: true } } });
    m.update(id, { color: null, style: { text: 'kept' } });
    expect(m.drawings[0]!.color).toBeUndefined();
    expect(m.defaults.trendline).toEqual({});
    m.setTool('trendline');
    m.createAt(coords, 400, 500);
    m.createAt(coords, 600, 300);
    expect(m.drawings[1]!.color).toBeUndefined();
    expect(m.drawings[1]!.style).toBeUndefined();
  });
});

describe('custom drawing definitions', () => {
  /** One click → entry, target 10 above, stop 5 below, 3 bars wide; target/stop share their time. */
  const position: DrawingDefinition = {
    type: 'position',
    name: { ko: '포지션', en: 'Position' },
    clicks: 1,
    create: ([p]) => [p!, { time: p!.time + 3000, price: p!.price + 10 }, { time: p!.time + 3000, price: p!.price - 5 }],
    constrain: (pts, i) => (i === 0 ? pts : pts.map((p, j) => (j === 0 ? p : { ...p, time: pts[i]!.time }))),
    distance: (g, x, y) => Math.abs(y - g.points[0]![1]),
    render: () => {},
  };

  it('expands clicks with create() and keeps points consistent with constrain()', () => {
    const m = new DrawingManager(() => {}, drawingRegistry([position]));
    m.setTool('position');
    m.createAt(coords, 100, 500);
    const d = m.drawings[0]!;
    expect(d.points).toEqual([
      { time: 10_000, price: 500 },
      { time: 13_000, price: 510 },
      { time: 13_000, price: 495 },
    ]);
    // Drag the stop handle (index 2) right: the target follows in time.
    m.beginDrag(coords, d.id, 2, 130, 505);
    m.dragTo(coords, 200, 505);
    m.endDrag(true);
    expect(m.drawings[0]!.points[1]!.time).toBe(20_000);
  });

  it('rejects unknown tools and keeps unknown saved drawings without drawing them', () => {
    const m = new DrawingManager(() => {});
    expect(() => m.setTool('position')).toThrow();
    m.set([{ id: 'x', type: 'position', points: [{ time: 0, price: 1 }] }]);
    expect(m.drawings).toHaveLength(1);
    expect(m.hitTest(coords, 0, 999, 5)).toBeNull();
  });
});

describe('TradingLayer alerts', () => {
  it('drags alert lines like orders', () => {
    const layer = new TradingLayer(() => {});
    const onMove = vi.fn();
    const handle = layer.addAlert({ price: 100, onMove });
    expect(layer.hitTest((p) => 1000 - p, 500, 900, 5)).toEqual({ kind: 'order', id: handle.id, part: 'line' });
    layer.beginDrag(handle.id);
    layer.dragTo(110);
    layer.endDrag();
    expect(onMove).toHaveBeenCalledWith(110);
  });
});

describe('TradingLayer labels over lines', () => {
  const draw = (layer: TradingLayer) => {
    const calls: string[] = [];
    const painter = {
      ctx: { save() {}, restore() {} },
      pillWidth: (segs: { text: string }[]) => segs.reduce((w, s) => w + s.text.length * 7 + 16, 0),
      hLine: (y: number) => calls.push(`line ${y}`),
      vLine: () => calls.push('divider'),
      pill: (segs: { text: string }[]) => calls.push(`pill ${segs.map((s) => s.text).join(' | ')}`),
      text: () => {},
    } as never;
    const coords = { priceToY: (p: number) => 1000 - p, formatPrice: (p: number) => String(p), plotWidth: 800, height: 1000 } as never;
    layer.render({ painter, coords, palette: { up: 'g', down: 'r', text: 't', textSecondary: 's', background: 'b' } as never }, [], () => 0, () => 0, { position: 'P', buy: '매수', sell: '매도', alert: '알림' } as never, []);
    return calls;
  };

  it('every line first, the labels (and their ×) only in renderLabels, over them', () => {
    const layer = new TradingLayer(() => {});
    layer.addOrder({ price: 100, quantity: 1, side: 'buy', label: '지정가', onMove: () => {}, onCancel: () => {} });
    layer.addAlert({ price: 150, onMove: () => {}, onCancel: () => {} });
    const calls = draw(layer);
    expect(calls).toEqual(['line 900', 'line 850']);
    layer.renderLabels();
    expect(calls.slice(2)).toEqual(['pill 매수 지정가 1 | ×', 'divider', 'pill 알림 | ×', 'divider']);
    // Drawn once: the next frame renders again.
    layer.renderLabels();
    expect(calls).toHaveLength(6);
  });

  it("an order's × wins over an alert line running right by it", () => {
    const layer = new TradingLayer(() => {});
    const alert = layer.addAlert({ price: 101, onMove: () => {}, onCancel: () => {} });
    const order = layer.addOrder({ price: 100, quantity: 1, side: 'buy', label: '지정가', onMove: () => {}, onCancel: () => {} });
    draw(layer);
    const rects = (layer as unknown as { labelRects: Map<string, { cancel: { x: number; y: number; w: number; h: number } }> }).labelRects;
    const x = rects.get(order.id)!.cancel;
    // The alert's line is 1px away, inside the tolerance: still the order's ×.
    expect(layer.hitTest((p) => 1000 - p, x.x + x.w / 2, 900, 5)).toEqual({ kind: 'order', id: order.id, part: 'cancel' });
    // Away from the labels: the nearer line.
    expect(layer.hitTest((p) => 1000 - p, 400, 899.2, 5)).toEqual({ kind: 'order', id: alert.id, part: 'line' });
    expect(layer.hitTest((p) => 1000 - p, 400, 900.4, 5)).toEqual({ kind: 'order', id: order.id, part: 'line' });
  });

  it("a position's × (with onClose) closes it; none without", () => {
    const layer = new TradingLayer(() => {});
    let closed = 0;
    const pos = layer.addPosition({ price: 100, quantity: 2, side: 'long', label: '롱 5배', onClose: () => closed++ });
    const bare = layer.addPosition({ price: 300, quantity: 1, side: 'long', label: '평균단가' });
    const calls = draw(layer);
    layer.renderLabels();
    expect(calls).toContain('pill 롱 5배 · 2 | ×');
    expect(calls).toContain('pill 평균단가 · 1');
    const rects = (layer as unknown as { labelRects: Map<string, { cancel: { x: number; y: number; w: number; h: number } | null }> }).labelRects;
    expect(rects.has(bare.id)).toBe(false);
    const x = rects.get(pos.id)!.cancel!;
    const hit = layer.hitTest((p) => 1000 - p, x.x + x.w / 2, 900, 5);
    expect(hit).toEqual({ kind: 'order', id: pos.id, part: 'cancel' });
    layer.cancel(pos.id);
    expect(closed).toBe(1);
  });

  it("a position's TP · SL tabs and buttons come before its label, the × last; the order is a setting", () => {
    type R = { x: number; y: number; w: number; h: number };
    const layer = new TradingLayer(() => {});
    const pos = layer.addPosition({
      price: 100,
      quantity: 2,
      side: 'long',
      onClose: () => {},
      actions: [{ text: '반전', onClick: () => {} }],
      pulls: [
        { text: 'TP', tone: 'up', onPull: () => {} },
        { text: 'SL', tone: 'down', onPull: () => {} },
      ],
    });
    const where = () => {
      draw(layer);
      const inner = layer as unknown as { pullRects: Map<string, R[]>; actionRects: Map<string, R[]>; labelRects: Map<string, { label: R; cancel: R }> };
      const [tp, sl] = inner.pullRects.get(pos.id)!;
      const flip = inner.actionRects.get(pos.id)![0]!;
      const { label, cancel } = inner.labelRects.get(pos.id)!;
      return { tp: tp!.x, sl: sl!.x, flip: flip.x, x: cancel.x, start: label.x, end: label.x + label.w, xEnd: cancel.x + cancel.w };
    };
    const a = where();
    expect(a.flip).toBe(a.start);
    expect(a.flip < a.tp && a.tp < a.sl && a.sl < a.x).toBe(true);
    expect(a.xEnd).toBe(a.end);
    layer.setLabelOptions({ order: ['label', 'actions', 'pulls'] });
    const b = where();
    expect(b.flip > b.start && b.tp > b.flip && b.sl > b.tp && b.x > b.sl).toBe(true);
    expect(b.xEnd).toBe(b.end);
  });

  it('labelOrder: each part once, the missing ones put back', () => {
    expect(labelOrder(undefined)).toEqual(['actions', 'pulls', 'label']);
    expect(labelOrder(['label', 'pulls'])).toEqual(['actions', 'label', 'pulls']);
    expect(labelOrder(['actions', 'actions', 'x', 'label', 'pulls'])).toEqual(['actions', 'label', 'pulls']);
  });

  it("a position's buttons sit before its text, the × after it; a press runs that one", () => {
    const layer = new TradingLayer(() => {});
    let flipped = 0;
    const pos = layer.addPosition({ price: 100, quantity: 2, side: 'long', label: '롱 5배', onClose: () => {}, actions: [{ text: '반전', onClick: () => flipped++ }] });
    const calls = draw(layer);
    layer.renderLabels();
    expect(calls).toContain('pill 반전');
    expect(calls).toContain('pill 롱 5배 · 2 | ×');
    const rects = (layer as unknown as { actionRects: Map<string, { x: number; y: number; w: number; h: number }[]> }).actionRects.get(pos.id)!;
    const r = rects[0]!;
    expect(layer.hitTest((p) => 1000 - p, r.x + r.w / 2, 900, 5)).toEqual({ kind: 'action', id: pos.id, index: 0 });
    layer.action(pos.id, 0, (x) => x);
    expect(flipped).toBe(1);
  });

  it("right-aligned: the label (its × last) ends clear of the price axis's + (22 px, 4 px in)", () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ align: 'right' });
    const order = layer.addOrder({ price: 100, quantity: 1, side: 'buy', label: '대기', onMove: () => {}, onCancel: () => {} });
    draw(layer);
    const rects = (layer as unknown as { labelRects: Map<string, { label: { x: number; w: number }; cancel: { x: number; w: number } }> }).labelRects.get(order.id)!;
    expect(rects.cancel.x + rects.cancel.w).toBe(rects.label.x + rects.label.w);
    expect(rects.label.x + rects.label.w).toBeLessThanOrEqual(800 - 26 - 4);
  });
});

describe('stackLabels: labels of lines at nearly the same price', () => {
  it('apart: each on its own line', () => {
    expect(stackLabels([{ y: 100 }, { y: 200 }], 22, 10, 990)).toEqual([100, 200]);
  });

  it("a stop just above a position: the stop's label goes up, the position's stays on its line", () => {
    // 매도 손절 44,232.9 (y 95) over 롱 5배 44,158.4 (y 105).
    expect(stackLabels([{ y: 105, fixed: true }, { y: 95 }], 22, 10, 990)).toEqual([105, 83]);
    // Below it: down.
    expect(stackLabels([{ y: 105, fixed: true }, { y: 112 }], 22, 10, 990)).toEqual([105, 127]);
  });

  it('a run of close orders keeps its price order, spread around its middle', () => {
    expect(stackLabels([{ y: 100 }, { y: 104 }, { y: 108 }], 22, 10, 990)).toEqual([82, 104, 126]);
  });

  it('pushed clusters merge, and stay inside the pane', () => {
    const ys = stackLabels([{ y: 5 }, { y: 12 }, { y: 30 }], 22, 10, 990);
    expect(ys).toEqual([10, 32, 54]);
  });
});

describe('TradingLayer: stacked labels', () => {
  const draw = (layer: TradingLayer) => {
    const calls: string[] = [];
    const painter = {
      ctx: { save() {}, restore() {} },
      pillWidth: (segs: { text: string }[]) => segs.reduce((w, s) => w + s.text.length * 7 + 16, 0),
      hLine: (y: number, x1: number) => calls.push(`line ${y} from ${x1}`),
      vLine: (x: number, y1: number, y2: number) => calls.push(`stem ${x} ${y1}→${y2}`),
      pill: (segs: { text: string }[], x: number, y: number) => calls.push(`pill ${segs.map((s) => s.text).join(' | ')} @${x},${y}`),
      text: () => {},
    } as never;
    const coords = { priceToY: (p: number) => 1000 - p, formatPrice: (p: number) => String(p), plotWidth: 800, height: 1000 } as never;
    layer.render({ painter, coords, palette: { up: 'g', down: 'r', text: 't', textSecondary: 's', background: 'b' } as never }, [{ time: 0, open: 1, high: 1, low: 1, close: 110 }] as never, () => 0, () => 0, { position: 'P', buy: '매수', sell: '매도', alert: '알림' } as never, []);
    layer.renderLabels();
    return calls;
  };

  it("a stop 5 px over a position: the stop's label sits on top with a stem down to its line; clicks follow it", () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ buttons: false });
    layer.addPosition({ price: 100, quantity: 1, side: 'long', label: '롱' });
    const stop = layer.addOrder({ price: 105, quantity: 1, side: 'sell', label: '손절 ≤', onMove: () => {} });
    const calls = draw(layer);
    expect(calls).toContain('pill 롱 · 1 | +10 (+10.00%) @12,900');
    expect(calls).toContain('pill 매도 손절 ≤ 1 @12,878');
    // Stem from the label's bottom (878 + 10) to the line (895), 10 px in from its left edge.
    expect(calls).toContain('stem 22 888→895');
    const rect = (layer as unknown as { labelRects: Map<string, { label: { y: number } }> }).labelRects.get(stop.id)!;
    expect(rect.label.y).toBe(868);
    expect(layer.hitTest((p) => 1000 - p, 20, 870, 5)).toEqual({ kind: 'order', id: stop.id, part: 'line' });
  });

  it('kind and P&L format options', () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ kind: false, pnlFormat: 'percent', buttons: false });
    layer.addPosition({ price: 100, quantity: 1, side: 'long', label: '롱' });
    layer.addOrder({ price: 300, quantity: 2, side: 'sell', label: '익절 ≥' });
    const calls = draw(layer);
    expect(calls).toContain('pill 롱 · 1 | +10.00% @12,900');
    expect(calls).toContain('pill 매도 2 @12,700');
  });
});

describe('TradingLayer: compact labels', () => {
  const draw = (layer: TradingLayer) => {
    const calls: string[] = [];
    const painter = {
      ctx: { save() {}, restore() {} },
      pillWidth: (segs: { text: string }[]) => segs.reduce((w, s) => w + s.text.length * 7 + 16, 0),
      hLine: () => {},
      vLine: () => {},
      pill: (segs: { text: string }[]) => calls.push(segs.map((s) => s.text).join(' | ')),
      text: () => {},
    } as never;
    const coords = { priceToY: (p: number) => 1000 - p, formatPrice: (p: number) => p.toFixed(1), plotWidth: 800, height: 1000 } as never;
    layer.render({ painter, coords, palette: { up: 'g', down: 'r', text: 't', textSecondary: 's', background: 'b' } as never }, [{ time: 0, open: 1, high: 1, low: 1, close: 110 }] as never, () => 0, () => 0, { position: 'P', buy: '매수', sell: '매도', alert: '알림' } as never, []);
    layer.renderLabels();
    return calls;
  };
  const setup = (compact: boolean) => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ compact, price: true, pnlFormat: 'amount' });
    layer.addPosition({ price: 100, quantity: 2, side: 'long', label: '롱 10배', pnlPrecision: 2 });
    const closes = { entryPrice: 100, side: 'long' as const, pnlPrecision: 2 };
    const tp = layer.addOrder({ price: 300, quantity: 2, side: 'sell', label: '익절 ≥', shortLabel: 'TP', closes, onMove: () => {}, onCancel: () => {} });
    layer.addOrder({ price: 600, quantity: 1, side: 'buy', label: '지정가', onCancel: () => {} });
    return { layer, tp };
  };

  it('compact: no price, the short kind and no direction, the P&L at the line; × still last', () => {
    const { layer, tp } = setup(true);
    expect(draw(layer)).toEqual(['롱 10배 2 | +20.00', 'TP 2 | +400.00 | ×', '지정가 1 | ×']);
    const rects = (layer as unknown as { labelRects: Map<string, { label: { x: number; w: number }; cancel: { x: number; w: number } }> }).labelRects.get(tp.id)!;
    expect(rects.cancel.x + rects.cancel.w).toBe(rects.label.x + rects.label.w);
  });

  it('detailed: as before, plus the P&L at the line', () => {
    const { layer } = setup(false);
    expect(draw(layer)).toEqual(['롱 10배 · 100.0 · 2 | +20.00', '매도 익절 ≥ 300.0 2 | +400.00 | ×', '매수 지정가 600.0 1 | ×']);
  });

  it("the P&L follows a drag", () => {
    const { layer, tp } = setup(true);
    layer.beginDrag(tp.id);
    layer.dragTo(250);
    expect(draw(layer)).toContain('TP 2 | +300.00 | ×');
  });
});

describe('TradingLayer: pull tabs', () => {
  const draw = (layer: TradingLayer) => {
    const calls: string[] = [];
    const painter = {
      ctx: { save() {}, restore() {} },
      pillWidth: (segs: { text: string }[]) => segs.reduce((w, s) => w + s.text.length * 7 + 16, 0),
      hLine: (y: number) => calls.push(`line ${y}`),
      vLine: () => {},
      pill: (segs: { text: string }[], x: number, y: number) => calls.push(`pill ${segs.map((s) => s.text).join(' | ')} @${x},${y}`),
      text: () => {},
    } as never;
    const coords = { priceToY: (p: number) => 1000 - p, formatPrice: (p: number) => String(p), plotWidth: 800, height: 1000 } as never;
    layer.render({ painter, coords, palette: { up: 'g', down: 'r', text: 't', textSecondary: 's', background: 'b' } as never }, [], () => 0, () => 0, { position: 'P', buy: '매수', sell: '매도', alert: '알림' } as never, []);
    layer.renderLabels();
    return calls;
  };

  it("TP and SL tabs sit before the label; dragging one draws a dashed line with its preview and hands over the price on release", () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ align: 'right' });
    const onPull = vi.fn();
    const line = layer.addAlert({
      price: 500,
      label: '주문',
      onMove: () => {},
      pulls: [
        { text: 'TP', tone: 'up', preview: (p) => `TP ${p - 500}`, onPull },
        { text: 'SL', tone: 'down', onPull: () => {} },
      ],
    });
    const calls = draw(layer);
    // 주문 is 2×7+16 = 30 wide, ending 32 from the edge (x 738); TP and SL (30 each in this painter) before it, 3 apart.
    expect(calls).toContain('pill 주문 @738,500');
    expect(calls).toContain('pill SL @705,500');
    expect(calls).toContain('pill TP @672,500');
    expect(layer.hitTest((p) => 1000 - p, 690, 500, 5)).toEqual({ kind: 'pull', id: line.id, index: 0 });
    layer.beginPull(line.id, 0);
    layer.pullTo(540);
    const pulling = draw(layer);
    expect(pulling).toContain('line 460');
    expect(pulling).toContain('pill TP 40 @717,460');
    layer.endPull(true);
    expect(onPull).toHaveBeenCalledWith(540, 1);
    // A clamp keeps the pulled price on its side.
    const clamped = vi.fn();
    const below = layer.addAlert({ price: 500, onMove: () => {}, pulls: [{ text: 'TP', tone: 'up', clamp: (p) => Math.max(p, 501), onPull: clamped }] });
    layer.beginPull(below.id, 0);
    layer.pullTo(450);
    layer.endPull(true);
    expect(clamped).toHaveBeenCalledWith(501, 1);
    // A tap (no move) pulls nothing.
    layer.beginPull(line.id, 0);
    layer.endPull(false);
    expect(onPull).toHaveBeenCalledTimes(1);
  });
});

describe('TradingLayer: label buttons, tone, value, a label that follows the pointer', () => {
  const draw = (layer: TradingLayer) => {
    const calls: string[] = [];
    const painter = {
      ctx: { save() {}, restore() {}, fillRect() {}, createLinearGradient: () => ({ addColorStop() {} }) },
      pillWidth: (segs: { text: string }[]) => segs.reduce((w, s) => w + s.text.length * 7 + 16, 0),
      hLine: (y: number, _x: number, _w: number, color: string) => calls.push(`line ${y} ${color}`),
      vLine: () => {},
      pill: (segs: { text: string; bg: string }[], x: number, y: number) => calls.push(`pill ${segs.map((s) => `${s.text}/${s.bg}`).join(' | ')} @${x},${y}`),
      text: () => {},
    } as never;
    const coords = { priceToY: (p: number) => 1000 - p, formatPrice: (p: number) => String(p), plotWidth: 800, height: 1000 } as never;
    layer.render({ painter, coords, palette: { up: '#00aa00', down: '#aa0000', text: 't', textSecondary: 's', background: 'b' } as never }, [], () => 0, () => 0, { position: 'P', buy: '매수', sell: '매도', alert: '알림' } as never, []);
    layer.renderLabels();
    return calls;
  };

  it('a button on the label is hit and clicked with its page rect', () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ align: 'right' });
    const onClick = vi.fn();
    const line = layer.addAlert({ price: 500, label: '주문', onMove: () => {}, actions: [{ text: '롱', tone: 'up', onClick }] });
    const calls = draw(layer);
    // 주문 (30), a 4 px gap, then 롱 (1×7+16 = 23) as its own pill, ending 32 from the edge.
    expect(calls).toContain('pill 주문/s @711,500');
    expect(calls).toContain('pill 롱/#00aa00 @745,500');
    expect(layer.hitTest((p) => 1000 - p, 750, 500, 5)).toEqual({ kind: 'action', id: line.id, index: 0 });
    layer.action(line.id, 0, (r) => ({ ...r, x: r.x + 100 }));
    expect(onClick).toHaveBeenCalledWith({ x: 845, y: 490, w: 23, h: 20 });
  });

  it('an attached button joins the one before it: one pill, both hit on their own', () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ align: 'right' });
    const line = layer.addAlert({
      price: 500,
      label: '',
      onMove: () => {},
      actions: [
        { text: '롱', tone: 'up', onClick: () => {} },
        { text: '', tone: 'up', attach: true, chevron: true, onClick: () => {} },
      ],
    });
    const calls = draw(layer);
    // 롱 (23) + the ⌄ part (0×7+16 = 16), no gap: 39 wide, ending 32 from the edge.
    expect(calls).toContain('pill 롱/#00aa00 | /#00aa00 @729,500');
    expect(layer.hitTest((p) => 1000 - p, 740, 500, 2)).toEqual({ kind: 'action', id: line.id, index: 0 });
    expect(layer.hitTest((p) => 1000 - p, 760, 500, 2)).toEqual({ kind: 'action', id: line.id, index: 1 });
    // A click on either part reports the whole button.
    const onClick = vi.fn();
    line.update({ actions: [{ text: '롱', tone: 'up', onClick: () => {} }, { text: '', tone: 'up', attach: true, chevron: true, onClick }] });
    draw(layer);
    layer.action(line.id, 1, (r) => r);
    expect(onClick).toHaveBeenCalledWith({ x: 729, y: 490, w: 39, h: 20 });
  });

    it('cancelDrag drops a drag without moving the line (a pressed button that was only clicked)', () => {
    const layer = new TradingLayer(() => {});
    const onMove = vi.fn();
    const line = layer.addAlert({ price: 500, onMove });
    layer.beginDrag(line.id);
    layer.dragTo(510);
    layer.cancelDrag();
    layer.endDrag();
    expect(onMove).not.toHaveBeenCalled();
  });

    it("an empty label with buttons draws the buttons alone; a 'field' is outlined on the background", () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ align: 'right' });
    const line = layer.addAlert({
      price: 500,
      label: '',
      onMove: () => {},
      actions: [
        { text: '1 BTC ▾', look: 'field', onClick: () => {} },
        { text: '롱', tone: 'up', onClick: () => {} },
      ],
    });
    const calls = draw(layer);
    // 1 BTC ▾ (7×7+16 = 65), gap 4, 롱 (23): 92 wide, ending 32 from the edge.
    expect(calls).toContain('pill 1 BTC ▾/b @676,500');
    expect(calls).toContain('pill 롱/#00aa00 @745,500');
    expect(calls.filter((c) => c.startsWith('pill'))).toHaveLength(2);
    expect(layer.hitTest((p) => 1000 - p, 700, 500, 5)).toEqual({ kind: 'action', id: line.id, index: 0 });
  });

    it("tone colors a take-profit up whatever its side; size: 'value' shows quantity × price", () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ compact: true, size: 'value', buttons: false });
    layer.addOrder({ price: 300, quantity: 2, side: 'sell', label: '익절', shortLabel: 'TP', tone: 'up' });
    const calls = draw(layer);
    expect(calls).toContain('line 700 #00aa00');
    expect(calls.some((c) => c.startsWith('pill TP 600.00/#00aa00'))).toBe(true);
  });

  it('with onLabelMove the label follows the pointer sideways while dragged, and stays there', () => {
    const layer = new TradingLayer(() => {});
    layer.setLabelOptions({ align: 'right', buttons: false });
    const onLabelMove = vi.fn();
    const line = layer.addOrder({ price: 300, quantity: 1, side: 'sell', label: 'TP', onMove: () => {}, onLabelMove });
    draw(layer);
    layer.beginDrag(line.id);
    layer.dragTo(320, 200);
    // '매도 TP 1' is 7×7+16 = 65 wide: centered on 200.
    expect(draw(layer)).toContain('pill 매도 TP 1/#aa0000 @167.5,680');
    layer.endDrag();
    expect(onLabelMove).toHaveBeenCalledWith(0.25);
    expect(draw(layer)).toContain('pill 매도 TP 1/#aa0000 @167.5,680');
  });
});

describe('DrawingManager: paths, 연속 그리기, hiding, remembered styles', () => {
  const path: DrawingDefinition = { type: 'path', name: { ko: '경로', en: 'Path' }, clicks: 2, open: true, distance: () => 0, render: () => {} };

  it('an open tool adds a point per click and finishes on a click on the last point', () => {
    const m = new DrawingManager(() => {}, drawingRegistry([path]));
    m.setTool('path');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 200, 400);
    m.previewAt(coords, 250, 450);
    m.createAt(coords, 300, 500);
    expect(m.drawings).toHaveLength(0);
    m.createAt(coords, 302, 501); // the double-click's second click
    expect(m.drawings).toHaveLength(1);
    expect(m.drawings[0]!.points).toHaveLength(3);
    expect(m.tool).toBeNull();
  });

  it('an open tool finishes on a click on its first point, on Enter (finishOpen) or Esc', () => {
    const m = new DrawingManager(() => {}, drawingRegistry([path]));
    m.setTool('path');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 200, 400);
    m.createAt(coords, 300, 500);
    m.createAt(coords, 101, 499);
    expect(m.drawings[0]!.points).toHaveLength(3);

    m.setTool('path');
    m.createAt(coords, 100, 500);
    expect(m.finishOpen()).toBe(false); // one point is too few
    m.createAt(coords, 200, 400);
    expect(m.finishOpen()).toBe(true);
    expect(m.drawings[1]!.points).toHaveLength(2);

    m.setTool('path');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 200, 400);
    m.createAt(coords, 300, 300);
    m.cancel();
    expect(m.drawings[2]!.points).toHaveLength(3);
  });

  it('keeps the tool armed with keepTool', () => {
    const m = new DrawingManager(() => {});
    m.keepTool = true;
    m.setTool('horizontal');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 100, 600);
    expect(m.drawings).toHaveLength(2);
    expect(m.tool).toBe('horizontal');
  });

  it('hidden drawings are skipped when hit testing; hiding all is undone by arming a tool', () => {
    const m = new DrawingManager(() => {});
    m.setTool('horizontal');
    m.createAt(coords, 100, 500);
    const id = m.drawings[0]!.id;
    expect(m.hitTest(coords, 400, 500, 4)).toMatchObject({ kind: 'drawing', id });
    m.update(id, { style: { hidden: true } });
    expect(m.hitTest(coords, 400, 500, 4)).toBeNull();
    m.update(id, { style: {} });
    m.setHiddenAll(true);
    expect(m.hitTest(coords, 400, 500, 4)).toBeNull();
    m.setTool('trendline');
    expect(m.hiddenAll).toBe(false);
  });

  it('a new drawing starts with the last color and style picked for its tool', () => {
    const changes: string[] = [];
    const m = new DrawingManager((c) => changes.push(c));
    m.setTool('trendline');
    m.createAt(coords, 100, 500);
    m.createAt(coords, 200, 400);
    m.update(m.drawings[0]!.id, { color: '#F04452', style: { width: 3, dash: 'dashed', text: 'x', locked: true } });
    expect(changes).toContain('defaults');
    expect(m.defaults.trendline).toEqual({ color: '#F04452', style: { width: 3, dash: 'dashed' } });
    m.setTool('trendline');
    m.createAt(coords, 300, 500);
    m.createAt(coords, 400, 400);
    expect(m.drawings[1]!.color).toBe('#F04452');
    expect(m.drawings[1]!.style).toEqual({ width: 3, dash: 'dashed' });
  });
});
