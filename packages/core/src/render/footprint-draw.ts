// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import type { Bar, Footprint } from '../types.js';
import type { PaneFrame, RenderModel } from './renderer.js';

/**
 * 볼륨 풋프린트 (the 'footprint' chart type): each bar split into price rows, what was bought and
 * sold at market in each. How much shows follows the bar's width:
 *   - wide (NUMBERS_PX and up): "판 양 × 산 양" per row, each side shaded by its share of the bar's
 *     busiest side, a thin candle along the left edge, the busiest row (POC) outlined, one side
 *     three times or more the other diagonally (산 양 against the row below's 판 양, as order flow
 *     reads it) in bold and its color, and the bar's delta (산 − 판) under it;
 *   - narrower (CELLS_PX and up): a cell per row in the color of whoever took more there, darker
 *     the busier, and the POC outlined;
 *   - narrower still, or a bar with no footprint yet: a candle.
 * Rows are the footprint's own `step` grouped (×1, 2, 5, 10…) until they're tall enough to read.
 */

export const NUMBERS_PX = 64;
export const CELLS_PX = 5;
const ROW_NUMBERS_PX = 15;
const ROW_CELLS_PX = 3;
/** A side's shade in the numbers view: this much at least, up to MIN + SPAN for the bar's busiest (kept light enough for its numbers). */
const SIDE_MIN = 0.16;
const SIDE_SPAN = 0.46;
/** One side this many times the other (diagonally) is an imbalance. */
export const IMBALANCE = 3;

export interface FootprintRow {
  /** The row's low price. */
  price: number;
  buy: number;
  sell: number;
}

/** The smallest ×1, 2, 5, 10, 20, 25, 50, 100… of `step` at least `minPrice` tall. */
export function rowStep(step: number, minPrice: number): number {
  if (!(step > 0)) return 1;
  if (!(minPrice > step)) return step;
  const want = minPrice / step;
  let mag = 1;
  for (;;) {
    for (const m of [1, 2, 2.5, 5]) {
      const k = m * mag;
      if (k >= want && Number.isInteger(k)) return step * k;
    }
    mag *= 10;
  }
}

/** A footprint's levels grouped into rows of `row` (a multiple of its step), lowest first. */
export function groupRows(fp: Footprint, row: number): FootprintRow[] {
  const rows = new Map<number, FootprintRow>();
  for (const l of fp.levels) {
    const k = Math.floor(l.price / row + 1e-9);
    const r = rows.get(k);
    if (r) {
      r.buy += l.buy;
      r.sell += l.sell;
    } else rows.set(k, { price: k * row, buy: l.buy, sell: l.sell });
  }
  return [...rows.values()].sort((a, b) => a.price - b.price);
}

/** Which rows' buys / sells are imbalances (rows lowest first, contiguous by `row`). */
export function imbalances(rows: readonly FootprintRow[], row: number, ratio = IMBALANCE): { buy: boolean[]; sell: boolean[] } {
  const at = new Map(rows.map((r) => [Math.round(r.price / row), r]));
  const buy: boolean[] = [];
  const sell: boolean[] = [];
  for (const r of rows) {
    const k = Math.round(r.price / row);
    // Buys against the sells a row below; sells against the buys a row above.
    const below = at.get(k - 1)?.sell ?? 0;
    const above = at.get(k + 1)?.buy ?? 0;
    // Against nothing at all it isn't counted (every row at a bar's edge would be one).
    buy.push(below > 0 && r.buy >= ratio * below);
    sell.push(above > 0 && r.sell >= ratio * above);
  }
  return { buy, sell };
}

/** The busiest row (most traded both ways). */
export function pocIndex(rows: readonly FootprintRow[]): number {
  let best = -1;
  let most = -1;
  rows.forEach((r, i) => {
    if (r.buy + r.sell > most) {
      most = r.buy + r.sell;
      best = i;
    }
  });
  return best;
}

/** A row's amount: as the chart writes volumes from 1 up, two significant digits below (0.0042). */
export function amountText(v: number, compact: (v: number) => string): string {
  if (v === 0) return '0';
  if (Math.abs(v) >= 1) return compact(v);
  return String(Number(v.toPrecision(2)));
}

/** `color` (#rgb, #rrggbb or rgb()) at `alpha`. */
function withAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (hex) {
    const h = hex[1]!.length === 3 ? hex[1]!.split('').map((x) => x + x).join('') : hex[1]!;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return `rgba(${r},${g},${b},${a})`;
  }
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (m) {
    const [r, g, b] = m[1]!.split(',').map((x) => x.trim());
    return `rgba(${r},${g},${b},${a})`;
  }
  return color;
}

