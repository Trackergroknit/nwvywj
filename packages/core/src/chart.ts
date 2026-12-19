// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { derivedBase, withDerivedResolutions } from './datafeed/derived.js';
import { Emitter } from './events.js';
import { timeZoneOffset } from './realtime.js';
import { Interaction, type HitRegion, type InteractionHost } from './interaction.js';
import { BarStore } from './model/bar-store.js';
import { PRICE_BAR_KINDS, PriceBarStore, type PriceBarKind } from './model/price-bars.js';
import { logTicks, niceTicks, PriceScale, type PriceScaleMode } from './model/price-scale.js';
import { computeTimeTicks, defaultTimeZone, TimeFormatter, type Locale, browserLocale } from './model/time-format.js';
import { DEFAULT_TIME_SCALE_OPTIONS, TimeScale, type IndexRange, type TimeScaleOptions } from './model/time-scale.js';
import { decimalsOf, formatCompact, formatPrice, resolveTickSize, roundToTick } from './price.js';
import type { IndicatorControl, IndicatorDefinition, IndicatorOutput, IndicatorParams, IndicatorSeries, IndicatorType } from './indicators/definitions.js';
import { graphicsRange, resolveIndicatorColor } from './render/indicator-draw.js';
import { hiddenOutput, IndicatorManager, indicatorRegistry, shownOnInterval, type IndicatorConfig, type IndicatorPatch, type IndicatorPlacement, type IndicatorScale, type TimeframeInput } from './indicators/manager.js';
import { composeHigher, mapToHigher } from './indicators/timeframe.js';
import { rescaleOutput } from './indicators/rescale.js';
import { saveIndicatorDefaults, savedIndicatorDefaults, type IndicatorDefaults } from './indicators/defaults.js';
import { DrawingManager, drawingRegistry, type Drawing, type DrawingDefaults, type DrawingDefinition, type DrawingOrder, type DrawingPatch, type DrawingPlace, type DrawingType, type TextField } from './objects/drawings.js';
import {
  TradingLayer,
  type AlertLineOptions,
  type ExecutionMarker,
  type LineHandle,
  type OrderLineOptions,
  type PositionLineOptions,
  type TradingLabelOptions,
  type TradingLabels,
} from './objects/trading.js';
import { magnetPrice, type MagnetMode } from './objects/magnet.js';
import { CHART_DEFAULTS_REV, DEFAULT_CHART_SETTINGS, parseChartState, VOLUME_MA_COLORS, volumeMaOf, type ChartSettings, type ChartState } from './settings.js';
import { TradingSync, type TradingAdapter } from './objects/trading-sync.js';
import type { ChartOverlay, ObjectHit, PaneCoords } from './objects/types.js';
import { CanvasLayer } from './render/canvas-layer.js';
import { heikinAshi } from './render/heikin-ashi.js';
import { ColorResolver } from './render/color-resolver.js';
import {
  drawMain,
  drawOverlay,
  isDarkColor,
  type ChartType,
  type CrosshairInfo,
  type CursorMode,
  type Frame,
  type Palette,
  type PaneFrame,
  type PaneId,
  type RenderModel,
  type Tooltip,
} from './render/renderer.js';
import {
  canvasMeasure,
  layoutLegend,
  LEGEND_LEFT,
  LEGEND_RIGHT_CLEARANCE,
  LEGEND_STRINGS,
  LEGEND_TOP,
  paintLegend,
  type LegendGroup,
  type LegendRow,
} from './render/screenshot-legend.js';
import { alignCloses } from './compare-align.js';
import { DAY_MS, delayLabel, isIntradayResolution, resolutionLabel, resolutionToMs, tickCount } from './resolution.js';
import { sessionEvents, sessionStatus } from './session.js';
import { barsKeepSession, parseSession, tradingClock, type TradingClock } from './trading-time.js';
import { lightTheme, type ThemeTokens } from './theme.js';
import type { Bar, ConnectionState, Datafeed, Footprint, Quote, Resolution, SymbolInfo, TickSize, Unsubscribe } from './types.js';

export interface ChartOptions {
  /**
   * A tab hidden this long (ms) lets go of the datafeed (bars, quotes, compares: no messages, no
   * work in the background); shown again, the chart reloads its bars as on a reconnect and
   * subscribes again. `false`: never. Default 60 000.
   */
  pauseWhenHidden?: number | false;
  /** Merged over the light theme. Values may use CSS variables: `{ background: 'var(--bg)' }`. */
  theme?: Partial<ThemeTokens>;
  locale?: Locale;
  /** IANA timezone for axis labels. Defaults to the browser's; overridden by `SymbolInfo.timezone`. */
  timezone?: string;
  /**
   * Show all times in this timezone regardless of the symbol's exchange (e.g. 'Asia/Seoul'
   * for Korean users watching US stocks). Takes precedence over `timezone` and the symbol's.
   */
  displayTimezone?: string;
  pricePrecision?: number;
  tickSize?: TickSize;
  /** Show the volume pane. Default true. (Same as `settings.volume`.) */
  volume?: boolean;
  /** Initial chart settings (high/low markers, grid, last price line, candle colors…). */
  settings?: Partial<ChartSettings>;
  timeScale?: Partial<TimeScaleOptions>;
  /** Enables `setSymbol()` with automatic history paging and realtime updates. */
  datafeed?: Datafeed;
  /** Bars per history request. Default 300. */
  historyBatchSize?: number;
  /** The user's fills, positions and orders, synced per symbol. See TradingAdapter. */
  trading?: TradingAdapter;
  /** Extra indicators (same shape as the built-ins). They appear in the widget's indicator picker. */
  indicatorDefinitions?: readonly IndicatorDefinition[];
  /** Extra drawing tools. They appear in the widget's drawing bar. */
  drawingDefinitions?: readonly DrawingDefinition[];
  /**
   * The chart's own keys: Delete / Backspace removes the selected drawing, Ctrl+C / Ctrl+V copy and
   * paste one, Shift+↓ / Shift+→ play and step a replay. Default true. False: none of them (an app
   * with its own key settings calls removeDrawing, copyDrawing, pasteDrawing, replayStep… itself).
   * Esc (cancel) and Enter (finish a path) always work.
   */
  keyboardShortcuts?: boolean;
  /**
   * 가격 축 자동 맞춤 as the chart starts. Default true (the axis follows the candles on screen).
   * False: off — the axis is fitted to the candles once (a load, another symbol, resetView,
   * double-clicking the axis) and then stays put while the time axis moves, until
   * setPriceAutoScale(true).
   */
  priceAutoScale?: boolean;
}

/** A symbol overlaid for comparison. */
export interface CompareInfo {
  symbol: string;
  /** Display name once resolved (the symbol until then). */
  name: string;
  color: string;
  /** Bars are loaded. */
  ready: boolean;
}

/** Bar replay: history is cut at a past bar and played forward. */
export interface ReplayStatus {
  /** Waiting for the user to click the bar to start from. */
  selecting: boolean;
  active: boolean;
  playing: boolean;
  /** Bars still hidden to the right. */
  remaining: number;
  /** Milliseconds between bars while playing. */
  interval: number;
  /** Each bar plays in steps of this interval (setReplayUpdate); null: a whole bar per step. */
  update: Resolution | null;
  /** The chart type can replay (not the price-move ones, nor 볼륨 풋프린트 — as TradingView). */
  supported: boolean;
  /** A replay of a date range: where it stops by itself (UTC ms), and whether it has got there. */
  until: number | null;
  atEnd: boolean;
}

/** The CSS cursor over the plot for each cursor mode (the eraser: an eraser icon, hot spot at its tip). */
const ERASER_CURSOR =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22' viewBox='0 0 22 22'%3E%3Cpath d='M3 15.5 12.5 6l5 5L10 18.5H6z' fill='%23fff' stroke='%23222' stroke-width='1.4' stroke-linejoin='round'/%3E%3Cpath d='M7.5 11 12.5 16' stroke='%23222' stroke-width='1.4'/%3E%3C/svg%3E\") 4 18, auto";
const CURSOR_CSS: Record<CursorMode, string> = { cross: 'crosshair', dot: 'none', arrow: 'default', demo: 'none', eraser: ERASER_CURSOR };

export interface ChartEvents {
  crosshairMove: CrosshairInfo | null;
  visibleRangeChange: IndexRange;
  /** Manual-data mode: the user scrolled near the oldest bar. Respond with `prependData()`. */
  needHistory: { oldestTime: number };
  symbolChange: SymbolInfo;
  /** Bars changed (set / realtime update / history). Fired at most once per frame. */
  dataChange: { last: Bar | undefined };
  /** Plot area geometry changed (resize, price-axis width). */
  layoutChange: ChartLayout;
  /** A symbol/resolution load started (true) or finished (false). */
  loadingChange: boolean;
  /** Drawings were created, edited or removed (not fired during a live drag). */
  drawingsChange: Drawing[];
  /** The armed drawing tool changed (null = cursor). Tools disarm after one drawing (unless `keepDrawingTool`). */
  drawingToolChange: DrawingType | null;
  /** All drawings hidden (true) or shown again. */
  drawingsHiddenChange: boolean;
  /** 연속 그리기 turned on or off. */
  keepDrawingToolChange: boolean;
  /** A tool's last color / style changed (save it to restore with `setDrawingDefaults`). */
  drawingDefaultsChange: DrawingDefaults;
  /** The pointer's look changed (십자, 점, 화살표, 데모, 지우개). */
  cursorModeChange: CursorMode;
  selectionChange: Drawing | null;
  /**
   * A drawing was double-clicked (or double-tapped): the widget opens its settings, as TradingView
   * does. Not for a text drawing that isn't locked — those two clicks open its text field instead.
   */
  drawingDoubleClick: Drawing;
  /**
   * A text drawing wants its text typed in place: just placed without text, or clicked again
   * once selected (or double-clicked). (x, y) is where to put the field, in px from the chart's
   * top-left. `field`: where the drawing itself wants it (DrawingDefinition.textField), when it
   * says. The widget shows the field; apps without the widget can listen and do their own.
   */
  drawingTextEdit: { id: string; x: number; y: number; field?: TextField };
  magnetChange: boolean;
  /** 자석의 세기가 바뀜 (끔 · 약하게 · 강하게). `magnetChange` still tells on / off. */
  magnetModeChange: MagnetMode;
  chartTypeChange: ChartType;
  settingsChange: ChartSettings;
  /**
   * Something worth persisting changed (symbol, interval, chart type, settings, indicators,
   * drawings). Batched per tick — a good hook for autosaving `save()`.
   */
  stateChange: void;
  /** Live market statistics from `Datafeed.subscribeQuotes`. */
  quoteChange: Quote;
  /** Realtime connection state/latency reported by the datafeed. */
  connectionChange: ConnectionState;
  indicatorsChange: IndicatorConfig[];
  /** Undo/redo availability changed (drawings and indicators are tracked). */
  historyChange: { canUndo: boolean; canRedo: boolean };
  comparesChange: CompareInfo[];
  /** App rows in the legend (addLegendItem) were added, changed or removed. */
  legendItemsChange: readonly LegendItem[];
  replayChange: ReplayStatus;
  /**
   * Right-click on the chart (mouse only). While anything listens, the browser's own menu is
   * suppressed — the widget shows its menu (undo, horizontal line here, reset…).
   */
  contextMenu: ChartContextMenu;
  /** A click (or tap) on the plot that didn't drag: the bar under it (its time), or null past the data. */
  barClick: { x: number; y: number; time: number | null };
  error: unknown;
}

export interface ChartContextMenu {
  /** Pixels relative to the chart element. */
  x: number;
  y: number;
  pane: PaneId;
  /** Price under the pointer (tick-rounded) when it's over the price pane, else null. */
  price: number | null;
  /** Time of the bar under the pointer, or null past the data. */
  time: number | null;
  /** The drawing under the pointer (a line to set an alert on, …), or null. */
  drawing: Drawing | null;
}

export interface ChartPaneLayout {
  id: PaneId;
  kind: 'main' | 'volume' | 'indicator';
  top: number;
  height: number;
}

/**
 * A row an app puts in the chart's legend for something it draws itself (a liquidation map, an
 * order-book heatmap, a line from its own data), so people can hide, configure or remove it
 * right where they see the indicators.
 */
export interface LegendItemOptions {
  name: string;
  /** Starts shown. Default true. */
  visible?: boolean;
  /** 👁 hides / shows it: the app stops / resumes drawing. No eye without it. */
  onToggle?(visible: boolean): void;
  /** ⚙ opens the app's own settings for it. */
  onSettings?(): void;
  /** × turns it off (the app removes its drawing and this row). */
  onRemove?(): void;
}
export interface LegendItem extends LegendItemOptions {
  id: string;
  visible: boolean;
}

export interface ScreenshotOptions {
  /**
   * Paints the legend into the image, where @funnest/charts-ui shows it: symbol · interval ·
   * exchange and the capture time, the last bar's OHLC and change, compares, and the values of
   * visible indicators (overlays at the top, pane indicators and volume on their panes).
   * Default false: a bare chart has no legend on screen either.
   */
  legend?: boolean;
}

export interface IndicatorLegendItem {
  id: string;
  type: IndicatorType;
  title: string;
  overlay: boolean;
  /** On another indicator (지표 위에 지표): that one's id — its legend shows this right under it. */
  parent?: string;
  /** More can go on this one (it isn't on another itself). */
  hostable: boolean;
  /** 위치: over the candles or in a pane, and over the candles, which scale (see IndicatorConfig.placement · scale). */
  placement: IndicatorPlacement;
  scale: IndicatorScale;
  /** 차트 위 컨트롤 (IndicatorDefinition.controls): changed with setIndicatorControl. */
  controls?: IndicatorControl[];
  visible: boolean;
  /** Not shown on this interval (its 보임 settings): the legend shows it dimmed. */
  offInterval?: boolean;
  /** Visible series only (none when its 상태 라인 밸류 is off). */
  values: { key: string; label: string; value: string; color: string }[];
}

export interface ChartLayout {
  width: number;
  height: number;
  plotWidth: number;
  panesHeight: number;
  timeAxisHeight: number;
  /** Price pane, volume pane and one pane per non-overlay indicator, top to bottom. */
  panes: ChartPaneLayout[];
}

/** 볼륨 풋프린트: how wide its bars may get, and how wide they open (its numbers show from 64). */
const FOOTPRINT_MAX_SPACING = 240;
/** How far a pressed label button must move (px, up or down) before it drags its line instead of clicking. */
const ACTION_DRAG_SLOP = 4;
/** Chart types replay can't run on (their bars aren't time bars, or they need trades replay doesn't have). */
const NO_REPLAY: readonly ChartType[] = ['renko', 'kagi', 'lineBreak', 'pnf', 'footprint'];
/** 무작위 봉: history read for it (bars), and the bars kept before and after the pick (some context, something to play). */
const RANDOM_POOL = 1500;
const RANDOM_BEFORE = 60;
const RANDOM_AFTER = 30;
const FOOTPRINT_OPEN_SPACING = 80;
const TIME_AXIS_HEIGHT = 28;
const MIN_PRICE_AXIS_WIDTH = 56;
/** An indicator over the candles on its own scale keeps this share of the price pane free above and below. */
const OWN_SCALE_MARGIN = 0.06;
/** Relative pane heights: the price pane gets 4 parts, volume 1, each indicator pane 1.3. */
const PANE_WEIGHT = { main: 4, volume: 1, indicator: 1.3 };
/** No pane can be dragged smaller than this. */
const MIN_PANE_HEIGHT = 32;
/**
 * A short chart (a phone, a phone on its side): the price pane keeps at least this share of the
 * height however many indicator panes are under it — they share the rest.
 */
const SHORT_CHART = 560;
const MIN_MAIN_SHARE = 0.55;
/** Kept above an indicator pane's lines for its legend row (px). */
const INDICATOR_LEGEND_ROOM = 18;
const MIN_SHORT_PANE = 20;
/** Pointer distance (px) from a pane border that grabs it. */
const PANE_BORDER_GRAB = 4;
const HISTORY_TRIGGER_BARS = 20;
/** The most bars one go-to-date / range request asks for (loadHistoryUntil). */
const MAX_HISTORY_REQUEST = 20_000;
/** At most this many bars kept loaded left of the screen for indicators (lookback). */
const MAX_INDICATOR_LOOKBACK = 5_000;
const TIME_LABEL_MIN_GAP = 72;
const PRICE_TICK_SPACING = 48;

/** A gradient's other end when none is set: the color a little darker (lighter on dark ones). */
function shade(color: string): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  const rgb = hex ? [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16)) : (/rgba?\(([^)]+)\)/.exec(color)?.[1]?.split(',').slice(0, 3).map(Number) ?? null);
  if (!rgb || rgb.some((v) => !Number.isFinite(v))) return color;
  const dark = 0.299 * rgb[0]! + 0.587 * rgb[1]! + 0.114 * rgb[2]! < 128;
  const k = dark ? 1.6 : 0.92;
  const v = rgb.map((x) => Math.max(0, Math.min(255, Math.round(dark ? x * k + 8 : x * k))));
  return `rgb(${v.join(', ')})`;
}

const LABELS: Record<Locale, { high: string; low: string; replay: string }> = {
  ko: { high: '최고', low: '최저', replay: '리플레이' },
  en: { high: 'High', low: 'Low', replay: 'Replay' },
};
/** 가격 변동 애니메이션: how long a new price takes to slide in. */
const PRICE_TWEEN_MS = 260;
/** 가격 축 애니메이션: each frame the axis covers 1 - e^(-dt / this) of the way left. */
const AXIS_TWEEN_TAU = 70;
/** 로드 시 그리기 효과: how long the series takes to draw in. */
const REVEAL_MS = 750;

const TRADING_LABELS: Record<Locale, TradingLabels> = {
  ko: { buy: '매수', sell: '매도', position: '평균단가', alert: '알림' },
  en: { buy: 'Buy', sell: 'Sell', position: 'Avg', alert: 'Alert' },
};

const HIT_TOLERANCE = { mouse: 5, touch: 14 };
/** A drag this far up or down (more than sideways) frees a pane below the candles from 자동 맞춤. */
const FREE_PANE_DRAG_PX = 12;
const COMPARE_COLORS = ['#F06595', '#15AABF', '#FF9F0A', '#7048E8', '#12B886'];
const MAX_COMPARES = COMPARE_COLORS.length;
const HISTORY_LIMIT = 100;

interface CompareEntry {
  symbol: string;
  info: SymbolInfo | null;
  store: BarStore;
  color: string;
  unsubscribe: Unsubscribe | null;
  /** The interval its bars are at: the chart's, or the nearest one the symbol has (a stock has no 3분봉). */
  resolution: Resolution | null;
  loadingOlder: boolean;
  noMoreOlder: boolean;
  /** Closes aligned to the main bars (NaN before the compare's first bar). */
  aligned: { key: string; values: Float64Array } | null;
}

/** "04:59", "1:04:59", "2d 04:59". */
function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${two(h)}:${two(m)}`;
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

function formatPercent(v: number, decimals: number): string {
  const rounded = Number(v.toFixed(decimals));
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(decimals)}%`;
}

/** First non-NaN value at or after `from`. */
function firstFinite(values: Float64Array, from: number): number {
  for (let i = Math.max(0, from); i < values.length; i++) if (!Number.isNaN(values[i]!)) return values[i]!;
  return Number.NaN;
}

const TOOLTIP_LABELS: Record<Locale, { buy: string; sell: string; liquidation: string; fills: (n: number) => string; price: string; avg: string; qty: string }> = {
  ko: { buy: '매수', sell: '매도', liquidation: '청산', fills: (n) => `${n}건`, price: '체결가', avg: '평균가', qty: '수량' },
  en: { buy: 'Buy', sell: 'Sell', liquidation: 'Liquidation', fills: (n) => `${n} fills`, price: 'Price', avg: 'Avg', qty: 'Qty' },
};

/**
 * Keeps the requested resolution when the symbol supports it; otherwise picks the closest
 * supported one (preferring the next shorter), e.g. 3개월 → 1개월 on an exchange without 3M bars.
 */
export function fallbackResolution(requested: Resolution, supported: readonly Resolution[] | undefined): Resolution {
  if (!supported?.length || supported.includes(requested)) return requested;
  // One made from a supported interval (2시간 from 1시간…; datafeed/derived.ts) works as asked.
  if (derivedBase(requested, supported)) return requested;
  const target = resolutionToMs(requested);
  const sorted = [...supported].sort((a, b) => resolutionToMs(a) - resolutionToMs(b));
  return [...sorted].reverse().find((r) => resolutionToMs(r) <= target) ?? sorted[0]!;
}

/**
 * 복사: the drawing copied last — one for every chart on the page (paste it in another pane or on
 * another symbol), kept for the next visit too.
 */
const CLIPBOARD_KEY = 'fnc-drawing-clipboard';
let clipboard: Omit<Drawing, 'id'> | null = null;
function readClipboard(): Omit<Drawing, 'id'> | null {
  if (clipboard) return clipboard;
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(CLIPBOARD_KEY) ?? 'null') as Omit<Drawing, 'id'> | null;
    if (raw && typeof raw.type === 'string' && Array.isArray(raw.points)) clipboard = raw;
  } catch {
    /* none, or private mode */
  }
  return clipboard;
}
/** The chart last pressed: Ctrl+V pastes there (not in every chart of a split layout). */
let activeChart: Chart | null = null;

export function createChart(container: HTMLElement, options: ChartOptions = {}): Chart {
  return new Chart(container, options);
}

export class Chart {
  readonly timeScale: TimeScale;

  private readonly root: HTMLDivElement;
  /** The document / window the chart lives in — not always the page's own (a picture-in-picture window, an iframe). */
  private readonly doc: Document;
  private readonly win: Window & typeof globalThis;
  private readonly mainLayer: CanvasLayer;
  private readonly overlayLayer: CanvasLayer;
  /** The bars shown: the feed's own, or (renko · kagi · line break · P&F) made from them (PriceBarStore). */
  private store: BarStore = new BarStore();
  /** sessionClock()'s clock for these bars (null: they don't keep to the session). */
  private clocks: { key: string; clock: TradingClock | null } = { key: '', clock: null };
  private readonly mainScale = new PriceScale({ top: 0.08, bottom: 0.08 });
  // 거래량 never goes under 0: dragged or stretched, its bars stop at the pane's bottom.
  private readonly volumeScale = Object.assign(new PriceScale({ top: 0.2, bottom: 0 }), { floor: 0 });
  /** The visible bars' volume averages, worked out with the frame's scales (autoScale). */
  private volumeMaFrame: NonNullable<Frame['volumeMa']> = [];
  private readonly indicators: IndicatorManager;
  private readonly indicatorScales = new Map<string, PriceScale>();
  private readonly emitter = new Emitter<ChartEvents>();
  private readonly colors: ColorResolver;
  private readonly interaction: Interaction;
  private readonly cleanups: Array<() => void> = [];
  private readonly drawings: DrawingManager;
  private readonly overlays: ChartOverlay[] = [];
  private legendExtras: readonly LegendItem[] = [];
  private legendSeq = 0;
  private readonly trading: TradingLayer;
  private readonly tradingSync: TradingSync;
  private tooltipKey: string | null = null;
  private chartType: ChartType = 'candles';
  private magnet: MagnetMode = 'off';
  private objectDrag: ObjectHit | null = null;
  /** A label button pressed: where, and whether it has turned into dragging its line. */
  private actionPress: { y: number; dragging?: boolean } | null = null;
  /** The press on a drawing that was already selected: releasing it without a drag edits its text. */
  private reclick: { id: string; x: number; y: number } | null = null;

  private theme: ThemeTokens;
  private locale: Locale;
  private formatter: TimeFormatter;
  private pricePrecision: number;
  private tickSize: TickSize;
  private settingsValue: ChartSettings;
  /** Drawings of symbols other than the current one (the current set lives in DrawingManager). */
  private readonly drawingsBySymbol = new Map<string, Drawing[]>();
  private stateQueued = false;
  private readonly datafeed: Datafeed | undefined;
  private readonly historyBatchSize: number;

