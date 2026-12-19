// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReconnectingWebSocket } from './socket.js';

/** A socket that opens when told and remembers every one made and everything sent. */
class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 3;
  static made: FakeSocket[] = [];
  readyState = 0;
  binaryType = '';
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;
  sent: string[] = [];
  constructor(readonly url: string) {
    FakeSocket.made.push(this);
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  hear(data: string) {
    this.onmessage?.({ data });
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
}

const doc = { visibilityState: 'visible', listeners: [] as (() => void)[], addEventListener: (_: string, f: () => void) => doc.listeners.push(f), removeEventListener: () => {} };
const show = (state: 'visible' | 'hidden') => {
  doc.visibilityState = state;
  for (const f of doc.listeners) f();
};
const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };

const ping = { interval: 20_000, message: () => 'ping', isPong: (d: string) => d === 'pong' };
const made = () => FakeSocket.made.length;
const last = () => FakeSocket.made[FakeSocket.made.length - 1]!;

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.made = [];
  doc.listeners = [];
  doc.visibilityState = 'visible';
  store.clear();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('back on screen, the connection is asked whether it is alive', () => {
  it('no answer to the ping (died while asleep): reconnects, and says it reconnected', () => {
    const opens: boolean[] = [];
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping, onOpen: (_ws, again) => opens.push(again) });
    const ws = last();
    ws.open();
    ws.hear('pong');
    show('hidden');
    vi.advanceTimersByTime(5 * 60_000);
    show('visible');
    expect(ws.sent.at(-1)).toBe('ping');
    vi.advanceTimersByTime(9_000);
    expect(made()).toBe(1);
    vi.advanceTimersByTime(2_000);
    expect(ws.closed).toBe(true);
    vi.advanceTimersByTime(1_000);
    expect(made()).toBe(2);
    last().open();
    expect(opens).toEqual([false, true]);
    s.close();
  });

  it('answers: kept, however long it was silent (a quiet market is not a dead one)', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping });
    const ws = last();
    ws.open();
    ws.hear('pong');
    show('hidden');
    vi.advanceTimersByTime(5 * 60_000);
    show('visible');
    ws.hear('pong');
    vi.advanceTimersByTime(6_000);
    expect(made()).toBe(1);
    expect(ws.closed).toBe(false);
    s.close();
  });

  it('a probe the venue answers at once goes first, and judges sooner than a slow ping', () => {
    let probes = 0;
    const slowPing = { ...ping, interval: 30_000 };
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping: slowPing, pongTimeout: 15_000, probe: (sock) => (sock.send('subscribe'), ++probes > 0) });
    const ws = last();
    ws.open();
    show('hidden');
    vi.advanceTimersByTime(60_000);
    show('visible');
    expect(ws.sent.at(-1)).toBe('subscribe');
    ws.hear('{"snapshot":1}');
    vi.advanceTimersByTime(6_000);
    expect(ws.closed).toBe(false);
    show('hidden');
    show('visible');
    vi.advanceTimersByTime(5_100);
    expect(ws.closed).toBe(true);
    expect(probes).toBe(2);
    s.close();
  });

  it('nothing to probe with: falls back to the ping, waiting as long as it may take', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping, pongTimeout: 15_000, probe: () => false });
    const ws = last();
    ws.open();
    ws.hear('pong');
    vi.advanceTimersByTime(1_000);
    show('visible');
    expect(ws.sent.at(-1)).toBe('ping');
    vi.advanceTimersByTime(14_000);
    expect(ws.closed).toBe(false);
    vi.advanceTimersByTime(1_100);
    expect(ws.closed).toBe(true);
    s.close();
  });

  it('without a ping: reconnects only after a long silence', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {} });
    const ws = last();
    ws.open();
    show('hidden');
    vi.advanceTimersByTime(30_000);
    ws.hear('{}');
    show('visible');
    vi.advanceTimersByTime(1_000);
    expect(made()).toBe(1);
    show('hidden');
    vi.advanceTimersByTime(5 * 60_000);
    show('visible');
    vi.advanceTimersByTime(1_000);
    expect(made()).toBe(2);
    s.close();
  });

  it('waiting out a retry: tries again at once', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, minDelay: 60_000, maxDelay: 60_000 });
    last().onclose?.();
    expect(made()).toBe(1);
    show('visible');
    expect(made()).toBe(2);
    s.close();
  });

  it('closed while frozen with no event: made again', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping });
    const ws = last();
    ws.open();
    ws.readyState = FakeSocket.CLOSED;
    show('visible');
    vi.advanceTimersByTime(0);
    expect(made()).toBe(2);
    s.close();
  });
});

describe('heartbeat while on screen', () => {
  it('a ping left unanswered: the connection is dropped and made again', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping });
    const ws = last();
    ws.open();
    ws.hear('pong');
    vi.advanceTimersByTime(20_000 + 9_000);
    expect(ws.closed).toBe(false);
    vi.advanceTimersByTime(2_000);
    expect(ws.closed).toBe(true);
    s.close();
  });

  it('any message after the ping counts as an answer', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping });
    const ws = last();
    ws.open();
    ws.hear('pong');
    vi.advanceTimersByTime(25_000);
    ws.hear('{"trade":1}');
    vi.advanceTimersByTime(10_000);
    expect(ws.closed).toBe(false);
    s.close();
  });

  it('hidden: not judged (timers and messages run late there)', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping });
    const ws = last();
    ws.open();
    ws.hear('pong');
    show('hidden');
    vi.advanceTimersByTime(3 * 60_000);
    expect(ws.closed).toBe(false);
    s.close();
  });

  it('a venue that never answers pings is not dropped for it', () => {
    const s = new ReconnectingWebSocket('wss://x', { onMessage: () => {}, ping });
    const ws = last();
    ws.open();
    vi.advanceTimersByTime(5 * 60_000);
    expect(ws.closed).toBe(false);
    s.close();
  });
});

describe('minConnectInterval', () => {
  it('a refused connection is retried after the gap, not hammered', () => {
    const s = new ReconnectingWebSocket('wss://api.example.com/ws', { onMessage: () => {}, minConnectInterval: 10_000 });
    last().onerror?.();
    vi.advanceTimersByTime(9_000);
    expect(made()).toBe(1);
    vi.advanceTimersByTime(2_100);
    expect(made()).toBe(2);
    s.close();
  });

  it('counts another tab or a reload (shared storage) on the same host', () => {
    const a = new ReconnectingWebSocket('wss://api.example.com/ws', { onMessage: () => {}, minConnectInterval: 10_000 });
    expect(made()).toBe(1);
    vi.advanceTimersByTime(1_500);
    const b = new ReconnectingWebSocket('wss://api.example.com/ws', { onMessage: () => {}, minConnectInterval: 10_000 });
    expect(made()).toBe(1);
    vi.advanceTimersByTime(9_600);
    expect(made()).toBe(2);
    const other = new ReconnectingWebSocket('wss://other.example.com/ws', { onMessage: () => {}, minConnectInterval: 10_000 });
    expect(made()).toBe(3);
    a.close();
    b.close();
    other.close();
  });
});
