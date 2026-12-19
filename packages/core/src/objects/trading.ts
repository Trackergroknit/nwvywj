// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import type { Bar } from '../types.js';
import { inRect, type PillIcon, type PillSegment, type Rect } from '../render/painter.js';
import { formatPrice } from '../price.js';
import { withAlpha } from '../render/indicator-draw.js';
import { newId, type AxisBadge, type ObjectHit, type ObjectRenderContext } from './types.js';

/**
 * A tab drawn beside a line's label that pulls a new price out of the line: dragged up or down, a
 * dashed line follows the pointer, and on release `onPull` gets its price — a take-profit or a
 * stop-loss pulled out of a position or an order being placed, as exchanges' "TP / SL" tabs.
 */
export interface PullTab {
  text: string;
  /** Its color: the chart's up or down color. */
  tone: 'up' | 'down';
  /** The dashed line's label while pulling (say the P&L at that price); default `text`. */
  preview?: (price: number) => string;
  /** Keeps the pulled price where it may go (a take-profit on its side of the entry). */
  clamp?: (price: number) => number;
  /** `at`: where across the plot (0…1) it was let go — for a label that stays there (`labelAt`). */
  onPull(price: number, at: number): void;
}

/** A button on a line's label (after its text, before the ×): an order's size, 매수 / 매도… */
export interface LabelAction {
  text: string;
  /** The chart's up or down color; default the line's own. */
  tone?: 'up' | 'down';
  /**
   * `button` (default): filled, in its tone, with room around the text. `field`: a soft box with a
   * ⌄, read as a value you can open and change (an order's size, its type).
   */
  look?: 'button' | 'field';
  /** Joined to the button before it: one pill, a thin divider between (a split button: act | ⌄). */
  attach?: boolean;
  /** A drawn ⌄ after the text (alone, with no text: a narrow "more" part). */
  chevron?: boolean;
  /** A drawn icon before the text; with `text: ''` the icon alone ('swap' ⇄: a 반전). */
  icon?: PillIcon;
  /** `rect`: where the button is on the page (client coordinates; a split button's whole), to open something there. */
  onClick(rect: { x: number; y: number; w: number; h: number }): void;
}

export interface PositionLineOptions {
  /** Average entry price. */
  price: number;
  quantity: number;
  side: 'long' | 'short';
  /** Overrides the default "평균단가" / "Avg" text. */
  label?: string;
  /** Tabs beside the label to pull a take-profit or stop-loss out of it. */
  pulls?: PullTab[];
  /**
   * Decimals of the P&L amount (it is money, not a price): e.g. 2 for a USDT position, so a
   * −0.16 USDT loss on BTC (priced in whole dollars) reads −0.16, not 0. Default: the price's.
   */
  pnlPrecision?: number;
  /** An × at the end of the label that closes the position (the app asks or closes it at market). */
  onClose?: () => void;
  /** Buttons on the label, after the P&L and before the × (a 반전 that flips the position…). */
  actions?: LabelAction[];
}

/**
 * A position's P&L against `last` as its label shows it: "+12.34 (+1.20%)". `formatPriceOf` is
 * the chart's price format, used when the position sets no `pnlPrecision`.
 */
export function positionPnlText(
  pos: Pick<PositionLineOptions, 'price' | 'quantity' | 'side' | 'pnlPrecision'>,
  last: number,
  formatPriceOf: (p: number) => string,
  format: TradingLabelOptions['pnlFormat'] = 'both',
): { text: string; pnl: number } {
  const dir = pos.side === 'long' ? 1 : -1;
  const pnl = (last - pos.price) * pos.quantity * dir;
  const pct = pos.price ? ((last - pos.price) / pos.price) * 100 * dir : 0;
  const amount = pos.pnlPrecision === undefined ? formatPriceOf(pnl) : formatPrice(pnl, pos.pnlPrecision);
  const sign = pnl > 0 && Number(amount.replace(/,/g, '')) !== 0 ? '+' : '';
  const pctSign = pct > 0 && Number(pct.toFixed(2)) !== 0 ? '+' : '';
  const percent = `${pctSign}${pct.toFixed(2)}%`;
  const text = format === 'amount' ? `${sign}${amount}` : format === 'percent' ? percent : `${sign}${amount} (${percent})`;
  return { text, pnl };
}

export interface OrderLineOptions {
  price: number;
  quantity: number;
  side: 'buy' | 'sell';
  /** Extra text such as "지정가" or "STOP". */
  label?: string;
  /** What compact labels show instead of `label` ("TP" for "익절 ≥"). */
  shortLabel?: string;
  /**
   * The order closes (part of) this position: its label shows the P&L it would make at the line's
   * price for its quantity — following a drag.
   */
  closes?: { entryPrice: number; side: 'long' | 'short'; pnlPrecision?: number };
  /**
   * Called when the user drags the line to a new (tick-snapped) price. The line moves
   * immediately; return `false` (or reject) to snap it back, e.g. when the broker refuses.
   */
  onMove?: (price: number) => void | boolean | Promise<void | boolean>;
  /** Shows an × button on the label. */
  onCancel?: () => void;
  /** Tabs beside the label to pull a new price out of it. */
  pulls?: PullTab[];
  /** Keeps a drag where the line may go (a stop on its side of the entry). */
  clamp?: (price: number) => number;
  /** Its color: the chart's up or down color instead of the side's (a take-profit in the up color). */
  tone?: 'up' | 'down';
  /** A faint gradient from the line to this price (a take-profit's or stop's reach from the entry). */
  zoneTo?: number;
  /**
   * Where across the plot (0…1, the label's middle) its label sits instead of the chosen alignment.
   * With `onLabelMove`, a drag moves the label with the pointer — sideways too — and reports where.
   */
  labelAt?: number;
  onLabelMove?: (at: number) => void;
  /** Buttons on the label. */
  actions?: LabelAction[];
}