  private size = { width: 0, height: 0, dpr: 1 };
  private priceAxisWidth = MIN_PRICE_AXIS_WIDTH;
  private frame: Frame | null = null;
  private crosshair: { x: number; y: number; source: 'mouse' | 'touch' } | null = null;
  private cursor: CursorMode = 'cross';
  /** ChartOptions.keyboardShortcuts. */
  private readonly keyboardShortcuts: boolean;
  /** ChartOptions.priceAutoScale: whether fitting the price axis turns 자동 맞춤 on, or fits just once. */
  private readonly autoScaleOnFit: boolean;
  /** Fit the price axis in the next frame with candles, without turning 자동 맞춤 on. */
  private fitOnce = false;
  /** Time (UTC ms) of a crosshair mirrored from a linked chart; see setSyncedCrosshair(). */
  private syncedTime: number | null = null;
  private lastCrosshairKey = '';
  private lastRangeKey = '';
  private lastLayoutKey = '';
  private dataVersion = 0;
  private emittedDataVersion = -1;
  private rafId = 0;
  private mainDirty = true;
  private destroyed = false;

  private symbol: SymbolInfo | null = null;
  private resolution: Resolution | null = null;
  private loadToken = 0;
  private unsubscribeBars: Unsubscribe | null = null;
  private unsubscribeQuotes: Unsubscribe | null = null;
  /** 'footprint': the footprints by bar time, and the feed's stream of them (for a symbol · interval, from a time on). */
  private footprints = new Map<number, Footprint>();
  private footprintSub: { key: string; from: number; stop: Unsubscribe } | null = null;
  /** The bar width before 볼륨 풋프린트 widened it, and the usual widest. */
  private spacingBeforeFootprint: number | null = null;
  private readonly maxBarSpacing: number;
  private latestQuote: Quote | null = null;
  /** Symbol the quote stream belongs to; kept across interval changes of the same symbol. */
  private quoteSymbol: string | null = null;
  private quoteToken = 0;
  private connectionState: ConnectionState | null = null;
  /** The tab was hidden long enough that the feed was let go (see `pauseWhenHidden`). */
  private paused = false;
  private hiddenTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly pauseWhenHidden: number | false;
  private displayTimezone: string | undefined;
  private loadingHistory = false;
  /**
   * Bumped by every data replacement (setData) and history request: a page answers only if it
   * is still the latest request for the bars on screen. (The load token alone isn't enough — a
   * page requested while setSymbol() awaits carries the new token but the old symbol's bars.)
   */
  private historyRequest = 0;
  /** setSymbol() is between its request and setData(). */
  private symbolLoading = false;
  /**
   * What the latest setSymbol() asked for, until it lands (or fails). load() and save() go by it
   * rather than what's still on screen: a layout switched away and back before a slow symbol
   * arrives must not keep — or save — the one it was leaving.
   */
  private requested: { symbol: string; resolution: Resolution } | null = null;
  private noMoreHistory = false;
  private historyRequestedFor = Number.NaN;
  private countdownLabel: string | null = null;
  /** Undo/redo of drawings + indicators, as JSON snapshots. */
  private readonly history = { undo: [] as string[], redo: [] as string[], current: '', applying: false };
  private readonly compares = new Map<string, CompareEntry>();
  /** 가격 축 비율 고정: axis units per pixel × bar spacing, as it was when turned on (null: take it now). */
  private priceBarRatio: number | null = null;
  /** 타임프레임: bars of longer intervals indicators are computed on (fetched once per symbol and interval). */
  private readonly higher = new Map<string, { bars: Bar[]; loading: boolean; failed: boolean; noMore: boolean; version: number }>();
  private readonly higherCache = new Map<string, { key: string; value: { bars: readonly Bar[]; index: Int32Array } }>();
  private compareVersion = 0;
  /** Base bar index of the % axis and compare lines (the first visible bar). */
  private percentBaseIndex = 0;
  private replayState: { future: Bar[]; timer: ReturnType<typeof setInterval> | null; interval: number; until: number | null } | null = null;
  /**
   * Intrabar replay (setReplayUpdate): each hidden bar plays as the smaller bars it's made of —
   * the next bar shows partway (its O/H/L/C/V so far) until its last piece, then whole. Pieces come
   * from the datafeed per bar and a couple ahead; while one is still loading, a step waits.
   */
  private replayUpdate: Resolution | null = null;
  private replayPieces = new Map<number, Bar[] | 'loading' | 'none'>();
  /** Pieces of the next hidden bar already shown. */
  private replayShown = 0;
  private replaySelecting = false;
  /** 가격 변동 애니메이션: the last bar's close sliding from `from` to `to` (performance.now() at `start`). */
  private priceTween: { time: number; from: number; to: number; start: number } | null = null;
  /** 가격 축 애니메이션: the price-pane range on screen, easing toward the fitted one each frame. */
  private axisShown: { lo: number; hi: number; at: number } | null = null;
  /** The next frame shows the fitted range at once (new data, another axis mode). */
  private axisSnap = true;
  /** 로드 시 그리기 효과: when the series began drawing in (performance.now()), or null. */
  private revealStart: number | null = null;
  /** Something above is still moving: paint again next frame. */
  private animating = false;
  /** Pane height weights the user set by dragging borders (unset panes use PANE_WEIGHT). */
  private readonly paneWeights = new Map<PaneId, number>();
  private paneWeightTotal = 1;
  /** A lower pane shown big for now (double-click / menu); not saved with the chart state. */
  private maximized: PaneId | null = null;
  /** How many indicator panes sit above the volume pane (the user moves it with ↑ / ↓). */
  private volumeSlot = 0;

  constructor(container: HTMLElement, options: ChartOptions = {}) {
    this.theme = { ...lightTheme, ...options.theme };
    this.locale = options.locale ?? browserLocale();
    this.formatter = new TimeFormatter(options.timezone ?? defaultTimeZone(), this.locale);
    this.pricePrecision = options.pricePrecision ?? 2;
    this.tickSize = options.tickSize ?? 0;
    this.settingsValue = { ...DEFAULT_CHART_SETTINGS, ...options.settings };
    this.keyboardShortcuts = options.keyboardShortcuts ?? true;
    this.autoScaleOnFit = options.priceAutoScale ?? true;
    if (!this.autoScaleOnFit) {
      this.mainScale.autoScale = false;
      this.fitOnce = true;
    }
    if (options.volume !== undefined) this.settingsValue.volume = options.volume;
    // Intervals the feed doesn't send come from ones it does (2시간 from 1시간…).
    this.datafeed = options.datafeed && withDerivedResolutions(options.datafeed);
    this.historyBatchSize = options.historyBatchSize ?? 300;
    this.pauseWhenHidden = options.pauseWhenHidden ?? 60_000;
    this.displayTimezone = options.displayTimezone;
    if (options.displayTimezone) this.formatter = new TimeFormatter(options.displayTimezone, this.locale);
    this.timeScale = new TimeScale({ ...DEFAULT_TIME_SCALE_OPTIONS, ...options.timeScale });
    this.maxBarSpacing = this.timeScale.options.maxBarSpacing;

    this.doc = container.ownerDocument;
    this.win = this.doc.defaultView ?? window;
    this.root = this.doc.createElement('div');
    this.root.className = 'fnc-chart';
    // Not for page translators: one swaps text nodes for its own, and live text would freeze.
    this.root.translate = false;
    Object.assign(this.root.style, {
      position: 'relative',
      width: '100%',
      height: '100%',
      overflow: 'hidden',
      userSelect: 'none',
    });
    this.root.style.setProperty('-webkit-user-select', 'none');
    this.root.style.setProperty('-webkit-touch-callout', 'none');
    this.root.style.setProperty('-webkit-tap-highlight-color', 'transparent');
    const probe = this.doc.createElement('span');
    probe.style.display = 'none';
    this.root.appendChild(probe);
    container.appendChild(this.root);

    this.colors = new ColorResolver(probe);
    this.indicators = new IndicatorManager(indicatorRegistry(options.indicatorDefinitions));
    this.indicators.timeframeSource = (cfg) => this.timeframeInput(cfg);
    this.drawings = new DrawingManager((change) => {
      this.invalidate();
      if (change === 'commit') {
        this.emitter.emit('drawingsChange', this.getDrawings());
        this.stateChanged();
        this.recordHistory();
      }
      if (change === 'tool') this.emitter.emit('drawingToolChange', this.drawings.tool);
      if (change === 'hidden') this.emitter.emit('drawingsHiddenChange', this.drawings.hiddenAll);
      if (change === 'defaults') this.emitter.emit('drawingDefaultsChange', { ...this.drawings.defaults });
      if (change === 'defaults') return;
      if (change === 'text') {
        const id = this.drawings.textEditId;
        this.drawings.textEditId = null;
        if (id) this.requestTextEdit(id);
        return;
      }
      if (change !== 'preview') {
        // Emit a copy: listeners (e.g. UI stores) compare by reference, and drawings mutate in place.
        const d = this.drawings.selected;
        this.emitter.emit('selectionChange', d ? { ...d, points: d.points.map((p) => ({ ...p })) } : null);
      }
    }, drawingRegistry(options.drawingDefinitions));
    this.drawings.paneOf = (d) => this.drawingPane(d);
    this.history.current = this.historySnapshot();
    this.trading = new TradingLayer(() => this.invalidate());
    this.tradingSync = new TradingSync(this.trading, (error) => this.emitter.emit('error', error));
    this.tradingSync.adapter = options.trading ?? null;
    this.mainLayer = new CanvasLayer(this.root);
    this.overlayLayer = new CanvasLayer(this.root);
    this.interaction = new Interaction(this.createInteractionHost(), this.overlayLayer.canvas);

    this.observeSize();
    this.observeThemeVariables();
    this.observeKeyboard();
    this.observeCountdown();
    this.observeVisibility();
  }

  // ── Public API ──────────────────────────────────────────────────────

  /** Replaces all bars and scrolls to the latest. */
  setData(bars: readonly Bar[]): void {
    this.endReplay(false);
    this.store.set(bars);
    this.timeScale.barCount = this.store.length;
    this.timeScale.rightOffset = this.timeScale.options.rightOffset;
    this.fitPrice();
    this.volumeScale.autoScale = true;
    this.priceTween = null;
    this.axisSnap = true;
    this.revealStart = this.settingsValue.drawOnLoad && bars.length > 0 ? this.win.performance.now() : null;
    this.noMoreHistory = false;
    this.historyRequestedFor = Number.NaN;
    // Pages requested for the bars being replaced must not land on the new ones.
    this.historyRequest++;
    this.loadingHistory = false;
    this.dataVersion++;
    this.invalidate();
  }

  /** Realtime tick: same time as the last bar updates it, a newer time appends a bar. */
  update(bar: Bar): void {
    const replay = this.replayState;
    if (replay && (replay.future.length > 0 || bar.time > (this.store.last()?.time ?? -Infinity))) {
      // Replaying: live bars queue up behind the hidden ones.
      const tail = replay.future[replay.future.length - 1];
      if (tail && tail.time === bar.time) replay.future[replay.future.length - 1] = bar;
      else if (!tail || bar.time > tail.time) replay.future.push(bar);
      return;
    }
    const before = this.store.last();
    const result = this.store.upsert(bar);
    if (result === 'ignored') return;
    if (before && bar.time >= before.time) this.tweenPrice(before, bar, result === 'append');
    if (result === 'append') {
      this.timeScale.barCount = this.store.length;
      // Scrolled back into history? Keep the view still instead of following the new bar.
      if (this.timeScale.rightOffset < 0) this.timeScale.rightOffset -= 1;
    }
    this.dataVersion++;
    this.invalidate();
  }

  /** 가격 변동 애니메이션: the last close slides from where it is on screen to `bar.close`. */
  private tweenPrice(before: Bar, bar: Bar, appended: boolean): void {
    if (!this.settingsValue.priceAnimation || this.store instanceof PriceBarStore) {
      this.priceTween = null;
      return;
    }
    const now = this.win.performance.now();
    // A new bar starts from its open; the same bar from wherever its close is drawn right now.
    const from = appended ? bar.open : (this.shownClose(now) ?? before.close);
    this.priceTween = from === bar.close ? null : { time: bar.time, from, to: bar.close, start: now };
  }

  /** The last bar's close as drawn at `now` while it slides (null: no slide on). */
  private shownClose(now: number): number | null {
    const tw = this.priceTween;
    if (!tw || this.store.last()?.time !== tw.time) return null;
    const t = Math.min(1, (now - tw.start) / PRICE_TWEEN_MS);
    if (t >= 1) return null;
    const e = 1 - (1 - t) ** 3;
    return tw.from + (tw.to - tw.from) * e;
  }

  /** Adds older bars (history paging). The view stays where it is. */
  prependData(bars: readonly Bar[], options: { noMoreData?: boolean } = {}): void {
    this.store.prepend(bars);
    this.timeScale.barCount = this.store.length;
    if (options.noMoreData) this.noMoreHistory = true;
    this.dataVersion++;
    this.invalidate();
  }

  get bars(): readonly Bar[] {
    return this.store.bars;
  }

  /** The time zone times are shown in (the chart's display time zone, else the symbol's). */
  get timeZone(): string {
    return this.displayTimezone ?? this.symbol?.timezone ?? 'UTC';
  }

  get symbolInfo(): SymbolInfo | null {
    return this.symbol;
  }

  /** Loads a symbol through the datafeed, then follows realtime updates. */
  async setSymbol(symbol: string, resolution: Resolution): Promise<void> {
    const feed = this.datafeed;
    if (!feed) throw new Error('funnest-charts: setSymbol() requires the `datafeed` option');
    const token = ++this.loadToken;
    this.paused = false;
    this.requested = { symbol, resolution };
    this.endReplay(false);
    this.unsubscribeBars?.();
    this.unsubscribeBars = null;
    // Same symbol at another interval: market stats (price, 24h, open interest, funding) don't
    // change, so the quote stream stays and the market bar doesn't blank out.
    const keepQuotes = this.unsubscribeQuotes !== null && this.quoteSymbol === symbol;
    if (!keepQuotes) {
      this.quoteToken++;
      this.unsubscribeQuotes?.();
      this.unsubscribeQuotes = null;
      this.latestQuote = null;
      this.quoteSymbol = null;
    }
    this.emitter.emit('loadingChange', true);
    this.symbolLoading = true;

    let info: SymbolInfo;
    let result: Awaited<ReturnType<Datafeed['getBars']>>;
    try {
      info = await feed.resolveSymbol(symbol);
      if (token !== this.loadToken) return;
      resolution = fallbackResolution(resolution, info.supportedResolutions);
      const to = Date.now();
      result = await feed.getBars(info, resolution, {
        from: to - resolutionToMs(resolution) * this.historyBatchSize,
        to,
        countBack: this.historyBatchSize,
      });
      if (token !== this.loadToken) return;
    } finally {
      // Only the latest request reports completion; superseded ones stay silent.
      if (token === this.loadToken) {
        this.symbolLoading = false;
        this.requested = null;
        this.emitter.emit('loadingChange', false);
      }
    }

    // Drawings belong to a symbol: park the old symbol's, bring back the new one's.
    const previous = this.symbol?.symbol ?? '';
    if (previous !== info.symbol) {
      const current = this.getDrawings();
      if (current.length) this.drawingsBySymbol.set(previous, current);
      this.restoreDrawingsFor(info.symbol);
    }
    this.symbol = info;
    this.resolution = resolution;
    // Another symbol or interval: a price per bar of its own (taken once its candles are fitted).
    this.priceBarRatio = null;
    if (this.settingsValue.lockRatio) this.fitPrice();
    this.drawings.resolution = resolution;
    // Another symbol or interval: other bars for 타임프레임 too.
    this.higher.clear();
    this.higherCache.clear();
    this.formatter = new TimeFormatter(this.displayTimezone ?? info.timezone, this.locale);
    this.pricePrecision = info.pricePrecision;
    this.tickSize = info.tickSize;
    this.setData(result.bars);
    this.noMoreHistory = result.noMoreData;
    void this.tradingSync.load(info, result.bars[0]?.time ?? Date.now());
    this.subscribeLive(feed, info, resolution, token, keepQuotes);
    // Now the main symbol: no longer compared with itself.
    if (this.compares.has(info.symbol)) this.removeCompare(info.symbol);
    // Compared symbols follow the interval (and get bars covering the new history).
    for (const entry of this.compares.values()) void this.reloadCompare(entry);
    this.emitter.emit('symbolChange', info);
    this.stateChanged();
  }

  /** Follows the feed's realtime bars (and its quotes, unless `keepQuotes`: still subscribed). */
  private subscribeLive(feed: Datafeed, info: SymbolInfo, resolution: Resolution, token: number, keepQuotes: boolean): void {
    this.unsubscribeBars = feed.subscribeBars(
      info,
      resolution,
      (bar) => {
        if (token === this.loadToken) this.update(bar);
      },
      // The feed reconnected (it may have missed bars): reload them all, as on first load.
      () => {
        if (token === this.loadToken) void this.reload();
      },
      (state) => {
        if (token !== this.loadToken) return;
        this.connectionState = state;
        this.emitter.emit('connectionChange', state);
      },
    );
    if (!keepQuotes) {
      const quoteToken = ++this.quoteToken;
      this.quoteSymbol = info.symbol;
      this.unsubscribeQuotes =
        feed.subscribeQuotes?.(info, (quote) => {
          if (quoteToken !== this.quoteToken) return;
          const before = this.latestQuote?.extended;
          this.latestQuote = { ...this.latestQuote, ...quote };
          this.emitter.emit('quoteChange', this.latestQuote);
          // The pre-market / after-hours line is drawn from the quote: repaint when it moves.
          const after = this.latestQuote.extended;
          if (before?.price !== after?.price || before?.session !== after?.session) this.invalidate();
        }) ?? null;
    }
  }

  /**
   * After a reconnect (or the tab coming back from a pause): the bars are thrown away and loaded
   * again as on first load — not patched — then realtime is followed again. What the view showed
   * stays: the latest bar at the right edge if it was there, else the same time span (older
   * history loaded first if needed). Zoom, indicators, drawings and trading marks are kept.
   */
  async reload(): Promise<void> {
    const feed = this.datafeed;
    const info = this.symbol;
    const resolution = this.resolution;
    if (!feed || !info || !resolution || this.replayState || this.destroyed) return;
    const token = ++this.loadToken;
    this.unsubscribeBars?.();
    this.unsubscribeBars = null;
    const ts = this.timeScale;
    const atRealtime = this.isAtRealtime();
    const visible = this.getVisibleTimeRange();
    const spacing = ts.barSpacing;
    const rightOffset = ts.rightOffset;
    let result: Awaited<ReturnType<Datafeed['getBars']>> | null = null;
    try {
      const to = Date.now();
      result = await feed.getBars(info, resolution, { from: to - resolutionToMs(resolution) * this.historyBatchSize, to, countBack: this.historyBatchSize });
    } catch (error) {
      this.emitter.emit('error', error);
    }
    if (token !== this.loadToken) return;
    if (result) {
      this.store.set(result.bars);
      ts.barCount = this.store.length;
      this.noMoreHistory = result.noMoreData;
      this.historyRequestedFor = Number.NaN;
      this.historyRequest++;
      this.loadingHistory = false;
      this.higher.clear();
      this.higherCache.clear();
      this.dataVersion++;
      ts.barSpacing = spacing;
      ts.rightOffset = atRealtime ? Math.max(0, rightOffset) : rightOffset;
      ts.clamp();
      this.invalidate();
    }
    // Realtime again right away (a failed reload still follows it; the bars already shown stay).
    this.subscribeLive(feed, info, resolution, token, this.unsubscribeQuotes !== null && this.quoteSymbol === info.symbol);
    for (const entry of this.compares.values()) void this.reloadCompare(entry);
    if (result && !atRealtime && visible) {
      await this.loadHistoryUntil(visible.from);
      if (token === this.loadToken) this.setVisibleTimeRange(visible);
    }
  }

  /** The tab hidden for `pauseWhenHidden`: lets go of the feed until it shows again. */
  private pauseLive(): void {
    this.hiddenTimer = undefined;
    if (!this.symbol || this.replayState || this.destroyed || this.paused) return;
    this.paused = true;
    this.loadToken++;
    this.unsubscribeBars?.();
    this.unsubscribeBars = null;
    this.quoteToken++;
    this.unsubscribeQuotes?.();
    this.unsubscribeQuotes = null;
    this.stopFootprints();
    for (const entry of this.compares.values()) {
      entry.unsubscribe?.();
      entry.unsubscribe = null;
    }
    this.connectionState = { status: 'paused' };
    this.emitter.emit('connectionChange', this.connectionState);
  }

  private observeVisibility(): void {
    const doc = this.root.ownerDocument;
    if (this.pauseWhenHidden === false || !doc) return;
    const delay = this.pauseWhenHidden;
    const onChange = () => {
      if (doc.visibilityState === 'hidden') {
        if (!this.hiddenTimer && !this.paused) this.hiddenTimer = setTimeout(() => this.pauseLive(), delay);
        return;
      }
      clearTimeout(this.hiddenTimer);
      this.hiddenTimer = undefined;
      if (this.paused) {
        this.paused = false;
        // A symbol still loading when the feed was let go (its request went with it): that one
        // again — reloading what's on screen would bring back the symbol it was leaving.
        const wanted = this.requested;
        if (wanted) this.setSymbol(wanted.symbol, wanted.resolution).catch((error: unknown) => this.emitter.emit('error', error));
        else void this.reload();
      }
    };
    doc.addEventListener('visibilitychange', onChange);
    this.cleanups.push(() => {
      doc.removeEventListener('visibilitychange', onChange);
      clearTimeout(this.hiddenTimer);
    });
  }

  /** Latest market statistics (merged across partial updates), if the datafeed provides them. */
  get quote(): Quote | null {
    return this.latestQuote;
  }

  /** Realtime connection state, if the datafeed reports it. */
  get connection(): ConnectionState | null {
    return this.connectionState;
  }

  get currentResolution(): Resolution | null {
    return this.resolution;
  }

  /** Reloads the current symbol at another resolution. */
  setResolution(resolution: Resolution): Promise<void> {
    if (!this.symbol) throw new Error('funnest-charts: setResolution() needs a symbol loaded via setSymbol()');
    return this.setSymbol(this.symbol.symbol, resolution);
  }

  /** Plot geometry, for positioning overlays. */
  get layout(): ChartLayout {
    const f = this.frame;
    return {
      width: this.size.width,
      height: this.size.height,
      plotWidth: f?.plotWidth ?? 0,
      panesHeight: f?.panesHeight ?? 0,
      timeAxisHeight: TIME_AXIS_HEIGHT,
      panes: (f?.panes ?? []).map((p) => ({ id: p.id, kind: p.kind, top: p.top, height: p.height })),
    };
  }

  /**
   * Reserves `px` at the top of the price pane so overlays (like a legend) never cover
   * the candles. Auto-scaled data is laid out below the inset.
   */
  setTopInset(px: number): void {
    const value = Math.max(0, Math.round(px));
    if (value === this.mainScale.insetTop) return;
    this.mainScale.insetTop = value;
    this.invalidate();
  }

  /** factor > 1 zooms in. Anchored to the latest bar when it's on screen, otherwise to the center. */
  zoom(factor: number): void {
    if (this.settingsValue.lockView) return;
    const anchor = this.isAtRealtime() ? this.timeScale.width : this.timeScale.width / 2;
    this.timeScale.zoom(anchor, factor);
    this.invalidate();
  }

  /** Scrolls by a number of bars; positive moves toward newer bars. */
  scrollBars(bars: number): void {
    if (this.settingsValue.lockView) return;
    this.timeScale.pan(-bars * this.timeScale.barSpacing);
    this.invalidate();
  }

  /** True when the newest bar is visible. */
  isAtRealtime(): boolean {
    return this.store.length === 0 || this.timeScale.visibleRange().to >= this.store.length - 1;
  }

  /**
   * Mirrors another chart's crosshair: a vertical line at `time` (UTC ms) on the bar that
   * contains it, with the time badge but no price line. `crosshairMove` fires with
   * `source: 'sync'`, so legends follow along. A pointer on this chart takes precedence.
   * Pass null to clear.
   */
  setSyncedCrosshair(time: number | null): void {
    if (time === this.syncedTime) return;
    this.syncedTime = time;
    this.invalidate(false);
  }

