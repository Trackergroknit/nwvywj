// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { timeZoneOffset } from './realtime.js';

const DAY = 86_400_000;
const MINUTE = 60_000;

export interface SessionStatus {
  /** Trading right now. Always true for '24x7'. */
  open: boolean;
  /** Next open/close transition (UTC ms); null for 24x7 markets. */
  nextChange: number | null;
}

/**
 * Parses sessions like '0900-1530' (weekdays, exchange-local time) or '24x7'.
 * An optional day list may follow a colon using ISO weekdays: '0900-1530:12345'.
 * Holidays aren't known here — feed them via a calendar adapter later (see ROADMAP).
 */
export function sessionStatus(session: string, timeZone: string, now = Date.now()): SessionStatus {
  if (session.trim().toLowerCase() === '24x7') return { open: true, nextChange: null };
  const match = /^(\d{2})(\d{2})-(\d{2})(\d{2})(?::([1-7]+))?$/.exec(session.trim());
  if (!match) return { open: true, nextChange: null };
  const openMin = Number(match[1]) * 60 + Number(match[2]);
  const closeMin = Number(match[3]) * 60 + Number(match[4]);
  const days = new Set((match[5] ?? '12345').split('').map(Number));

  // Walk exchange-local days from yesterday forward and find the window around `now`.
  const offset = timeZoneOffset(now, timeZone);
  const localMidnight = Math.floor((now + offset) / DAY) * DAY;
  for (let d = -1; d <= 8; d++) {
    const dayStart = localMidnight + d * DAY;
    const isoWeekday = ((new Date(dayStart).getUTCDay() + 6) % 7) + 1;
    if (!days.has(isoWeekday)) continue;
    const open = dayStart + openMin * MINUTE - offset;
    const close = dayStart + closeMin * MINUTE - offset;
    if (now < open) return { open: false, nextChange: open };
    if (now < close) return { open: true, nextChange: close };
  }
  return { open: false, nextChange: null };
}

export interface SessionEvent {
  /** UTC ms. */
  time: number;
  kind: 'open' | 'close';
}

/**
 * The session's opens and closes from `from` to `to` (UTC ms, both included), oldest first — for
 * 장 시작 · 마감 선. A session past midnight ('1800-1700') closes the next day. '24x7': each local
 * midnight, as an open. Something else, or a span over ~10 years: none.
 */
export function sessionEvents(session: string, timeZone: string, from: number, to: number): SessionEvent[] {
  const s = session.trim().toLowerCase();
  const match = /^(\d{2})(\d{2})-(\d{2})(\d{2})(?::([1-7]+))?$/.exec(s);
  if ((s !== '24x7' && !match) || !(to >= from) || to - from > 3660 * DAY) return [];
  const openMin = match ? Number(match[1]) * 60 + Number(match[2]) : 0;
  const closeMin = match ? Number(match[3]) * 60 + Number(match[4]) : 0;
  const days = new Set((match?.[5] ?? '12345').split('').map(Number));
  const out: SessionEvent[] = [];
  const push = (time: number, kind: SessionEvent['kind']) => {
    if (time >= from && time <= to) out.push({ time, kind });
  };
  // Exchange-local midnights from the day before `from` (a session open then can close inside).
  let offset = timeZoneOffset(from, timeZone);
  for (let day = Math.floor((from + offset) / DAY) * DAY - DAY; day - offset <= to + DAY; day += DAY) {
    offset = timeZoneOffset(day - offset, timeZone);
    if (!match) {
      push(day - offset, 'open');
      continue;
    }
    const isoWeekday = ((new Date(day).getUTCDay() + 6) % 7) + 1;
    if (!days.has(isoWeekday)) continue;
    push(day + openMin * MINUTE - offset, 'open');
    push(day + (closeMin <= openMin ? DAY : 0) + closeMin * MINUTE - offset, 'close');
  }
  return out.sort((a, b) => a.time - b.time);
}
