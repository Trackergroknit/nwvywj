// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { KiwoomApiError, KiwoomClient, type KiwoomMode } from './kiwoom.ts';
import { KiwoomRealtime } from './realtime.ts';

/**
 * The page's only way to Kiwoom, inside Vite's own server (`npm run dev` / `npm run preview`):
 *
 *   POST /kiwoom/<category>   { apiId, body, next }  →  { data, next }   (read-only TRs, see ALLOWED)
 *   GET  /kiwoom/stream?code=005930                  →  Server-Sent Events of 0B trades
 *
 * The keys come from `.env` (KIWOOM_*), which Vite never sends to the browser (only VITE_* is).
 * Answers only this machine: requests for another host name or from another site are refused.
 */
export function kiwoom(env: Record<string, string>): Plugin {
  const appKey = env.KIWOOM_APP_KEY?.trim() ?? '';
  const secretKey = env.KIWOOM_SECRET_KEY?.trim() ?? '';
  const mode: KiwoomMode = env.KIWOOM_MODE?.trim() === 'demo' ? 'demo' : 'real';
  const client = appKey && secretKey ? new KiwoomClient(appKey, secretKey, mode) : null;
  const realtime = client ? new KiwoomRealtime(client) : null;

  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  const local = (req: IncomingMessage) => {
    const host = String(req.headers.host ?? '').replace(/:\d+$/, '');
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) return false;
    const origin = req.headers.origin;
    try {
      return !origin || new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  };

  const readBody = (req: IncomingMessage) =>
    new Promise<string>((resolve, reject) => {
      let size = 0;
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size > 16 * 1024) reject(new Error('too large'));
        else chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });

  const handle = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith('/kiwoom/')) return next();
    if (!local(req)) return json(res, 403, { error: { code: 'forbidden', message: 'Only this computer can use this server.' } });
    if (!client || !realtime) return json(res, 500, { error: { code: 'no_key', message: '키움 키가 없어요. .env에 KIWOOM_APP_KEY와 KIWOOM_SECRET_KEY를 넣고 다시 실행해 주세요.' } });

    if (req.method === 'GET' && url.pathname === '/kiwoom/stream') {
      const code = url.searchParams.get('code') ?? '';
      if (!/^\d{6}$|^\d{5}[A-Z]$|^Q\d{6}$/.test(code)) return json(res, 400, { error: { code: 'bad_code', message: 'Unknown stock code.' } });
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': connected\n\n');
      const stop = realtime.watch(code, {
        onTrade: (t) => res.write(`event: trade\ndata: ${JSON.stringify(t)}\n\n`),
        onStatus: (s) => res.write(`event: status\ndata: ${s}\n\n`),
      });
      const keepAlive = setInterval(() => res.write(': ping\n\n'), 20_000);
      req.on('close', () => {
        clearInterval(keepAlive);
        stop();
      });
      return;
    }

    const category = /^\/kiwoom\/([a-z]+)$/.exec(url.pathname)?.[1];
    if (req.method !== 'POST' || !category || !String(req.headers['content-type'] ?? '').startsWith('application/json')) return next();
    try {
      const { apiId, body, next: nextKey } = JSON.parse(await readBody(req)) as { apiId?: string; body?: unknown; next?: string | null };
      const r = await client.call(category, String(apiId ?? ''), body, nextKey ?? null);
      json(res, 200, r);
    } catch (e) {
      const status = e instanceof KiwoomApiError ? (e.code === 'not_allowed' ? 403 : 502) : 400;
      json(res, status, { error: { code: e instanceof KiwoomApiError ? e.code : 'bad_request', message: e instanceof Error ? e.message : String(e) } });
    }
  };

  return {
    name: 'kiwoom',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handle(req, res, next));
      server.httpServer?.on('close', () => realtime?.close());
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handle(req, res, next));
      server.httpServer?.on('close', () => realtime?.close());
    },
  };
}
