// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import type { Bar } from '../types.js';

/**
 * 자석: 'strong' snaps every drawing point to the nearest open/high/low/close of the bar under the
 * pointer; 'weak' only when one is within `WEAK_MAGNET_PX` (else the point stays where the pointer is).
 */
export type MagnetMode = 'off' | 'weak' | 'strong';

/** How close (px) an open/high/low/close must be for the weak magnet to take the point. */
export const WEAK_MAGNET_PX = 14;

/**
 * Magnet mode: the bar's open/high/low/close closest to pointer y (in pixels).
 * Used so drawing points land exactly on candle extremes.
 */
export function snapToOhlc(bar: Bar, y: number, priceToY: (price: number) => number): number {
  let best = bar.close;
  let bestDistance = Infinity;
  for (const price of [bar.open, bar.high, bar.low, bar.close]) {
    const d = Math.abs(priceToY(price) - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = price;
    }
  }
  return best;
}

/** The magnet's price for a point at pointer y: the nearest OHLC (weak: only within WEAK_MAGNET_PX), or null to leave it free. */
export function magnetPrice(bar: Bar, y: number, priceToY: (price: number) => number, mode: MagnetMode): number | null {
  if (mode === 'off') return null;
  const price = snapToOhlc(bar, y, priceToY);
  if (mode === 'weak' && Math.abs(priceToY(price) - y) > WEAK_MAGNET_PX) return null;
  return price;
}
