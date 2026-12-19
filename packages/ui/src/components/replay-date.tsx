// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { WidgetContext } from '../context.js';
import { stringsOf } from '../i18n.js';
import { useStore } from '../store.js';
import { mountReplayRange, type ReplayRangeText } from './replay-range.js';

const DAY = 86_400_000;

/**
 * 리플레이 날짜 (from the replay bar's 📅): the start day — and, if wanted, an end day the replay
 * stops at — on the animated range calendar (replay-range.ts), then 여기서 시작.
 */
export function ReplayDateDialog({ ctx }: { ctx: WidgetContext }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const host = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<{ start: number | null; end: number | null }>({ start: null, end: null });
  const [busy, setBusy] = useState(false);
  const close = () => ctx.store.set({ dialog: null });
  const locale = s.locale === 'en' ? 'en-US' : 'ko-KR';
  const text = useMemo<ReplayRangeText>(() => {
    const thisYear = new Date().getUTCFullYear();
    const month = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' });
    const day = new Intl.DateTimeFormat(locale, { month: s.locale === 'en' ? 'short' : 'long', day: 'numeric', timeZone: 'UTC' });
    const dayYear = new Intl.DateTimeFormat(locale, { year: 'numeric', month: s.locale === 'en' ? 'short' : 'long', day: 'numeric', timeZone: 'UTC' });
    const wd = new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' });
    const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
    return {
      month: (y, m) => month.format(Date.UTC(y, m, 1)),
      day: (d) => (new Date(d * DAY).getUTCFullYear() === thisYear ? day : dayYear).format(d * DAY),
      // 2023-01-01 was a Sunday.
      weekdays: Array.from({ length: 7 }, (_, i) => wd.format(Date.UTC(2023, 0, 1 + i))),
      pickStart: t.replayRangePick,
      startOnly: (start) => fill(t.replayRangeFrom, { start }),
      range: (start, end) => fill(t.replayRangeSpan, { start, end }),
      days: (n) => fill(t.replayRangeDays, { n: String(n) }),
      prevMonth: t.prevMonth,
      nextMonth: t.nextMonth,
      prevYear: t.prevYear,
      nextYear: t.nextYear,
      grid: t.replayDateTitle,
    };
  }, [locale]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!host.current) return;
    // Opens on the month on screen (its left edge), as the date dialog did.
    const at = ctx.chart.getVisibleTimeRange()?.from ?? Date.now();
    const picker = mountReplayRange(host.current, { text, at, onChange: (start, end) => setRange({ start, end }) });
    return () => picker.destroy();
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    if (range.start === null || busy) return;
    setBusy(true);
    try {
      // The end day plays to its last bar (the whole day), then stops.
      await ctx.chart.startReplayAt(range.start, range.end === null ? null : range.end + DAY - 1);
      close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="fnc-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div
        class="fnc-dialog fnc-rd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t.replayDateTitle}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
          if (e.key === 'Enter') void start();
        }}
      >
        <div class="fnc-rd" ref={host} />
        <div class="fnc-rd-actions">
          <button type="button" class="fnc-btn fnc-rd-cancel" onClick={close}>
            {t.cancel}
          </button>
          <button type="button" class="fnc-btn fnc-rd-go" disabled={range.start === null || busy} onClick={() => void start()}>
            {range.end === null ? t.replayStartHere : t.replayPlayRange}
          </button>
        </div>
      </div>
    </div>
  );
}
