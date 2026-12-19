// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { timeZoneOffset } from './realtime.js';

const DAY = 86_400_000;
const MINUTE = 60_000;

/**
 * Counts bars where the chart has none (before the first one loaded, after the last) the way the
 * market makes them: only in its session, only on its trading days. Without it a KRX hour chart
 * would count 24 bars a day there (7 in fact), and a drawing anchored out there would sit somewhere
 * else on every timeframe.
 */
export interface TradingClock {
  /** Bars from a fixed origin to `time` (fractional; a time outside the session counts as the next bar's start). */
  barsAt(time: number): number;
  /** Inverse of barsAt(): the time `bars` in. */
  timeAt(bars: number): number;
}

interface Session {
  /** Open, minutes after local midnight. */
  open: number;
  /** Length in minutes (a session past midnight wraps). */
  length: number;
  /** ISO weekdays (1 = Monday) the session opens on. */
  days: Set<number>;
}

/** '0900-1530' or '0900-1530:12345' (ISO weekdays; weekdays when left out). null: '24x7' or unknown. */
export function parseSession(session: string): Session | null {
  const m = /^(\d{2})(\d{2})-(\d{2})(\d{2})(?::([1-7]+))?$/.exec(session.trim());
  if (!m) return null;
  const open = Number(m[1]) * 60 + Number(m[2]);
  const close = Number(m[3]) * 60 + Number(m[4]);
  const length = (((close - open) % 1440) + 1440) % 1440 || 1440;
  return { open, length, days: new Set((m[5] ?? '12345').split('').map(Number)) };
}

/** Day 0 (1970-01-01) was a Thursday: ISO weekday of day `d` (days since the epoch). */
const isoWeekday = (d: number) => ((((d + 3) % 7) + 7) % 7) + 1;

/**
 * The clock for bars of `step` ms on a session market. Each trading day holds the bars the feed
 * makes in a day, learned from `times` (loaded bar times): a time of day kept if bars start there on
 * at least 2 days (1 in 5 of those seen), so a stray bar (a live one stamped 09:57) or a day's gap
 * leaves it alone. That keeps mixed grids as the feed has them: US hours with extended trading on
 * the hour before 09:30 and after 16:00 but on :30 in between, KRX with 넥스트레이드's breaks.
 * Too few days learned: the session cut into bars from its open, on the grid of the last time
 * given. Days (`step` 1–6 days): one bar a trading day at the bars' time of day, `step / DAY` days a
 * bar. Weeks, months or a market open every day: null (the calendar already counts those right).
 */
