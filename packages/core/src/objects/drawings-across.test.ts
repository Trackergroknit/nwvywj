// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { DrawingManager, type DrawingDefinition } from './drawings.js';

/** A one-point tool that says where it was drawn: across every pane when its option says so. */
const vertical: DrawingDefinition = {
  type: 'v',
  name: { ko: '수직선', en: 'Vertical' },
  clicks: 1,
  acrossPanes: (d) => d.style?.options?.across !== false,
  distance: () => 0,
  render: (_d, rc) => {
    rc.painter.line(rc.points[0]![0], 0, rc.points[0]![0], rc.coords.height, rc.color);
    rc.timeBadge(rc.points[0]![0], 0, rc.color);
  },
};

function render(m: DrawingManager, pane: string) {
  const lines: number[] = [];
  const timeBadges: unknown[] = [];
  const painter = { ctx: { save() {}, restore() {} }, line: (x: number) => lines.push(x), circle() {} } as never;
  const coords = { plotWidth: 800, height: 100, timeToX: () => 50, xToTime: () => 0, priceToY: () => 10, yToPrice: () => 0, barSpacing: 6 } as never;
  m.render({ painter, coords, palette: { accent: '#00f' } } as never, [], [], () => -1, timeBadges as never, pane);
  return { lines, timeBadges };
}

describe('a drawing across every pane (수직선 through the volume and indicators)', () => {
  const manager = (across: boolean) => {
    const m = new DrawingManager(() => {}, new Map([['v', vertical]]));
    m.paneOf = (d) => d.pane ?? 'main';
    m.drawings = [{ id: 'a', type: 'v', points: [{ time: 0, price: 1 }], style: { options: { across } } } as never];
    return m;
  };

  it('drawn on its own pane and on the others; its time badge once, from its own pane', () => {
    const m = manager(true);
    expect(m.acrossAny).toBe(true);
    const main = render(m, 'main');
    const vol = render(m, 'volume');
    expect(main.lines).toEqual([50]);
    expect(vol.lines).toEqual([50]);
    expect(main.timeBadges).toHaveLength(1);
    expect(vol.timeBadges).toHaveLength(0);
  });

  it('turned off: its own pane only', () => {
    const m = manager(false);
    expect(m.acrossAny).toBe(false);
    expect(render(m, 'volume').lines).toEqual([]);
    expect(render(m, 'main').lines).toEqual([50]);
  });

  it('not on this chart (its pane gone): nowhere', () => {
    const m = manager(true);
    m.paneOf = () => null;
    expect(render(m, 'volume').lines).toEqual([]);
  });
});
