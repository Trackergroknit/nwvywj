// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { describe, expect, it } from 'vitest';
import { sessionEvents, sessionStatus } from './session.js';

const DAY = 86_400_000;

const kst = (iso: string) => Date.parse(`${iso}+09:00`);

describe('sessionStatus', () => {
  it('KRX weekday: before open, during, after close', () => {
    // 2026-11-10 is a Tuesday
    expect(sessionStatus('0900-1530', 'Asia/Seoul', kst('2026-11-10T08:00:00'))).toEqual({ open: false, nextChange: kst('2026-11-10T09:00:00') });
    expect(sessionStatus('0900-1530', 'Asia/Seoul', kst('2026-11-10T14:00:00'))).toEqual({ open: true, nextChange: kst('2026-11-10T15:30:00') });
    expect(sessionStatus('0900-1530', 'Asia/Seoul', kst('2026-11-10T16:00:00'))).toEqual({ open: false, nextChange: kst('2026-11-11T09:00:00') });
  });

  it('skips the weekend', () => {
    // Friday 16:00 → Monday 09:00
    expect(sessionStatus('0900-1530', 'Asia/Seoul', kst('2026-11-13T16:00:00')).nextChange).toBe(kst('2026-11-16T09:00:00'));
  });

  it('works across timezones (NASDAQ seen from Korea)', () => {
    // 2026-11-10 22:00 KST = 08:00 EST → opens 09:30 EST = 23:30 KST
    const s = sessionStatus('0930-1600', 'America/New_York', kst('2026-11-10T22:00:00'));
    expect(s).toEqual({ open: false, nextChange: kst('2026-11-10T23:30:00') });
  });

  it('24x7 is always open', () => {
    expect(sessionStatus('24x7', 'UTC')).toEqual({ open: true, nextChange: null });
  });
});

describe('sessionEvents', () => {
  it('KRX: opens and closes on weekdays only', () => {
    // Fri 2026-11-13 12:00 → Tue 2026-11-17 12:00
    const ev = sessionEvents('0900-1530', 'Asia/Seoul', kst('2026-11-13T12:00:00'), kst('2026-11-17T12:00:00'));
    expect(ev).toEqual([
      { time: kst('2026-11-13T15:30:00'), kind: 'close' },
      { time: kst('2026-11-16T09:00:00'), kind: 'open' },
      { time: kst('2026-11-16T15:30:00'), kind: 'close' },
      { time: kst('2026-11-17T09:00:00'), kind: 'open' },
    ]);
  });

  it('24x7: local midnights; overnight sessions close the next day', () => {
    expect(sessionEvents('24x7', 'Asia/Seoul', kst('2026-11-10T12:00:00'), kst('2026-11-12T01:00:00')).map((e) => e.time)).toEqual([
      kst('2026-11-11T00:00:00'),
      kst('2026-11-12T00:00:00'),
    ]);
    const ev = sessionEvents('1800-1700', 'America/New_York', Date.parse('2026-11-10T00:00:00Z'), Date.parse('2026-11-11T23:59:00Z'));
    // Mon 18:00 EST opens, Tue 17:00 closes; Tue 18:00 opens.
    expect(ev).toContainEqual({ time: Date.parse('2026-11-10T22:00:00Z'), kind: 'close' });
    expect(ev).toContainEqual({ time: Date.parse('2026-11-10T23:00:00Z'), kind: 'open' });
  });

  it('nothing for an unknown session', () => {
    expect(sessionEvents('regular', 'UTC', 0, DAY)).toEqual([]);
  });
});