  /**
   * The time span (UTC ms) between the plot's left and right edges. Edges past the data
   * (the empty space right of the last bar) are extrapolated by the bar interval.
   */
  getVisibleTimeRange(): { from: number; to: number } | null {
    const ts = this.timeScale;
    if (this.store.length === 0 || ts.width <= 0) return null;
    return { from: this.indexToTime(ts.xToIndexFloat(0)), to: this.indexToTime(ts.xToIndexFloat(ts.width)) };
  }

  /** Scrolls and zooms so the plot spans `from`…`to` (UTC ms), e.g. to match a linked chart. */
  setVisibleTimeRange(range: { from: number; to: number }): void {
    const ts = this.timeScale;
    if (this.store.length === 0 || ts.width <= 0 || !(range.to > range.from)) return;
    const from = this.timeToIndex(range.from);
    const to = this.timeToIndex(range.to);
    if (!(to > from)) return;
    // Solve xToIndexFloat(0) = from and xToIndexFloat(width) = to.
    ts.barSpacing = ts.width / (to - from);
    ts.rightOffset = to - 0.5 - (this.store.length - 1);
    ts.clamp();
    this.invalidate();
  }

  /**
   * Loads older history until the first bar is at or before `time` (or there is none older). Each
   * request asks for the whole gap at once (up to MAX_HISTORY_REQUEST bars; a feed may send fewer),
   * at most `maxPages` requests. Resolves when done.
   */
  async loadHistoryUntil(time: number, maxPages = 40): Promise<void> {
    for (let page = 0; page < maxPages; page++) {
      const first = this.store.first();
      if (!first || first.time <= time || this.noMoreHistory) return;
      // A page already on its way: wait for it, then look again.
      if (this.loadingHistory) {
        await new Promise((r) => setTimeout(r, 50));
        continue;
      }
      this.historyRequestedFor = Number.NaN;
      const step = this.resolution ? resolutionToMs(this.resolution) : 0;
      const gap = Number.isFinite(time) && step > 0 ? Math.ceil((first.time - time) / step) : MAX_HISTORY_REQUEST;
      const loading = this.requestHistory(Math.min(MAX_HISTORY_REQUEST, Math.max(this.historyBatchSize, gap + this.historyBatchSize)));
      if (!loading) return;
      await loading;
    }
  }

  /** Shows `from`…`to` (UTC ms; `to` defaults to the latest bar), loading older history first if needed. */
  async showRange(from: number, to?: number): Promise<void> {
    await this.loadHistoryUntil(from);
    const last = this.store.last();
    if (!last) return;
    const end = to ?? last.time + this.barInterval();
    const start = Math.max(from, this.store.first()!.time);
    if (end > start) this.setVisibleTimeRange({ from: start, to: end });
  }

  /** The whole history (as far back as the feed goes, at most `maxPages` pages more), all on screen. */
  async showAll(maxPages = 40): Promise<void> {
    await this.loadHistoryUntil(-Infinity, maxPages);
    this.fitContent();
  }

  /**
   * Centers the view on `time` (UTC ms) at the current zoom, loading older history first when it's
   * before the oldest bar loaded (날짜로 이동).
   */
  async goToTime(time: number): Promise<void> {
    const view = this.getVisibleTimeRange();
    const span = view ? view.to - view.from : this.barInterval() * 100;
    await this.loadHistoryUntil(time - span / 2);
    const last = this.store.last();
    if (!last) return;
    const to = Math.min(time + span / 2, last.time + this.barInterval() * 5);
    this.setVisibleTimeRange({ from: to - span, to });
  }

  /** Fractional bar index → time, interpolating inside a bar (see barSpan) and extrapolating past either end. */
  private indexToTime(index: number): number {
    const bars = this.store.bars;
    const last = bars.length - 1;
    if (index <= 0) return this.timeBefore(bars[0]!.time, -index);
    if (index >= last) return this.timeAfter(bars[last]!.time, index - last);
    const i = Math.floor(index);
    const a = bars[i]!.time;
    return a + Math.min(bars[i + 1]!.time - a, this.barSpan()) * (index - i);
  }

  /**
   * The time `k` bars after `time` (the last bar), where there are no bars yet: monthly bars land
   * on the next months' first days (months differ in length), a session market's in its sessions
   * on its trading days (sessionClock), the rest step by the bar's length.
   */
  private timeAfter(time: number, k: number): number {
    const months = this.monthsPerBar();
    if (!months) {
      const clock = this.sessionClock();
      return clock ? clock.timeAt(clock.barsAt(time) + k) : time + k * this.barInterval();
    }
    const whole = Math.floor(k);
    const at = this.addMonths(time, months * whole);
    return k === whole ? at : at + (k - whole) * (this.addMonths(time, months * (whole + 1)) - at);
  }

  /** Inverse of timeAfter(): how many bars after `from` (the last bar) `time` is. */
  private barsAfter(from: number, time: number): number {
    const months = this.monthsPerBar();
    if (!months) {
      const clock = this.sessionClock();
      return clock ? clock.barsAt(time) - clock.barsAt(from) : (time - from) / this.barInterval();
    }
    let k = Math.max(0, Math.floor((time - from) / (31 * DAY_MS * months)));
    while (this.addMonths(from, months * (k + 1)) <= time) k++;
    const a = this.addMonths(from, months * k);
    return k + (time - a) / (this.addMonths(from, months * (k + 1)) - a);
  }

  /** The time `k` bars before `time` (the first bar loaded), counted like timeAfter() (a month as the bar's length). */
  private timeBefore(time: number, k: number): number {
    const clock = this.monthsPerBar() ? null : this.sessionClock();
    return clock ? clock.timeAt(clock.barsAt(time) - k) : time - k * this.barInterval();
  }

  /** Inverse of timeBefore(): how many bars before `to` (the first bar loaded) `time` is. */
  private barsBefore(to: number, time: number): number {
    const clock = this.monthsPerBar() ? null : this.sessionClock();
    return clock ? clock.barsAt(to) - clock.barsAt(time) : (to - time) / this.barInterval();
  }

  /**
   * Bars counted the way the market makes them where the chart has none (see trading-time.ts),
   * learned from the loaded bars: a session market's bars keeping to their session. null: count
   * on the calendar (a market open round the clock, weeks, tick or price bars).
   */
  private sessionClock(): TradingClock | null {
    const info = this.symbol;
    const res = this.resolution;
    const bars = this.store.bars;
    if (!info || !res || bars.length === 0 || this.store instanceof PriceBarStore || tickCount(res) !== null) return null;
    const step = resolutionToMs(res);
    const session = isIntradayResolution(res) ? (info.extendedSession ?? info.session) : info.session;
    if (!parseSession(session ?? '')) return null;
    const key = `${info.symbol}|${session}|${info.timezone}|${res}|${bars.length}|${bars[0]!.time}|${bars[bars.length - 1]!.time}`;
    if (this.clocks.key !== key) {
      // The latest bars (and the oldest, for a check of what was loaded before).
      const sample = (bars.length > 800 ? [...bars.slice(0, 200), ...bars.slice(-600)] : bars).map((b) => b.time);
      const keeps = barsKeepSession(sample, session, info.timezone, step);
      this.clocks = { key, clock: keeps ? tradingClock(session, info.timezone, step, sample) : null };
    }
    return this.clocks.clock;
  }

  /** Months per bar on a monthly chart (1M, 3M…), else 0. */
  private monthsPerBar(): number {
    const res = this.resolution?.trim().toUpperCase() ?? '';
    return /^\d*M$/.test(res) ? Number(res.slice(0, -1)) || 1 : 0;
  }

  /**
   * `time` moved by whole calendar months in the chart's time zone, the time of day kept; a day
   * past the month's end goes to its last day (a bar on the 31st of one zone is the 1st of another).
   */
  private addMonths(time: number, months: number): number {
    const zone = this.formatter.timeZone;
    const local = new Date(time + timeZoneOffset(time, zone));
    const total = local.getUTCFullYear() * 12 + local.getUTCMonth() + months;
    const year = Math.floor(total / 12), month = total - year * 12;
    const day = Math.min(local.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    const guess = Date.UTC(year, month, day) + (local.getTime() % DAY_MS);
    return guess - timeZoneOffset(guess, zone);
  }

  /**
   * Time → fractional bar index: inside a bar, how far into it; in a gap between two bars (a night,
   * a weekend) the next one's start — a day chart's point (the day's midnight) sits on the day's
   * first hour bar, not halfway back to the day before. Before the first bar and past the last one,
   * timeBefore() · timeAfter().
   */
  private indexOfTimeFloat(time: number): number {
    const last = this.store.last();
    if (last && time > last.time) return this.store.length - 1 + this.barsAfter(last.time, time);
    const first = this.store.at(0);
    if (!first) return Number.NaN;
    if (time < first.time) return -this.barsBefore(first.time, time);
    const i = this.store.indexAtOrBefore(time);
    const a = this.store.at(i)!.time;
    const next = this.store.at(i + 1);
    if (!next || time === a) return i;
    return i + Math.min(1, (time - a) / Math.min(next.time - a, this.barSpan()));
  }

  /**
   * How long one bar lasts, for telling a bar from the gap after it (seconds to a day); Infinity
   * where bars simply follow each other: 2 days and up (a session market's are trading days — a
   * Friday + Monday bar spans the weekend), weeks and months of uneven length, tick and price bars.
   */
  private barSpan(): number {
    const res = this.resolution;
    if (!res || this.store instanceof PriceBarStore || tickCount(res) !== null) return Infinity;
    const ms = resolutionToMs(res);
    return ms > 0 && ms <= DAY_MS ? ms : Infinity;
  }

  /** The selected drawing's points, as the time axis marks them (a horizontal line's time means nothing: none). */
  private selectionTimes(): { x: number; label: string }[] {
    const d = this.drawings.selected;
    if (!d || d.style?.hidden || d.type === 'horizontal' || this.store.length === 0) return [];
    const intraday = this.isIntraday();
    const times = [...new Set(d.points.map((q) => q.time))];
    return times.map((time) => ({ x: this.timeScale.indexToX(this.indexOfTimeFloat(time)), label: this.formatter.crosshairLabel(time, intraday, this.subMinute()) }));
  }

  /** Inverse of indexToTime(). */
  private timeToIndex(time: number): number {
    return this.indexOfTimeFloat(time);
  }

  /** Snapshot of the chart (without the crosshair) at device resolution. */
  takeScreenshot(options: ScreenshotOptions = {}): HTMLCanvasElement {
    if (this.rafId || this.mainDirty) this.render();
    const src = this.mainLayer.canvas;
    const out = this.doc.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.drawImage(src, 0, 0);
      if (options.legend) this.paintScreenshotLegend(ctx);
    }
    return out;
  }

  /** The legend rows, painted where the DOM legend sits (see ScreenshotOptions.legend). */
  private paintScreenshotLegend(ctx: CanvasRenderingContext2D): void {
    const symbol = this.symbol;
    const frame = this.frame;
    if (!symbol || !frame) return;
    const pal = this.resolvePalette();
    const family = this.colors.fontFamily(this.theme.fontFamily);
    const measure = canvasMeasure(ctx, family);
    const words = LEGEND_STRINGS[this.locale];
    const bars = this.store.bars;
    const last = bars.length - 1;
    const bar = bars[last];
    const prev = bars[last - 1];
    const fmt = (p: number) => formatPrice(p, this.pricePrecision);
    const dir = (v: number) => (v > 0 ? pal.up : v < 0 ? pal.down : pal.text);
    const label = (text: string) => ({ text, color: pal.textSecondary });
    const value = (text: string, color: string) => ({ text, color, weight: 600 });
    const dot = { text: '·', color: pal.textSecondary };

    const title: LegendGroup[] = [[{ text: symbol.name, color: pal.text, weight: 700 }], [dot]];
    if (this.resolution) title.push([label(resolutionLabel(this.resolution, this.locale))], [dot]);
    title.push([label(symbol.exchange)]);
    if (symbol.delayMinutes) title.push([dot], [label(delayLabel(symbol.delayMinutes, this.locale))]);
    title.push([label(this.formatter.crosshairLabel(Date.now(), true))]);
    const rows: LegendRow[] = [{ groups: title, gap: 6, size: 13, lineHeight: 20 }];

    if (bar) {
      const c = dir(bar.close - bar.open);
      const change = prev ? bar.close - prev.close : 0;
      // Against the size of the previous close (a spread can be below zero).
      const pct = prev && prev.close ? (change / Math.abs(prev.close)) * 100 : 0;
      const sign = change > 0 ? '+' : '';
      const groups: LegendGroup[] = [
        [label(`${words.open} `), value(fmt(bar.open), c)],
        [label(`${words.high} `), value(fmt(bar.high), c)],
        [label(`${words.low} `), value(fmt(bar.low), c)],
        [label(`${words.close} `), value(fmt(bar.close), c)],
        [value(`${sign}${fmt(change)} (${sign}${pct.toFixed(2)}%)`, dir(change))],
      ];
      if (bar.volume !== undefined) groups.push([label(`${words.volume} `), value(formatCompact(bar.volume, this.locale), pal.text)]);
      rows.push({ groups, gap: 10, size: 12, lineHeight: 18 });
    }

    for (const cmp of this.compareLegend()) {
      rows.push({ groups: [[{ text: '', color: cmp.color, dot: true }, { text: cmp.name, color: pal.text }], [value(cmp.value, pal.text)]], gap: 6, size: 12, lineHeight: 22 });
    }

    const indicators = this.indicatorLegend().filter((item) => item.visible);
    const indicatorRow = (item: (typeof indicators)[number]): LegendRow => ({
      groups: [[label(item.title)], ...item.values.map((v) => [value(v.value, v.color)])],
      gap: 8,
      size: 12,
      lineHeight: 20,
    });
    for (const item of indicators) if (item.overlay) rows.push(indicatorRow(item));
    for (const item of this.legendExtras) if (item.visible) rows.push({ groups: [[label(item.name)]], gap: 8, size: 12, lineHeight: 20 });

    const dpr = this.mainLayer.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const maxWidth = Math.max(80, this.size.width - LEGEND_LEFT - LEGEND_RIGHT_CLEARANCE);
    const main = layoutLegend(rows, LEGEND_LEFT, LEGEND_TOP, maxWidth, measure);
    // The chart keeps `insetTop` clear for the on-screen legend; a taller one gets a backdrop.
    const covers = main.bottom + 4 > this.mainScale.insetTop;
    paintLegend(ctx, main, family, covers ? { color: pal.background, top: LEGEND_TOP, left: LEGEND_LEFT } : null);

    for (const pane of frame.panes) {
      let row: LegendRow | null = null;
      if (pane.kind === 'volume') {
        const v = bar?.volume;
        row = { groups: [[label(words.volumePane)], ...(v !== undefined ? [[value(formatCompact(v, this.locale), pal.text)]] : [])], gap: 8, size: 12, lineHeight: 20 };
      } else if (pane.kind === 'indicator') {
        const item = indicators.find((i) => i.id === pane.id);
        if (item) row = indicatorRow(item);
      }
      if (row) paintLegend(ctx, layoutLegend([row], LEGEND_LEFT, pane.top + 4, maxWidth, measure), family, null);
    }
  }

  /**
   * Re-fetches the latest window and merges it in, keeping the view. Datafeeds trigger this
   * via the `onResetCache` callback of subscribeBars after a WebSocket reconnect, so bars
   * missed while disconnected are filled in.
   */
  // ── Chart type ─────────────────────────────────────────────────────

  get type(): ChartType {
    return this.chartType;
  }

  setChartType(type: ChartType): void {
    if (type === this.chartType) return;
    const wasFootprint = this.chartType === 'footprint';
    // Replay doesn't run on this type: it ends (every bar back), as a picked start does.
    if (NO_REPLAY.includes(type) && (this.replayState || this.replaySelecting)) this.endReplay(true);
    this.chartType = type;
    // 볼륨 풋프린트 reads at wide bars (its numbers from NUMBERS_PX): it may zoom far wider, and
    // opens wide enough to read; back to another type, the width it had before.
    const ts = this.timeScale;
    if (type === 'footprint') {
      this.spacingBeforeFootprint = ts.barSpacing;
      ts.options.maxBarSpacing = Math.max(this.maxBarSpacing, FOOTPRINT_MAX_SPACING);
      if (ts.barSpacing < FOOTPRINT_OPEN_SPACING) {
        const atRealtime = this.isAtRealtime();
        ts.zoom(atRealtime ? ts.width : ts.width / 2, FOOTPRINT_OPEN_SPACING / ts.barSpacing);
        // At the latest bar: little room after it (at this width the usual few bars would be half the view).
        if (atRealtime) {
          ts.rightOffset = Math.min(ts.rightOffset, 1);
          ts.clamp();
        }
      }
    } else if (wasFootprint) {
      ts.options.maxBarSpacing = this.maxBarSpacing;
      const back = this.spacingBeforeFootprint;
      this.spacingBeforeFootprint = null;
      if (back !== null && ts.barSpacing > back) ts.zoom(this.isAtRealtime() ? ts.width : ts.width / 2, back / ts.barSpacing);
      else ts.clamp();
    }
    // Price-move charts show their own bars, made from the time bars underneath; back to a time
    // chart, the time bars again. Either way there are other bars now: the view starts over.
    const raw = this.store instanceof PriceBarStore ? this.store.raw : this.store;
    const kind = PRICE_BAR_KINDS.includes(type as PriceBarKind) ? (type as PriceBarKind) : null;
    const next = kind ? new PriceBarStore(raw, kind) : raw;
    if (next !== this.store) {
      this.store = next;
      this.timeScale.barCount = this.store.length;
      this.dataVersion++;
      this.resetView();
    }
    this.invalidate();
    this.emitter.emit('chartTypeChange', type);
    // Whether replay runs here changed with it (ReplayStatus.supported).
    this.emitReplay();
    this.stateChanged();
  }

  // ── Settings & state ───────────────────────────────────────────────

  get settings(): ChartSettings {
    return { ...this.settingsValue, volumeMa: this.settingsValue.volumeMa.map((m) => ({ ...m })) };
  }

  /**
   * 거래량 이동평균: each of `settings.volumeMa` at bar `index` (the last bar when omitted) — the
   * average volume of the `period` bars ending there, null before there are that many — with the
   * color it's drawn in.
   */
  volumeAverages(index?: number): { period: number; color: string; value: number | null }[] {
    const bars = this.store.bars;
    const at = index ?? bars.length - 1;
    return this.settingsValue.volumeMa.map((m, k) => {
      let value: number | null = null;
      if (at >= m.period - 1 && at < bars.length) {
        let sum = 0;
        for (let i = at - m.period + 1; i <= at; i++) sum += bars[i]!.volume ?? 0;
        value = sum / m.period;
      }
      return { period: m.period, color: this.volumeMaColor(m.color, k), value };
    });
  }

  private volumeMaColor(color: string | null, k: number): string {
    return this.colors.color(color ?? VOLUME_MA_COLORS[k % VOLUME_MA_COLORS.length]!);
  }

  /** The volume averages over the visible bars (rolling sums), for drawing and fitting the volume pane. */
  private volumeMaLines(range: IndexRange): NonNullable<Frame['volumeMa']> {
    const s = this.settingsValue;
    if (!s.volume || !s.volumeMa.length || range.to < range.from) return [];
    const bars = this.store.bars;
    return s.volumeMa.map((m, k) => {
      const values = new Float64Array(range.to - range.from + 1).fill(NaN);
      const start = Math.max(0, range.from - m.period + 1);
      let sum = 0;
      for (let i = start; i <= range.to; i++) {
        sum += bars[i]!.volume ?? 0;
        if (i - m.period >= start) sum -= bars[i - m.period]!.volume ?? 0;
        if (i >= range.from && i >= m.period - 1) values[i - range.from] = sum / m.period;
      }
      return { color: this.volumeMaColor(m.color, k), values };
    });
  }

  setSettings(patch: Partial<ChartSettings>): void {
    // 가격 축 비율 고정 turned on: the ratio is taken from the view as it is now.
    if (patch.lockRatio !== undefined && patch.lockRatio !== this.settingsValue.lockRatio) this.priceBarRatio = null;
    // The old 부드러운 스크롤·확대 switch: both of what it became.
    if (patch.smoothScroll !== undefined) patch = { zoomAnimation: patch.smoothScroll, scrollInertia: patch.smoothScroll, ...patch };
    if (patch.volumeMa !== undefined) patch = { ...patch, volumeMa: volumeMaOf(patch.volumeMa) };
    this.settingsValue = { ...this.settingsValue, ...patch };
    this.invalidate();
    this.emitter.emit('settingsChange', this.settings);
    this.stateChanged();
  }

  /** Serializable snapshot of the layout. Pair with `load()`; see `stateChange` for autosave. */
  save(): ChartState {
    const drawings: Record<string, Drawing[]> = Object.fromEntries(this.drawingsBySymbol);
    drawings[this.symbol?.symbol ?? ''] = this.getDrawings();
    return {
      version: 1,
      // A symbol still loading is the one this chart is on (see `requested`).
      symbol: this.requested?.symbol ?? this.symbol?.symbol ?? null,
      resolution: this.requested?.resolution ?? this.resolution,
      chartType: this.chartType,
      settings: this.settings,
      indicators: this.getIndicators(),
      drawings: JSON.parse(JSON.stringify(drawings)) as Record<string, Drawing[]>,
      view: { barSpacing: this.timeScale.barSpacing, rightOffset: this.timeScale.rightOffset },
      compares: [...this.compares.keys()],
      paneWeights: Object.fromEntries(this.paneWeights),
      volumeSlot: this.volumeSlot,
      defaultsRev: CHART_DEFAULTS_REV,
    };
  }

  /**
   * Restores a layout from `save()` (or JSON from storage — it's validated). Loads the saved
   * symbol/interval through the datafeed first unless `{ symbol: false }`.
   */
  async load(input: ChartState | unknown, options: { symbol?: boolean } = {}): Promise<void> {
    const state = parseChartState(input);
    // Replace every symbol's drawings with the saved ones, starting with the current symbol, so
    // a following symbol switch parks the *saved* set rather than what was on screen before.
    this.drawingsBySymbol.clear();
    for (const [symbol, list] of Object.entries(state.drawings)) this.drawingsBySymbol.set(symbol, list);
    this.restoreDrawingsFor(this.symbol?.symbol ?? '');
    const wantSymbol = options.symbol !== false && this.datafeed && state.symbol;
    // Compared with what's loading, if anything: otherwise a slower earlier request would land
    // after this load and take the chart back to its symbol.
    const target = this.requested ?? { symbol: this.symbol?.symbol, resolution: this.resolution };
    if (wantSymbol && (state.symbol !== target.symbol || state.resolution !== target.resolution)) {
      await this.setSymbol(state.symbol!, state.resolution ?? this.resolution ?? '1D');
    }
    this.settingsValue = state.settings;
    this.emitter.emit('settingsChange', this.settings);
    this.setChartType(state.chartType);
    this.setIndicators(state.indicators);
    this.timeScale.barSpacing = state.view.barSpacing;
    this.timeScale.rightOffset = state.view.rightOffset;
    this.timeScale.clamp();
    this.paneWeights.clear();
    this.maximized = null;
    for (const [id, w] of Object.entries(state.paneWeights ?? {})) if (w > 0) this.paneWeights.set(id, w);
    this.volumeSlot = state.volumeSlot ?? 0;
    const compares = state.compares ?? [];
    for (const symbol of [...this.compares.keys()]) if (!compares.includes(symbol)) this.removeCompare(symbol);
    if (this.datafeed) for (const symbol of compares) void this.addCompare(symbol);
    this.resetHistory();
    this.invalidate();
    this.stateChanged();
  }

  /** Swaps the active drawing set to `symbol`'s. */
  private restoreDrawingsFor(symbol: string): void {
    const list = this.drawingsBySymbol.get(symbol) ?? [];
    this.drawingsBySymbol.delete(symbol);
    this.drawings.set(list);
    // Undo history belongs to one symbol's drawings.
    this.resetHistory();
  }

  private stateChanged(): void {
    if (this.stateQueued) return;
    this.stateQueued = true;
    queueMicrotask(() => {
      this.stateQueued = false;
      if (!this.destroyed) this.emitter.emit('stateChange', undefined);
    });
  }

