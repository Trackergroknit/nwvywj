// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import {
  bucketStart,
  krxTickSize,
  resolutionToMs,
  TickAggregator,
  type Bar,
  type BarsRequest,
  type BarsResult,
  type ConnectionState,
  type Datafeed,
  type Quote,
  type Resolution,
  type SymbolInfo,
  type SymbolSearchResult,
} from '@funnest/charts';

/**
 * 키움 REST API → Funnest Charts. A `Datafeed` over the local server (server/plugin.ts), which
 * holds the keys:
 *
 *   history   ka10080 분봉 · ka10081 일봉 · ka10082 주봉 · ka10083 월봉, older pages by next-key
 *   realtime  0B 주식체결 over the WebSocket, built into bars as trades come in
 *   symbol    ka10001 주식기본정보 · search over ka10099 종목정보 리스트 (코스피 · 코스닥)
 */

const MINUTES = [1, 3, 5, 10, 15, 30, 45, 60];
const RESOLUTIONS: Resolution[] = [...MINUTES.map(String), '1D', '1W', '1M'];
const TZ = 'Asia/Seoul';
/** Older pages fetched at most per getBars call. */
const MAX_PAGES = 10;

type Row = Record<string, string>;

/** One TR through the local server. */
async function tr<T>(category: string, apiId: string, body: unknown, next: string | null = null): Promise<{ data: T; next: string | null }> {
  const res = await fetch(`/kiwoom/${category}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ apiId, body, next }),
  });
  const json = (await res.json().catch(() => null)) as { data: T; next: string | null; error?: { code: string; message: string } } | null;
  if (!res.ok || !json || json.error) throw new KiwoomError(json?.error?.code ?? String(res.status), json?.error?.message ?? `HTTP ${res.status}`);
  return json;
}

export class KiwoomError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Kiwoom's numbers are signed, zero-padded strings ("+000000071000", "-1.25"). */
export const num = (v: unknown) => {
  const n = Number(String(v ?? '').trim().replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
/** A price: the sign only says up or down from yesterday. */
export const price = (v: unknown) => Math.abs(num(v));

const kstDate = (ms = Date.now()) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, '');
/** "20260325" → 00:00 KST; "20260325093200" → that minute (KST). */
export function kstMs(s: string): number {
  const d = String(s ?? '').trim();
  if (/^\d{8}$/.test(d)) return Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T00:00:00+09:00`);
  if (/^\d{14}$/.test(d)) return Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(8, 10)}:${d.slice(10, 12)}:${d.slice(12, 14)}+09:00`);
  return NaN;
}
/** A trade's "HHmmss" (today, KST) → ms. */
const todayAt = (hms: string) => kstMs(`${kstDate()}${String(hms).padStart(6, '0')}`);

/** The chart TR of a resolution, and where its rows and times are. */
function chartTr(resolution: Resolution, code: string): { apiId: string; body: Record<string, string>; rows: string; time: 'cntr_tm' | 'dt' } {
  const base = { stk_cd: code, upd_stkpc_tp: '1', base_dt: kstDate() };
  switch (resolution.toUpperCase()) {
    case '1D':
    case 'D':
      return { apiId: 'ka10081', body: base, rows: 'stk_dt_pole_chart_qry', time: 'dt' };
    case '1W':
    case 'W':
      return { apiId: 'ka10082', body: base, rows: 'stk_stk_pole_chart_qry', time: 'dt' };
    case '1M':
    case 'M':
      return { apiId: 'ka10083', body: base, rows: 'stk_mth_pole_chart_qry', time: 'dt' };
  }
  const minutes = Number(resolution);
  if (!MINUTES.includes(minutes)) throw new Error(`Kiwoom: no ${resolution} chart (minutes: ${MINUTES.join(', ')}, 1D, 1W, 1M)`);
  return { apiId: 'ka10080', body: { ...base, tic_scope: String(minutes) }, rows: 'stk_min_pole_chart_qry', time: 'cntr_tm' };
}

/**
 * Whether Kiwoom names a minute bar by its start or its end isn't written in the spec, so it's
 * read off the data: a day's first bar at the open (09:00, or 10:00 on late-open days) is
 * start-named; one interval after it, end-named. Returns the shift to bar-start time (ms).
 */
export function minuteShift(times: number[], minutes: number): number {
  const first = new Map<string, number>();
  for (const t of times) {
    const day = kstDate(t);
    const m = ((t + 9 * 3_600_000) % 86_400_000) / 60_000;
    if (!first.has(day) || m < first.get(day)!) first.set(day, m);
  }
  let start = 0;
  let end = 0;
  for (const m of first.values()) {
    if (m === 540 || m === 600) start++;
    else if (m - minutes === 540 || m - minutes === 600) end++;
  }
  return end > start ? -minutes * 60_000 : 0;
}

interface History {
  bars: Bar[];
  next: string | null;
}

/** One event stream per code, shared by the bars and the market bar. */
class Streams {
  private readonly open = new Map<string, { es: EventSource; refs: number }>();

  listen(code: string, on: { trade?(t: Record<string, string>): void; status?(s: string): void; error?(): void }): () => void {
    let s = this.open.get(code);
    if (!s) {
      s = { es: new EventSource(`/kiwoom/stream?code=${encodeURIComponent(code)}`), refs: 0 };
      this.open.set(code, s);
    }
    s.refs++;
    const trade = (ev: MessageEvent<string>) => on.trade?.(JSON.parse(ev.data) as Record<string, string>);
    const status = (ev: MessageEvent<string>) => on.status?.(ev.data);
    const error = () => on.error?.();
    s.es.addEventListener('trade', trade);
    s.es.addEventListener('status', status);
    s.es.addEventListener('error', error);
    return () => {
      s.es.removeEventListener('trade', trade);
      s.es.removeEventListener('status', status);
      s.es.removeEventListener('error', error);
      if (--s.refs) return;
      s.es.close();
      this.open.delete(code);
    };
  }
}

export interface KiwoomDatafeedOptions {
  /**
   * A logo for a stock code. Kiwoom's API has no logos, so without one the chart shows the name's
   * first letter. Pass your own source, e.g. code => 'https://your-cdn.example/logos/' + code + '.png'.
   */
  logoUrl?: (code: string) => string | undefined;
}

export class KiwoomDatafeed implements Datafeed {
  constructor(private readonly options: KiwoomDatafeedOptions = {}) {}

  private readonly history = new Map<string, History>();
  private readonly shift = new Map<string, number>();
  private readonly streams = new Streams();
  private list: Promise<SymbolSearchResult[]> | null = null;
  private readonly basics = new Map<string, { at: number; data: Promise<Row> }>();

  /** 주식기본정보 (ka10001), shared for a few seconds: the symbol and the market bar both ask on load. */
  private basic(code: string): Promise<Row> {
    const hit = this.basics.get(code);
    if (hit && Date.now() - hit.at < 5_000) return hit.data;
    const data = tr<Row>('stkinfo', 'ka10001', { stk_cd: code }).then((r) => r.data);
    data.catch(() => this.basics.delete(code));
    this.basics.set(code, { at: Date.now(), data });
    return data;
  }

  private info(code: string, name: string, exchange = 'KRX'): SymbolInfo {
    const logoUrl = this.options.logoUrl?.(code);
    return {
      ...(logoUrl ? { logoUrl } : {}),
      symbol: code,
      name,
      exchange,
      timezone: TZ,
      session: '0900-1530',
      pricePrecision: 0,
      tickSize: krxTickSize,
      type: 'stock',
      country: 'KR',
      supportedResolutions: RESOLUTIONS,
    };
  }

  async resolveSymbol(code: string): Promise<SymbolInfo> {
    const data = await this.basic(code);
    return this.info(code, String(data.stk_nm ?? code).trim());
  }

  /** 코스피 · 코스닥 lists (ka10099), loaded once. */
  private stocks(): Promise<SymbolSearchResult[]> {
    this.list ??= (async () => {
      const out: SymbolSearchResult[] = [];
      for (const [mrkt_tp, exchange] of [
        ['0', '코스피'],
        ['10', '코스닥'],
      ] as const) {
        let next: string | null = null;
        for (let page = 0; page < 20; page++) {
          const r: { data: { list?: Row[] }; next: string | null } = await tr('stkinfo', 'ka10099', { mrkt_tp }, next);
          for (const s of r.data.list ?? []) {
            const last = price(s.lastPrice);
            out.push({ ...this.info(String(s.code).trim(), String(s.name).trim(), exchange), ...(last ? { price: last } : {}) });
          }
          next = r.next;
          if (!next) break;
        }
      }
      return out;
    })().catch((e: unknown) => {
      this.list = null;
      throw e;
    });
    return this.list;
  }

  async searchSymbols(query: string): Promise<SymbolSearchResult[]> {
    const q = query.trim().toLowerCase();
    const all = await this.stocks();
    if (!q) return all.slice(0, 50);
    return all.filter((s) => s.symbol.startsWith(q) || s.name.toLowerCase().includes(q)).slice(0, 50);
  }

  /** One page of a chart TR, oldest first, times at bar start. */
  private async page(code: string, resolution: Resolution, next: string | null): Promise<History> {
    const t = chartTr(resolution, code);
    const r = await tr<Record<string, Row[] | undefined>>('chart', t.apiId, t.body, next);
    let bars: Bar[] = (r.data[t.rows] ?? [])
      .map((x) => ({
        time: kstMs(x[t.time] ?? ''),
        open: price(x.open_pric),
        high: price(x.high_pric),
        low: price(x.low_pric),
        close: price(x.cur_prc),
        volume: Math.abs(num(x.trde_qty)),
      }))
      .filter((b) => Number.isFinite(b.time) && b.close > 0);
    if (t.time === 'cntr_tm') {
      const key = String(resolution);
      if (!this.shift.has(key) && bars.length) this.shift.set(key, minuteShift(bars.map((b) => b.time), Number(resolution)));
      const by = this.shift.get(key) ?? 0;
      if (by) bars = bars.map((b) => ({ ...b, time: b.time + by }));
    } else {
      // Day / week / month rows: the same buckets the realtime bars use.
      bars = bars.map((b) => ({ ...b, time: bucketStart(b.time, resolution, TZ) }));
    }
    bars.sort((a, b) => a.time - b.time);
    return { bars, next: r.next };
  }

  async getBars(info: SymbolInfo, resolution: Resolution, req: BarsRequest): Promise<BarsResult> {
    const key = `${info.symbol}|${resolution}`;
    const cached = this.history.get(key);
    // The newest window (first load, or after a reconnect): start over from today.
    let h: History = cached && req.to < Date.now() - resolutionToMs(resolution) ? cached : await this.page(info.symbol, resolution, null);
    this.history.set(key, h);
    const wanted = req.countBack ?? Math.ceil((req.to - req.from) / resolutionToMs(resolution));
    const upTo = (x: History): Bar[] => x.bars.filter((b) => b.time <= req.to);
    for (let i = 0; i < MAX_PAGES && upTo(h).length < wanted && h.next; i++) {
      const prev: History = h;
      const older: History = await this.page(info.symbol, resolution, prev.next);
      const known = new Set<number>(prev.bars.map((b: Bar) => b.time));
      h = { bars: [...older.bars.filter((b: Bar) => !known.has(b.time)), ...prev.bars], next: older.next };
      this.history.set(key, h);
    }
    const all = upTo(h);
    const bars = req.countBack ? all.slice(-wanted) : all.filter((b) => b.time >= req.from);
    return { bars, noMoreData: !h.next && bars[0] === h.bars[0] };
  }

  subscribeBars(info: SymbolInfo, resolution: Resolution, onBar: (bar: Bar) => void, onResetCache?: () => void, onConnection?: (state: ConnectionState) => void) {
    const aggregator = new TickAggregator(resolution, TZ);
    aggregator.seed(this.history.get(`${info.symbol}|${resolution}`)?.bars.at(-1));
    let dropped = false;
    onConnection?.({ status: 'connecting' });
    return this.streams.listen(info.symbol, {
      trade: (t) => {
        const time = todayAt(t.time ?? '');
        const p = price(t.price);
        if (!Number.isFinite(time) || !p) return;
        const bar = aggregator.push({ time, price: p, volume: Math.abs(num(t.volume)) });
        if (bar) onBar(bar);
      },
      status: (s) => {
        if (s === 'open') {
          onConnection?.({ status: 'connected' });
          if (!dropped) return;
          // Trades missed while away: fetch the recent bars again, then go on from the last one.
          dropped = false;
          void this.getBars(info, resolution, { from: 0, to: Date.now(), countBack: 1 })
            .then(({ bars }) => aggregator.seed(bars.at(-1)))
            .finally(() => onResetCache?.());
        } else {
          dropped = true;
          onConnection?.({ status: 'reconnecting' });
        }
      },
      error: () => onConnection?.({ status: 'reconnecting' }),
    });
  }

  /** The market bar: 주식기본정보 first, then every trade (0B). Change is vs yesterday's close. */
  subscribeQuotes(info: SymbolInfo, onQuote: (quote: Quote) => void) {
    let live = true;
    void this.basic(info.symbol)
      .then((d) => {
        if (live) onQuote({ price: price(d.cur_prc), change: num(d.pred_pre), changePercent: num(d.flu_rt), high24h: price(d.high_pric), low24h: price(d.low_pric), volume24h: Math.abs(num(d.trde_qty)) });
      })
      .catch(() => undefined);
    const stop = this.streams.listen(info.symbol, {
      trade: (t) => onQuote({ price: price(t.price), change: num(t.change), changePercent: num(t.rate), high24h: price(t.high), low24h: price(t.low), volume24h: Math.abs(num(t.accVolume)) }),
    });
    return () => {
      live = false;
      stop();
    };
  }
}