/** A price alert shown as a dotted line with a bell label. The alert logic itself is yours. */
export interface AlertLineOptions {
  price: number;
  /** Overrides the default "알림" / "Alert" text. `''` with `actions`: the buttons alone, no text. */
  label?: string;
  /** Called when the user drags the line; same contract as OrderLineOptions.onMove. */
  onMove?: (price: number) => void | boolean | Promise<void | boolean>;
  /** Shows an × button on the label. */
  onCancel?: () => void;
  /** Tabs beside the label to pull a new price out of it (an order draft's TP / SL). */
  pulls?: PullTab[];
  /** Keeps a drag where the line may go (an order's price between its TP and SL). */
  clamp?: (price: number) => number;
  /** Buttons on the label (an order draft's size, 매수 / 매도). */
  actions?: LabelAction[];
}

export interface ExecutionMarker {
  time: number;
  price: number;
  side: 'buy' | 'sell';
  quantity?: number;
  /** 'liquidation': a forced close, drawn as a ⚡ badge at its price instead of ▲/▼. Default 'fill'. */
  kind?: 'fill' | 'liquidation';
}

/**
 * What the labels of position, order and alert lines show, and where (chart settings like
 * "라벨" in trading terminals). Defaults keep the original look.
 */
export interface TradingLabelOptions {
  /** 매수/매도 and the position name. */
  side: boolean;
  /** The line's price inside the label (the price axis always shows it). */
  price: boolean;
  /** Orders: what the line is — 지정가, 익절 ≥, 손절 ≤… (the order's own `label`). */
  kind: boolean;
  quantity: boolean;
  /** The size as the quantity, or as its value (quantity × price). */
  size: 'quantity' | 'value';
  /** Positions: P&L against the last price. */
  pnl: boolean;
  /** Positions: P&L as amount and percent, the amount only, or the percent only. */
  pnlFormat: 'both' | 'amount' | 'percent';
  /** The × on cancellable lines. */
  buttons: boolean;
  align: 'left' | 'center' | 'right';
  /** Draw lines across the whole chart; off, only from the label to the price axis. */
  fullWidth: boolean;
  /**
   * Short labels, as exchanges draw them: no price (the axis shows it), an order's `shortLabel`
   * (or its kind, or else its direction) — not both — and spaces for separators.
   */
  compact: boolean;
  /**
   * Fill markers: 'letter' — B / S in a badge with a stem to the bar; 'arrow' — ▲ / ▼ in the same
   * badge; 'triangle' — a bare triangle (the look before 0.7.1).
   */
  marker: 'letter' | 'arrow' | 'triangle';
  markerSize: 'small' | 'normal' | 'large';
  /**
   * Positions: the order of the pull tabs (TP · SL), the buttons (반전…) and the label itself, left
   * to right; the × always comes last. An order's pull tabs take the same side of its label.
   */
  order: readonly LabelPart[];
}

/** The parts of a position's label that can be put in another order (TradingLabelOptions.order). */
export type LabelPart = 'pulls' | 'actions' | 'label';
const LABEL_PARTS: readonly LabelPart[] = ['actions', 'pulls', 'label'];

/** `order` made whole: each part once, the missing ones where the default has them. */
export function labelOrder(order: readonly string[] | undefined): LabelPart[] {
  const known = (order ?? []).filter((p, i, all): p is LabelPart => (LABEL_PARTS as readonly string[]).includes(p) && all.indexOf(p) === i);
  for (const part of LABEL_PARTS) if (!known.includes(part)) known.splice(Math.min(LABEL_PARTS.indexOf(part), known.length), 0, part);
  return known;
}

export const DEFAULT_TRADING_LABEL_OPTIONS: TradingLabelOptions = {
  side: true,
  price: false,
  kind: true,
  quantity: true,
  size: 'quantity',
  pnl: true,
  pnlFormat: 'both',
  buttons: true,
  align: 'left',
  fullWidth: true,
  compact: false,
  marker: 'letter',
  markerSize: 'normal',
  order: LABEL_PARTS,
};

/** Fills on the same bar and side, shown as one marker. */
export interface ExecutionGroup {
  key: string;
  side: 'buy' | 'sell';
  kind: 'fill' | 'liquidation';
  count: number;
  quantity: number;
  /** Quantity-weighted average price (plain average when quantities are missing). */
  averagePrice: number;
  /** Earliest fill time in the group. */
  time: number;
  x: number;
  /** The marker's center. */
  y: number;
  /** The bar's low (buys) or high (sells), where the marker's stem reaches. */
  edge: number;
}

export interface LineHandle<T> {
  readonly id: string;
  update(patch: Partial<T>): void;
  remove(): void;
}

export interface TradingLabels {
  buy: string;
  sell: string;
  position: string;
  alert: string;
}

type LineEntry = OrderLineOptions & { alert?: boolean };

/** A fill marker's badge radius by size; its center sits this far plus 10px past the bar's low or high. */
const MARK_R = { small: 6.5, normal: 8, large: 10 } as const;
const markGap = (r: number) => r + 10;
const LABEL_X = 12;
/**
 * Right-aligned labels end this far from the price axis: clear of the + the UI puts at the plot's
 * right edge on the crosshair's price (price-axis-plus.tsx: 22 px wide, 4 px in), so a label's ×
 * and the + never sit on each other (2026-12-13).
 */
