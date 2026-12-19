// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/**
 * 키움 REST API client for the local dev server. The App Key and Secret Key are read from `.env`
 * here, in Node, and never reach the browser: the page only talks to this server.
 *
 * Read-only on purpose: only the chart and stock-info TRs below are passed on. Orders and account
 * TRs are refused before anything is sent.
 *
 * Spec: https://github.com/Kiwoom-Securities/Kiwoom-REST-API (kiwoom/_data/kiwoom_api_spec.json)
 */

export type KiwoomMode = 'real' | 'demo';

const HOST: Record<KiwoomMode, string> = { real: 'https://api.kiwoom.com', demo: 'https://mockapi.kiwoom.com' };
const WS_HOST: Record<KiwoomMode, string> = { real: 'wss://api.kiwoom.com:10000', demo: 'wss://mockapi.kiwoom.com:10000' };

/** The TRs this example uses, by URL category. Nothing else is passed on. */
export const ALLOWED: Record<string, readonly string[]> = {
  // ka10001 주식기본정보 · ka10099 종목정보 리스트
  stkinfo: ['ka10001', 'ka10099'],
  // ka10080 분봉 · ka10081 일봉 · ka10082 주봉 · ka10083 월봉
  chart: ['ka10080', 'ka10081', 'ka10082', 'ka10083'],
};

/** Renew the token and send once more: 8005 (no good), 8010 (issued to another IP), 8031 (실전/모의 mixed), 8103. */
const RENEW_CODES = new Set(['8005', '8010', '8031', '8103']);
/** A renewal ahead of the token's end (ms). */
const TOKEN_MARGIN = 10 * 60_000;
/** Kiwoom doesn't publish a per-second limit; calls are spaced like its own SDK pages (0.2 s). */
const CALL_GAP = 200;

export class KiwoomApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** "인증에 실패했습니다[8005:Token이 유효하지 않습니다]" → { code: '8005', text: … }. */
export function detailOf(msg: string): { code: string; text: string } | null {
  const m = /\[\s*(\d{3,5})\s*:\s*([^\]]+)\]/.exec(msg);
  return m ? { code: m[1]!, text: m[2]!.trim() } : null;
}

export function needsNewToken(status: number, returnCode: unknown, returnMsg: unknown): boolean {
  if (status === 401) return true;
  if (RENEW_CODES.has(String(returnCode ?? '').trim())) return true;
  const d = detailOf(String(returnMsg ?? ''));
  return !!d && RENEW_CODES.has(d.code);
}

/** "YYYYMMDDHHmmss" (KST) → ms. */
function kstTime(s: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(s ?? '').trim());
  return m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+09:00`) : NaN;
}

type Envelope = { return_code?: number | string; return_msg?: string };

export class KiwoomClient {
  readonly host: string;
  readonly wsUrl: string;
  private token: { value: string; expiresAt: number } | null = null;
  private issuing: Promise<string> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private lastCall = 0;

  constructor(
    private readonly appKey: string,
    private readonly secretKey: string,
    readonly mode: KiwoomMode = 'real',
  ) {
    this.host = HOST[mode];
    this.wsUrl = `${WS_HOST[mode]}/api/dostk/websocket`;
  }

  /** 접근토큰 발급 (au10001), kept in memory only. */
  async accessToken(renew = false): Promise<string> {
    const t = this.token;
    if (!renew && t && t.expiresAt - Date.now() > TOKEN_MARGIN) return t.value;
    this.issuing ??= (async () => {
      const res = await fetch(`${this.host}/oauth2/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/json;charset=UTF-8' },
        body: JSON.stringify({ grant_type: 'client_credentials', appkey: this.appKey, secretkey: this.secretKey }),
      });
      const body = (await res.json().catch(() => null)) as (Envelope & { token?: string; expires_dt?: string }) | null;
      if (!res.ok || !body || Number(body.return_code ?? 0) !== 0 || !body.token) {
        const msg = String(body?.return_msg ?? `HTTP ${res.status}`);
        const d = detailOf(msg);
        throw new KiwoomApiError(d?.code ?? String(body?.return_code ?? res.status), d?.text ?? msg);
      }
      const at = kstTime(body.expires_dt ?? '');
      this.token = { value: body.token, expiresAt: Number.isFinite(at) ? at : Date.now() + 12 * 3_600_000 };
      return body.token;
    })().finally(() => (this.issuing = null));
    return this.issuing;
  }

  /** One TR, spaced from the last one. `next`: the next-key of a 연속조회. */
  call(category: string, apiId: string, body: unknown, next: string | null = null): Promise<{ data: unknown; next: string | null }> {
    if (!ALLOWED[category]?.includes(apiId)) return Promise.reject(new KiwoomApiError('not_allowed', `${apiId} isn't used by this example.`));
    const run = async () => {
      const wait = this.lastCall + CALL_GAP - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try {
        return await this.send(category, apiId, body, next, false);
      } finally {
        this.lastCall = Date.now();
      }
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => undefined);
    return p;
  }

  private async send(category: string, apiId: string, body: unknown, next: string | null, renewed: boolean): Promise<{ data: unknown; next: string | null }> {
    const headers: Record<string, string> = {
      'content-type': 'application/json;charset=UTF-8',
      'api-id': apiId,
      authorization: `Bearer ${await this.accessToken(renewed)}`,
    };
    if (next) Object.assign(headers, { 'cont-yn': 'Y', 'next-key': next });
    const res = await fetch(`${this.host}/api/dostk/${category}`, { method: 'POST', headers, body: JSON.stringify(body ?? {}) });
    const data = (await res.json().catch(() => null)) as Envelope | null;
    // Kiwoom refuses with HTTP 200 and return_code ≠ 0; a token problem is mended once.
    if (!renewed && needsNewToken(res.status, data?.return_code, data?.return_msg)) return this.send(category, apiId, body, next, true);
    if (!res.ok || !data || Number(data.return_code ?? 0) !== 0) {
      const msg = String(data?.return_msg ?? `HTTP ${res.status}`);
      const d = detailOf(msg);
      throw new KiwoomApiError(d?.code ?? String(data?.return_code ?? res.status), d?.text ?? msg);
    }
    const more = res.headers.get('cont-yn') === 'Y' ? res.headers.get('next-key') || null : null;
    return { data, next: more };
  }
}
