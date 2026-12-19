// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
export type SocketStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

export interface ReconnectingWebSocketOptions {
  /** Runs on every (re)connect — send subscription messages here. `reconnected` is false the first time. */
  onOpen?(socket: WebSocket, reconnected: boolean): void;
  /** Text frames as-is; binary frames decoded as UTF-8 (Upbit sends binary JSON). */
  onMessage(data: string): void;
  onStatus?(status: SocketStatus): void;
  /** First retry delay. Default 500ms; doubles each attempt with jitter. */
  minDelay?: number;
  /** Retry delay cap. Default 15s. */
  maxDelay?: number;
  /** Force a reconnect when nothing arrives for this long (half-open connections). 0 = off. */
  idleTimeout?: number;
  /**
   * Application-level ping (browsers can't send WS ping frames): measures round-trip latency and
   * proves the connection is alive. Once the server has answered one, a ping left unanswered for
   * `pongTimeout` means the connection is dead. Pong messages are consumed and not passed to `onMessage`.
   */
  ping?: { interval: number; message: () => string; isPong: (data: string) => boolean };
  /** How long a ping's answer may take. Default: the ping interval, at most 10s. */
  pongTimeout?: number;
  /**
   * Back on screen or on the network, sends something the venue answers at once and returns
   * true; false when there is nothing to send. Used before the ping, for venues that answer a
   * ping late (Upbit · Bithumb answer on a 10s tick, but a subscription's snapshot within ms).
   */
  probe?(socket: WebSocket): boolean;
  onLatency?(ms: number): void;
  /**
   * Never open connections to this host closer together than this, counting every tab of the
   * page's origin. For venues that turn a quick reconnect away (Upbit takes one browser connection
   * per 10s per IP): a retry waits out the gap instead of being refused. 0 = off.
   */
  minConnectInterval?: number;
}

/** Maps socket states onto the chart's ConnectionState vocabulary. */
export const toConnectionStatus = (status: SocketStatus) =>
  (({ connecting: 'connecting', open: 'connected', reconnecting: 'reconnecting', closed: 'disconnected' }) as const)[status];

/** Back on screen (or on the network again), the connection must answer a `probe` this fast. */
const WAKE_PROBE_MS = 5_000;
/** Without a ping, back on screen after this long without a message (or `idleTimeout`), the connection is made again. */
const QUIET_FALLBACK_MS = 60_000;

const OPEN = 1;
const CONNECTING = 0;

// Created on first binary frame, so importing core never requires TextDecoder (older React Native).
let decoder: TextDecoder | undefined;
const decode = (data: ArrayBuffer) => (decoder ??= new TextDecoder()).decode(data);

const hidden = () => globalThis.document?.visibilityState === 'hidden';

/** Last connection attempt to a host, shared by the origin's tabs (the venue counts per IP). */
const attemptKey = (url: string) => {
  try {
    return `fn-charts:ws-attempt:${new URL(url).host}`;
  } catch {
    return `fn-charts:ws-attempt:${url}`;
  }
};
const readAttempt = (key: string) => {
  try {
    return Number(globalThis.localStorage?.getItem(key)) || 0;
  } catch {
    return 0;
  }
};
const writeAttempt = (key: string, at: number) => {
  try {
    globalThis.localStorage?.setItem(key, String(at));
  } catch {
    /* storage off (private mode, quota): this tab still keeps its own gap */
  }
};

/**
 * WebSocket that never gives up: exponential backoff with jitter, and liveness by ping/pong.
 *
 * A connection can die without a close or an error (a phone or laptop asleep, a tab frozen in the
 * background, a network switch): it stays "open" and nothing arrives. Silence alone can't tell
 * that from a quiet market, so the connection is asked: a ping that goes unanswered means dead.
 * Back on screen or on the network, it is asked at once — reconnecting only when it doesn't
 * answer, so a healthy connection is kept (venues limit how often one may connect).
 *
 * Pair `onOpen(…, reconnected)` with the datafeed's `onResetCache` so the chart refetches bars
 * missed while disconnected.
 */
export class ReconnectingWebSocket {
  private ws: WebSocket | null = null;
  private attempt = 0;
  private everOpened = false;
  private closed = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;
  /** When the unanswered ping went out (performance.now()); null with none out. */
  private pingSentAt: number | null = null;
  /** This connection has answered a ping: from then on an unanswered one counts. */
  private answers = false;
  /** When the last message (or the open) came. */
  private heardAt = 0;
  private lastAttempt = 0;
  private readonly attemptKey: string;
  /**
   * Back on screen or on the network: waiting to retry, it retries now; connected, it is asked
   * whether it is still alive (see the class comment).
   */
  private readonly onWake = () => {
    if (this.closed || hidden()) return;
    const ws = this.ws;
    if (!ws) {
      clearTimeout(this.retryTimer);
      return this.connect();
    }
    if (ws.readyState === OPEN) this.checkAlive(ws);
    else if (ws.readyState !== CONNECTING) this.drop(ws, 0); // closed while frozen, no event came
  };

  constructor(
    private readonly url: string,
    private readonly options: ReconnectingWebSocketOptions,
  ) {
    this.attemptKey = attemptKey(url);
    globalThis.addEventListener?.('online', this.onWake);
    globalThis.addEventListener?.('pageshow', this.onWake);
    globalThis.document?.addEventListener?.('visibilitychange', this.onWake);
    this.connect();
  }

  get status(): SocketStatus {
    if (this.closed) return 'closed';
    if (this.ws?.readyState === OPEN) return 'open';
    return this.everOpened ? 'reconnecting' : 'connecting';
  }

  /** Drops the current connection and reconnects as soon as allowed. */
  reconnect(): void {
    if (this.closed) return;
    clearTimeout(this.retryTimer);
    if (this.ws) this.drop(this.ws, 0);
    else this.connect();
  }