const LABEL_RIGHT = 32;
const LABEL_HEIGHT = 20;
/** Space between labels stacked on each other. */
const LABEL_STACK_GAP = 2;
/** A moved label's stem stands this far in from its anchored edge. */
const STEM_INSET = 10;
/** Between pull tabs, and between them and the label. */
const TAB_GAP = 3;
/** `a` with `t` of `b` mixed in (hex or rgb() colors; `a` as is otherwise): a solid tint that hides what is under it. */
function mixColor(a: string, b: string, t: number): string {
  const rgb = (c: string) => {
    const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    let h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c)?.[1];
    if (!h) return null;
    if (h.length === 3) h = [...h].map((ch) => ch + ch).join('');
    return [0, 2, 4].map((i) => parseInt(h!.slice(i, i + 2), 16));
  };
  const x = rgb(a);
  const y = rgb(b);
  if (!x || !y) return a;
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Between a label and its buttons, and between the buttons: each its own pill, to read as one. */
const ACTION_GAP = 4;
const ORDER_DASH: readonly [number, number] = [6, 4];
const ALERT_DASH: readonly [number, number] = [2, 3];

/**
 * Where labels go so none covers another: `items` are the lines' y (and whether a label should stay
 * on its line); returns each label's center y, in the same order. Labels closer than `step` stack in
 * their lines' order (the higher price above, at the same price the fixed one below), centered on
 * their fixed ones — or on their own lines when none is fixed — and kept within `min`..`max`.
 */
export function stackLabels(items: readonly { y: number; fixed?: boolean }[], step: number, min: number, max: number): number[] {
  const order = items.map((_, i) => i).sort((a, b) => items[a]!.y - items[b]!.y || Number(!!items[a]!.fixed) - Number(!!items[b]!.fixed) || a - b);
  const clusters: { idx: number[]; top: number }[] = [];
  const settle = (cl: { idx: number[]; top: number }) => {
    const fixed = cl.idx.map((i, k) => ({ i, k })).filter(({ i }) => items[i]!.fixed);
    const by = fixed.length ? fixed : cl.idx.map((i, k) => ({ i, k }));
    const top = by.reduce((sum, { i, k }) => sum + items[i]!.y - k * step, 0) / by.length;
    const span = (cl.idx.length - 1) * step;
    cl.top = max - min >= span ? Math.min(Math.max(top, min), max - span) : top;
  };
  for (const i of order) {
    clusters.push({ idx: [i], top: items[i]!.y });
    settle(clusters[clusters.length - 1]!);
    while (clusters.length > 1) {
      const a = clusters[clusters.length - 2]!;
      const b = clusters[clusters.length - 1]!;
      if (a.top + a.idx.length * step <= b.top + 1e-9) break;
      clusters.pop();
      a.idx.push(...b.idx);
      settle(a);
    }
  }
  const out = new Array<number>(items.length);
  for (const cl of clusters) cl.idx.forEach((i, k) => (out[i] = cl.top + k * step));
  return out;
}

/** Position (average price) lines, draggable order lines and execution markers. */
export class TradingLayer {
  private readonly positions = new Map<string, PositionLineOptions>();
  /** Order lines and alert lines (same dragging and × behavior). */
  private readonly orders = new Map<string, LineEntry>();
  private executions: ExecutionMarker[] = [];
  private labelRects = new Map<string, { label: Rect; cancel: Rect | null }>();
  /**
   * The labels of the last render, drawn by renderLabels — after everything else in the pane (the
   * last-price line, other lines, drawings), so nothing runs across a label or its ×.
   */
  private pendingLabels: (() => void)[] = [];
  private drag: { id: string; price: number; x?: number } | null = null;
  /** The label buttons of the last render, by line. */
  private actionRects = new Map<string, Rect[]>();
  private buttonRects = new Map<string, Rect[]>();
  private plotWidth = 0;
  /** The pull tabs of the last render, by line. */
  private pullRects = new Map<string, Rect[]>();
  /** A tab being pulled: from which line, and where to now. */
  private pull: { id: string; index: number; price: number; x?: number } | null = null;
  private groups: ExecutionGroup[] = [];
  private labelOptions: TradingLabelOptions = { ...DEFAULT_TRADING_LABEL_OPTIONS };

  constructor(private readonly onChange: () => void) {}

  get labelSettings(): TradingLabelOptions {
    return { ...this.labelOptions };
  }

  setLabelOptions(patch: Partial<TradingLabelOptions>): void {
    this.labelOptions = { ...this.labelOptions, ...patch };
    this.onChange();
  }

  addPosition(options: PositionLineOptions): LineHandle<PositionLineOptions> {
    const id = newId('pos');
    this.positions.set(id, { ...options });
    this.onChange();
    return this.handle(id, this.positions);
  }

  addOrder(options: OrderLineOptions): LineHandle<OrderLineOptions> {
    const id = newId('ord');
    this.orders.set(id, { ...options });
    this.onChange();
    return this.handle(id, this.orders);
  }

  addAlert(options: AlertLineOptions): LineHandle<AlertLineOptions> {
    const id = newId('alert');
    this.orders.set(id, { ...options, quantity: 0, side: 'buy', alert: true });
    this.onChange();
    return this.handle(id, this.orders) as LineHandle<AlertLineOptions>;
  }