export function tradingClock(session: string, timeZone: string, step: number, times: readonly number[]): TradingClock | null {
  const s = parseSession(session);
  if (!s || !(step > 0) || step >= 7 * DAY || times.length === 0) return null;
  const tradingDays: number[] = [];
  for (let m = 0; m < 7; m++) if (s.days.has(isoWeekday(m))) tradingDays.push(m);
  if (tradingDays.length === 0) return null;
  const perWeek = tradingDays.length;
  // before[m]: trading days among the first m days of a week block (blocks start on day 0's weekday).
  const before = [0];
  for (let m = 0; m < 7; m++) before.push(before[m]! + (s.days.has(isoWeekday(m)) ? 1 : 0));

  const local = (t: number) => t + timeZoneOffset(t, timeZone);
  const utc = (l: number) => l - timeZoneOffset(l - timeZoneOffset(l, timeZone), timeZone);
  const ofDay = (l: number) => ((l % DAY) + DAY) % DAY;

  // Times of day the bars start at (local ms after midnight), and on how many days each.
  const seen = new Map<number, Set<number>>();
  const days = new Set<number>();
  for (const t of times) {
    const l = local(t);
    const day = Math.floor(l / DAY);
    days.add(day);
    const tod = ofDay(l);
    let on = seen.get(tod);
    if (!on) seen.set(tod, (on = new Set()));
    on.add(day);
  }
  const lastOfDay = ofDay(local(times[times.length - 1]!));

  const daily = step >= DAY;
  const perBar = daily ? step / DAY : 1;
  // The clock's day starts at the session's open (intraday) or at the bars' time of day (days),
  // so a day is the trading day the session opened on.
  let open: number;
  /** Bar starts and ends, ms after the day's start, oldest first. */
  let starts: number[];
  let ends: number[];
  if (daily) {
    let best = lastOfDay;
    let most = 0;
    for (const [tod, on] of seen) if (on.size > most) [best, most] = [tod, on.size];
    open = best;
    starts = [0];
    ends = [DAY];
  } else {
    open = s.open * MINUTE;
    const length = s.length * MINUTE;
    const need = Math.max(2, Math.ceil(days.size / 5));
    const rel = (tod: number) => ofDay(tod - open);
    starts = days.size >= 2 ? [...seen].filter(([, on]) => on.size >= need).map(([tod]) => rel(tod)).sort((a, b) => a - b) : [];
    if (starts.length === 0) {
      // The session cut from its open on the last bar's grid (the first bar runs to the grid's first line).
      const phase = ofDay(lastOfDay - open) % step;
      for (let r = 0; r < length; r = r === 0 && phase > 0 ? phase : r + step) starts.push(r);
    }
    // A bar ends at the next one's start or after `step` (the session's close for its last one).
    ends = starts.map((r, j) => Math.min(j + 1 < starts.length ? starts[j + 1]! : DAY, r + step, r < length ? length : DAY));
  }
  const slots = starts.length;

  const tradingBefore = (d: number) => {
    const q = Math.floor(d / 7);
    return q * perWeek + before[d - q * 7]!;
  };
  /** Bars into a trading day `r` ms after its start: in a bar, how far; between bars, the next one's start. */
  const within = (r: number) => {
    let lo = 0;
    let hi = slots - 1;
    let j = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid]! <= r) [j, lo] = [mid, mid + 1];
      else hi = mid - 1;
    }
    if (j < 0) return 0;
    return r >= ends[j]! ? j + 1 : j + (r - starts[j]!) / (ends[j]! - starts[j]!);
  };

  return {
    barsAt(time) {
      const x = local(time) - open;
      const d = Math.floor(x / DAY);
      const inDay = s.days.has(isoWeekday(d)) ? within(x - d * DAY) : 0;
      return (tradingBefore(d) * slots + inDay) / perBar;
    },
    timeAt(bars) {
      const v = bars * perBar;
      const k = Math.floor(v / slots);
      const rest = v - k * slots;
      // The k-th trading day (counting from day 0's block).
      const q = Math.floor(k / perWeek);
      const d = q * 7 + tradingDays[k - q * perWeek]!;
      const j = Math.min(slots - 1, Math.floor(rest));
      return utc(d * DAY + open + starts[j]! + (rest - j) * (ends[j]! - starts[j]!));
    },
  };
}

/**
 * Whether the bars keep to the session: at least 9 in 10 of them start in it (or end in it) on a
 * trading day. A feed with bars round the clock under a weekday session (a session that only says
 * when the exchange's own market opens) is counted on the calendar instead.
 */
export function barsKeepSession(times: readonly number[], session: string, timeZone: string, step: number): boolean {
  const s = parseSession(session);
  if (!s || times.length === 0) return false;
  const daily = step >= DAY;
  let inside = 0;
  for (const t of times) {
    const l = t + timeZoneOffset(t, timeZone);
    const day = Math.floor(l / DAY);
    if (daily) {
      // A day bar's time can be its local midnight or the day before's (a feed on UTC days).
      if (s.days.has(isoWeekday(day)) || s.days.has(isoWeekday(day + 1))) inside++;
      continue;
    }
    const x = l - s.open * MINUTE;
    const d = Math.floor(x / DAY);
    const r = x - d * DAY;
    if ((r < s.length * MINUTE && s.days.has(isoWeekday(d))) || (r + step > DAY && s.days.has(isoWeekday(d + 1)))) inside++;
  }
  return inside >= times.length * 0.9;
}
