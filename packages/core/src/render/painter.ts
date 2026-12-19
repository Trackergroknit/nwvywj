// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/**
 * Pixel-aligned drawing helpers. Lines are drawn as filled rects snapped to the
 * device-pixel grid so they stay crisp at any devicePixelRatio.
 */
export class Painter {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly dpr: number,
  ) {}

  /** Thickness of a "1px" hairline: one whole device pixel (or more on high-DPR screens). */
  get hairline(): number {
    return Math.max(1, Math.floor(this.dpr)) / this.dpr;
  }

  snap(v: number): number {
    return Math.floor(v * this.dpr) / this.dpr;
  }

  hLine(y: number, x1: number, x2: number, color: string, dash?: readonly [number, number]): void {
    const { ctx } = this;
    const y0 = this.snap(y);
    const t = this.hairline;
    ctx.fillStyle = color;
    if (!dash) {
      ctx.fillRect(x1, y0, x2 - x1, t);
      return;
    }
    const [on, off] = dash;
    for (let x = x1; x < x2; x += on + off) ctx.fillRect(this.snap(x), y0, Math.min(on, x2 - x), t);
  }

  /** `width`: in hairlines (2 → twice as thick, centred on x). */
  vLine(x: number, y1: number, y2: number, color: string, dash?: readonly [number, number], width = 1): void {
    const { ctx } = this;
    const t = this.hairline * Math.max(1, Math.round(width));
    const x0 = this.snap(x - (t - this.hairline) / 2);
    ctx.fillStyle = color;
    if (!dash) {
      ctx.fillRect(x0, y1, t, y2 - y1);
      return;
    }
    const [on, off] = dash;
    for (let y = y1; y < y2; y += on + off) ctx.fillRect(x0, this.snap(y), t, Math.min(on, y2 - y));
  }

  text(
    str: string,
    x: number,
    y: number,
    color: string,
    align: CanvasTextAlign = 'left',
    baseline: CanvasTextBaseline = 'middle',
  ): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    if (baseline === 'middle') {
      // 'middle' centers the font's em box: digits (no descenders) then sit about a pixel high in a
      // badge. Centered on the digits' own height instead.
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(str, x, y + this.digitMiddle());
      return;
    }
    ctx.textBaseline = baseline;
    ctx.fillText(str, x, y);
  }

  private static readonly digitMiddles = new Map<string, number>();

  /** From the middle of the digits' height down to the alphabetic baseline, for the current font. */
  private digitMiddle(): number {
    const { ctx } = this;
    const cached = Painter.digitMiddles.get(ctx.font);
    if (cached !== undefined) return cached;
    const m = ctx.measureText('0123456789');
    const up = m.actualBoundingBoxAscent;
    const down = m.actualBoundingBoxDescent;
    // Without glyph metrics (old engines): about a third of the font size.
    const value = Number.isFinite(up) && up > 0 ? (up - (Number.isFinite(down) ? down : 0)) / 2 : (parseFloat(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? '12') * 0.35);
    Painter.digitMiddles.set(ctx.font, value);
    return value;
  }

  roundRect(x: number, y: number, w: number, h: number, r: number, color: string): void {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(this.snap(x), this.snap(y), this.snap(w), this.snap(h), r);
    ctx.fill();
  }

  measure(str: string): number {
    return this.ctx.measureText(str).width;
  }

  /** Anti-aliased line for arbitrary angles (trendlines). */
  line(x1: number, y1: number, x2: number, y2: number, color: string, width = 1, dash?: readonly number[]): void {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash as number[]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  circle(x: number, y: number, r: number, fill: string, stroke?: string, strokeWidth = 1.5): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.stroke();
    }
  }

  /**
   * A row of joined label segments ("pill") centered vertically on `y`.
   * Returns each segment's rect for hit testing (e.g. an order's cancel button).
   */
  /** Width `pill` will take for these segments. */
  pillWidth(segments: readonly PillSegment[]): number {
    return segments.reduce((w, seg) => w + segWidth(seg, this.measure(seg.text)), 0);
  }

  pill(segments: readonly PillSegment[], x: number, y: number, height = 20, radius = 4): Rect[] {
    const { ctx } = this;
    const rects: Rect[] = [];
    let cx = x;
    const top = y - height / 2;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    segments.forEach((seg, i) => {
      const w = segWidth(seg, this.measure(seg.text));
      const r = [i === 0 ? radius : 0, i === segments.length - 1 ? radius : 0];
      ctx.fillStyle = seg.bg;
      ctx.beginPath();
      ctx.roundRect(cx, top, w, height, [r[0]!, r[1]!, r[1]!, r[0]!]);
      ctx.fill();
      if (seg.border) {
        ctx.strokeStyle = seg.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(cx + 0.5, top + 0.5, w - 1, height - 1, [r[0]!, r[1]!, r[1]!, r[0]!]);
        ctx.stroke();
      }
      ctx.fillStyle = seg.fg;
      let tx = cx + (seg.padding ?? 8);
      if (seg.icon) {
        drawIcon(ctx, seg.icon, tx, y, seg.fg);
        tx += ICON_W + (seg.text ? ICON_GAP : 0);
      }
      if (seg.text) ctx.fillText(seg.text, tx, y);
      if (seg.chevron) {
        // A small drawn ⌄ after the text: "opens a choice" (a ▾ glyph sits differently in every font).
        const mx = cx + w - (seg.padding ?? 8) - CHEVRON_W / 2;
        ctx.strokeStyle = seg.fg;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(mx - 3.5, y - 1.5);
        ctx.lineTo(mx, y + 2);
        ctx.lineTo(mx + 3.5, y - 1.5);
        ctx.stroke();
      }
      rects.push({ x: cx, y: top, w, h: height });
      cx += w;
    });
    return rects;
  }
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PillSegment {
  text: string;
  bg: string;
  fg: string;
  padding?: number;
  /** A 1 px outline inside the segment (an outlined field rather than a filled pill). */
  border?: string;
  /** A drawn ⌄ after the text: the segment opens a choice. */
  chevron?: boolean;
  /** A drawn icon before the text (alone, with no text): 'swap' — ⇄, two arrows each way (반전). */
  icon?: PillIcon;
}