  // ── Drawings ───────────────────────────────────────────────────────

  /** Arms a drawing tool (null = cursor). It disarms itself after one drawing is placed. */
  setDrawingTool(tool: DrawingType | null): void {
    this.drawings.setTool(tool);
  }

  get drawingTool(): DrawingType | null {
    return this.drawings.tool;
  }

  /** How the pointer looks over the chart: 'cross' (default), 'dot', 'arrow', 'demo' or 'eraser'. */
  setCursorMode(mode: CursorMode): void {
    if (mode === this.cursor) return;
    this.cursor = mode;
    this.invalidate(false);
    this.emitter.emit('cursorModeChange', mode);
  }

  get cursorMode(): CursorMode {
    return this.cursor;
  }

  /** Hides every drawing (not drawn, not clickable) or shows them again. Arming a tool shows them. */
  setDrawingsHidden(hidden: boolean): void {
    this.drawings.setHiddenAll(hidden);
  }

  get drawingsHidden(): boolean {
    return this.drawings.hiddenAll;
  }

  /** 연속 그리기: the armed tool stays armed after each drawing (Esc or the cursor drops it). */
  setKeepDrawingTool(on: boolean): void {
    if (on === this.drawings.keepTool) return;
    this.drawings.keepTool = on;
    this.emitter.emit('keepDrawingToolChange', on);
  }

  get keepDrawingTool(): boolean {
    return this.drawings.keepTool;
  }

  /** Each tool's last color / line / text style; new drawings of a tool start with it. */
  getDrawingDefaults(): DrawingDefaults {
    return JSON.parse(JSON.stringify(this.drawings.defaults)) as DrawingDefaults;
  }

  /** Restores them (e.g. from storage). Doesn't fire drawingDefaultsChange. */
  setDrawingDefaults(defaults: DrawingDefaults): void {
    this.drawings.defaults = JSON.parse(JSON.stringify(defaults ?? {})) as DrawingDefaults;
  }

  /** Magnet on (strong: every point to the nearest open/high/low/close) or off. See `setMagnetMode` for the weak one. */
  setMagnet(on: boolean): void {
    this.setMagnetMode(on ? 'strong' : 'off');
  }

  /** 자석: off, weak (snaps only when an open/high/low/close is within a few px) or strong. */
  setMagnetMode(mode: MagnetMode): void {
    if (mode !== 'off' && mode !== 'weak' && mode !== 'strong') return;
    if (mode === this.magnet) return;
    const wasOn = this.magnet !== 'off';
    this.magnet = mode;
    this.emitter.emit('magnetModeChange', mode);
    if (wasOn !== (mode !== 'off')) this.emitter.emit('magnetChange', mode !== 'off');
  }

  get magnetEnabled(): boolean {
    return this.magnet !== 'off';
  }

  get magnetMode(): MagnetMode {
    return this.magnet;
  }

  getDrawings(): Drawing[] {
    return this.drawings.drawings.map((d) => ({ ...d, points: d.points.map((p) => ({ ...p })) }));
  }

  /** Restores drawings (e.g. from storage). */
  setDrawings(drawings: readonly Drawing[]): void {
    this.drawings.set(drawings);
  }

  /** Changes a drawing (one undo step). `color: null` drops its own color (the tool's default again). */
  updateDrawing(id: string, patch: DrawingPatch): void {
    this.drawings.update(id, patch);
  }