  setExecutions(markers: readonly ExecutionMarker[]): void {
    this.executions = markers.slice();
    this.onChange();
  }

  private handle<T extends object>(id: string, map: Map<string, T>): LineHandle<T> {
    return {
      id,
      update: (patch) => {
        const current = map.get(id);
        if (!current) return;
        map.set(id, { ...current, ...patch });
        this.onChange();
      },
      remove: () => {
        if (map.delete(id)) this.onChange();
      },
    };
  }

  get executionList(): readonly ExecutionMarker[] {
    return this.executions;
  }

  executionGroup(key: string): ExecutionGroup | undefined {
    return this.groups.find((g) => g.key === key);
  }

  /** The labels of the last render, over everything else drawn in the pane (call last, clipped to it). */
  renderLabels(): void {
    for (const draw of this.pendingLabels) draw();
    this.pendingLabels = [];
  }

  // ── Interaction ───────────────────────────────────────────────────

  /**
   * What's under the pointer, the most exact first: an × anywhere, then a label, then an execution
   * marker, then the nearest line (an order's before an alert's at the same distance) — so a line
   * running near a label never takes the click meant for that label's ×.
   */
  hitTest(priceToY: (p: number) => number, x: number, y: number, tolerance: number): ObjectHit | null {
    const pad = tolerance / 2;
    for (const [id, rects] of this.labelRects) {
      if (rects.cancel && inRect(rects.cancel, x, y, pad)) return { kind: 'order', id, part: 'cancel' };
    }
    for (const [id, rects] of this.actionRects) {
      const index = rects.findIndex((r) => inRect(r, x, y, pad / 2));
      if (index >= 0) return { kind: 'action', id, index };
    }
    for (const [id, rects] of this.pullRects) {
      const index = rects.findIndex((r) => inRect(r, x, y, pad / 2));
      if (index >= 0) return { kind: 'pull', id, index };
    }
    // Labels: exact (no pad) first, so of two labels close together the one under the pointer wins.
    for (const exact of [true, false]) {
      for (const [id, order] of this.orders) {
        const rects = this.labelRects.get(id);
        if (order.onMove && rects && inRect(rects.label, x, y, exact ? 0 : pad)) return { kind: 'order', id, part: 'line' };
      }
    }
    const reach = MARK_R[this.labelOptions.markerSize] + 1 + pad;
    for (const g of this.groups) {
      if (Math.abs(g.x - x) <= reach && Math.abs(g.y - y) <= reach) return { kind: 'execution', key: g.key };
    }
    let best: { id: string; d: number } | null = null;
    for (const [id, order] of this.orders) {
      if (!order.onMove) continue;
      const d = Math.abs(y - priceToY(this.drag?.id === id ? this.drag.price : order.price)) + (order.alert ? 0.5 : 0);
      if (d <= tolerance + 0.5 && (!best || d < best.d)) best = { id, d };
    }
    return best ? { kind: 'order', id: best.id, part: 'line' } : null;
  }

  beginDrag(id: string): void {
    const order = this.orders.get(id);
    if (order?.onMove) this.drag = { id, price: order.price };
  }

  /** `x`: the pointer across the plot — a label that follows it (`onLabelMove`) goes there too. */
  dragTo(price: number, x?: number): void {
    if (!this.drag) return;
    const order = this.orders.get(this.drag.id);
    this.drag.price = order?.clamp ? order.clamp(price) : price;
    if (x !== undefined && order?.onLabelMove) this.drag.x = x;
    this.onChange();
  }

  /** Drops a drag without moving anything (a press that turned out to be a click). */
  cancelDrag(): void {
    if (!this.drag) return;
    this.drag = null;
    this.onChange();
  }

  endDrag(): void {
    const drag = this.drag;
    this.drag = null;
    const order = drag && this.orders.get(drag.id);
    if (drag && order?.onLabelMove && drag.x !== undefined && this.plotWidth > 0) {
      const at = Math.max(0, Math.min(1, drag.x / this.plotWidth));
      order.labelAt = at;
      order.onLabelMove(at);
    }
    if (!drag || !order || drag.price === order.price) {
      this.onChange();
      return;
    }
    const previous = order.price;
    order.price = drag.price;
    this.onChange();
    const revert = () => {
      const current = this.orders.get(drag.id);
      if (current && current.price === drag.price) {
        current.price = previous;
        this.onChange();
      }
    };
    try {
      Promise.resolve(order.onMove?.(drag.price)).then((ok) => ok === false && revert(), revert);
    } catch {
      revert();
    }
  }

  private tabsOf(id: string): PullTab[] | undefined {
    return (this.positions.get(id) ?? this.orders.get(id))?.pulls;
  }

  beginPull(id: string, index: number): void {
    const line = this.positions.get(id) ?? this.orders.get(id);
    if (line?.pulls?.[index]) this.pull = { id, index, price: line.price };
  }

  pullTo(price: number, x?: number): void {
    if (!this.pull) return;
    const clamp = this.tabsOf(this.pull.id)?.[this.pull.index]?.clamp;
    this.pull.price = clamp ? clamp(price) : price;
    if (x !== undefined) this.pull.x = x;
    this.onChange();
  }

  /** Let go: the tab's `onPull` gets the price, if it moved off its line. */
  endPull(moved: boolean): void {
    const pull = this.pull;
    this.pull = null;
    this.onChange();
    if (!pull || !moved) return;
    const line = this.positions.get(pull.id) ?? this.orders.get(pull.id);
    const at = pull.x !== undefined && this.plotWidth > 0 ? Math.max(0, Math.min(1, pull.x / this.plotWidth)) : 1;
    if (line && line.price !== pull.price) this.tabsOf(pull.id)?.[pull.index]?.onPull(pull.price, at);
  }