  send(data: string): void {
    if (this.ws?.readyState === OPEN) this.ws.send(data);
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.retryTimer);
    clearTimeout(this.idleTimer);
    clearTimeout(this.pongTimer);
    clearInterval(this.pingTimer);
    globalThis.removeEventListener?.('online', this.onWake);
    globalThis.removeEventListener?.('pageshow', this.onWake);
    globalThis.document?.removeEventListener?.('visibilitychange', this.onWake);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.options.onStatus?.('closed');
  }

  private connect(): void {
    if (this.closed) return;
    clearTimeout(this.retryTimer);
    this.options.onStatus?.(this.everOpened ? 'reconnecting' : 'connecting');
    const wait = this.gapLeft();
    if (wait > 0) {
      // Spread so tabs waiting on the same gap don't all go at once.
      this.retryTimer = setTimeout(() => this.connect(), wait + Math.random() * 1_000);
      return;
    }
    this.markAttempt();
    const ws = new WebSocket(this.url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      const reconnected = this.everOpened;
      this.everOpened = true;
      this.attempt = 0;
      this.heardAt = Date.now();
      this.armIdle();
      this.options.onStatus?.('open');
      this.options.onOpen?.(ws, reconnected);
      this.startPing(ws);
    };
    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      this.armIdle();
      this.heardAt = Date.now();
      const text = typeof event.data === 'string' ? event.data : decode(event.data as ArrayBuffer);
      const ping = this.options.ping;
      if (ping && this.pingSentAt !== null && ping.isPong(text)) {
        this.answers = true;
        this.options.onLatency?.(Math.round(performance.now() - this.pingSentAt));
        this.pingSentAt = null;
        return;
      }
      this.options.onMessage(text);
    };
    ws.onerror = () => this.drop(ws);
    ws.onclose = () => this.drop(ws);
  }

  /** How long until the host may be connected to again (`minConnectInterval`). */
  private gapLeft(): number {
    const gap = this.options.minConnectInterval ?? 0;
    if (!gap) return 0;
    const last = Math.max(this.lastAttempt, readAttempt(this.attemptKey));
    return last + gap - Date.now();
  }

  private markAttempt(): void {
    if (!this.options.minConnectInterval) return;
    this.lastAttempt = Date.now();
    writeAttempt(this.attemptKey, this.lastAttempt);
  }

  /**
   * Abandons a socket and schedules the next attempt. Doesn't wait for the close handshake:
   * on a dead network the server never answers, and `close()` alone would leave us hanging
   * with no `onclose` for a long time.
   */
  private drop(ws: WebSocket, delay?: number): void {
    if (this.ws !== ws) return;
    ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
    try {
      ws.close();
    } catch {
      /* already closed */
    }
    this.ws = null;
    this.answers = false;
    this.pingSentAt = null;
    clearTimeout(this.idleTimer);
    clearTimeout(this.pongTimer);
    clearInterval(this.pingTimer);
    this.scheduleReconnect(delay);
  }

  /**
   * Asks an open connection whether it is alive. Without a ping it can answer (none set, or the
   * venue hasn't answered one), judges by how long it has been silent.
   */
  private checkAlive(ws: WebSocket): void {
    const sentAt = Date.now();
    if (this.options.probe?.(ws)) return this.awaitAnswer(ws, sentAt, WAKE_PROBE_MS);
    if (this.options.ping && this.answers) return this.sendPing(ws, Math.max(WAKE_PROBE_MS, this.pongWithin()));
    const quiet = this.options.idleTimeout || QUIET_FALLBACK_MS;
    if (Date.now() - this.heardAt > quiet) this.drop(ws);
  }

  private startPing(ws: WebSocket): void {
    const ping = this.options.ping;
    if (!ping) return;
    clearInterval(this.pingTimer);
    const within = this.pongWithin();
    this.sendPing(ws, within);
    this.pingTimer = setInterval(() => this.sendPing(ws, within), ping.interval);
  }

  /**
   * Sends a ping; if nothing at all arrives within `within`, the connection is dead. Only judged
   * once this connection has answered a ping (a venue that never answers keeps the idle watchdog),
   * and never while hidden: there timers and messages run late, and coming back on screen asks again.
   */
  private sendPing(ws: WebSocket, within: number): void {
    const ping = this.options.ping;
    if (!ping || this.ws !== ws || ws.readyState !== OPEN) return;
    const sentAt = Date.now();
    this.pingSentAt = performance.now();
    ws.send(ping.message());
    if (this.answers) this.awaitAnswer(ws, sentAt, within);
  }

  private pongWithin(): number {
    return this.options.pongTimeout ?? Math.min(this.options.ping?.interval ?? 10_000, 10_000);
  }

  /** Drops the connection if nothing at all has arrived `within` after `sentAt` (judged only on screen). */
  private awaitAnswer(ws: WebSocket, sentAt: number, within: number): void {
    clearTimeout(this.pongTimer);
    this.pongTimer = setTimeout(() => {
      if (this.ws !== ws || this.heardAt >= sentAt || hidden()) return;
      this.drop(ws);
    }, within);
  }

  private scheduleReconnect(override?: number): void {
    if (this.closed) return;
    const min = this.options.minDelay ?? 500;
    const max = this.options.maxDelay ?? 15_000;
    const delay = override ?? Math.min(max, min * 2 ** this.attempt) * (0.5 + Math.random() * 0.5);
    this.attempt++;
    this.options.onStatus?.('reconnecting');
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  private armIdle(): void {
    const timeout = this.options.idleTimeout ?? 0;
    if (!timeout) return;
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.ws && this.drop(this.ws), timeout);
  }
}
