// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { needsNewToken, type KiwoomClient } from './kiwoom.ts';

/**
 * 키움 실시간 (WebSocket) → the page. One connection to Kiwoom for the whole server: LOGIN with the
 * access token, REG `0B` (주식체결) for every code a page is watching, REMOVE when none is, and the
 * server's PING echoed back. Each page gets the trades as Server-Sent Events, so the token stays here.
 *
 * Packets as in Kiwoom's SDK (kiwoom/core/ws_client.py, kiwoom/realtime/packets.py).
 */

/** What a page receives for one trade (FIDs from the 0B spec). */
export interface Trade {
  code: string;
  /** 20 체결시간 HHmmss (KST). */
  time: string;
  /** 10 현재가 · 11 전일대비 · 12 등락율 · 13 누적거래량 · 15 거래량 (+ 매수 / − 매도) · 16 시가 · 17 고가 · 18 저가. */
  price: string;
  change: string;
  rate: string;
  accVolume: string;
  volume: string;
  open: string;
  high: string;
  low: string;
}

type Listener = { onTrade(t: Trade): void; onStatus(s: 'open' | 'closed'): void };

const GROUP = '1';

export class KiwoomRealtime {
  private ws: WebSocket | null = null;
  private loggedIn = false;
  private readonly listeners = new Map<string, Set<Listener>>();
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(private readonly client: KiwoomClient) {}

  /** Trades of `code` until the returned function is called. */
  watch(code: string, listener: Listener): () => void {
    let set = this.listeners.get(code);
    if (!set) {
      set = new Set();
      this.listeners.set(code, set);
      if (this.loggedIn) this.send({ trnm: 'REG', grp_no: GROUP, refresh: '1', data: [{ item: [code], type: ['0B'] }] });
    }
    set.add(listener);
    if (this.loggedIn) listener.onStatus('open');
    this.connect();
    return () => {
      set.delete(listener);
      if (set.size) return;
      this.listeners.delete(code);
      if (this.loggedIn) this.send({ trnm: 'REMOVE', grp_no: GROUP, data: [{ item: [code], type: ['0B'] }] });
      if (!this.listeners.size) this.disconnect();
    };
  }

  close() {
    this.closed = true;
    this.disconnect();
  }

  private send(packet: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(packet));
  }

  private status(s: 'open' | 'closed') {
    for (const set of this.listeners.values()) for (const l of set) l.onStatus(s);
  }

  private connect(renew = false) {
    if (this.ws || this.closed || !this.listeners.size) return;
    const ws = new WebSocket(this.client.wsUrl);
    this.ws = ws;
    ws.addEventListener('open', () => {
      void this.client
        .accessToken(renew)
        .then((token) => this.send({ trnm: 'LOGIN', token }))
        .catch(() => ws.close());
    });
    ws.addEventListener('message', (ev) => {
      let m: { trnm?: string; return_code?: number | string; return_msg?: string; data?: { type?: string; item?: string; values?: Record<string, string> }[] };
      try {
        m = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const trnm = String(m.trnm ?? '').toUpperCase();
      if (trnm === 'PING') return this.send(m);
      if (trnm === 'LOGIN') {
        if (Number(m.return_code ?? 0) !== 0) {
          // A token Kiwoom won't take: the next connection asks for a new one.
          renew = needsNewToken(200, m.return_code, m.return_msg);
          console.warn(`[kiwoom] realtime login refused: ${m.return_msg ?? m.return_code}`);
          ws.close();
          return;
        }
        this.loggedIn = true;
        this.retry = 0;
        const codes = [...this.listeners.keys()];
        if (codes.length) this.send({ trnm: 'REG', grp_no: GROUP, refresh: '1', data: [{ item: codes, type: ['0B'] }] });
        this.status('open');
        return;
      }
      if (trnm !== 'REAL') return;
      for (const d of m.data ?? []) {
        if (d.type !== '0B' || !d.item || !d.values) continue;
        const v = d.values;
        const trade: Trade = {
          code: d.item,
          time: v['20'] ?? '',
          price: v['10'] ?? '',
          change: v['11'] ?? '',
          rate: v['12'] ?? '',
          accVolume: v['13'] ?? '',
          volume: v['15'] ?? '',
          open: v['16'] ?? '',
          high: v['17'] ?? '',
          low: v['18'] ?? '',
        };
        for (const l of this.listeners.get(d.item) ?? []) l.onTrade(trade);
      }
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      const wasIn = this.loggedIn;
      this.loggedIn = false;
      if (wasIn) this.status('closed');
      if (this.closed || !this.listeners.size) return;
      // Back off: 1 s, 2 s, 4 s … up to 30 s.
      const delay = Math.min(30_000, 1000 * 2 ** this.retry++);
      this.timer = setTimeout(() => {
        this.timer = null;
        this.connect(renew);
      }, delay);
    });
    ws.addEventListener('error', () => ws.close());
  }

  private disconnect() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const ws = this.ws;
    this.ws = null;
    this.loggedIn = false;
    ws?.close();
  }
}