  /** A label button clicked: `toClient` turns its rect into page coordinates. */
  action(id: string, index: number, toClient: (r: Rect) => Rect): void {
    const rect = this.buttonRects.get(id)?.[index];
    const button = (this.orders.get(id) ?? this.positions.get(id))?.actions?.[index];
    if (rect && button) button.onClick(toClient(rect));
  }

  /** The × on a label: cancels an order or alert, closes a position. */
  cancel(id: string): void {
    const order = this.orders.get(id);
    if (order) order.onCancel?.();
    else this.positions.get(id)?.onClose?.();
  }

  // ── Rendering ─────────────────────────────────────────────────────

  render(
    { painter: p, coords: c, palette }: ObjectRenderContext,
    bars: readonly Bar[],
    barIndexAt: (time: number) => number,
    indexToX: (index: number) => number,
    labels: TradingLabels,
    badges: AxisBadge[],
  ): void {
    this.labelRects.clear();
    this.pullRects.clear();
    this.actionRects.clear();
    this.buttonRects.clear();
    this.plotWidth = c.plotWidth;
    this.pendingLabels = [];
    const last = bars[bars.length - 1];
    const visible = (y: number) => y >= 0 && y <= c.height;

    // Executions: one marker per bar and side — under the bar for buys, above for sells.
    const markR = MARK_R[this.labelOptions.markerSize];
    const triangle = this.labelOptions.marker === 'triangle';
    const gap = triangle ? 10 * (markR / MARK_R.normal) : markGap(markR);
    const byKey = new Map<string, ExecutionGroup & { weighted: number; weight: number }>();
    for (const e of this.executions) {
      const index = barIndexAt(e.time);
      const bar = bars[index];
      if (!bar) continue;
      const liquidation = e.kind === 'liquidation';
      const key = `${bar.time}:${liquidation ? 'liq' : e.side}`;
      let g = byKey.get(key);
      if (!g) {
        const buy = e.side === 'buy';
        g = {
          key,
          side: e.side,
          kind: liquidation ? 'liquidation' : 'fill',
          count: 0,
          quantity: 0,
          averagePrice: 0,
          time: e.time,
          x: indexToX(index),
          y: liquidation ? c.priceToY(e.price) : buy ? c.priceToY(bar.low) + gap : c.priceToY(bar.high) - gap,
          edge: liquidation ? 0 : buy ? c.priceToY(bar.low) + 2 : c.priceToY(bar.high) - 2,
          weighted: 0,
          weight: 0,
        };
        byKey.set(key, g);
      }
      const q = e.quantity ?? 1;
      g.count++;
      g.quantity += e.quantity ?? 0;
      g.weighted += e.price * q;
      g.weight += q;
      g.time = Math.min(g.time, e.time);
    }
    this.groups = [...byKey.values()].map(({ weighted, weight, ...g }) => ({ ...g, averagePrice: weighted / weight }));
    const { ctx } = p;
    for (const g of this.groups) {
      if (g.x < -10 || g.x > c.plotWidth + 10) continue;
      if (g.kind === 'liquidation') {
        // ⚡ in a red badge at the liquidation price.
        ctx.beginPath();
        ctx.arc(g.x, g.y, 8, 0, Math.PI * 2);
        ctx.fillStyle = palette.down;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(g.x + 1.5, g.y - 5.5);
        ctx.lineTo(g.x - 3.5, g.y + 1);
        ctx.lineTo(g.x - 0.2, g.y + 1);
        ctx.lineTo(g.x - 1.5, g.y + 5.5);
        ctx.lineTo(g.x + 3.5, g.y - 1);
        ctx.lineTo(g.x + 0.2, g.y - 1);
        ctx.closePath();
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        continue;
      }
      const buy = g.side === 'buy';
      const color = buy ? palette.up : palette.down;
      if (triangle) {
        // The bare triangle, scaled with the size.
        const k = markR / MARK_R.normal;
        ctx.beginPath();
        ctx.moveTo(g.x, buy ? g.y - 5 * k : g.y + 5 * k);
        ctx.lineTo(g.x - 5 * k, buy ? g.y + 4 * k : g.y - 4 * k);
        ctx.lineTo(g.x + 5 * k, buy ? g.y + 4 * k : g.y - 4 * k);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        if (g.count > 1) p.text(String(g.count), g.x + 7 * k, g.y, color, 'left', 'middle');
        continue;
      }
      // A badge: a circle in the side's color with a white B / S (or ▲ / ▼), ringed in the chart's
      // background so it stands off same-colored candles, and a stem to its bar.
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(g.x, g.edge);
      ctx.lineTo(g.x, buy ? g.y - markR : g.y + markR);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(g.x, g.y, markR, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = palette.background;
      ctx.stroke();
      if (this.labelOptions.marker === 'arrow') {
        const a = markR * 0.44;
        ctx.beginPath();
        ctx.moveTo(g.x, buy ? g.y - a : g.y + a);
        ctx.lineTo(g.x - a, buy ? g.y + a * 0.7 : g.y - a * 0.7);
        ctx.lineTo(g.x + a, buy ? g.y + a * 0.7 : g.y - a * 0.7);
        ctx.closePath();
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      } else {
        // The letter in the chart's own font, bold — centred on its own ink, not its advance box or
        // the digits' height: B's stem gives it a wider left bearing, so 'center' sits it right.
        const font = ctx.font;
        ctx.font = `700 ${Math.round(markR * 1.25)}px ${font.replace(/^.*?\d+(\.\d+)?px\s*/, '') || 'sans-serif'}`;
        const letter = buy ? 'B' : 'S';
        // Align first: measureText's bounding box is relative to the current textAlign / baseline,
        // which still holds whatever was drawn last (0.10.7 measured before setting them).
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        const m = ctx.measureText(letter);
        ctx.fillStyle = '#FFFFFF';
        if (Number.isFinite(m.actualBoundingBoxAscent) && m.actualBoundingBoxAscent > 0) {
          const left = m.actualBoundingBoxLeft;
          const right = m.actualBoundingBoxRight;
          ctx.fillText(letter, g.x - (right - left) / 2, g.y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
        } else {
          p.text(letter, g.x, g.y, '#FFFFFF', 'center', 'middle');
        }
        ctx.font = font;
      }
      if (g.count > 1) p.text(String(g.count), g.x + markR + 4, g.y, color, 'left', 'middle');
    }

    // Labels sit at the chosen side (left, centre, right), on their lines. Lines at nearly the same
    // price would put their labels on each other: those stack up and down instead (in price order,
    // a position's label staying on its line), each joined to its line by a short stem — sideways
    // they would spread over the candles (2026-12-16). Clicks follow the label.
    const opts = this.labelOptions;
    interface Line {
      y: number;
      color: string;
      segments: PillSegment[];
      dash?: readonly [number, number];
      /** Its label stays on the line when it can: positions, and the line being dragged. */
      fixed: boolean;
      id?: string;
      cancellable?: boolean;
      pulls?: PullTab[];
      /** Indexes of `segments` that are label buttons. */
      actions?: number[];
      /** Buttons joined to the one before them (no gap; a divider). */
      joins?: number[];
      /** The label's middle across the plot, when it doesn't follow the alignment. */
      centerX?: number;
      /** The pull tabs go before this index of `segments` (its length: after them all). */
      tabAt?: number;
    }
    const partOrder = labelOrder(opts.order);
    const sizeText = (quantity: number, price: number, precision: number | undefined) =>
      opts.size === 'value' ? formatPrice(quantity * price, precision ?? 2) : String(quantity);
    const lines: Line[] = [];

    for (const [posId, pos] of this.positions) {
      const y = c.priceToY(pos.price);
      badges.push({ y, text: c.formatPrice(pos.price), bg: palette.text, fg: palette.background });
      if (!visible(y)) continue;
      const main = [
        opts.side ? (pos.label ?? labels.position) : '',
        opts.price && !opts.compact ? c.formatPrice(pos.price) : '',
        opts.quantity ? sizeText(pos.quantity, last?.close ?? pos.price, pos.pnlPrecision) : '',
      ]
        .filter(Boolean)
        .join(opts.compact ? ' ' : ' · ');
      // The pull tabs (TP · SL), the buttons (반전…) and the label in the options' order; the × always last.
      const segments: PillSegment[] = [];
      const actions: number[] = [];
      const joins: number[] = [];
      let tabAt = 0;
      for (const part of partOrder) {
        if (part === 'pulls') tabAt = segments.length;
        else if (part === 'actions') {
          if (!opts.buttons) continue;
          for (const a of pos.actions ?? []) {
            if (a.attach && actions.length) joins.push(segments.length);
            actions.push(segments.length);
            const tone = a.tone ? (a.tone === 'up' ? palette.up : palette.down) : palette.text;
            const fg = a.tone ? '#FFFFFF' : palette.background;
            segments.push({ text: a.text, bg: tone, fg, padding: a.text ? 10 : a.icon ? 7 : 5, ...(a.chevron ? { chevron: true } : {}), ...(a.icon ? { icon: a.icon } : {}) });
          }
        } else {
          if (main) segments.push({ text: main, bg: palette.text, fg: palette.background });
          if (last && opts.pnl) {
            const { text, pnl } = positionPnlText(pos, last.close, c.formatPrice, opts.pnlFormat);
            segments.push({ text, bg: pnl >= 0 ? palette.up : palette.down, fg: '#FFFFFF' });
          }
        }
      }
      const closable = !!pos.onClose && opts.buttons;
      if (closable) segments.push({ text: '×', bg: palette.text, fg: palette.background, padding: 7 });
      lines.push({
        y,
        color: palette.text,
        segments,
        fixed: true,
        id: posId,
        cancellable: closable,
        ...(pos.pulls?.length ? { pulls: pos.pulls, tabAt } : {}),
        ...(actions.length ? { actions } : {}),
        ...(joins.length ? { joins } : {}),
      });
    }

    for (const [id, order] of this.orders) {
      const price = this.drag?.id === id ? this.drag.price : order.price;
      const y = c.priceToY(price);
      const color = order.tone ? (order.tone === 'up' ? palette.up : palette.down) : order.alert ? palette.textSecondary : order.side === 'buy' ? palette.up : palette.down;
      // A take-profit's or stop's reach: a faint gradient from its line back to the entry.
      if (order.zoneTo !== undefined && !order.alert) {
        const zy = c.priceToY(order.zoneTo);
        const g = p.ctx.createLinearGradient(0, y, 0, zy);
        g.addColorStop(0, withAlpha(color, 0.16));
        g.addColorStop(1, withAlpha(color, 0.02));
        p.ctx.save();
        p.ctx.fillStyle = g;
        p.ctx.fillRect(0, Math.min(y, zy), c.plotWidth, Math.abs(zy - y));
        p.ctx.restore();
      }
      badges.push({ y, text: c.formatPrice(price), bg: color, fg: '#FFFFFF' });
      if (!visible(y)) continue;
      // An alert's own label (알림, 청산 가격…) always shows; an order's direction, kind, price and
      // size follow the options.
      const direction = order.side === 'buy' ? labels.buy : labels.sell;
      const kind = opts.kind ? ((opts.compact ? order.shortLabel : undefined) ?? order.label) : undefined;
      const main = (
        order.alert
          ? [order.label ?? labels.alert, opts.price && !opts.compact ? c.formatPrice(price) : '']
          : opts.compact
            ? [kind || (opts.side ? direction : ''), opts.quantity && order.quantity ? sizeText(order.quantity, price, order.closes?.pnlPrecision) : '']
            : [opts.side ? direction : '', kind, opts.price ? c.formatPrice(price) : '', opts.quantity && order.quantity ? sizeText(order.quantity, price, order.closes?.pnlPrecision) : '']
      )
        .filter(Boolean)
        .join(' ');
      const cancellable = !!order.onCancel && opts.buttons;
      // An empty label with buttons (an order being placed from the chart): the buttons alone.
      const bare = !main && order.label === '' && !!order.actions?.length;
      const segments: PillSegment[] = bare ? [] : [{ text: main || c.formatPrice(price), bg: color, fg: '#FFFFFF' }];
      // No size yet (an order still being typed): no P&L to show.
      if (order.closes && opts.pnl && !order.alert && order.quantity) {
        const { text, pnl } = positionPnlText(
          {
            price: order.closes.entryPrice,
            quantity: order.quantity,
            side: order.closes.side,
            ...(order.closes.pnlPrecision === undefined ? {} : { pnlPrecision: order.closes.pnlPrecision }),
          },
          price,
          c.formatPrice,
          opts.pnlFormat,
        );
        segments.push({ text, bg: pnl >= 0 ? palette.up : palette.down, fg: '#FFFFFF' });
      }
      // An order's pull tabs sit on the same side of its label as a position's.
      const tabAt = partOrder.indexOf('pulls') < partOrder.indexOf('label') ? 0 : segments.length;
      const actions: number[] = [];
      const joins: number[] = [];
      for (const a of order.actions ?? []) {
        if (a.attach && actions.length) joins.push(segments.length);
        actions.push(segments.length);
        const tone = a.tone ? (a.tone === 'up' ? palette.up : palette.down) : color;
        segments.push(
          a.look === 'field'
            ? { text: a.text, bg: mixColor(palette.background, palette.text, 0.14), fg: palette.text, border: mixColor(palette.background, palette.text, 0.3), padding: 9, chevron: true }
            : { text: a.text, bg: tone, fg: '#FFFFFF', padding: a.text ? 12 : a.icon ? 7 : 5, ...(a.chevron ? { chevron: true } : {}), ...(a.icon ? { icon: a.icon } : {}) },
        );
      }
      if (cancellable) segments.push({ text: '×', bg: color, fg: '#FFFFFF', padding: 7 });
      const dragX = this.drag?.id === id ? this.drag.x : undefined;
      const centerX = dragX ?? (order.labelAt !== undefined ? order.labelAt * c.plotWidth : undefined);
      lines.push({
        y,
        color,
        segments,
        dash: order.alert ? ALERT_DASH : ORDER_DASH,
        fixed: this.drag?.id === id,
        id,
        cancellable,
        ...(order.pulls?.length ? { pulls: order.pulls, tabAt } : {}),
        ...(actions.length ? { actions } : {}),
        ...(joins.length ? { joins } : {}),
        ...(centerX !== undefined ? { centerX } : {}),
      });
    }

    const labelled = lines.filter((l) => l.segments.length > 0);
    const centers = stackLabels(
      labelled.map((l) => ({ y: l.y, fixed: l.fixed })),
      LABEL_HEIGHT + LABEL_STACK_GAP,
      LABEL_HEIGHT / 2,
      c.height - LABEL_HEIGHT / 2,
    );
    const centerOf = new Map(labelled.map((l, i) => [l, centers[i]!]));

    for (const line of lines) {
      const { y, color, segments, dash } = line;
      const ly = centerOf.get(line);
      if (ly === undefined) {
        p.hLine(y, 0, c.plotWidth, color, dash);
        continue;
      }
      // Buttons are pills of their own: a gap before each, and before what follows one.
      const acts = new Set(line.actions ?? []);
      const joined = new Set(line.joins ?? []);
      // Pull tabs (TP · SL) go in among the segments, at `tabAt`, a run of their own.
      const tabSegs = line.pulls && line.id ? line.pulls.map((tab): PillSegment => ({ text: tab.text, bg: tab.tone === 'up' ? palette.up : palette.down, fg: '#FFFFFF', padding: 6 })) : [];
      const tabAt = tabSegs.length ? Math.min(line.tabAt ?? 0, segments.length) : -1;
      const gapBefore = (i: number) => i > 0 && (i === tabAt || (!joined.has(i) && (acts.has(i) || acts.has(i - 1))));
      // Laid out from 0, then moved to where the whole label goes.
      const rects: Rect[] = [];
      const runs: { start: number; x: number }[] = [];
      const tabs: { seg: PillSegment; rect: Rect }[] = [];
      let cx = 0;
      const placeTabs = () => {
        tabSegs.forEach((seg, j) => {
          if (j > 0) cx += TAB_GAP;
          const w = p.pillWidth([seg]);
          tabs.push({ seg, rect: { x: cx, y: ly - LABEL_HEIGHT / 2, w, h: LABEL_HEIGHT } });
          cx += w;
        });
      };
      segments.forEach((seg, i) => {
        if (i === tabAt) {
          if (i > 0) cx += TAB_GAP;
          placeTabs();
          cx += TAB_GAP;
        } else if (gapBefore(i)) cx += ACTION_GAP;
        if (i === 0 || gapBefore(i)) runs.push({ start: i, x: cx });
        const w = p.pillWidth([seg]);
        rects.push({ x: cx, y: ly - LABEL_HEIGHT / 2, w, h: LABEL_HEIGHT });
        cx += w;
      });
      if (tabAt === segments.length) {
        cx += TAB_GAP;
        placeTabs();
      }
      const width = cx;
      const placeAt = (w: number, center: number) => Math.max(LABEL_X, Math.min(c.plotWidth - w - LABEL_RIGHT, center - w / 2));
      const x =
        line.centerX !== undefined
          ? placeAt(width, line.centerX)
          : opts.align === 'left'
            ? LABEL_X
            : opts.align === 'right'
              ? c.plotWidth - width - LABEL_RIGHT
              : (c.plotWidth - width) / 2;
      // Moved off its line: a stem from the label's edge (on the side it is anchored to) down or up to it.
      const moved = Math.abs(ly - y) > 0.5;
      const stemX =
        line.centerX !== undefined ? x + width / 2 : opts.align === 'left' ? x + STEM_INSET : opts.align === 'right' ? x + width - STEM_INSET : x + width / 2;
      // Without full width the line runs from the label (its stem, when moved) to the axis.
      const from = opts.fullWidth ? 0 : Math.min(moved ? stemX : x + width, c.plotWidth);
      p.hLine(y, from, c.plotWidth, color, dash);
      for (const r of rects) r.x += x;
      for (const run of runs) run.x += x;
      for (const tab of tabs) tab.rect.x += x;
      if (tabs.length && line.id) this.pullRects.set(line.id, tabs.map((tab) => tab.rect));
      const pulling = this.pull && line.id === this.pull.id ? this.pull : null;
      const pullTab = pulling ? line.pulls?.[pulling.index] : undefined;
      if (pulling && pullTab) {
        // The line being pulled out: dashed, in the tab's color, with its preview at the label's side.
        const tone = pullTab.tone === 'up' ? palette.up : palette.down;
        const py = c.priceToY(pulling.price);
        p.hLine(py, 0, c.plotWidth, tone, ORDER_DASH);
        badges.push({ y: py, text: c.formatPrice(pulling.price), bg: tone, fg: '#FFFFFF' });
        const ghost: PillSegment[] = [{ text: pullTab.preview?.(pulling.price) ?? pullTab.text, bg: tone, fg: '#FFFFFF' }];
        const gw = p.pillWidth(ghost);
        const gx =
          pulling.x !== undefined
            ? placeAt(gw, pulling.x)
            : opts.align === 'left'
              ? LABEL_X
              : opts.align === 'right'
                ? c.plotWidth - gw - LABEL_RIGHT
                : (c.plotWidth - gw) / 2;
        const gFont = p.ctx.font;
        this.pendingLabels.push(() => {
          p.ctx.font = gFont;
          p.pill(ghost, gx, py, LABEL_HEIGHT);
        });
      }
      // Drawn later, over every line: in the font it was measured in (the axis text between may set another).
      const font = p.ctx.font;
      const cancellable = !!line.cancellable;
      this.pendingLabels.push(() => {
        p.ctx.font = font;
        if (moved) p.vLine(stemX, ly < y ? ly + LABEL_HEIGHT / 2 : ly - LABEL_HEIGHT / 2, y, color);
        for (const tab of tabs) p.pill([tab.seg], tab.rect.x, ly, LABEL_HEIGHT);
        runs.forEach((run, r) => p.pill(segments.slice(run.start, runs[r + 1]?.start ?? segments.length), run.x, ly, LABEL_HEIGHT));
        // The × is the last segment (after the P&L, if any): a thin divider before it, unless it stands alone.
        const last = rects.length - 1;
        if (cancellable && last > 0 && !gapBefore(last)) p.vLine(rects[last]!.x, ly - 6, ly + 6, 'rgba(255,255,255,0.4)');
        for (const i of joined) p.vLine(rects[i]!.x, ly - 6, ly + 6, 'rgba(255,255,255,0.45)');
      });
      if (line.id && line.actions) {
        this.actionRects.set(line.id, line.actions.map((i) => rects[i]!));
        // What a click reports: the whole button, both parts of a split one (a panel opened from
        // either part sits under all of it, and a press anywhere on it is "on the button").
        this.buttonRects.set(
          line.id,
          line.actions.map((i) => {
            let a = i;
            let b = i;
            while (joined.has(a)) a--;
            while (joined.has(b + 1)) b++;
            const first = rects[a]!;
            const end = rects[b]!;
            return { x: first.x, y: first.y, w: end.x + end.w - first.x, h: first.h };
          }),
        );
      }
      if (line.id && (this.orders.has(line.id) || line.cancellable)) {
        this.labelRects.set(line.id, {
          label: { x, y: ly - LABEL_HEIGHT / 2, w: width, h: LABEL_HEIGHT },
          cancel: cancellable ? rects[rects.length - 1]! : null,
        });
      }
    }
  }
}