/** Draws the main series as footprints (bars without one as candles). */
export function drawFootprints(ctx: CanvasRenderingContext2D, dpr: number, m: RenderModel, pane: PaneFrame): void {
  const { timeScale, frame, bars } = m;
  const { from, to } = frame.range;
  const pal = frame.palette;
  const s = pane.scale;
  const yOf = (price: number) => (pane.top + s.priceToY(price)) * dpr;
  const col = timeScale.barSpacing;
  const mode: 'numbers' | 'cells' | 'candles' = col >= NUMBERS_PX ? 'numbers' : col >= CELLS_PX ? 'cells' : 'candles';
  const footprints = m.footprints;

  // One row height for the whole view, at the price in its middle.
  let row = 0;
  if (mode !== 'candles' && footprints?.size) {
    const any = footprints.values().next().value as Footprint;
    const mid = (s.yToPrice(pane.height * 0.4) + s.yToPrice(pane.height * 0.6)) / 2;
    const pxPerPrice = Math.abs(s.priceToY(mid) - s.priceToY(mid + any.step)) / any.step;
    row = rowStep(any.step, (mode === 'numbers' ? ROW_NUMBERS_PX : ROW_CELLS_PX) / Math.max(pxPerPrice, 1e-12));
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const candle = (bar: Bar, cx: number, width: number) => {
    const up = bar.close >= bar.open;
    ctx.fillStyle = up ? pal.upWick : pal.downWick;
    const wick = Math.max(1, Math.floor(dpr));
    const yh = Math.round(yOf(bar.high));
    const yl = Math.round(yOf(bar.low));
    ctx.fillRect(Math.round(cx - wick / 2), Math.min(yh, yl), wick, Math.max(1, Math.abs(yl - yh)));
    const yo = Math.round(yOf(bar.open));
    const yc = Math.round(yOf(bar.close));
    ctx.fillStyle = up ? pal.up : pal.down;
    const w = Math.max(wick, Math.round(width));
    ctx.fillRect(Math.round(cx - w / 2), Math.min(yo, yc), w, Math.max(1, Math.abs(yo - yc)));
  };

  const textPx = Math.round(11 * dpr);
  // The frame's font is a size and a family ("12px Pretendard, …"): its family, at the size wanted here.
  const family = frame.font.replace(/^.*?\d+(\.\d+)?px\s*/, '') || 'sans-serif';
  for (let i = from; i <= to; i++) {
    const bar = bars[i];
    if (!bar) continue;
    const cx = timeScale.indexToX(i) * dpr;
    const fp = mode === 'candles' || !row ? undefined : footprints?.get(bar.time);
    if (!fp || !fp.levels.length) {
      candle(bar, cx, Math.max(1, col * dpr * 0.72));
      continue;
    }
    const rows = groupRows(fp, row);
    const left = cx - (col * dpr) / 2 + dpr;
    const width = col * dpr - 2 * dpr;
    const poc = pocIndex(rows);
    if (mode === 'cells') {
      let most = 0;
      for (const r of rows) most = Math.max(most, r.buy + r.sell);
      rows.forEach((r, k) => {
        const y0 = yOf(r.price + row);
        const y1 = yOf(r.price);
        const h = Math.max(1, y1 - y0 - Math.min(dpr, (y1 - y0) / 4));
        ctx.fillStyle = withAlpha(r.buy >= r.sell ? pal.up : pal.down, 0.32 + 0.63 * ((r.buy + r.sell) / (most || 1)));
        ctx.fillRect(left, y0, width, h);
        if (k === poc) {
          ctx.strokeStyle = pal.text;
          ctx.lineWidth = Math.max(1, dpr);
          ctx.strokeRect(left + 0.5 * dpr, y0 + 0.5 * dpr, width - dpr, h - dpr);
        }
      });
      continue;
    }

    // Numbers: a thin candle on the left, then 판 × 산 halves.
    const strip = Math.max(2, Math.round(3 * dpr));
    candle(bar, left + strip / 2, strip);
    const cellsLeft = left + strip + 2 * dpr;
    const cellsWidth = width - strip - 2 * dpr;
    const mid = cellsLeft + cellsWidth / 2;
    let mostSide = 0;
    let delta = 0;
    for (const r of rows) {
      mostSide = Math.max(mostSide, r.buy, r.sell);
      delta += r.buy - r.sell;
    }
    const imb = imbalances(rows, row);
    ctx.textBaseline = 'middle';
    rows.forEach((r, k) => {
      const y0 = yOf(r.price + row);
      const y1 = yOf(r.price);
      const h = Math.max(1, y1 - y0 - dpr);
      ctx.fillStyle = withAlpha(pal.down, SIDE_MIN + SIDE_SPAN * (r.sell / (mostSide || 1)));
      ctx.fillRect(cellsLeft, y0, mid - cellsLeft - dpr / 2, h);
      ctx.fillStyle = withAlpha(pal.up, SIDE_MIN + SIDE_SPAN * (r.buy / (mostSide || 1)));
      ctx.fillRect(mid + dpr / 2, y0, cellsLeft + cellsWidth - mid - dpr / 2, h);
      if (k === poc) {
        ctx.strokeStyle = pal.text;
        ctx.lineWidth = Math.max(1, dpr);
        ctx.strokeRect(cellsLeft + 0.5 * dpr, y0 + 0.5 * dpr, cellsWidth - dpr, h - dpr);
      }
      const ty = y0 + h / 2;
      const pad = 3 * dpr;
      ctx.font = `${imb.sell[k] ? 700 : 500} ${textPx}px ${family}`;
      ctx.fillStyle = imb.sell[k] ? pal.down : pal.text;
      ctx.textAlign = 'right';
      ctx.fillText(amountText(r.sell, m.formatVolume), mid - pad, ty, mid - cellsLeft - 2 * pad);
      ctx.font = `${imb.buy[k] ? 700 : 500} ${textPx}px ${family}`;
      ctx.fillStyle = imb.buy[k] ? pal.up : pal.text;
      ctx.textAlign = 'left';
      ctx.fillText(amountText(r.buy, m.formatVolume), mid + pad, ty, cellsLeft + cellsWidth - mid - 2 * pad);
    });
    // The bar's delta under it.
    const bottom = rows.length ? yOf(rows[0]!.price) : yOf(bar.low);
    ctx.font = `600 ${textPx}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = delta >= 0 ? pal.up : pal.down;
    ctx.fillText(`${delta >= 0 ? '+' : '−'}${amountText(Math.abs(delta), m.formatVolume)}`, cellsLeft + cellsWidth / 2, bottom + 3 * dpr, cellsWidth);
  }
  ctx.restore();
}
