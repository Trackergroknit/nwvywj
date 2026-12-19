// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import type { Bar, BarsRequest, ConnectionState, Datafeed, Footprint, Quote, Resolution, SymbolInfo, SymbolSearchResult } from '../types.js';

/**
 * Serves several datafeeds through one chart. Symbols are namespaced as `KEY:SYMBOL`
 * (e.g. 'UPBIT:KRW-BTC', 'BINANCE:BTCUSDT'); search merges every feed's results.
 * A symbol without a prefix goes to the first feed.
 */
export function combineDatafeeds(feeds: Record<string, Datafeed>): Datafeed {
  const keys = Object.keys(feeds);
  if (keys.length === 0) throw new Error('combineDatafeeds: no datafeeds given');

  const split = (symbol: string): [string, Datafeed, string] => {
    const i = symbol.indexOf(':');
    const key = i > 0 ? symbol.slice(0, i) : keys[0]!;
    const feed = feeds[key];
    if (!feed) throw new Error(`combineDatafeeds: unknown prefix "${key}"`);
    return [key, feed, i > 0 ? symbol.slice(i + 1) : symbol];
  };
  const inner = (info: SymbolInfo): [Datafeed, SymbolInfo] => {
    const [, feed, symbol] = split(info.symbol);
    return [feed, { ...info, symbol }];
  };
  const outer = <T extends SymbolInfo>(key: string, info: T): T => ({ ...info, symbol: `${key}:${info.symbol}` });

  return {
    async resolveSymbol(symbol) {
      const [key, feed, raw] = split(symbol);
      return outer(key, await feed.resolveSymbol(raw));
    },
    getBars(info: SymbolInfo, resolution: Resolution, req: BarsRequest) {
      const [feed, raw] = inner(info);
      return feed.getBars(raw, resolution, req);
    },
    subscribeBars(
      info: SymbolInfo,
      resolution: Resolution,
      onBar: (bar: Bar) => void,
      onResetCache?: () => void,
      onConnection?: (state: ConnectionState) => void,
    ) {
      const [feed, raw] = inner(info);
      return feed.subscribeBars(raw, resolution, onBar, onResetCache, onConnection);
    },
    subscribeQuotes(info: SymbolInfo, onQuote: (quote: Quote) => void) {
      const [feed, raw] = inner(info);
      return feed.subscribeQuotes?.(raw, onQuote) ?? (() => {});
    },
    subscribeFootprints(info: SymbolInfo, resolution: Resolution, from: number, onFootprints: (footprints: readonly Footprint[]) => void) {
      const [feed, raw] = inner(info);
      return feed.subscribeFootprints?.(raw, resolution, from, onFootprints) ?? (() => {});
    },
    async searchSymbols(query: string) {
      const results = await Promise.allSettled(
        keys.map(async (key) => ((await feeds[key]!.searchSymbols?.(query)) ?? []).map((info) => outer(key, info))),
      );
      return results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    },
    /** Each feed's results as they arrive, always in the feeds' order (so rows don't jump). */
    async searchSymbolsProgressive(query: string, onPartial: (results: SymbolSearchResult[]) => void) {
      const slots: (SymbolSearchResult[] | null)[] = keys.map(() => null);
      const merged = () => slots.flatMap((s) => s ?? []);
      await Promise.allSettled(
        keys.map(async (key, i) => {
          try {
            slots[i] = ((await feeds[key]!.searchSymbols?.(query)) ?? []).map((info) => outer(key, info));
          } catch {
            slots[i] = [];
          }
          onPartial(merged());
        }),
      );
      return merged();
    },
    getSparkline(symbol: string) {
      const [, feed, raw] = split(symbol);
      return feed.getSparkline?.(raw) ?? Promise.resolve([]);
    },
  };
}