  /** Adds a drawing (e.g. a horizontal line at a price) and selects it. Returns its id. */
  addDrawing(drawing: Omit<Drawing, 'id'>): string {
    const id = `d_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    this.drawings.set([...this.drawings.drawings, { ...drawing, id, points: drawing.points.map((p) => ({ ...p })) }]);
    this.drawings.select(id);
    return id;
  }

  removeDrawing(id: string): void {
    this.drawings.remove(id);
  }

  /**
   * 수평 맞추기 (TradingView's Shift on a trend line): the line being drawn keeps its second point at
   * the first one's price; with none, the selected line's second point goes there. For an app's own
   * key (no key does it by itself). False: no two-point line to level.
   */
  levelDrawing(): boolean {
    return this.drawings.level();
  }

  /** 복사: keeps the drawing to paste (here, in another chart, on another symbol). False if there's no such drawing. */
  copyDrawing(id: string): boolean {
    const d = this.drawings.drawings.find((x) => x.id === id);
    if (!d) return false;
    const { locked: _unlocked, ...style } = d.style ?? {};
    clipboard = {
      type: d.type,
      points: d.points.map((p) => ({ ...p })),
      ...(d.color ? { color: d.color } : {}),
      ...(Object.keys(style).length ? { style: JSON.parse(JSON.stringify(style)) as typeof style } : {}),
      // On a pane below the candles: pasted on that pane (or one of its type).
      ...(d.pane ? { pane: d.pane, ...(d.paneType ? { paneType: d.paneType } : {}) } : {}),
    };
    try {
      globalThis.localStorage?.setItem(CLIPBOARD_KEY, JSON.stringify(clipboard));
    } catch {
      /* private mode: kept for this page only */
    }
    return true;
  }

  /** A copied drawing this chart can draw (for enabling 붙여넣기). */
  canPasteDrawing(): boolean {
    const c = readClipboard();
    return !!c && this.drawings.registry.has(c.type as DrawingType);
  }

  /** 붙여넣기: the copied drawing again, where it was (same times and prices), selected. Its id, or null with none. */
  pasteDrawing(): string | null {
    const c = readClipboard();
    if (!c || !this.canPasteDrawing()) return null;
    return this.addDrawing({ ...c, points: c.points.map((p) => ({ ...p })), ...(c.style ? { style: JSON.parse(JSON.stringify(c.style)) as typeof c.style } : {}) });
  }

  /** 순서: brings a drawing to the front, one place forward / backward, or to the back. False when it can't go further. */
  moveDrawing(id: string, where: DrawingOrder): boolean {
    return this.drawings.reorder(id, where);
  }

  /** Whether `moveDrawing(id, where)` would move it (for enabling the menu's items). */
  canMoveDrawing(id: string, where: DrawingOrder): boolean {
    return this.drawings.canReorder(id, where);
  }

  clearDrawings(): void {
    this.drawings.clear();
  }

  /**
   * Opens a text drawing's field (as if it were clicked again): `drawingTextEdit` is emitted at its
   * last point. Nothing happens for drawings without text or locked ones.
   */
  editDrawingText(id: string): void {
    if (!this.drawings.textEditable(id)) return;
    this.drawings.select(id);
    this.requestTextEdit(id);
  }

  private requestTextEdit(id: string): void {
    const d = this.drawings.drawings.find((x) => x.id === id);
    const last = d?.points[d.points.length - 1];
    if (!d || !last) return;
    const pane = this.drawingPaneFrame(d);
    const c = pane && this.coordsOf(pane.id);
    if (!pane || !c) return;
    const x = Math.max(8, Math.min(c.plotWidth - 8, c.timeToX(last.time)));
    const y = pane.top + Math.max(8, Math.min(pane.height - 8, c.priceToY(last.price)));
    this.emitTextEdit(id, x, y);
  }

  /** `drawingTextEdit`, with the drawing's own place for the field when it has one. */
  private emitTextEdit(id: string, x: number, y: number): void {
    const d = this.drawings.drawings.find((x) => x.id === id);
    const pane = d && this.drawingPaneFrame(d);
    const c = pane && this.coordsOf(pane.id);
    const field = c ? this.drawings.textField(c, id) : null;
    this.emitter.emit('drawingTextEdit', field && pane ? { id, x, y, field: { ...field, y: field.y + pane.top } } : { id, x, y });
  }

  get selectedDrawing(): Drawing | null {
    return this.drawings.selected;
  }

  selectDrawing(id: string | null): void {
    this.drawings.select(id);
  }

  // ── Indicators ─────────────────────────────────────────────────────

  /** Adds an indicator (overlays draw on the candles, others get their own pane). Returns its id. */
  addIndicator(type: IndicatorType, params?: IndicatorParams): string {
    // 기본값으로 저장 of this type: its inputs (unless given), looks and 보임.
    const saved = savedIndicatorDefaults(type);
    const id = this.indicators.add(type, params ?? saved?.params);
    if (saved) {
      const patch: IndicatorPatch = {};
      if (saved.styles) patch.styles = saved.styles;
      if (saved.display) patch.display = saved.display;
      if (saved.timeframe) patch.timeframe = saved.timeframe;
      if (saved.waitClose === false) patch.waitClose = false;
      this.indicators.update(id, patch);
    }
    this.indicatorsChanged();
    return id;
  }

  /** What a new indicator of this type starts with (기본값으로 저장), or null: its own defaults. */
  indicatorDefaults(type: IndicatorType): IndicatorDefaults | null {
    return savedIndicatorDefaults(type);
  }

  /** 기본값으로 저장 (an indicator's current settings) — or null: back to the type's own defaults. */
  saveIndicatorDefaults(type: IndicatorType, defaults: IndicatorDefaults | null): void {
    saveIndicatorDefaults(type, defaults);
  }

  /**
   * 지표 위에 지표: adds `type` (one whose definition says `onIndicator`: MA, EMA, BB…) over
   * indicator `parent`'s series `key` (default: its first line). Drawn where the parent is.
   * Returns its id, or null when it can't go there.
   */
  addIndicatorOn(parent: string, type: IndicatorType, params?: IndicatorParams, key?: string): string | null {
    const id = this.indicators.addOn(type, params, { id: parent, ...(key ? { key } : {}) });
    if (id) this.indicatorsChanged();
    return id;
  }

  /** Types that can go on another indicator (for an "add on this" menu). */
  indicatorsOnIndicator(): IndicatorDefinition[] {
    return [...this.indicators.registry.values()].filter((d) => d.onIndicator && !d.hidden);
  }

  removeIndicator(id: string): void {
    if (!this.indicators.remove(id)) return;
    this.indicatorScales.delete(id);
    this.paneWeights.delete(id);
    this.indicatorsChanged();
  }

  /** Changes params, per-series styles (color/width/visible) and/or overall visibility. */
  updateIndicator(id: string, patch: IndicatorPatch): void {
    if (this.indicators.update(id, patch)) this.indicatorsChanged();
  }

  /**
   * Moves an indicator one place up (-1) or down (+1). Overlays change their order in the legend
   * (and which draws on top). Panes — pane indicators and the volume pane, `id` 'volume' — swap
   * places with the pane next to them, so 거래량 can go below RSI and back. Returns false when it
   * can't go further that way.
   */
  moveIndicator(id: string, by: -1 | 1): boolean {
    if (id !== 'volume' && this.indicators.overlays.some((c) => c.id === id)) {
      if (!this.indicators.move(id, by)) return false;
      this.indicatorsChanged();
      return true;
    }
    const order = this.paneOrder();
    const i = order.indexOf(id);
    const other = order[i + by];
    if (i < 0 || other === undefined) return false;
    // Swapping with the volume pane moves it, not the list; otherwise the list changes.
    if (id === 'volume') this.volumeSlot = Math.max(0, Math.min(this.indicators.panes.length, this.volumeSlotOf(order) + by));
    else if (other === 'volume') this.volumeSlot = Math.max(0, this.volumeSlotOf(order) - by);
    else this.indicators.move(id, by);
    this.indicatorsChanged();
    return true;
  }

  /** Whether `moveIndicator(id, by)` would move it (for enabling ↑ / ↓ buttons). */
  canMoveIndicator(id: string, by: -1 | 1): boolean {
    if (id !== 'volume' && this.indicators.overlays.some((c) => c.id === id)) return this.indicators.canMove(id, by);
    const i = this.paneOrder().indexOf(id);
    return i >= 0 && this.paneOrder()[i + by] !== undefined;
  }

  /** The panes under the price pane, top to bottom: pane indicator ids, and 'volume' where it sits. */
  private paneOrder(): string[] {
    const ids = this.indicators.panes.map((c) => c.id);
    if (!this.settingsValue.volume) return ids;
    const slot = Math.min(this.volumeSlot, ids.length);
    return [...ids.slice(0, slot), 'volume', ...ids.slice(slot)];
  }

  private volumeSlotOf(order: string[]): number {
    return Math.max(0, order.indexOf('volume'));
  }

  setIndicatorVisible(id: string, visible: boolean): void {
    this.updateIndicator(id, { visible });
  }

  /** 차트 위 컨트롤: one of an indicator's legend controls set (IndicatorDefinition.controls). */
  setIndicatorControl(id: string, key: string, value: string | number | boolean): void {
    const cfg = this.indicators.list.find((c) => c.id === id);
    const def = cfg && this.indicators.registry.get(cfg.type);
    if (!cfg || !def?.setControl) return;
    this.updateIndicator(id, { params: def.setControl(cfg.params, key, value) });
  }

  /**
   * 위치 옮기기: an indicator onto the candles ('main') or into a pane of its own ('pane') —
   * RSI over the price, a moving average below it — with what sits on it. Over the candles,
   * `scale` says which scale (default: the price scale for types drawn there, its own for one
   * moved from a pane). Only an indicator that isn't on another.
   */
  setIndicatorPlacement(id: string, placement: IndicatorPlacement, scale?: IndicatorScale): void {
    const cfg = this.indicators.list.find((c) => c.id === id);
    if (!cfg || cfg.on) return;
    this.updateIndicator(id, { placement, ...(scale ? { scale } : {}) });
  }

  getIndicators(): IndicatorConfig[] {
    return this.indicators.snapshot();
  }

  /** Restores indicators (e.g. from storage). */
  setIndicators(configs: readonly IndicatorConfig[]): void {
    this.indicators.set(configs);
    this.indicatorScales.clear();
    this.indicatorsChanged();
  }

  /** Formatted indicator values at a bar index (default: the last bar), for legends. */
  indicatorLegend(index = this.store.length - 1): IndicatorLegendItem[] {
    return this.indicators.list.map((cfg) => {
      const def = this.indicators.def(cfg.type);
      const output = this.indicators.output(cfg, this.store.bars, this.dataVersion);
      const parent = this.indicators.parentOf(cfg);
      // An overlay's own precision; on an indicator, the parent's (an MA over RSI reads like RSI).
      const precision = output.precision ?? (parent ? this.indicators.output(parent, this.store.bars, this.dataVersion).precision : null) ?? this.pricePrecision;
      const parentTitle = parent ? this.indicators.def(parent.type).title(parent.params) : '';
      const d = cfg.display ?? {};
      // 상태 표시줄의 입력값 off: the name alone ("RSI", not "RSI 14").
      const own = d.statusInputs === false ? def.title(cfg.params).split(' ')[0]! : def.title(cfg.params);
      const tf = this.timeframeActive(cfg) ? ` · ${resolutionLabel(cfg.timeframe!, this.locale)}` : '';
      const offInterval = !shownOnInterval(d.intervals, this.resolution);
      return {
        id: cfg.id,
        type: cfg.type,
        title: (parent ? `${own} (${parentTitle.split(' ')[0]})` : own) + tf,
        overlay: this.indicators.isOverlay(cfg),
        ...(parent ? { parent: parent.id } : {}),
        hostable: !cfg.on,
        placement: this.indicators.isOverlay(cfg) ? 'main' : 'pane',
        scale: this.scaleOf(cfg),
        ...(() => {
          const controls = def.controls?.(cfg.params) ?? [];
          return controls.length ? { controls } : {};
        })(),
        visible: cfg.visible !== false,
        ...(offInterval ? { offInterval } : {}),
        values: (d.statusValues === false || offInterval ? [] : output.series.filter((series) => series.visible)).map((series) => {
          const v = series.values[index - (series.shift ?? 0)];
          return {
            key: series.key,
            label: series.label,
            value: v === undefined || Number.isNaN(v) ? '—' : formatPrice(v, precision),
            color: this.legendColor(series, index - (series.shift ?? 0), v),
          };
        }),
      };
    });
  }

/** A series' color at a bar, for the legend: its own color there, histograms by sign, 'up' / 'down' resolved. */
  private legendColor(series: IndicatorSeries, i: number, v: number | undefined): string {
    const own = series.colors ? series.colors.palette[series.colors.index[i] ?? 255] : undefined;
    const color = own ?? (series.kind === 'histogram' ? (v !== undefined && v < 0 ? 'down' : 'up') : series.color);
    return resolveIndicatorColor(color, this.theme.up, this.theme.down, (c) => c);
  }

  private indicatorsChanged(): void {
    this.invalidate();
    this.emitter.emit('indicatorsChange', this.getIndicators());
    this.stateChanged();
    this.recordHistory();
  }

  /** The most bars any indicator on the chart needs behind a value (IndicatorDefinition.lookback). */
  private indicatorLookback(): number {
    let most = 0;
    for (const cfg of this.indicators.list) {
      if (cfg.visible === false) continue;
      // On another interval: its history is that interval's, fetched on its own.
      if (this.timeframeActive(cfg)) continue;
      const own = this.indicators.registry.get(cfg.type)?.lookback?.(cfg.params) ?? 0;
      // On an indicator: what that one needs, then this one's own on top.
      const parent = this.indicators.parentOf(cfg);
      const n = own + (parent ? (this.indicators.registry.get(parent.type)?.lookback?.(parent.params) ?? 0) : 0);
      if (Number.isFinite(n) && n > most) most = n;
    }
    return Math.min(MAX_INDICATOR_LOOKBACK, most);
  }

  /** Built-in and custom indicators this chart can add. */
  indicatorDefinitions(): IndicatorDefinition[] {
    return [...this.indicators.registry.values()];
  }

  indicatorDefinition(type: IndicatorType): IndicatorDefinition | undefined {
    return this.indicators.registry.get(type);
  }

  /** Built-in and custom drawing tools, in drawing-bar order. */
  drawingDefinitions(): DrawingDefinition[] {
    return [...this.drawings.registry.values()];
  }

  // ── Pane sizes ─────────────────────────────────────────────────────

  /**
   * Moves the border above pane `index` (1 = between the price pane and the next one) by `dy` px.
   * The two neighbouring panes trade height; the rest keep theirs. Users do this by dragging.
   */
  resizePane(index: number, dy: number): void {
    const panes = this.frame?.panes;
    const above = panes?.[index - 1];
    const below = panes?.[index];
    if (!panes || !above || !below || !this.frame) return;
    const pair = above.height + below.height;
    const top = Math.min(pair - MIN_PANE_HEIGHT, Math.max(MIN_PANE_HEIGHT, above.height + dy));
    // Weights on the current scale, so panes added later still get their default share.
    const unit = this.paneWeightTotal / Math.max(1, this.frame.panesHeight);
    // Dragging a border while a pane is big keeps the heights as they are now.
    this.maximized = null;
    for (const p of panes) this.paneWeights.set(p.id, p.height * unit);
    this.paneWeights.set(above.id, top * unit);
    this.paneWeights.set(below.id, (pair - top) * unit);
    this.invalidate();
    this.stateChanged();
  }

  /** Back to the default pane heights. */
  resetPaneSizes(): void {
    if (this.paneWeights.size === 0 && this.maximized === null) return;
    this.paneWeights.clear();
    this.maximized = null;
    this.invalidate();
    this.stateChanged();
  }

  /**
   * Shows a lower pane (an indicator's, or volume) full screen: it takes all the panes' height,
   * the price pane and the others are hidden (the time axis stays). `null` puts them back. For a
   * look only: not saved, not undone.
   */
  maximizePane(pane: PaneId | null): void {
    const next = pane === 'main' ? null : pane;
    if (next === this.maximized) return;
    this.maximized = next;
    this.invalidate();
  }

  /** The lower pane shown full screen now (maximizePane), or null. */
  get maximizedPane(): PaneId | null {
    return this.maximized;
  }

  // ── Undo / redo ────────────────────────────────────────────────────

  get canUndo(): boolean {
    return this.history.undo.length > 0;
  }

  get canRedo(): boolean {
    return this.history.redo.length > 0;
  }

  /** Reverts the last drawing or indicator change. */
  undo(): void {
    const previous = this.history.undo.pop();
    if (previous === undefined) return;
    this.history.redo.push(this.history.current);
    this.applyHistory(previous);
  }

  redo(): void {
    const next = this.history.redo.pop();
    if (next === undefined) return;
    this.history.undo.push(this.history.current);
    this.applyHistory(next);
  }

  private historySnapshot(): string {
    return JSON.stringify([this.drawings.drawings, this.indicators.list, this.volumeSlot]);
  }

  private recordHistory(): void {
    const h = this.history;
    if (h.applying) return;
    const next = this.historySnapshot();
    if (next === h.current) return;
    h.undo.push(h.current);
    if (h.undo.length > HISTORY_LIMIT) h.undo.shift();
    h.redo = [];
    h.current = next;
    this.emitHistory();
  }

  private resetHistory(): void {
    this.history.undo = [];
    this.history.redo = [];
    this.history.current = this.historySnapshot();
    this.emitHistory();
  }

  private applyHistory(snapshot: string): void {
    const [drawings, indicators, volumeSlot] = JSON.parse(snapshot) as [Drawing[], IndicatorConfig[], number | undefined];
    this.history.applying = true;
    try {
      this.volumeSlot = volumeSlot ?? 0;
      this.drawings.set(drawings);
      this.setIndicators(indicators);
    } finally {
      this.history.applying = false;
    }
    this.history.current = snapshot;
    this.emitHistory();
  }

  private emitHistory(): void {
    this.emitter.emit('historyChange', { canUndo: this.canUndo, canRedo: this.canRedo });
  }

  // ── Compare ────────────────────────────────────────────────────────

  /**
   * Overlays another symbol's closes as a line, rebased to the first visible bar. The price
   * axis switches to % while any symbol is compared. Needs the `datafeed` option.
   */
  async addCompare(symbol: string): Promise<void> {
    if (!this.datafeed) throw new Error('funnest-charts: addCompare() requires the `datafeed` option');
    if (this.compares.has(symbol) || this.compares.size >= MAX_COMPARES || symbol === this.symbol?.symbol) return;
    const used = new Set([...this.compares.values()].map((e) => e.color));
    const entry: CompareEntry = {
      symbol,
      info: null,
      store: new BarStore(),
      color: COMPARE_COLORS.find((c) => !used.has(c)) ?? COMPARE_COLORS[0]!,
      unsubscribe: null,
      resolution: null,
      loadingOlder: false,
      noMoreOlder: false,
      aligned: null,
    };
    this.compares.set(symbol, entry);
    this.comparesChanged();
    await this.reloadCompare(entry);
  }

  removeCompare(symbol: string): void {
    const entry = this.compares.get(symbol);
    if (!entry) return;
    entry.unsubscribe?.();
    this.compares.delete(symbol);
    this.comparesChanged();
  }

  getCompares(): CompareInfo[] {
    return [...this.compares.values()].map((e) => ({
      symbol: e.symbol,
      name: e.info?.name ?? e.symbol,
      color: e.color,
      ready: e.store.length > 0,
    }));
  }

  /** Each compared symbol's % change from the first visible bar, at `index` (default: the last bar). */
  compareLegend(index = this.store.length - 1): (CompareInfo & { value: string })[] {
    return this.getCompares().map((info) => {
      const values = this.alignedCompare(this.compares.get(info.symbol)!);
      const base = firstFinite(values, this.percentBaseIndex);
      const v = values[index];
      return { ...info, value: v === undefined || Number.isNaN(v) || !base ? '—' : formatPercent((v / base - 1) * 100, 2) };
    });
  }

  private comparesChanged(): void {
    this.compareVersion++;
    this.invalidate();
    this.emitter.emit('comparesChange', this.getCompares());
    this.stateChanged();
  }

  /** (Re)loads a compared symbol's bars at the current resolution, back to the main series' first bar. */
  private async reloadCompare(entry: CompareEntry): Promise<void> {
    const feed = this.datafeed;
    const resolution = this.resolution;
    if (!feed || !resolution) return;
    const token = this.loadToken;
    const current = () => this.compares.get(entry.symbol) === entry && token === this.loadToken;
    entry.unsubscribe?.();
    entry.unsubscribe = null;
    // A page still loading for the previous interval is dropped when it lands (its token is
    // old); this load pages afresh.
    entry.loadingOlder = false;
    entry.noMoreOlder = false;
    try {
      const info = entry.info ?? (await feed.resolveSymbol(entry.symbol));
      if (!current()) return;
      entry.info = info;
      // The nearest interval it has: a 3분 BTC chart compares a stock at 1분 or 5분 rather than not at all.
      const own = fallbackResolution(resolution, info.supportedResolutions);
      entry.resolution = own;
      const to = Date.now();
      const from = this.store.first()?.time ?? to - resolutionToMs(resolution) * this.historyBatchSize;
      const result = await feed.getBars(info, own, {
        from,
        to,
        countBack: Math.max(this.historyBatchSize, this.store.length + 1),
      });
      if (!current()) return;
      entry.store.set(result.bars);
      entry.noMoreOlder = result.noMoreData;
      entry.unsubscribe = feed.subscribeBars(
        info,
        own,
        (bar) => {
          if (!current()) return;
          entry.store.upsert(bar);
          this.compareVersion++;
          this.invalidate();
        },
        // The feed lost bars (a reconnect after a gap): load them again rather than leave a hole.
        () => {
          if (current()) void this.reloadCompare(entry);
        },
      );
      this.comparesChanged();
      void this.loadOlderCompare(entry);
    } catch (error) {
      if (!current()) return;
      this.removeCompare(entry.symbol);
      this.emitter.emit('error', error);
    }
  }

  /** Pages a compared symbol's history back until it covers the main series' first bar. */
  private async loadOlderCompare(entry: CompareEntry): Promise<void> {
    const feed = this.datafeed;
    const first = entry.store.first();
    const mainFirst = this.store.first();
    const resolution = entry.resolution ?? this.resolution;
    if (!feed || !entry.info || !resolution || !first || !mainFirst) return;
    if (entry.loadingOlder || entry.noMoreOlder || first.time <= mainFirst.time) return;
    const token = this.loadToken;
    entry.loadingOlder = true;
    try {
      const to = first.time - 1;
      const result = await feed.getBars(entry.info, resolution, { from: mainFirst.time, to, countBack: this.historyBatchSize });
      if (this.compares.get(entry.symbol) !== entry || token !== this.loadToken) return;
      const before = entry.store.first()?.time;
      entry.store.prepend(result.bars);
      // No older bar came (or the source says so): nothing more to page.
      entry.noMoreOlder = result.noMoreData || result.bars.length === 0 || entry.store.first()?.time === before;
      this.compareVersion++;
      this.invalidate();
    } catch (error) {
      entry.noMoreOlder = true;
      this.emitter.emit('error', error);
    } finally {
      entry.loadingOlder = false;
    }
    // A page of the compared symbol may cover less time than the chart (a coin's 24 hourly bars
    // a day next to a stock's 7): keep paging until it reaches the chart's first bar.
    if (this.compares.get(entry.symbol) === entry && token === this.loadToken) void this.loadOlderCompare(entry);
  }

  /** Compare closes at each main bar (the compare bar at or before its time). */
  private alignedCompare(entry: CompareEntry): Float64Array {
    const key = `${this.dataVersion}:${this.compareVersion}`;
    if (entry.aligned?.key === key) return entry.aligned.values;
    // Daily and longer: by trading date (markets start their days at different instants).
    const byDate = !!this.resolution && !isIntradayResolution(this.resolution);
    const values = alignCloses(
      this.store.bars.map((b) => b.time),
      entry.store.bars,
      byDate,
    );
    entry.aligned = { key, values };
    return values;
  }

  /** Compare lines in main-price space, each rebased so its first visible value sits on the main close there. */
  private compareOverlays(baseIndex: number): IndicatorOutput[] {
    const mainBase = this.store.bars[baseIndex]?.close;
    if (mainBase === undefined) return [];
    const out: IndicatorOutput[] = [];
    for (const entry of this.compares.values()) {
      if (entry.store.length === 0) continue;
      const aligned = this.alignedCompare(entry);
      const base = firstFinite(aligned, baseIndex);
      if (!base) continue;
      out.push({
        series: [
          {
            key: entry.symbol,
            label: entry.info?.name ?? entry.symbol,
            values: aligned.map((v) => (mainBase * v) / base),
            color: entry.color,
            width: 2,
            visible: true,
            kind: 'line',
          },
        ],
        precision: null,
      });
    }
    return out;
  }

  // ── Replay ─────────────────────────────────────────────────────────

  get replay(): ReplayStatus {
    const r = this.replayState;
    return {
      selecting: this.replaySelecting,
      active: r !== null,
      playing: r?.timer != null,
      remaining: r?.future.length ?? 0,
      interval: r?.interval ?? 1000,
      update: this.replayUpdate,
      supported: !NO_REPLAY.includes(this.chartType),
      until: r?.until ?? null,
      atEnd: !!r && r.until !== null && this.replayShown === 0 && (r.future[0]?.time ?? Infinity) > r.until,
    };
  }

  /** Arms start picking: the next click on the chart starts a replay from that bar. Esc cancels. */
  setReplaySelecting(on: boolean): void {
    if (on === this.replaySelecting) return;
    if (on && NO_REPLAY.includes(this.chartType)) return;
    if (on && this.drawings.tool) this.drawings.setTool(null);
    this.replaySelecting = on;
    this.invalidate(false);
    this.emitReplay();
  }

  /**
   * Hides every bar after `time` (UTC ms); reveal them with replayStep/replayPlay. `until`: a
   * range's end — playing stops by itself at the bar there (stepping on still works).
   */
  startReplay(time: number, until: number | null = null): void {
    if (NO_REPLAY.includes(this.chartType)) return;
    const shown = [...this.store.bars];
    if (this.replayState && this.replayShown > 0 && shown.at(-1)?.time === this.replayState.future[0]?.time) shown.pop();
    const all = this.replayState ? [...shown, ...this.replayState.future] : shown;
    this.replayShown = 0;
    let cut = -1;
    while (cut + 1 < all.length && all[cut + 1]!.time <= time) cut++;
    // Keep at least one bar visible and one to replay.
    cut = Math.max(0, cut);
    if (cut >= all.length - 1) return;
    const interval = this.replayState?.interval ?? 1000;
    this.stopReplayTimer();
    this.replaySelecting = false;
    this.replayState = { future: all.slice(cut + 1), timer: null, interval, until: until !== null && until > time ? until : null };
    this.store.set(all.slice(0, cut + 1));
    this.timeScale.barCount = this.store.length;
    this.timeScale.rightOffset = Math.max(this.timeScale.options.rightOffset, 10);
    this.timeScale.clamp();
    this.fitPrice();
    this.dataVersion++;
    this.invalidate();
    // With an update interval: the first bars' pieces, asked before the first step.
    const next = this.replayState.future[0];
    if (this.replayUpdate && next) this.replayPiecesOf(next);
    this.emitReplay();
  }

  /** 날짜 선택: a replay from `time` (UTC ms), older history loaded first when it's before the first bar. */
  async startReplayAt(time: number, until: number | null = null): Promise<void> {
    if (NO_REPLAY.includes(this.chartType)) return;
    await this.loadHistoryUntil(time);
    this.startReplay(time, until);
  }

  /**
   * 무작위 봉 (TradingView's random bar): a replay from a bar picked at random — over up to
   * RANDOM_POOL bars of history (read first when fewer are loaded), keeping RANDOM_BEFORE bars before
   * it to see and RANDOM_AFTER after it to play. Again while replaying: another one. Resolves with the
   * bar's time, or null when there are too few bars.
   */
  async startReplayRandom(random: () => number = Math.random): Promise<number | null> {
    if (NO_REPLAY.includes(this.chartType)) return null;
    const step = this.resolution ? resolutionToMs(this.resolution) : 0;
    const first = this.store.first();
    const have = this.store.length + (this.replayState?.future.length ?? 0);
    if (first && step > 0 && have < RANDOM_POOL) await this.loadHistoryUntil(first.time - (RANDOM_POOL - have) * step, 10);
    // Every bar there is: those shown and, while replaying, those still hidden.
    const times = [...new Set([...this.store.bars.map((b) => b.time), ...(this.replayState?.future.map((b) => b.time) ?? [])])].sort((a, b) => a - b);
    const n = times.length;
    if (n < 3) return null;
    let lo = Math.min(RANDOM_BEFORE, Math.floor(n * 0.1));
    let hi = n - 1 - Math.max(1, Math.min(RANDOM_AFTER, Math.floor(n * 0.1)));
    if (hi < lo) [lo, hi] = [0, n - 2];
    const time = times[lo + Math.floor(random() * (hi - lo + 1))]!;
    this.startReplay(time);
    return this.replayState ? time : null;
  }

  /** Reveals the next `count` hidden bars. */
  replayStep(count = 1): void {
    const r = this.replayState;
    if (!r) return;
    for (let k = 0; k < count && r.future.length > 0; k++) {
      const next = r.future[0]!;
      const pieces = this.replayPiecesOf(next);
      // Its pieces still on their way: wait (a playing replay tries again next tick).
      if (pieces === 'loading') break;
      if (pieces && this.replayShown + 1 < pieces.length) {
        this.replayShown++;
        const part = pieces.slice(0, this.replayShown);
        const result = this.store.upsert({
          time: next.time,
          open: part[0]!.open,
          high: Math.max(...part.map((b) => b.high)),
          low: Math.min(...part.map((b) => b.low)),
          close: part[part.length - 1]!.close,
          volume: part.reduce((sum, b) => sum + (b.volume ?? 0), 0),
        });
        if (result === 'append' && this.timeScale.rightOffset < 0) this.timeScale.rightOffset -= 1;
        continue;
      }
      const appended = this.replayShown === 0;
      this.replayShown = 0;
      this.replayPieces.delete(next.time);
      this.store.upsert(r.future.shift()!);
      if (appended && this.timeScale.rightOffset < 0) this.timeScale.rightOffset -= 1;
    }
    this.timeScale.barCount = this.store.length;
    this.dataVersion++;
    // The range's end reached — the next bar would be past it — or nothing left: playing stops there.
    if (r.future.length === 0 || (r.until !== null && this.replayShown === 0 && (r.future[0]?.time ?? Infinity) > r.until)) this.stopReplayTimer();
    this.invalidate();
    this.emitReplay();
  }

  /** Plays one bar every `interval` ms (default: the last speed used, initially 1000). */
  replayPlay(interval?: number): void {
    const r = this.replayState;
    if (!r || r.future.length === 0) return;
    if (interval !== undefined) r.interval = Math.max(16, interval);
    if (r.timer) clearInterval(r.timer);
    r.timer = setInterval(() => this.replayStep(), r.interval);
    this.emitReplay();
  }

  /** Changes the playback speed (ms per bar), also while playing. */
  setReplayInterval(interval: number): void {
    const r = this.replayState;
    if (!r) return;
    r.interval = Math.max(16, interval);
    if (r.timer) {
      clearInterval(r.timer);
      r.timer = setInterval(() => this.replayStep(), r.interval);
    }
    this.emitReplay();
  }

  replayPause(): void {
    this.stopReplayTimer();
    this.emitReplay();
  }

  /**
   * Plays each bar in steps of a smaller interval ('60' on a daily chart: hour by hour), the bar
   * forming as it did — or a whole bar per step again (null). Needs the `datafeed` option; an
   * interval not below the chart's, or a bar the datafeed has no pieces for, plays whole.
   */
  setReplayUpdate(resolution: Resolution | null): void {
    const own = this.resolution;
    const usable = resolution && own && this.datafeed && resolutionToMs(resolution) < resolutionToMs(own) ? resolution : null;
    if (usable === this.replayUpdate) return;
    this.replayUpdate = usable;
    this.replayPieces.clear();
    // A bar shown partway stays until the next step completes it. The next ones' pieces: asked now.
    const next = this.replayState?.future[0];
    if (next) this.replayPiecesOf(next);
    this.emitReplay();
  }

  /** The pieces of a hidden bar: loaded, 'loading' (asked now if not yet), or null (play it whole). */
  private replayPiecesOf(bar: Bar): Bar[] | 'loading' | null {
    const update = this.replayUpdate;
    const info = this.symbol;
    const feed = this.datafeed;
    const own = this.resolution;
    if (!update || !info || !feed || !own) return null;
    const ahead = this.replayState?.future.slice(0, 3) ?? [];
    for (const b of ahead) {
      if (this.replayPieces.has(b.time)) continue;
      this.replayPieces.set(b.time, 'loading');
      const end = b.time + resolutionToMs(own);
      const count = Math.ceil(resolutionToMs(own) / resolutionToMs(update)) + 2;
      void feed
        .getBars(info, update, { from: b.time, to: end - 1, countBack: count })
        .then((res) => {
          const pieces = res.bars.filter((p) => p.time >= b.time && p.time < end).sort((x, y) => x.time - y.time);
          this.replayPieces.set(b.time, pieces.length > 1 ? pieces : 'none');
        })
        .catch(() => this.replayPieces.set(b.time, 'none'));
    }
    // Pieces of bars already played go (a long replay shouldn't keep every day's hours).
    if (this.replayPieces.size > 12) for (const t of this.replayPieces.keys()) if (t < bar.time) this.replayPieces.delete(t);
    const got = this.replayPieces.get(bar.time);
    return got === 'none' || got === undefined ? null : got;
  }

  /** Leaves replay and shows every bar again (including live ones that arrived meanwhile). */
  stopReplay(): void {
    this.endReplay(true);
  }

  private endReplay(restore: boolean): void {
    const r = this.replayState;
    const wasSelecting = this.replaySelecting;
    this.replaySelecting = false;
    if (!r) {
      if (wasSelecting) {
        this.invalidate(false);
        this.emitReplay();
      }
      return;
    }
    this.stopReplayTimer();
    this.replayState = null;
    this.replayShown = 0;
    this.replayPieces.clear();
    if (restore) {
      for (const bar of r.future) this.store.upsert(bar);
      this.timeScale.barCount = this.store.length;
      this.timeScale.rightOffset = this.timeScale.options.rightOffset;
      this.timeScale.clamp();
      this.dataVersion++;
      this.invalidate();
    }
    this.emitReplay();
  }

  private stopReplayTimer(): void {
    const r = this.replayState;
    if (r?.timer) clearInterval(r.timer);
    if (r) r.timer = null;
  }

  private emitReplay(): void {
    this.emitter.emit('replayChange', this.replay);
  }


  private indicatorScale(id: string): PriceScale {
    let scale = this.indicatorScales.get(id);
    // The pane's legend sits at the top: room for it in px (a default-height pane looks as it did
    // with a 24% top margin), so a tall pane (dragged, or shown big) isn't a quarter empty.
    if (!scale) {
      scale = new PriceScale({ top: 0.08, bottom: 0.08 });
      scale.insetTop = INDICATOR_LEGEND_ROOM;
      this.indicatorScales.set(id, scale);
    }
    return scale;
  }

  // ── Trading ────────────────────────────────────────────────────────

  /**
   * Connects the user's account (fills, positions, orders). The chart loads them for the
   * current symbol, pages older fills with history and applies live updates. Pass null to detach.
   */
  setTradingAdapter(adapter: TradingAdapter | null): void {
    this.tradingSync.adapter = adapter;
    if (adapter && this.symbol) void this.tradingSync.load(this.symbol, this.store.first()?.time ?? Date.now());
    else this.tradingSync.detach();
  }

  /** Average-price line with live P&L against the last price. */
  addPositionLine(options: PositionLineOptions): LineHandle<PositionLineOptions> {
    return this.trading.addPosition(options);
  }

  /** Pending order line. Pass `onMove` to make it draggable and `onCancel` for an × button. */
  addOrderLine(options: OrderLineOptions): LineHandle<OrderLineOptions> {
    return this.trading.addOrder(options);
  }

  /** Price alert line (dotted, gray, "알림" label). Pass `onMove` to make it draggable and `onCancel` for an ×. */
  addAlertLine(options: AlertLineOptions): LineHandle<AlertLineOptions> {
    return this.trading.addAlert(options);
  }

  /**
   * Adds a row to the legend for something the app draws (see LegendItemOptions). `update()`
   * changes its name or state; `remove()` takes the row away (the app removes its drawing).
   */
  addLegendItem(options: LegendItemOptions): { update(patch: Partial<LegendItemOptions>): void; remove(): void } {
    const item: LegendItem = { ...options, id: `legend-${++this.legendSeq}`, visible: options.visible ?? true };
    this.legendExtras = [...this.legendExtras, item];
    this.emitter.emit('legendItemsChange', this.legendExtras);
    return {
      update: (patch) => {
        this.legendExtras = this.legendExtras.map((x) => (x.id === item.id ? { ...x, ...patch, visible: patch.visible ?? x.visible } : x));
        this.emitter.emit('legendItemsChange', this.legendExtras);
      },
      remove: () => {
        if (!this.legendExtras.some((x) => x.id === item.id)) return;
        this.legendExtras = this.legendExtras.filter((x) => x.id !== item.id);
        this.emitter.emit('legendItemsChange', this.legendExtras);
      },
    };
  }

  /** The app's legend rows, in the order they were added. */
  get legendItems(): readonly LegendItem[] {
    return this.legendExtras;
  }

  /** The legend's 👁 on an app row: tells the app (onToggle) and remembers the state. */
  setLegendItemVisible(id: string, visible: boolean): void {
    const item = this.legendExtras.find((x) => x.id === id);
    if (!item || item.visible === visible) return;
    this.legendExtras = this.legendExtras.map((x) => (x.id === id ? { ...x, visible } : x));
    item.onToggle?.(visible);
    this.emitter.emit('legendItemsChange', this.legendExtras);
  }

  /**
   * Paints `overlay` on the price pane every frame (see ChartOverlay). `redraw()` asks for a
   * new frame after its data changed; `remove()` takes it off.
   */
  addOverlay(overlay: ChartOverlay): { redraw(): void; remove(): void } {
    this.overlays.push(overlay);
    this.invalidate();
    return {
      redraw: () => this.invalidate(),
      remove: () => {
        const i = this.overlays.indexOf(overlay);
        if (i >= 0) this.overlays.splice(i, 1);
        this.invalidate();
      },
    };
  }

  /** Fill markers (buys under the bar, sells above, as setTradingLabels' marker / markerSize say; ⚡ at the price for liquidations). Replaces the previous set. */
  setExecutions(markers: readonly ExecutionMarker[]): void {
    this.trading.setExecutions(markers);
  }

  /** What position/order/alert line labels show and where (direction, price, size, P&L, ×, alignment, line width), and how fill markers look (B / S, ▲ / ▼ or a bare triangle; small, normal, large). */
  setTradingLabels(patch: Partial<TradingLabelOptions>): void {
    this.trading.setLabelOptions(patch);
  }

  get tradingLabels(): TradingLabelOptions {
    return this.trading.labelSettings;
  }

  /** The colors the chart draws with now (settings over the theme, CSS variables resolved). */
  get paletteInUse(): Palette {
    return this.resolvePalette();
  }

  /** 장 시작 · 마감 선의 색 as drawn: the settings', else a gray that shows on the background. */
  /** 장 마감 날짜's formatter for a market timezone (made once per zone and locale). */
  private closeDateFormat: { key: string; format: Intl.DateTimeFormat } | null = null;
  private closeDate(time: number, timeZone: string): string {
    const key = `${timeZone}|${this.locale}`;
    if (this.closeDateFormat?.key !== key) {
      const en = this.locale === 'en';
      this.closeDateFormat = { key, format: new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { timeZone, month: en ? 'short' : 'numeric', day: 'numeric', weekday: 'short' }) };
    }
    const parts = this.closeDateFormat.format.formatToParts(time);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return this.locale === 'en' ? `${part('month')} ${part('day')} (${part('weekday')})` : `${part('month')}. ${part('day')}. (${part('weekday')})`;
  }

  get sessionLineColors(): { open: string; close: string } {
    const gray = isDarkColor(this.resolvePalette().background) ? '#6B7684' : '#B0B8C1';
    return { open: this.settingsValue.sessionOpenColor ?? gray, close: this.settingsValue.sessionCloseColor ?? gray };
  }

  /** The theme tokens in use (as given: CSS variables stay variables). */
  get themeTokens(): ThemeTokens {
    return { ...this.theme };
  }

  setTheme(theme: Partial<ThemeTokens>): void {
    this.theme = { ...this.theme, ...theme };
    this.colors.clear();
    this.invalidate();
  }

  /** Re-reads CSS variables used by the theme (call after changing them outside of class/style attributes). */
  refreshTheme(): void {
    this.colors.clear();
    this.invalidate();
  }

  setLocale(locale: Locale): void {
    this.locale = locale;
    this.formatter = new TimeFormatter(this.formatter.timeZone, locale);
    this.invalidate();
  }

  setTimezone(timeZone: string): void {
    this.formatter = new TimeFormatter(this.displayTimezone ?? timeZone, this.locale);
    this.invalidate();
  }

  /**
   * Shows every time (axis, crosshair, legend, drawings' dates) in `timeZone` from now on, whatever
   * the symbol's exchange — like `displayTimezone` at creation. `null` goes back to the symbol's
   * own time zone. Labels only: the bars and their sessions stay as the datafeed gives them.
   */
  setDisplayTimezone(timeZone: string | null): void {
    if (timeZone !== null) {
      // An unknown zone throws here, not on the next frame.
      new Intl.DateTimeFormat('en-US', { timeZone });
    }
    this.displayTimezone = timeZone ?? undefined;
    this.formatter = new TimeFormatter(this.displayTimezone ?? this.symbol?.timezone ?? this.formatter.timeZone, this.locale);
    this.invalidate();
  }

  setPriceFormat(format: { precision?: number; tickSize?: TickSize }): void {
    if (format.precision !== undefined) this.pricePrecision = format.precision;
    if (format.tickSize !== undefined) this.tickSize = format.tickSize;
    this.invalidate();
  }

  setVolumeVisible(visible: boolean): void {
    this.setSettings({ volume: visible });
  }

  /**
   * 가격 축 자동 맞춤 (the price pane): on, the axis fits the candles and overlays on screen. Dragging
   * the axis turns it off (the range stays where it was left); double-clicking the axis, or
   * resetView, turns it back on — unless ChartOptions.priceAutoScale is false, when they fit the
   * axis once and leave it off.
   */
  get priceAutoScale(): boolean {
    return this.mainScale.autoScale;
  }

  /**
   * Fits the price axis to the candles on screen: turning 자동 맞춤 on, or — with
   * ChartOptions.priceAutoScale false — just this once (the axis stays put afterwards).
   */
  private fitPrice(): void {
    if (this.autoScaleOnFit || this.mainScale.autoScale) this.mainScale.autoScale = true;
    else this.fitOnce = true;
  }

  /** Turns 가격 축 자동 맞춤 on or off (off keeps the range shown now). */
  setPriceAutoScale(on: boolean): void {
    if (this.settingsValue.lockView || this.mainScale.autoScale === on) return;
    this.mainScale.autoScale = on;
    this.invalidate();
  }

  /**
   * 자동 맞춤 of one pane ('main', 'volume' or an indicator's pane). A pane below the candles fits
   * what it shows on screen until its price axis is dragged; then it stays where it was left and
   * can be dragged up and down like the price pane (as in TradingView), until this — or
   * double-clicking its axis — turns it back on.
   */
  paneAutoScale(pane: PaneId): boolean {
    return this.lowerScale(pane)?.autoScale ?? this.mainScale.autoScale;
  }

  /** Turns 자동 맞춤 of one pane on or off (see paneAutoScale). 'main' is setPriceAutoScale. */
  setPaneAutoScale(pane: PaneId, on: boolean): void {
    if (pane === 'main') return this.setPriceAutoScale(on);
    const scale = this.lowerScale(pane);
    if (!scale || this.settingsValue.lockView || scale.autoScale === on) return;
    scale.autoScale = on;
    this.invalidate();
  }

  /** Whether every pane below the candles (거래량, MACD, RSI …) is on 자동 맞춤. */
  get lowerPanesAutoScale(): boolean {
    return this.volumeScale.autoScale && [...this.indicatorScales.values()].every((s) => s.autoScale);
  }

  /** Turns 자동 맞춤 of every pane below the candles on or off. */
  setLowerPanesAutoScale(on: boolean): void {
    if (this.settingsValue.lockView) return;
    for (const scale of [this.volumeScale, ...this.indicatorScales.values()]) scale.autoScale = on;
    this.invalidate();
  }

  /** A pane below the candles' scale, or null for the price pane (or a pane that isn't there). */
  private lowerScale(pane: PaneId): PriceScale | null {
    if (pane === 'volume') return this.volumeScale;
    return this.indicatorScales.get(pane) ?? null;
  }

  fitContent(): void {
    this.timeScale.fitContent();
    this.fitPrice();
    this.invalidate();
  }

  scrollToRealtime(): void {
    this.timeScale.rightOffset = this.timeScale.options.rightOffset;
    this.timeScale.clamp();
    this.invalidate();
  }

  resetView(): void {
    if (this.settingsValue.lockView) return;
    this.timeScale.reset();
    this.fitPrice();
    this.volumeScale.autoScale = true;
    for (const scale of this.indicatorScales.values()) scale.autoScale = true;
    this.invalidate();
  }

  on<K extends keyof ChartEvents>(event: K, listener: (payload: ChartEvents[K]) => void): () => void {
    return this.emitter.on(event, listener);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.loadToken++;
    this.unsubscribeBars?.();
    this.unsubscribeQuotes?.();
    this.stopFootprints();
    for (const entry of this.compares.values()) entry.unsubscribe?.();
    this.stopReplayTimer();
    this.tradingSync.detach();
    if (this.rafId) this.win.cancelAnimationFrame(this.rafId);
    this.interaction.destroy();
    for (const cleanup of this.cleanups) cleanup();
    this.emitter.clear();
    this.root.remove();
  }

  // ── Scheduling & rendering ─────────────────────────────────────────

  /** Coalesces any number of changes into one paint per animation frame. */
  private invalidate(main = true): void {
    if (this.destroyed) return;
    if (main) this.mainDirty = true;
    if (!this.rafId) this.rafId = this.win.requestAnimationFrame(() => this.render());
  }

  private render(): void {
    this.rafId = 0;
    if (this.destroyed || this.size.width <= 0 || this.size.height <= 0) return;

    if (this.mainDirty || !this.frame) {
      this.mainDirty = false;
      this.animating = false;
      this.frame = this.computeFrame();
      this.syncFootprints(this.frame.range.from);
      drawMain(this.mainLayer, this.renderModel(this.frame));
      this.afterFrame();
      // A slide (price, axis) or the draw-in is still going: the next frame paints again.
      if (this.animating) this.invalidate();
    }
    const crosshair = this.resolveCrosshair(this.frame);
    drawOverlay(this.overlayLayer, this.renderModel(this.frame), crosshair, this.executionTooltip());
    this.emitCrosshair(crosshair);
  }

  /** The feed's own time bars (under a price-move chart's bars): the price now, the bar now forming. */
  private get timeBars(): BarStore {
    return this.store instanceof PriceBarStore ? this.store.raw : this.store;
  }

  private renderModel(frame: Frame): RenderModel {
    const now = this.win.performance.now();
    return {
      frame,
      bars: this.shownBars(now),
      reveal: this.revealAt(now),
      watermark: this.watermark(),
      priceBars: this.store instanceof PriceBarStore ? this.store.meta : null,
      lastBar: this.store instanceof PriceBarStore ? (this.store.raw.last() ?? null) : null,
      timeScale: this.timeScale,
      formatPrice: (p) => formatPrice(p, this.pricePrecision),
      formatVolume: (v) => formatCompact(v, this.locale),
      color: (v) => resolveIndicatorColor(v, frame.palette.up, frame.palette.down, (c) => this.colors.color(c)),
      formatCrosshairTime: (t) => this.formatter.crosshairLabel(t, this.isIntraday(), this.subMinute()),
      labels: LABELS[this.locale],
      chartType: this.chartType,
      footprints: this.chartType === 'footprint' ? this.footprints : undefined,
      replaySelecting: this.replaySelecting,
      // A drawing tool (or replay picking) needs the cross to aim.
      cursorMode: this.drawings.tool || this.replaySelecting ? 'cross' : this.cursor,
      pointer: this.crosshair?.source === 'mouse' ? { x: this.crosshair.x, y: this.crosshair.y } : null,
      objects: {
        coords: this.paneCoords(),
        lowerPanes: this.lowerDrawingPanes(),
        overlays: this.overlays,
        drawings: this.drawings,
        trading: this.trading,
        tradingLabels: TRADING_LABELS[this.locale],
        barIndexAt: (time) => this.store.indexAtOrBefore(time),
      },
    };
  }

  /**
   * 'footprint': follows the feed's footprints for the symbol and interval on screen, from a little
   * before the first bar in view (asked again, further back, once the view scrolls past that).
   * Anything else — another chart type, no feed support, paused, replay — lets them go.
   */
  private syncFootprints(firstIndex: number): void {
    const feed = this.datafeed;
    const info = this.symbol;
    const resolution = this.resolution;
    if (this.chartType !== 'footprint' || !feed?.subscribeFootprints || !info || !resolution || this.paused || this.replayState || this.destroyed) {
      if (this.footprintSub) this.stopFootprints();
      return;
    }
    const key = `${info.symbol}|${resolution}`;
    const bars = this.store.bars;
    const first = bars[Math.max(0, Math.min(bars.length - 1, firstIndex))]?.time ?? Date.now();
    if (this.footprintSub && this.footprintSub.key === key && first >= this.footprintSub.from) return;
    if (this.footprintSub?.key !== key) this.footprints.clear();
    this.footprintSub?.stop();
    // A margin of bars before the view, so a little scrolling back doesn't ask again.
    const from = first - resolutionToMs(resolution) * 30;
    const sub: { key: string; from: number; stop: Unsubscribe } = { key, from, stop: () => {} };
    this.footprintSub = sub;
    sub.stop = feed.subscribeFootprints(info, resolution, from, (list) => {
      if (this.footprintSub !== sub) return;
      for (const fp of list) this.footprints.set(fp.time, fp);
      this.invalidate();
    });
  }

  private stopFootprints(): void {
    this.footprintSub?.stop();
    this.footprintSub = null;
    this.footprints.clear();
  }

  /** The bars as drawn: the last one's close where its slide has got to (가격 변동 애니메이션). */
  private shownBars(now: number): readonly Bar[] {
    const bars = this.store.bars;
    const close = this.shownClose(now);
    if (close === null) {
      this.priceTween = null;
      return bars;
    }
    this.animating = true;
    const last = bars[bars.length - 1]!;
    const shown = bars.slice();
    shown[shown.length - 1] = { ...last, close, high: Math.max(last.high, close), low: Math.min(last.low, close) };
    return shown;
  }

  /** 로드 시 그리기 효과: how far the series has drawn in (0-1), or undefined when it's all there. */
  private revealAt(now: number): number | undefined {
    if (this.revealStart === null) return undefined;
    const t = (now - this.revealStart) / REVEAL_MS;
    if (t >= 1) {
      this.revealStart = null;
      return undefined;
    }
    this.animating = true;
    return 1 - (1 - Math.max(0, t)) ** 3;
  }

  /** 종목 · 리플레이 워터마크: the words drawn faint behind the price pane, or null. */
  private watermark(): { title: string; replay: string } | null {
    const s = this.settingsValue;
    const info = this.symbol;
    const title = s.symbolWatermark && info ? [info.name || info.symbol, this.resolution ? resolutionLabel(this.resolution, this.locale) : ''].filter(Boolean).join(' · ') : '';
    const replay = s.replayWatermark && this.replayState ? LABELS[this.locale].replay : '';
    return title || replay ? { title, replay } : null;
  }

  /** Seconds or tick bars: times read to the second. */
  private subMinute(): boolean {
    return !!this.resolution && (tickCount(this.resolution) !== null || /^\d+S$/i.test(this.resolution));
  }

  /** Approximate ms per bar: the resolution when known (a tick bar's: the recent average), else the smallest recent gap. */
  private barInterval(): number {
    if (this.resolution && tickCount(this.resolution) !== null) {
      const bars = this.store.bars;
      const from = Math.max(0, bars.length - 50);
      const span = bars.length > 1 ? bars[bars.length - 1]!.time - bars[from]!.time : 0;
      return span > 0 ? span / (bars.length - 1 - from) : 1000;
    }
    if (this.resolution) return resolutionToMs(this.resolution);
    const bars = this.store.bars;
    let gap = Infinity;
    for (let i = Math.max(1, bars.length - 20); i < bars.length; i++) gap = Math.min(gap, bars[i]!.time - bars[i - 1]!.time);
    return Number.isFinite(gap) && gap > 0 ? gap : 60_000;
  }

  /**
   * Where a drawing shows now (see Drawing.pane): 'main', the pane it was drawn on, else the first
   * pane of the same type (its indicator added again, another layout), else null (kept, not shown).
   */
  private drawingPane(d: Drawing): string | null {
    if (!d.pane) return 'main';
    const panes = this.frame?.panes;
    if (!panes) return null;
    if (panes.some((p) => p.id === d.pane)) return d.pane;
    if (!d.paneType) return null;
    return panes.find((p) => p.kind !== 'main' && this.paneTypeOf(p.id) === d.paneType)?.id ?? null;
  }

  private drawingPaneFrame(d: Drawing): PaneFrame | null {
    const id = this.drawings.paneOf(d);
    return (id && this.frame?.panes.find((p) => p.id === id)) || null;
  }

  /** 'volume', or the indicator type of the pane (what a drawing on it remembers). */
  private paneTypeOf(id: string): string {
    if (id === 'volume') return 'volume';
    return this.indicators.panes.find((c) => c.id === id)?.type ?? id;
  }

  /**
   * A pane's coordinates for drawings, in pixels from the pane's top: the price pane's, or a pane
   * below's (its own values; no tick size or magnet there). Null when the pane isn't on screen.
   */
  private coordsOf(paneId: string): PaneCoords | null {
    if (paneId === 'main') return this.paneCoords();
    const pane = this.frame?.panes.find((p) => p.id === paneId);
    if (!pane) return null;
    const base = this.paneCoords();
    const s = pane.scale;
    return {
      ...base,
      height: pane.height,
      pointAt: (x, y) => ({ time: base.pointAt(x, y).time, price: s.yToPrice(y) }),
      priceToY: (v) => s.priceToY(v),
      yToPrice: (y) => s.yToPrice(y),
      snapPrice: (v) => v,
      formatPrice: pane.format,
    };
  }

  /** The panes below the candles that have drawings on them (or one being placed). */
  private lowerDrawingPanes(): { pane: PaneFrame; coords: PaneCoords }[] {
    const f = this.frame;
    if (!f || f.panes.length < 2) return [];
    const ids = new Set<string>();
    for (const d of this.drawings.drawings) {
      const id = this.drawings.paneOf(d);
      if (id && id !== 'main') ids.add(id);
    }
    const draft = this.drawings.draftPane;
    if (draft && draft !== 'main') ids.add(draft);
    // A vertical line (and the like) runs through all of them.
    const every = this.drawings.acrossAny;
    const out: { pane: PaneFrame; coords: PaneCoords }[] = [];
    for (const pane of f.panes) {
      if (pane.kind === 'main' || (!every && !ids.has(pane.id))) continue;
      const coords = this.coordsOf(pane.id);
      if (coords) out.push({ pane, coords });
    }
    return out;
  }

  private paneCoords(): PaneCoords {
    const interval = this.barInterval();
    const ts = this.timeScale;
    const scale = this.mainScale;
    return {
      plotWidth: ts.width,
      height: scale.height,
      timeToX: (time) => ts.indexToX(this.indexOfTimeFloat(time)),
      timeToIndex: (time) => this.indexOfTimeFloat(time),
      pointAt: (x, y) => {
        const index = Math.round(ts.xToIndexFloat(x));
        const bar = this.magnet !== 'off' ? this.store.at(index) : undefined;
        const snapped = bar ? magnetPrice(bar, y, (p) => scale.priceToY(p), this.magnet) : null;
        const lastIndex = this.store.length - 1;
        return {
          // Past either end: the same calendar the time axis uses (a month's first day on a monthly
          // chart, a session market's next bar in its session).
          time: lastIndex >= 0 ? this.indexToTime(index) : this.store.timeOfIndexFloat(index, interval),
          // Magnet: stick to the nearest OHLC of the bar under the pointer (weak: only when close; no bar → free).
          price: snapped ?? roundToTick(scale.yToPrice(y), this.tickSize),
        };
      },
      priceToY: (p) => scale.priceToY(p),
      yToPrice: (y) => scale.yToPrice(y),
      snapPrice: (p) => roundToTick(p, this.tickSize),
      // Drawing and order badges follow the axis (a % axis labels them in %).
      formatPrice: this.mainScale.mode === 'percent' || this.mainScale.mode === 'indexed' ? this.mainValueFormat() : (p) => formatPrice(p, this.pricePrecision),
      locale: this.locale,
    };
  }

  private computeFrame(): Frame {
    const { width, height } = this.size;
    const bars = this.store.bars;
    const panesHeight = Math.max(0, height - TIME_AXIS_HEIGHT);
    this.timeScale.barCount = this.store.length;

    // Pane heights by weight; the price pane absorbs rounding.
    const indicatorPanes = this.indicators.panes;
    // Weights: defaults, or what the user dragged the pane borders to.
    const weightOf = (id: PaneId, kind: keyof typeof PANE_WEIGHT) => this.paneWeights.get(id) ?? PANE_WEIGHT[kind];
    const weights: [PaneId, number][] = [['main', weightOf('main', 'main')]];
    if (this.settingsValue.volume) weights.push(['volume', weightOf('volume', 'volume')]);
    for (const c of indicatorPanes) weights.push([c.id, weightOf(c.id, 'indicator')]);
    const totalWeight = weights.reduce((sum, [, w]) => sum + w, 0);
    this.paneWeightTotal = totalWeight;
    const heightOf = new Map(weights.map(([id, w]) => [id, Math.max(MIN_PANE_HEIGHT, Math.round((panesHeight * w) / totalWeight))]));
    if (this.maximized !== null && !weights.some(([id]) => id === this.maximized)) this.maximized = null;
    if (this.maximized !== null) {
      // One lower pane full screen: the others (the price pane too) have no height and aren't
      // drawn; the time axis stays.
      for (const [id] of weights) heightOf.set(id, id === this.maximized ? panesHeight : 0);
    } else if (panesHeight < SHORT_CHART) {
      const below = [...heightOf].reduce((sum, [id, h]) => (id === 'main' ? sum : sum + h), 0);
      const room = panesHeight - Math.round(panesHeight * MIN_MAIN_SHARE);
      if (below > room && below > 0) {
        const k = Math.max(0, room) / below;
        // Very short (a phone on its side): indicator panes may get thinner than a dragged one could.
        for (const [id, h] of heightOf) if (id !== 'main') heightOf.set(id, Math.max(MIN_SHORT_PANE, Math.round(h * k)));
      }
    }
    const volumeHeight = heightOf.get('volume') ?? 0;
    const indicatorHeights = indicatorPanes.map((c) => heightOf.get(c.id)!);
    // The price pane absorbs rounding.
    const mainHeight = this.maximized !== null ? 0 : Math.max(MIN_PANE_HEIGHT, panesHeight - volumeHeight - indicatorHeights.reduce((a, b) => a + b, 0));
    this.mainScale.height = mainHeight;
    this.volumeScale.height = volumeHeight;

    // What actually gets drawn/scaled: hidden indicators and hidden series drop out.
    const drawable = (config: IndicatorConfig): IndicatorOutput => {
      const { fill, ...out } = this.indicators.output(config, bars, this.dataVersion);
      if (config.visible === false || !shownOnInterval(config.display?.intervals, this.resolution)) return hiddenOutput(out);
      const series = out.series.filter((x) => x.visible);
      const shown = (key: string) => series.some((x) => x.key === key);
      return fill && shown(fill.upper) && shown(fill.lower) ? { ...out, series, fill } : { ...out, series };
    };
    // Over the candles on the price scale; those on their own scale (and what sits on them) are
    // fitted to the pane after it's scaled (ownScaled below).
    const overlays = this.indicators.overlays.filter((c) => this.scaleOf(c) === 'price').map((config) => ({ config, output: drawable(config) }));
    // Comparing symbols only makes sense on a % axis.
    const mode: PriceScaleMode = this.compares.size > 0 ? 'percent' : this.settingsValue.priceScale;
    // 눈금 뒤집기: the price pane only (indicators over the candles turn with it, panes below don't).
    this.mainScale.inverted = this.settingsValue.invertScale === true;
    if (this.mainScale.mode !== mode) {
      this.mainScale.mode = mode;
      this.fitPrice();
      this.axisSnap = true;
    }
    let compareOverlays: IndicatorOutput[] = [];
    this.countdownLabel = this.countdownText();
    // A pane indicator with what sits on it (지표 위에 지표): their lines and bands join its own.
    const withChildren = (config: IndicatorConfig): IndicatorOutput => {
      const out = drawable(config);
      const kids = this.indicators.childrenOf(config.id);
      if (kids.length === 0) return out;
      const series = [...out.series];
      const fills = [...(out.fills ?? [])];
      for (const kid of kids) {
        const o = drawable(kid);
        const key = (k: string) => `${kid.id}:${k}`;
        series.push(...o.series.map((x) => ({ ...x, key: key(x.key) })));
        for (const f of [o.fill, ...(o.fills ?? [])]) if (f) fills.push({ ...f, upper: key(f.upper), lower: key(f.lower) });
      }
      return { ...out, series, ...(fills.length ? { fills } : {}) };
    };
    const ownScaled = this.indicators.overlays
      .filter((c) => !c.on && this.scaleOf(c) !== 'price')
      .map((config) => ({ config, output: withChildren(config) }));
    const subPanes = indicatorPanes.map((config) => {
      const scale = this.indicatorScale(config.id);
      scale.height = heightOf.get(config.id)!;
      return { config, scale, output: withChildren(config) };
    });
    const indicatorFormat = (output: IndicatorOutput) => {
      const precision = output.precision ?? this.pricePrecision;
      return (v: number) => formatPrice(v, precision);
    };

    // Axis labels only need as many decimals as the tick step (RSI: "70", not "70.00").
    const tickFormat = (ticks: number[], output: IndicatorOutput) => {
      const step = ticks.length > 1 ? Math.abs(ticks[1]! - ticks[0]!) : 1;
      const decimals = Math.min(output.precision ?? this.pricePrecision, decimalsOf(step));
      return (v: number) => formatPrice(v, decimals);
    };
    const fontFamily = this.colors.fontFamily(this.theme.fontFamily);
    const font = `${this.theme.fontSize}px ${fontFamily}`;
    const ctx = this.mainLayer.ctx;
    ctx.font = font;

    // The price axis width depends on label widths, which depend on the visible range,
    // which depends on the plot width. Iterate until stable (normally 1–2 passes).
    let range: IndexRange = { from: 0, to: -1 };
    let highLow: Frame['highLow'] = null;
    let priceTicks: number[] = [];
    let subTicks: number[][] = [];
    for (let pass = 0; pass < 3; pass++) {
      this.timeScale.width = Math.max(0, width - this.priceAxisWidth);
      this.timeScale.clamp();
      range = this.timeScale.visibleRange();
      this.percentBaseIndex = Math.max(0, range.from);
      compareOverlays = this.compareOverlays(this.percentBaseIndex);
      highLow = this.autoScale(range, [...overlays.map((o) => o.output), ...compareOverlays]);
      if (this.settingsValue.lockRatio) this.keepPriceBarRatio();
      for (const pane of subPanes) this.autoScaleIndicator(pane.scale, pane.output, range);

      // Ticks span the pane's whole visible price range (margins and legend inset included),
      // so the grid covers the full background like TradingView, not just the data band.
      priceTicks = this.mainTicks(mainHeight);
      subTicks = subPanes.map((p) => {
        // Fixed-range indicators (RSI 0–100) keep labels inside their range.
        const [lo, hi] = p.output.range ?? [p.scale.yToPrice(p.scale.height), p.scale.yToPrice(0)];
        return niceTicks(lo, hi, Math.max(1, Math.floor(p.scale.height / 36)));
      });

      let labelWidth = 0;
      const measure = (text: string) => (labelWidth = Math.max(labelWidth, ctx.measureText(text).width));
      const last = this.timeBars.last();
      const tickLabel = this.mainTickFormat(priceTicks);
      for (const v of priceTicks) measure(tickLabel(v));
      if (last) measure(this.mainValueFormat()(last.close));
      if (this.countdownLabel) measure(this.countdownLabel);
      subPanes.forEach((p, i) => subTicks[i]!.forEach((v) => measure(tickFormat(subTicks[i]!, p.output)(v))));
      const needed = Math.max(MIN_PRICE_AXIS_WIDTH, Math.ceil((labelWidth + 20) / 8) * 8);
      if (needed === this.priceAxisWidth) break;
      this.priceAxisWidth = needed;
    }
    // Fitted once (자동 맞춤 off): left where it is from here on.
    if (highLow) this.fitOnce = false;

    // 가격 축 애니메이션: the fitted range is where the axis is heading; on screen it eases there.
    if (this.easeAxis()) priceTicks = this.mainTicks(mainHeight);

    // Own scales over the candles: each fitted to the price pane as it now stands.
    const owned = ownScaled.map((o) => ({ ...o, fit: this.fitOwnScale(o.output, range, mainHeight) }));
    const ownScales: NonNullable<Frame['ownScales']> = [];
    for (const o of owned) {
      if (this.scaleOf(o.config) !== 'left' || !o.fit.output.series.length) continue;
      const ticks = niceTicks(o.fit.lo, o.fit.hi, Math.max(2, Math.floor(mainHeight / 60)));
      const format = tickFormat(ticks, o.output);
      const first = o.output.series.find((x) => x.kind === 'line') ?? o.output.series[0]!;
      const color = resolveIndicatorColor(first.color, this.theme.up, this.theme.down, (c) => this.colors.color(c));
      ownScales.push({ color, ticks: ticks.map((v) => ({ y: this.mainScale.priceToY(o.fit.toPrice(v)), text: format(v) })) });
    }

    const plotWidth = this.timeScale.width;
    const panes: PaneFrame[] = [
      {
        id: 'main',
        kind: 'main',
        top: 0,
        height: mainHeight,
        scale: this.mainScale,
        ticks: priceTicks,
        format: this.mainValueFormat(),
        tickFormat: this.mainTickFormat(priceTicks),
      },
    ];
    let top = mainHeight;
    // Top to bottom as the user ordered them (the volume pane among the indicator panes).
    const subIndex = new Map(subPanes.map((p, i) => [p.config.id, i]));
    for (const id of this.paneOrder()) {
      if (id === 'volume') {
        if (volumeHeight <= 0) continue;
        panes.push({
          id: 'volume',
          kind: 'volume',
          top,
          height: volumeHeight,
          scale: this.volumeScale,
          ticks: [],
          format: (v) => formatCompact(Math.max(0, v), this.locale),
        });
        top += volumeHeight;
        continue;
      }
      const i = subIndex.get(id)!;
      const p = subPanes[i]!;
      if (p.scale.height <= 0) continue; // another pane is full screen
      panes.push({
        id: p.config.id,
        kind: 'indicator',
        top,
        height: p.scale.height,
        scale: p.scale,
        ticks: subTicks[i]!,
        format: indicatorFormat(p.output),
        tickFormat: tickFormat(subTicks[i]!, p.output),
        indicator: p.output,
      });
      top += p.scale.height;
    }

    return {
      width,
      height,
      plotWidth,
      panesHeight,
      timeAxisHeight: TIME_AXIS_HEIGHT,
      panes,
      range,
      priceTicks,
      timeTicks: computeTimeTicks(this.store.bars, this.timeScale, this.formatter, TIME_LABEL_MIN_GAP, (k) => this.timeAfter(this.store.last()!.time, k)),
      selectionTimes: this.selectionTimes(),
      highLow,
      settings: this.settingsValue,
      overlays: [...overlays.map((o) => o.output), ...owned.map((o) => o.fit.output), ...compareOverlays],
      ...(ownScales.length ? { ownScales } : {}),
      palette: this.resolvePalette(),
      volumeMa: this.volumeMaFrame,
      font,
      radius: this.theme.radius,
      countdown: this.countdownLabel,
      extendedPrice: this.extendedPriceFrame(),
      sessionShade: this.sessionShade(range, plotWidth),
      sessionBreaks: this.sessionBreakLines(range, plotWidth),
      seriesLabels: this.seriesLabels(panes, overlays, subPanes.map((p) => p.config), owned.map((o) => ({ config: o.config, toPrice: o.fit.toPrice }))),
    };
  }

  /**
   * 프라이스 스케일 라벨: each shown line's latest value on its pane's price scale, in its color
   * (indicators whose display doesn't turn them off).
   */
  private seriesLabels(
    panes: PaneFrame[],
    overlays: { config: IndicatorConfig; output: IndicatorOutput }[],
    paneConfigs: IndicatorConfig[],
    owned: { config: IndicatorConfig; toPrice: (v: number) => number }[] = [],
  ): NonNullable<Frame['seriesLabels']> {
    const out: NonNullable<Frame['seriesLabels']> = [];
    const last = this.store.length - 1;
    if (last < 0) return out;
    // `toPrice`: where a value of its own scale sits on the pane's (its label still says the value).
    const add = (pane: PaneFrame, config: IndicatorConfig, output: IndicatorOutput, precision: number | null, toPrice: (v: number) => number = (v) => v) => {
      if (pane.height <= 0 || config.visible === false || config.display?.axisLabels === false || !shownOnInterval(config.display?.intervals, this.resolution)) return;
      const digits = output.precision ?? precision ?? this.pricePrecision;
      for (const s of output.series) {
        if (!s.visible || s.kind === 'histogram' || s.kind === 'columns') continue;
        const v = s.values[last];
        if (v === undefined || !Number.isFinite(v)) continue;
        const y = pane.top + pane.scale.priceToY(toPrice(v));
        if (y < pane.top || y > pane.top + pane.height) continue;
        out.push({ y, top: pane.top, bottom: pane.top + pane.height, text: formatPrice(v, digits), color: s.color });
      }
    };
    const main = panes.find((p) => p.kind === 'main');
    if (main) for (const o of overlays) add(main, o.config, this.indicators.output(o.config, this.store.bars, this.dataVersion), null);
    if (main) {
      for (const o of owned) {
        const own = this.indicators.output(o.config, this.store.bars, this.dataVersion);
        add(main, o.config, own, null, o.toPrice);
        for (const kid of this.indicators.childrenOf(o.config.id)) add(main, kid, this.indicators.output(kid, this.store.bars, this.dataVersion), own.precision, o.toPrice);
      }
    }
    for (const config of paneConfigs) {
      const pane = panes.find((p) => p.id === config.id);
      if (!pane) continue;
      const own = this.indicators.output(config, this.store.bars, this.dataVersion);
      add(pane, config, own, null);
      for (const kid of this.indicators.childrenOf(config.id)) add(pane, kid, this.indicators.output(kid, this.store.bars, this.dataVersion), own.precision);
    }
    return out;
  }

  /**
   * 가격 축 비율 고정: the price pane shows as much price per pixel as keeps price-per-bar what
   * it was (taken from the view the first time, after the candles were fitted).
   */
  private keepPriceBarRatio(): void {
    const scale = this.mainScale;
    const spacing = this.timeScale.barSpacing;
    if (!(spacing > 0)) return;
    if (this.priceBarRatio === null) {
      const now = scale.axisPerPixel * spacing;
      if (!(now > 0) || !Number.isFinite(now)) return;
      this.priceBarRatio = now;
    }
    scale.setAxisPerPixel(this.priceBarRatio / spacing);
  }

  // ── 타임프레임 ─────────────────────────────────────────────────────

  /** Whether it's computed on its own (longer) interval right now. */
  private timeframeActive(cfg: IndicatorConfig): boolean {
    if (!cfg.timeframe || !this.resolution) return false;
    try {
      return resolutionToMs(cfg.timeframe) > resolutionToMs(this.resolution);
    } catch {
      return false;
    }
  }

  /** The longer interval's bars lined up with the chart's, for the indicator manager (loading them the first time). */
  private timeframeInput(cfg: IndicatorConfig): TimeframeInput | null {
    if (!this.timeframeActive(cfg) || !this.symbol || !this.datafeed) return null;
    const tf = cfg.timeframe!;
    let entry = this.higher.get(tf);
    if (!entry) {
      entry = { bars: [], loading: false, failed: false, noMore: false, version: 0 };
      this.higher.set(tf, entry);
      void this.loadHigher(tf);
    } else if (!entry.loading && !entry.failed && !entry.noMore && entry.bars.length && (this.store.first()?.time ?? Infinity) < entry.bars[0]!.time) {
      // The chart went further back than what was fetched: fetch again from there.
      void this.loadHigher(tf);
    }
    const wait = cfg.waitClose !== false;
    const key = `${tf}:${entry.version}:${wait ? 1 : 0}`;
    const fetched = entry;
    return {
      key,
      get: () => {
        const cacheKey = `${key}:${this.dataVersion}`;
        const hit = this.higherCache.get(`${tf}:${wait}`);
        if (hit?.key === cacheKey) return hit.value;
        const bars = composeHigher(fetched.bars, this.store.bars, tf);
        const value = { bars, index: mapToHigher(this.store.bars, bars, tf, wait) };
        this.higherCache.set(`${tf}:${wait}`, { key: cacheKey, value });
        return value;
      },
    };
  }

  private async loadHigher(tf: string): Promise<void> {
    const feed = this.datafeed;
    const info = this.symbol;
    const entry = this.higher.get(tf);
    if (!feed || !info || !entry || entry.loading) return;
    const token = this.loadToken;
    entry.loading = true;
    try {
      const step = resolutionToMs(tf);
      const now = Date.now();
      const first = this.store.first()?.time ?? now;
      // Enough to cover the chart's bars, plus what the indicators on it need before them.
      let lookback = 0;
      for (const cfg of this.indicators.list) {
        if (cfg.timeframe !== tf) continue;
        const parent = this.indicators.parentOf(cfg);
        const n = (this.indicators.registry.get(cfg.type)?.lookback?.(cfg.params) ?? 0) + (parent ? (this.indicators.registry.get(parent.type)?.lookback?.(parent.params) ?? 0) : 0);
        if (Number.isFinite(n)) lookback = Math.max(lookback, n);
      }
      lookback = Math.min(MAX_INDICATOR_LOOKBACK, lookback);
      const countBack = Math.min(5000, Math.ceil((now - first) / step) + lookback + 20);
      const result = await feed.getBars(info, tf, { from: first - (lookback + 2) * step, to: now, countBack });
      if (token !== this.loadToken || this.higher.get(tf) !== entry) return;
      entry.bars = [...result.bars].sort((a, b) => a.time - b.time);
      entry.noMore = result.noMoreData;
      entry.version++;
      this.invalidate();
      this.emitter.emit('indicatorsChange', this.getIndicators());
    } catch {
      entry.failed = true;
    } finally {
      entry.loading = false;
    }
  }

  /** The quote's pre-market / after-hours price, when the setting shows it. */
  private extendedPriceFrame(): Frame['extendedPrice'] {
    const ext = this.latestQuote?.extended;
    if (!ext || !this.settingsValue.extendedPriceLine || !(ext.price > 0)) return null;
    const en = this.locale === 'en';
    return { price: ext.price, session: ext.session, label: ext.session === 'pre' ? (en ? 'Pre-market' : '프리마켓') : en ? 'After-hours' : '애프터마켓' };
  }

  /** Intraday bars outside the regular session, when the symbol's bars include extended hours: x ranges to shade. */
  private sessionShade(range: IndexRange, plotWidth: number): [number, number][] {
    const info = this.symbol;
    if (!this.settingsValue.sessionShade || !info?.extendedSession || !this.resolution || !isIntradayResolution(this.resolution)) return [];
    const m = /^(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(info.session.trim());
    if (!m) return [];
    const open = Number(m[1]) * 60 + Number(m[2]);
    const close = Number(m[3]) * 60 + Number(m[4]);
    const half = this.timeScale.barSpacing / 2;
    const out: [number, number][] = [];
    for (let i = Math.max(0, range.from); i <= Math.min(this.store.length - 1, range.to); i++) {
      const t = this.store.at(i)!.time;
      const local = (((t + timeZoneOffset(t, info.timezone)) % DAY_MS) + DAY_MS) % DAY_MS / 60_000;
      if (local >= open && local < close) continue;
      const x = this.timeScale.indexToX(i);
      const x0 = Math.max(0, x - half);
      const x1 = Math.min(plotWidth, x + half);
      const prev = out[out.length - 1];
      if (prev && x0 - prev[1] < 1) prev[1] = x1;
      else out.push([x0, x1]);
    }
    return out;
  }

  /**
   * 장 시작 · 마감 선: where the session (SymbolInfo.marketSession, else the symbol's own) opens and
   * closes among the visible intraday bars. Inside a bar (15:30 in a 15:00 hour bar) the line sits
   * that far into it; in a gap (the night between two KRX days) at the next bar's left edge, where
   * one line marks both the close and the open.
   */
  private sessionBreakLines(range: IndexRange, plotWidth: number): Frame['sessionBreaks'] {
    const info = this.symbol;
    const res = this.resolution;
    const n = this.store.length;
    if (!this.settingsValue.sessionBreaks || !info || !res || !isIntradayResolution(res) || n < 2) return [];
    const market = info.marketSession ?? { session: info.session, timezone: info.timezone };
    const lo = Math.max(0, Math.min(n - 1, range.from));
    const hi = Math.max(0, Math.min(n - 1, range.to));
    const barMs = tickCount(res) === null ? resolutionToMs(res) : 0;
    const spacing = this.timeScale.barSpacing;
    const left = (i: number) => this.timeScale.indexToX(i) - spacing / 2;
    const colors = this.sessionLineColors;
    const s = this.settingsValue;
    const STYLES = ['solid', 'dashed', 'dotted'] as const;
    const look = {
      open: { width: Math.min(4, Math.max(1, Math.round(s.sessionOpenWidth) || 1)), style: STYLES.includes(s.sessionOpenStyle) ? s.sessionOpenStyle : 'dashed' },
      close: { width: Math.min(4, Math.max(1, Math.round(s.sessionCloseWidth) || 1)), style: STYLES.includes(s.sessionCloseStyle) ? s.sessionCloseStyle : 'dashed' },
    };
    const out: Frame['sessionBreaks'] = [];
    for (const ev of sessionEvents(market.session, market.timezone, this.store.at(lo)!.time + 1, this.store.at(hi)!.time + barMs)) {
      // The last bar that starts before it.
      const j = this.store.indexAtOrBefore(ev.time - 1);
      if (j < 0) continue;
      const t0 = this.store.at(j)!.time;
      let x: number;
      // Inside bar j when trading goes on right after it (24-hour bars); with a gap after it (the
      // session's last bar), the bar ends with the session.
      const next = this.store.at(j + 1);
      if (barMs > 0 && ev.time < t0 + barMs && (!next || next.time <= t0 + barMs)) x = left(j) + ((ev.time - t0) / barMs) * spacing;
      else if (j + 1 < n) x = left(j + 1);
      else if (barMs > 0 && ev.time === t0 + barMs) x = left(j) + spacing;
      else continue;
      if (x < 0 || x > plotWidth) continue;
      const color = colors[ev.kind];
      const line = { x, kind: ev.kind, color, ...look[ev.kind], ...(ev.kind === 'close' && s.sessionCloseDate ? { date: this.closeDate(ev.time - 1, market.timezone) } : {}) };
      const prev = out[out.length - 1];
      if (prev && Math.abs(prev.x - x) < 2) {
        // A close and the next open on one spot (the night between two KRX days): one line when
        // they look the same (the close's date kept), else the two side by side.
        if (prev.color.toLowerCase() === color.toLowerCase() && prev.width === line.width && prev.style === line.style) {
          if (ev.kind === 'open') prev.kind = 'open';
          continue;
        }
        const gap = (prev.width + line.width) / 2 + 1;
        prev.x = x - gap / 2;
        out.push({ ...line, x: x + gap / 2 });
        continue;
      }
      out.push(line);
    }
    return out;
  }

  /** Price-pane tick values for the current axis mode. */
  private mainTicks(height: number): number[] {
    const s = this.mainScale;
    // The prices at the pane's edges, low first (upside down with 눈금 뒤집기).
    const lo = Math.min(s.yToPrice(height), s.yToPrice(0));
    const hi = Math.max(s.yToPrice(height), s.yToPrice(0));
    const count = Math.max(2, Math.floor(height / PRICE_TICK_SPACING));
    const minStep = resolveTickSize(this.tickSize, (lo + hi) / 2);
    if (s.mode === 'log') return logTicks(s, PRICE_TICK_SPACING, minStep);
    if (s.mode === 'percent') {
      const base = this.percentBase();
      const pct = (p: number) => (p / base - 1) * 100;
      return niceTicks(pct(lo), pct(hi), count).map((t) => base * (1 + t / 100));
    }
    if (s.mode === 'indexed') {
      // 100 기준: the first visible bar's close is 100.
      const base = this.percentBase();
      return niceTicks((lo / base) * 100, (hi / base) * 100, count).map((t) => (base * t) / 100);
    }
    return niceTicks(lo, hi, count, minStep);
  }

  private percentBase(): number {
    return this.store.at(this.percentBaseIndex)?.close || 1;
  }

  /** Price-axis tick labels: prices, or "+2.5%" on a % axis (decimals follow the step). */
  private mainTickFormat(ticks: readonly number[]): (v: number) => string {
    const mode = this.mainScale.mode;
    if (mode !== 'percent' && mode !== 'indexed') return (v) => formatPrice(v, this.pricePrecision);
    const base = this.percentBase();
    const step = ticks.length > 1 ? (Math.abs(ticks[1]! - ticks[0]!) / base) * 100 : 1;
    const decimals = Math.min(2, decimalsOf(Number(step.toPrecision(6))));
    if (mode === 'indexed') return (v) => formatPrice((v / base) * 100, decimals);
    return (v) => formatPercent((v / base - 1) * 100, decimals);
  }

  /** Crosshair and last-price label of the price pane. */
  private mainValueFormat(): (v: number) => string {
    const mode = this.mainScale.mode;
    if (mode !== 'percent' && mode !== 'indexed') return (v) => formatPrice(roundToTick(v, this.tickSize), this.pricePrecision);
    const base = this.percentBase();
    if (mode === 'indexed') return (v) => formatPrice((v / base) * 100, 2);
    return (v) => formatPercent((v / base - 1) * 100, 2);
  }

  /** Time left in the last bar, when it's still forming (null otherwise). */
  private countdownText(now = Date.now()): string | null {
    const s = this.settingsValue;
    const last = this.timeBars.last();
    const info = this.symbol;
    if (!s.countdown || !s.lastPriceLine || this.replayState || !this.resolution || !info || !last) return null;
    let end: number | null = null;
    // A tick bar closes on its trade count, not on the clock: nothing to count down.
    if (tickCount(this.resolution) !== null) return null;
    if (isIntradayResolution(this.resolution)) {
      end = last.time + resolutionToMs(this.resolution);
    } else if (resolutionToMs(this.resolution) === DAY_MS) {
      if (info.session.trim().toLowerCase() === '24x7') end = last.time + DAY_MS;
      else {
        // A session market's daily bar closes with the session — while today's bar is the last one.
        const status = sessionStatus(info.session, info.timezone, now);
        end = status.open && now - last.time < DAY_MS ? status.nextChange : null;
      }
    }
    return end !== null && end > now ? formatCountdown(end - now) : null;
  }

  /**
   * 가격 축 애니메이션: moves the price pane's range part of the way from where it was drawn to the
   * fitted one. True when it changed the range (ticks follow). Snaps on new data, a mode change, a
   * locked ratio, or with the setting off; a range the user set by hand is never eased.
   */
  private easeAxis(): boolean {
    const scale = this.mainScale;
    const now = this.win.performance.now();
    const target = { lo: scale.min, hi: scale.max };
    const shown = this.axisShown;
    const snap = this.axisSnap || !shown || !scale.autoScale || !this.settingsValue.priceAxisAnimation || this.settingsValue.lockRatio;
    this.axisSnap = false;
    if (snap) {
      this.axisShown = { ...target, at: now };
      return false;
    }
    const k = 1 - Math.exp(-Math.min(100, Math.max(0, now - shown.at)) / AXIS_TWEEN_TAU);
    const span = Math.max(1e-12, target.hi - target.lo);
    let lo = shown.lo + (target.lo - shown.lo) * k;
    let hi = shown.hi + (target.hi - shown.hi) * k;
    // Within a thousandth of the span: there.
    if (Math.abs(target.lo - lo) < span * 1e-3 && Math.abs(target.hi - hi) < span * 1e-3) [lo, hi] = [target.lo, target.hi];
    this.axisShown = { lo, hi, at: now };
    if (lo === target.lo && hi === target.hi) return false;
    scale.setRange(lo, hi);
    this.animating = true;
    return true;
  }

  /** Auto-scales the price pane to visible candles and overlay indicators; returns the candle extremes. */
  private autoScale(range: IndexRange, overlays: IndicatorOutput[]): Frame['highLow'] {
    const bars = this.chartType === 'heikin' ? heikinAshi(this.store.bars) : this.store.bars;
    let high = -Infinity;
    let low = Infinity;
    let highIndex = -1;
    let lowIndex = -1;
    let maxVolume = 0;
    for (let i = range.from; i <= range.to; i++) {
      const bar = bars[i]!;
      if (bar.high > high) {
        high = bar.high;
        highIndex = i;
      }
      if (bar.low < low) {
        low = bar.low;
        lowIndex = i;
      }
      if (bar.volume && bar.volume > maxVolume) maxVolume = bar.volume;
    }
    // 거래량 이동평균선: drawn over the bars, and kept in the pane (an average can top the visible bars).
    this.volumeMaFrame = this.volumeMaLines(range);
    for (const line of this.volumeMaFrame) for (const v of line.values) if (v > maxVolume) maxVolume = v;
    if ((this.mainScale.autoScale || this.fitOnce) && highIndex >= 0) {
      let min = low;
      let max = high;
      for (const output of overlays) {
        for (const series of output.series) {
          const shift = series.shift ?? 0;
          for (let i = range.from; i <= range.to; i++) {
            const v = series.values[i - shift]!;
            if (v < min) min = v;
            if (v > max) max = v;
          }
        }
      }
      this.mainScale.setRange(min, max);
    }
    if (this.volumeScale.autoScale) this.volumeScale.setRange(0, maxVolume || 1);
    return highIndex >= 0 ? { highIndex, lowIndex } : null;
  }

  private autoScaleIndicator(scale: PriceScale, output: IndicatorOutput, range: IndexRange): void {
    if (!scale.autoScale) return;
    if (output.range) {
      scale.setRange(output.range[0], output.range[1]);
      return;
    }
    const extent = this.valueExtent(output, range);
    if (extent) scale.setRange(extent[0], extent[1]);
    else scale.setRange(0, 1);
  }

  /**
   * An indicator over the candles on its own scale (RSI moved onto the price, Pine's scale.none):
   * its values — fixed range, or what's on screen — spread over the price pane's height, turned
   * into prices there so it's drawn like any overlay. `toPrice` says where a value of its own
   * lands; `lo` / `hi` its range (for its labels).
   */
  private fitOwnScale(output: IndicatorOutput, range: IndexRange, height: number): { output: IndicatorOutput; toPrice: (v: number) => number; lo: number; hi: number } {
    let [lo, hi] = output.range ?? this.valueExtent(output, range) ?? [0, 1];
    if (!(hi - lo > 1e-12)) [lo, hi] = [lo - 1, hi + 1];
    const top = this.mainScale.insetTop + height * OWN_SCALE_MARGIN;
    const bottom = height * (1 - OWN_SCALE_MARGIN);
    const scale = this.mainScale;
    const toPrice = (v: number) => (Number.isFinite(v) ? scale.yToPrice(top + ((hi - v) / (hi - lo)) * Math.max(1, bottom - top)) : Number.NaN);
    return { output: rescaleOutput(output, toPrice), toPrice, lo, hi };
  }

  /** Which scale an indicator is drawn on: its settings, else what its output asks for (a script's), else its type's. */
  private scaleOf(cfg: IndicatorConfig): IndicatorScale {
    const top = this.indicators.parentOf(cfg) ?? cfg;
    return this.indicators.scaleOf(cfg, this.indicators.output(top, this.store.bars, this.dataVersion).scale);
  }

  /** The lowest and highest an indicator reaches on screen (zero for bars and areas, its levels and graphics). */
  private valueExtent(output: IndicatorOutput, range: IndexRange): [number, number] | null {
    let min = Infinity;
    let max = -Infinity;
    for (const series of output.series) {
      if (series.kind === 'histogram' || series.kind === 'columns' || series.kind === 'area') {
        min = Math.min(min, 0);
        max = Math.max(max, 0);
      }
      const shift = series.shift ?? 0;
      for (let i = range.from; i <= range.to; i++) {
        const v = series.values[i - shift]!;
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    // Graphics count where nothing else does (a pane of boxes and labels), or reach past the series.
    const g = graphicsRange(output.graphics, range.from, range.to);
    if (g) [min, max] = [Math.min(min, g[0]), Math.max(max, g[1])];
    for (const level of output.levels ?? []) {
      const v = typeof level === 'number' ? null : level.value;
      if (v !== null && Number.isFinite(v) && Number.isFinite(min)) [min, max] = [Math.min(min, v), Math.max(max, v)];
    }
    return Number.isFinite(min) && Number.isFinite(max) ? [min, max] : null;
  }

  private resolvePalette(): Palette {
    const t = this.theme;
    const s = this.settingsValue;
    const c = (v: string) => this.colors.color(v);
    // A chart theme's text color also gives the muted text (axis labels) and crosshair.
    const muted = s.textColor && /^#[0-9a-f]{6}$/i.test(s.textColor) ? `${s.textColor}99` : null;
    const background = c(s.background ?? t.background);
    const textSecondary = c(muted ?? t.textSecondary);
    const up = c(s.upColor ?? t.up);
    const down = c(s.downColor ?? t.down);
    return {
      background,
      text: c(s.textColor ?? t.text),
      textSecondary,
      grid: c(s.gridColor ?? t.grid),
      border: c(s.paneBorderColor ?? s.gridColor ?? t.border),
      crosshair: c(s.crosshairColor ?? muted ?? t.crosshair),
      up,
      down,
      accent: c(t.accent),
      backgroundBottom: s.backgroundStyle === 'gradient' ? c(s.backgroundBottom ?? shade(background)) : null,
      axisText: s.axisTextColor ? c(s.axisTextColor) : textSecondary,
      axisBackground: s.axisBackground ? c(s.axisBackground) : background,
      upBorder: s.upBorderColor ? c(s.upBorderColor) : up,
      downBorder: s.downBorderColor ? c(s.downBorderColor) : down,
      upWick: s.upWickColor ? c(s.upWickColor) : up,
      downWick: s.downWickColor ? c(s.downWickColor) : down,
      volumeUp: s.volumeUpColor ? c(s.volumeUpColor) : up,
      volumeDown: s.volumeDownColor ? c(s.volumeDownColor) : down,
    };
  }

  private isIntraday(): boolean {
    if (this.resolution) return isIntradayResolution(this.resolution);
    const bars = this.store.bars;
    let minGap = Infinity;
    for (let i = 1; i < Math.min(bars.length, 20); i++) minGap = Math.min(minGap, bars[i]!.time - bars[i - 1]!.time);
    return minGap < DAY_MS;
  }

  private afterFrame(): void {
    const layout = this.layout;
    // Pane ids/heights are part of the key: adding an indicator pane must notify overlays (legends).
    const layoutKey = `${layout.width}:${layout.height}:${layout.plotWidth}:${layout.panesHeight}:${layout.panes.map((p) => `${p.id}@${p.top}`).join(',')}`;
    if (layoutKey !== this.lastLayoutKey) {
      this.lastLayoutKey = layoutKey;
      this.emitter.emit('layoutChange', layout);
    }
    if (this.dataVersion !== this.emittedDataVersion) {
      this.emittedDataVersion = this.dataVersion;
      this.emitter.emit('dataChange', { last: this.store.last() });
    }
    const range = this.timeScale.visibleRange();
    const key = `${range.from}:${range.to}`;
    if (key !== this.lastRangeKey) {
      this.lastRangeKey = key;
      this.emitter.emit('visibleRangeChange', range);
    }
    if (this.store.length > 0) {
      // Older bars before the left edge comes near: the indicators' lookback too (EMA 200 ≈ 900
      // bars), so the values on screen are the same however far back the chart happened to load.
      const missing = HISTORY_TRIGGER_BARS + this.indicatorLookback() - this.timeScale.xToIndexFloat(0);
      if (missing > 0) this.requestHistory(Math.min(MAX_HISTORY_REQUEST, Math.max(this.historyBatchSize, Math.ceil(missing))));
    }
  }

  private requestHistory(countBack = this.historyBatchSize): Promise<void> | null {
    const oldest = this.store.first();
    if (!oldest || this.loadingHistory || this.noMoreHistory || oldest.time === this.historyRequestedFor) return null;
    // Mid-load (setSymbol awaiting the next symbol's bars): the bars on screen are on their way out.
    if (this.symbolLoading) return null;
    this.historyRequestedFor = oldest.time;

    const feed = this.datafeed;
    if (!feed || !this.symbol || !this.resolution) {
      this.emitter.emit('needHistory', { oldestTime: oldest.time });
      return null;
    }
    const token = this.loadToken;
    const request = ++this.historyRequest;
    const current = () => token === this.loadToken && request === this.historyRequest;
    this.loadingHistory = true;
    const to = oldest.time - 1;
    return feed
      .getBars(this.symbol, this.resolution, {
        from: to - resolutionToMs(this.resolution) * countBack,
        to,
        countBack,
      })
      .then((result) => {
        if (!current()) return;
        this.prependData(result.bars, { noMoreData: result.noMoreData || result.bars.length === 0 });
        const first = this.store.first();
        if (first) void this.tradingSync.loadOlder(first.time);
        for (const entry of this.compares.values()) void this.loadOlderCompare(entry);
      })
      .catch((error: unknown) => this.emitter.emit('error', error))
      .finally(() => {
        if (current()) this.loadingHistory = false;
      });
  }

  // ── Crosshair ──────────────────────────────────────────────────────

  private resolveCrosshair(frame: Frame): CrosshairInfo | null {
    const ch = this.crosshair;
    const bars = this.store.bars;
    if (bars.length === 0) return null;
    const outside = ch?.source === 'mouse' && (ch.x < 0 || ch.x > frame.plotWidth || ch.y < 0 || ch.y > frame.panesHeight);
    if (!ch || outside) return this.syncedTime === null ? null : this.resolveSyncedCrosshair(this.syncedTime);

    // A finger past the plot (over the price axis, the time axis) keeps the crosshair at its edge.
    const touch = ch.source === 'touch';
    const px = touch ? Math.min(frame.plotWidth - 1, Math.max(0, ch.x)) : ch.x;
    const py = touch ? Math.min(frame.panesHeight - 1, Math.max(0, ch.y)) : ch.y;
    const slot = this.timeScale.xToIndex(px);
    const index = Math.min(bars.length - 1, Math.max(0, slot));
    const bar = bars[index]!;
    // A drawing being placed or dragged: the crosshair shows where its point goes (a finger's too).
    const drag = this.objectDrag?.kind === 'drawing' ? this.objectDrag : null;
    const drawing = this.drawings.tool !== null || drag !== null;
    // Touch: magnet to the close so a finger doesn't hide the value (unless turned off) — not for a
    // drawing's point, which goes where the finger is.
    const snapped = touch && this.settingsValue.touchCrosshairSnap && !drawing;
    // Past either end of the data (the empty space right of the last bar): the line keeps following
    // the pointer — mouse or finger — slot by slot, and the time axis shows that slot's time; the
    // values stay the nearest bar's. Snapped to the close it stays on the bar it's snapped to.
    const beyond = !snapped && slot !== index;
    const x = this.timeScale.indexToX(beyond ? slot : index);
    const time = beyond ? this.indexToTime(slot) : bar.time;
    // A drawing tool armed (or a drawing's point dragged) with the magnet on: the crosshair goes where
    // the point will land (the same OHLC the press takes, paneCoords().pointAt) — it followed the raw
    // pointer, so near a high the magnet looked off until the drawing was placed (user report, 2026-12-15).
    const magnetY = !snapped && (this.drawings.tool || typeof drag?.part === 'number') && this.magnet !== 'off' && slot === index && py <= this.mainScale.height ? this.magnetY(bar, py) : null;
    const y = snapped ? this.mainScale.priceToY(bar.close) : (magnetY ?? py);
    const pane = this.paneAt(frame, y);
    const raw = pane.scale.yToPrice(y - pane.top);
    const value = magnetY !== null ? magnetPrice(bar, py, (p) => this.mainScale.priceToY(p), this.magnet)! : pane.kind === 'main' ? roundToTick(raw, this.tickSize) : raw;
    return { index, time, bar, value, pane: pane.id, x, y, source: ch.source, snapped: snapped || magnetY !== null };
  }

  /** The magnet's y for a pointer at `y` over `bar` (null: it leaves the point free). */
  private magnetY(bar: Bar, y: number): number | null {
    const price = magnetPrice(bar, y, (p) => this.mainScale.priceToY(p), this.magnet);
    return price === null ? null : this.mainScale.priceToY(price);
  }

  /** The bar containing `time`, as a crosshair without a price (nothing when it's off the data). */
  private resolveSyncedCrosshair(time: number): CrosshairInfo | null {
    const bars = this.store.bars;
    const last = bars[bars.length - 1]!;
    if (time < bars[0]!.time || time >= last.time + this.barInterval()) return null;
    const index = this.store.indexAtOrBefore(time);
    const bar = bars[index];
    if (!bar) return null;
    const x = this.timeScale.indexToX(index);
    if (x < 0 || x > this.timeScale.width) return null;
    return { index, time: bar.time, bar, value: bar.close, pane: 'main', x, y: -1, source: 'sync' };
  }

  /**
   * Where a press with a drawing tool goes: the pane of the drawing being placed (a drag may cross
   * into the next pane), else the pane under the pointer.
   */
  private drawPane(y: number): { coords: PaneCoords; top: number; place: DrawingPlace } | null {
    const f = this.frame;
    if (!f) return null;
    const draft = this.drawings.draftPane;
    const pane = (draft && f.panes.find((p) => p.id === draft)) || this.paneAt(f, y);
    const coords = this.coordsOf(pane.id);
    return coords ? { coords, top: pane.top, place: { pane: pane.id, paneType: this.paneTypeOf(pane.id) } } : null;
  }

  /** A drawing's pane coordinates and top, for dragging it. */
  private drawingAt(id: string): { coords: PaneCoords; top: number } | null {
    const d = this.drawings.drawings.find((x) => x.id === id);
    const pane = d && this.drawingPaneFrame(d);
    const coords = pane && this.coordsOf(pane.id);
    return pane && coords ? { coords, top: pane.top } : null;
  }

  private paneAt(frame: Frame, y: number): PaneFrame {
    return frame.panes.find((p) => y >= p.top && y < p.top + p.height) ?? frame.panes[frame.panes.length - 1]!;
  }

  private setTooltip(key: string | null): void {
    if (key === this.tooltipKey) return;
    this.tooltipKey = key;
    this.invalidate(false);
  }

  private executionTooltip(): Tooltip | null {
    const g = this.tooltipKey ? this.trading.executionGroup(this.tooltipKey) : undefined;
    if (!g) return null;
    const t = TOOLTIP_LABELS[this.locale];
    const side = g.kind === 'liquidation' ? t.liquidation : g.side === 'buy' ? t.buy : t.sell;
    const lines = [
      g.count > 1 ? `${side} ${t.fills(g.count)}` : side,
      `${g.count > 1 ? t.avg : t.price} ${formatPrice(roundToTick(g.averagePrice, this.tickSize), this.pricePrecision)}`,
    ];
    if (g.quantity > 0) lines.push(`${t.qty} ${Number(g.quantity.toFixed(8))}`);
    lines.push(this.formatter.crosshairLabel(g.time, true));
    return { x: g.x, y: g.y, side: g.kind === 'liquidation' ? 'sell' : g.side, lines };
  }

  private emitCrosshair(info: CrosshairInfo | null): void {
    const key = info ? `${info.index}|${info.time}|${info.value}|${info.bar.close}|${info.bar.volume ?? ''}` : '';
    if (key === this.lastCrosshairKey) return;
    this.lastCrosshairKey = key;
    this.emitter.emit('crosshairMove', info);
  }

  // ── Interaction host ───────────────────────────────────────────────

  private paneScale(pane: PaneId): PriceScale {
    if (pane === 'main') return this.mainScale;
    if (pane === 'volume') return this.volumeScale;
    return this.indicatorScales.get(pane) ?? this.mainScale;
  }

  private createInteractionHost(): InteractionHost {
    return {
      zoomEase: () => this.settingsValue.zoomAnimation,
      inertia: () => this.settingsValue.scrollInertia,
      hitTest: (x, y): HitRegion => {
        const f = this.frame;
        if (!f) return { area: 'none', pane: null };
        if (y >= f.panesHeight) return { area: x < f.plotWidth ? 'timeAxis' : 'none', pane: null };
        const border = f.panes.findIndex((p, i) => i > 0 && Math.abs(y - p.top) <= PANE_BORDER_GRAB);
        if (border > 0) return { area: 'paneBorder', pane: f.panes[border]!.id, border };
        return { area: x >= f.plotWidth ? 'priceAxis' : 'plot', pane: this.paneAt(f, y).id };
      },
      plotWidth: () => this.timeScale.width,
      setCrosshair: (x, y, source) => {
        this.crosshair = { x, y, source };
        this.invalidate(false);
      },
      clearCrosshair: () => {
        if (!this.crosshair) return;
        this.crosshair = null;
        this.invalidate(false);
      },
      panTime: (dx) => {
        if (this.settingsValue.lockView) return;
        this.timeScale.pan(dx);
        this.invalidate();
      },
      zoomTime: (anchorX, factor, keepLatest) => {
        if (this.settingsValue.lockView) return;
        this.timeScale.zoom(anchorX, factor, keepLatest);
        this.invalidate();
      },
      panPrice: (pane, dy, total) => {
        if (this.settingsValue.lockView) return;
        // Any pane off 자동 맞춤 moves up and down with the drag (TradingView and Lightweight Charts
        // do the same). A pane below the candles on 자동 맞춤 (거래량, MACD …) is freed by a drag
        // that goes mostly up or down — then it catches up with the pointer — while a sideways pan
        // (a few px of wobble) leaves it fitting. 우클릭 › 이 칸 자동 맞춤 or a double-click on its axis fits it again.
        const scale = this.paneScale(pane);
        if (scale.autoScale) {
          if (pane === 'main' || !total || Math.abs(total.dy) < FREE_PANE_DRAG_PX || Math.abs(total.dy) <= Math.abs(total.dx)) return;
          scale.autoScale = false;
          dy = total.dy;
        }
        scale.pan(dy);
        this.invalidate();
      },
      scalePrice: (pane, factor) => {
        if (this.settingsValue.lockView) return;
        this.paneScale(pane).zoom(factor);
        // With the ratio kept: stretching the price axis sets a new ratio.
        if (pane === 'main' && this.settingsValue.lockRatio && this.priceBarRatio !== null) this.priceBarRatio *= factor;
        this.invalidate();
      },
      resetPriceScale: (pane) => {
        if (this.settingsValue.lockView) return;
        // With the ratio kept this re-centers on the candles (the ratio stays). 자동 맞춤 off by
        // default (ChartOptions.priceAutoScale): the price pane is fitted once and stays off.
        if (pane === 'main') this.fitPrice();
        else this.paneScale(pane).autoScale = true;
        this.invalidate();
      },
      resetView: () => this.resetView(),
      resizePane: (index, dy) => this.resizePane(index, dy),
      contextMenu: (x, y) => {
        // Right-click while a drawing is being placed (a line's first point down): it's called off, as
        // with Esc — no menu.
        if (this.drawings.draftPane !== null) {
          this.drawings.cancel();
          this.invalidate();
          return true;
        }
        const f = this.frame;
        if (!this.emitter.has('contextMenu') || !f || x > f.plotWidth || y > f.panesHeight) return false;
        const pane = this.paneAt(f, y);
        const index = this.timeScale.xToIndex(x);
        const bar = this.store.at(index);
        const coords = this.coordsOf(pane.id);
        const hit = coords && (pane.kind !== 'main' || y <= this.mainScale.height) ? this.drawings.hitTest(coords, x, y - pane.top, HIT_TOLERANCE.mouse, pane.id) : null;
        this.emitter.emit('contextMenu', {
          x,
          y,
          pane: pane.id,
          price: pane.kind === 'main' ? roundToTick(this.mainScale.yToPrice(y), this.tickSize) : null,
          time: bar?.time ?? null,
          drawing: hit?.kind === 'drawing' ? (this.getDrawings().find((d) => d.id === hit.id) ?? null) : null,
        });
        return true;
      },
      resetPaneSizes: () => this.resetPaneSizes(),
      togglePaneSize: (pane) => {
        // A pane is full screen: a double-click closes it. Else a lower pane goes full screen.
        if (this.maximized !== null) this.maximizePane(null);
        else if (pane !== 'main') this.maximizePane(pane);
        else return false;
        return true;
      },
      drawingDoubleClick: (id) => {
        const d = this.drawings.drawings.find((x) => x.id === id);
        if (!d || this.drawings.textEditable(id)) return;
        this.emitter.emit('drawingDoubleClick', { ...d, points: d.points.map((p) => ({ ...p })) });
      },
      plotClick: (x, y) => {
        if (!this.emitter.has('barClick')) return;
        const bar = this.store.at(this.timeScale.xToIndex(x));
        this.emitter.emit('barClick', { x, y, time: bar?.time ?? null });
      },

      toolActive: () => (this.drawings.tool !== null || this.replaySelecting) && this.store.length > 0,
      plotCursor: () => (this.drawings.tool || this.replaySelecting ? 'crosshair' : CURSOR_CSS[this.cursor]),
      erasing: () => this.cursor === 'eraser' && !this.drawings.tool,
      hitObject: (x, y, touch) => {
        const tolerance = touch ? HIT_TOLERANCE.touch : HIT_TOLERANCE.mouse;
        // A pane below the candles: only drawings (drawn on it).
        const f = this.frame;
        const pane = f && y > this.mainScale.height ? this.paneAt(f, y) : null;
        if (pane) {
          const coords = pane.kind === 'main' ? null : this.coordsOf(pane.id);
          return coords ? this.drawings.hitTest(coords, x, y - pane.top, tolerance, pane.id) : null;
        }
        if (y > this.mainScale.height) return null;
        return (
          this.trading.hitTest((p) => this.mainScale.priceToY(p), x, y, tolerance) ??
          this.drawings.hitTest(this.paneCoords(), x, y, tolerance)
        );
      },
      drawingSelected: (hit) => hit.kind === 'drawing' && this.drawings.selectedId === hit.id,
      drawAt: (x, y, shift) => {
        if (this.replaySelecting) {
          const bars = this.store.bars;
          this.startReplay(bars[Math.min(bars.length - 1, Math.max(0, this.timeScale.xToIndex(x)))]!.time);
          return;
        }
        // The pane of the drawing being placed, else the one pressed on (a pane below the candles too).
        const at = this.drawPane(y);
        if (at) this.drawings.createAt(at.coords, x, y - at.top, at.place, shift);
      },
      drawPreview: (x, y, shift) => {
        const at = this.replaySelecting ? null : this.drawPane(y);
        if (at) this.drawings.previewAt(at.coords, x, y - at.top, shift);
      },
      drawRelease: (x, y, moved, shift) => {
        const at = this.replaySelecting ? null : this.drawPane(y);
        if (at) this.drawings.releaseAt(at.coords, x, y - at.top, moved, shift);
      },
      objectDown: (hit, x, y) => {
        // 지우개: a click on a drawing deletes it.
        if (hit.kind === 'drawing' && this.cursor === 'eraser' && !this.drawings.tool) {
          this.objectDrag = null;
          this.drawings.remove(hit.id);
          return;
        }
        this.objectDrag = hit;
        this.reclick = hit.kind === 'drawing' && this.drawings.selectedId === hit.id ? { id: hit.id, x, y } : null;
        if (hit.kind === 'drawing') {
          const at = this.drawingAt(hit.id);
          if (at) this.drawings.beginDrag(at.coords, hit.id, hit.part, x, y - at.top);
        }
        else if (hit.kind === 'execution') this.setTooltip(hit.key); // tap shows details on touch
        else if (hit.kind === 'pull') this.trading.beginPull(hit.id, hit.index);
        else if (hit.kind === 'order' && hit.part === 'line') this.trading.beginDrag(hit.id);
        // A label's button is also a handle: pressed and moved, it drags the line; a tap clicks it.
        else if (hit.kind === 'action') {
          this.actionPress = { y };
          this.trading.beginDrag(hit.id);
        }
      },
      objectMove: (x, y, shift) => {
        const hit = this.objectDrag;
        if (!hit) return;
        if (hit.kind === 'drawing') {
          const at = this.drawingAt(hit.id);
          if (at) this.drawings.dragTo(at.coords, x, y - at.top, shift);
        }
        else if (hit.kind === 'order' && hit.part === 'line') {
          this.trading.dragTo(roundToTick(this.mainScale.yToPrice(y), this.tickSize), x);
        } else if (hit.kind === 'pull') this.trading.pullTo(roundToTick(this.mainScale.yToPrice(y), this.tickSize), x);
        else if (hit.kind === 'action' && this.actionPress) {
          // Not until it's clearly a drag: a hand that shakes on a tap doesn't move the price.
          if (Math.abs(y - this.actionPress.y) < ACTION_DRAG_SLOP && !this.actionPress.dragging) return;
          this.actionPress.dragging = true;
          this.trading.dragTo(roundToTick(this.mainScale.yToPrice(y), this.tickSize), x);
        }
      },
      objectUp: (moved) => {
        const hit = this.objectDrag;
        this.objectDrag = null;
        if (!hit) return;
        if (hit.kind === 'drawing') {
          this.drawings.endDrag(moved);
          // A click on a text drawing that was already selected: type in it.
          const again = this.reclick;
          if (!moved && again && again.id === hit.id && this.drawings.textEditable(hit.id)) this.emitTextEdit(again.id, again.x, again.y);
        } else if (hit.kind === 'order' && hit.part === 'line') this.trading.endDrag();
        else if (hit.kind === 'pull') this.trading.endPull(moved);
        else if (hit.kind === 'action') {
          const dragged = !!this.actionPress?.dragging;
          this.actionPress = null;
          if (dragged) this.trading.endDrag();
          else this.trading.cancelDrag();
          if (!moved && !dragged) {
            const root = this.root.getBoundingClientRect();
            this.trading.action(hit.id, hit.index, (r) => ({ x: root.left + r.x, y: root.top + r.y, w: r.w, h: r.h }));
          }
        }
        else if (hit.kind === 'order' && hit.part === 'cancel' && !moved) this.trading.cancel(hit.id);
      },
      hoverObject: (hit) => this.setTooltip(hit?.kind === 'execution' ? hit.key : null),
      clearSelection: () => {
        this.drawings.select(null);
        // A press away from a ruler (a `transient` drawing) is done with it.
        this.drawings.clearTransient();
        this.setTooltip(null);
      },
    };
  }

  /** Esc cancels a drawing in progress or deselects; Delete/Backspace removes the selected drawing. */
  private observeKeyboard(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (e.key === 'Escape' && this.replaySelecting) {
        this.setReplaySelecting(false);
      } else if (this.keyboardShortcuts && this.replayState && e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowRight')) {
        // TradingView's: Shift+↓ plays or stops, Shift+→ one bar on.
        e.preventDefault();
        if (e.key === 'ArrowRight') this.replayStep();
        else if (this.replayState.timer) this.replayPause();
        else this.replayPlay();
      } else if (e.key === 'Escape' && (this.drawings.tool || this.drawings.selectedId)) {
        this.drawings.cancel();
      } else if (e.key === 'Enter' && this.drawings.finishOpen()) {
        e.preventDefault();
      } else if (!this.keyboardShortcuts) {
        return;
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.drawings.selectedId) {
        e.preventDefault();
        this.drawings.remove(this.drawings.selectedId);
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'c' || e.key === 'C') && this.drawings.selectedId) {
        // Ctrl+C on a selected drawing copies it — unless text on the page is selected (that's copied).
        if (this.win.getSelection?.()?.toString()) return;
        if (this.copyDrawing(this.drawings.selectedId)) e.preventDefault();
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'v' || e.key === 'V') && activeChart === this && this.canPasteDrawing()) {
        e.preventDefault();
        this.pasteDrawing();
      }
    };
    this.doc.addEventListener('keydown', onKeyDown);
    // The chart pressed last is where Ctrl+V pastes.
    activeChart ??= this;
    const onPress = () => (activeChart = this);
    this.root.addEventListener('pointerdown', onPress, true);
    this.cleanups.push(() => {
      this.doc.removeEventListener('keydown', onKeyDown);
      this.root.removeEventListener('pointerdown', onPress, true);
      if (activeChart === this) activeChart = null;
    });
  }

  // ── Environment observers ──────────────────────────────────────────

  /** Repaints when the bar-close countdown ticks over (once a second, only while it shows or changes). */
  private observeCountdown(): void {
    const timer = setInterval(() => {
      if (this.destroyed || this.doc.hidden) return;
      if (this.countdownText() !== this.countdownLabel) this.invalidate();
    }, 1000);
    this.cleanups.push(() => clearInterval(timer));
  }

  private observeSize(): void {
    const apply = (width: number, height: number, now = true) => {
      const dpr = this.win.devicePixelRatio || 1;
      if (width === this.size.width && height === this.size.height && dpr === this.size.dpr) return;
      this.size = { width, height, dpr };
      this.mainLayer.resize(width, height, dpr);
      this.overlayLayer.resize(width, height, dpr);
      if (!now) return this.invalidate();
      // A resized canvas is blank: paint it now, in this frame. A ResizeObserver runs after the frame's
      // animation callbacks and before it's shown, so a paint left to the next frame would show a blank
      // chart for one — on every step of a resize that animates (the drawing bar folding, a split
      // being dragged), it flickered as if drawn anew.
      this.mainDirty = true;
      if (this.rafId) {
        this.win.cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.render();
    };

    const ro = new this.win.ResizeObserver((entries) => {
      const rect = entries[entries.length - 1]?.contentRect;
      if (rect) apply(Math.floor(rect.width), Math.floor(rect.height));
    });
    ro.observe(this.root);
    this.cleanups.push(() => ro.disconnect());

    // devicePixelRatio changes (browser zoom, moving between monitors) don't resize the element.
    let mq: MediaQueryList | null = null;
    const onDprChange = () => {
      apply(this.size.width, this.size.height);
      watchDpr();
    };
    const watchDpr = () => {
      mq?.removeEventListener('change', onDprChange);
      mq = this.win.matchMedia(`(resolution: ${this.win.devicePixelRatio || 1}dppx)`);
      mq.addEventListener('change', onDprChange);
    };
    watchDpr();
    this.cleanups.push(() => mq?.removeEventListener('change', onDprChange));

    const rect = this.root.getBoundingClientRect();
    // (Being set up: the first paint waits for the frame, as before.)
    apply(Math.floor(rect.width), Math.floor(rect.height), false);
  }

  /** Theme values using `var(--x)` follow the host page's dark-mode / theme switches automatically. */
  private observeThemeVariables(): void {
    const onChange = () => {
      const t = this.theme;
      if (!Object.values(t).some((v) => typeof v === 'string' && v.includes('var('))) return;
      this.refreshTheme();
    };
    const mo = new this.win.MutationObserver(onChange);
    for (const el of [this.doc.documentElement, this.doc.body]) {
      if (el) mo.observe(el, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
    }
    const mq = this.win.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', onChange);
    this.cleanups.push(() => {
      mo.disconnect();
      mq.removeEventListener('change', onChange);
    });
  }
}
