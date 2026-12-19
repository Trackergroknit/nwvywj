// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/**
 * 프라이스 스케일 라벨 배치: indicator lines' latest values on the price axis, each a badge of
 * `height` centred on its y, kept apart from each other and from the badges that don't move (the
 * last price, pre-market / after-hours, order lines) — as TradingView does, so a moving average
 * near the price isn't hidden under its badge when the chart is zoomed out.
 *
 * The fixed badges cut each pane into stretches. A label stays in the stretch its own y is in
 * (a value above the price stays above the price's badge), and within a stretch the labels keep
 * their order and are packed as close to their own y as they can: down from the top, then back up
 * from the bottom. A stretch too short for its labels hands the extra ones to the next.
 */

export interface AxisLabel {
  y: number;
  top: number;
  bottom: number;
}

/** A badge that stays where it is (its centre and height), in the same pixels as the labels. */
export interface FixedBadge {
  y: number;
  height: number;
}

export function placeAxisLabels<T extends AxisLabel>(labels: readonly T[], fixed: readonly FixedBadge[], height: number): T[] {
  const half = height / 2;
  const out = labels.map((l) => ({ ...l })).sort((a, b) => a.top - b.top || a.y - b.y);
  const panes = new Map<string, typeof out>();
  for (const l of out) {
    const k = `${l.top}|${l.bottom}`;
    const list = panes.get(k);
    if (list) list.push(l);
    else panes.set(k, [l]);
  }
  for (const list of panes.values()) {
    const { top, bottom } = list[0]!;
    // This pane's fixed badges, top to bottom, and the stretches between them.
    const walls = fixed.filter((f) => f.y + f.height / 2 > top && f.y - f.height / 2 < bottom).sort((a, b) => a.y - b.y);
    const stretches: { lo: number; hi: number; items: typeof out }[] = [];
    let lo = top;
    for (const w of walls) {
      stretches.push({ lo, hi: w.y - w.height / 2, items: [] });
      lo = w.y + w.height / 2;
    }
    stretches.push({ lo, hi: bottom, items: [] });
    // Each label to the stretch its own y is in (on a badge: the side of its middle it's on).
    for (const l of list) {
      let i = 0;
      while (i < walls.length && l.y >= walls[i]!.y) i++;
      stretches[i]!.items.push(l);
    }
    // A stretch too short for its labels (the price at the pane's bottom edge): the ones nearest
    // the next stretch go over there, keeping the order.
    const room = (s: (typeof stretches)[number]) => Math.max(0, Math.floor((s.hi - s.lo) / height));
    for (let i = stretches.length - 1; i > 0; i--) while (stretches[i]!.items.length > room(stretches[i]!)) stretches[i - 1]!.items.push(stretches[i]!.items.shift()!);
    for (let i = 0; i < stretches.length - 1; i++) while (stretches[i]!.items.length > room(stretches[i]!)) stretches[i + 1]!.items.unshift(stretches[i]!.items.pop()!);
    for (const s of stretches) {
      const items = s.items;
      for (let i = 0; i < items.length; i++) {
        const prev = items[i - 1];
        items[i]!.y = Math.max(items[i]!.y, s.lo + half, prev ? prev.y + height : -Infinity);
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const next = items[i + 1];
        items[i]!.y = Math.min(items[i]!.y, s.hi - half, next ? next.y - height : Infinity);
      }
    }
  }
  return out;
}