export type PillIcon = 'swap';

/** An icon's width, and its gap before the text. */
const ICON_W = 12;
const ICON_GAP = 4;

/** Drawn rather than a glyph: ⇄ sits and sizes differently in every font. `x`: its left edge, `y`: its middle. */
function drawIcon(ctx: CanvasRenderingContext2D, icon: PillIcon, x: number, y: number, color: string): void {
  if (icon !== 'swap') return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  // → above, ← below.
  ctx.moveTo(x + 0.5, y - 2.5);
  ctx.lineTo(x + ICON_W - 0.5, y - 2.5);
  ctx.moveTo(x + ICON_W - 3.5, y - 5.5);
  ctx.lineTo(x + ICON_W - 0.5, y - 2.5);
  ctx.lineTo(x + ICON_W - 3.5, y + 0.5);
  ctx.moveTo(x + ICON_W - 0.5, y + 2.5);
  ctx.lineTo(x + 0.5, y + 2.5);
  ctx.moveTo(x + 3.5, y - 0.5);
  ctx.lineTo(x + 0.5, y + 2.5);
  ctx.lineTo(x + 3.5, y + 5.5);
  ctx.stroke();
  ctx.restore();
}

/** Room a chevron takes after the text (its gap included). */
const CHEVRON_W = 13;
const segWidth = (seg: PillSegment, textWidth: number) =>
  Math.ceil(textWidth) + (seg.padding ?? 8) * 2 + (seg.chevron ? CHEVRON_W : 0) + (seg.icon ? ICON_W + (seg.text ? ICON_GAP : 0) : 0);

export const inRect = (r: Rect, x: number, y: number, pad = 0) =>
  x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
