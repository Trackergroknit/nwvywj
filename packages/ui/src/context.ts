// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import type {
  Chart,
  ChartContextMenu,
  ChartLayout,
  ChartSettings,
  ChartType,
  CompareInfo,
  CursorMode,
  Datafeed,
  Drawing,
  DrawingType,
  IndicatorConfig,
  MagnetMode,
  LegendItem,
  Locale,
  ReplayStatus,
  Resolution,
  SymbolInfo,
} from '@funnest/charts';
import type { LayoutId } from './layouts.js';
import type { WidgetStorage } from './storage.js';
import type { Strings } from './i18n.js';
import type { Store } from './store.js';

export interface UiState {
  locale: Locale;
  /** The app's replacements for built-in words (TradingChartOptions.strings). */
  strings?: Partial<Strings> | undefined;
  symbol: SymbolInfo | null;
  resolution: Resolution;
  loading: boolean;
  layout: ChartLayout;
  atRealtime: boolean;
  fullscreen: boolean;
  searchOpen: boolean;
  /** What a pick in the symbol search does: switch the symbol, or add it as a comparison. */
  searchTarget: 'symbol' | 'compare';
  chartType: ChartType;
  drawingTool: DrawingType | null;
  selection: Drawing | null;
  drawingCount: number;
  /** Every drawing of this pane is locked (the drawing bar's lock-all shows as pressed). */
  drawingsLocked: boolean;
  /** Narrow screens: the drawing bar is hidden until toggled from the toolbar. */
  drawbarOpen: boolean;
  /** 자석 on (weak or strong). */
  magnet: boolean;
  magnetMode: MagnetMode;
  /** The strength the magnet button turns on with. */
  magnetStrength: 'weak' | 'strong';
  indicators: IndicatorConfig[];
  /** Open dialog: indicator picker, or settings for one indicator id. */
  dialog: { kind: 'indicators'; on?: string } | { kind: 'indicatorSettings'; id: string } | { kind: 'chartSettings' } | { kind: 'volumeSettings' } | { kind: 'goToDate'; replay?: boolean } | null;
  /** Intervals pinned as toolbar chips (★ in the interval menu). */
  favoriteIntervals: Resolution[];
  /** Intervals the user added (2시간, 3분…): listed in the interval menu, made from ones the feed sends. */
  customIntervals: Resolution[];
  /** Desktop: the left drawing bar folded away (a small tab brings it back). */
  drawbarCollapsed: boolean;
  /** Tools pinned at the top of the drawing bar (★ in a tool list). */
  favoriteTools: DrawingType[];
  /** 연속 그리기: tools stay armed after each drawing. */
  keepDrawing: boolean;
  /** Every drawing hidden (the drawing bar's 👁). */
  drawingsHidden: boolean;
  /** How the pointer looks (the drawing bar's cursor menu; same in every pane). */
  cursorMode: CursorMode;
  canUndo: boolean;
  canRedo: boolean;
  compares: CompareInfo[];
  /** The app's legend rows (chart.addLegendItem). */
  legendItems: readonly LegendItem[];
  replay: ReplayStatus;
}

/**
 * A menu row's glyph (before the label): 'alert' a bell, 'line' a horizontal line, 'date' a
 * calendar, 'eye' display, 'clock' time, and the chart's own rows' (undo, redo, smooth, lock,
 * ratio, reset, settings).
 */
export type MenuIconName = 'alert' | 'order' | 'line' | 'date' | 'eye' | 'clock' | 'undo' | 'redo' | 'smooth' | 'lock' | 'ratio' | 'reset' | 'settings' | 'copy' | 'fit' | 'maximize' | 'minimize';

/** A row in the chart's right-click menu, or a divider. */
export type ContextMenuItem =
  | {
      label: string;
      shortcut?: string;
      disabled?: boolean;
      /** A glyph before the label (see MenuIconName). Rows without one keep the space, so labels line up. */
      icon?: MenuIconName;
      /** A setting that's on or off: a check mark, and it reads as a checkbox. */
      checked?: boolean;
      onSelect(): void;
    }
  | 'separator';

/** Extra right-click items for a click on `chart` (e.g. "create an alert at this price"). */
export type ContextMenuItems = (target: ChartContextMenu & { chart: Chart }) => ContextMenuItem[];

/**
 * Rows of the + menu on the price axis, at the crosshair's price (a phone's: on a long-press
 * crosshair) — e.g. "이 가격에 알림 만들기", "주문 만들기". A horizontal line at that price is always
 * offered after them.
 */
export type PriceAxisActions = (target: { price: number; chart: Chart }) => ContextMenuItem[];

/** A button an app adds to the bar of a selected drawing. `icon` 'alert' shows a bell (the label is its tooltip); without one, the label. */
export interface DrawingAction {
  label: string;
  icon?: 'alert';
  /** On (e.g. the drawing already has an alert): drawn filled, and aria-pressed. */
  pressed?: boolean;
  onSelect(): void;
}

/** The app's buttons for the selected drawing (e.g. 알림 on a trend line), or none. */
export type DrawingActions = (drawing: Drawing, chart: Chart) => DrawingAction[];

/**
 * A row an app adds to the 도구 (tools) menu, above 차트 설정 — e.g. its own display settings.
 * `icon` is SVG markup (16×16, stroke="currentColor"), from the app itself.
 */
export interface ToolsMenuItem {
  label: string;
  icon?: string;
  disabled?: boolean;
  onSelect(chart: Chart): void;
}

/** A switch an app adds to 차트 설정 (e.g. extended hours for a stock), under its own heading. */
export interface SettingsToggle {
  label: string;
  /** A line under the label. */
  hint?: string;
  checked: boolean;
  onChange(checked: boolean): void;
}

/** The app's switches for 차트 설정, asked when it opens (for the pane's chart); none: no section. */
export type SettingsToggles = (chart: Chart) => SettingsToggle[];

/** A pick-one row in an app's section of 차트 설정 (a select on the right). */
export interface SettingsChoice {
  label: string;
  hint?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange(value: string): void;
}
/** A row that opens something of the app's (its own dialog), shown as a button. */
export interface SettingsLink {
  label: string;
  hint?: string;
  /** The button's text. */
  action: string;
  onSelect(): void;
}
/** One of the app's sections in a tab of 차트 설정: a title and its rows. */
export interface SettingsSection {
  tab: 'scale' | 'view';
  title: string;
  rows: (SettingsToggle | SettingsChoice | SettingsLink)[];
}
/** The app's own sections for 차트 설정, asked when it opens (for the pane's chart). */
export type SettingsSections = (chart: Chart) => SettingsSection[];

/** The app's rows for the 도구 menu, asked each time it opens (for the pane's chart). */
export type ToolsMenuItems = (chart: Chart) => ToolsMenuItem[];

/**
 * The legend's OHLC row: 'always', or 'crosshair' — only while the crosshair is on the chart (a
 * phone's touch), shown over the chart then, so the candles don't move when it appears.
 */
export type LegendValues = 'always' | 'crosshair';

export interface IntervalGroup {
  id: 'ticks' | 'minutes' | 'hours' | 'days';
  intervals: Resolution[];
}

/** A tab in the symbol search dialog. */
export interface SearchCategory {
  id: string;
  label: Record<Locale, string>;
  match(info: SymbolInfo): boolean;
}

/**
 * An exchange listed in the symbol search sidebar from the start (before any results), with its
 * logo. `name` is the `SymbolInfo.exchange` its symbols carry; `label` what to show.
 */
export interface SearchExchange {
  name: string;
  label?: Record<Locale, string>;
  logoUrl?: string;
}

/** Everything components need; created once per widget. */
export interface WidgetContext {
  /** The widget's root element (theme variables live here). */
  root: HTMLElement;
  chart: Chart;
  datafeed: Datafeed;
  store: Store<UiState>;
  storage: WidgetStorage;
  intervalGroups: readonly IntervalGroup[];
  searchCategories: readonly SearchCategory[];
  searchExchanges: readonly SearchExchange[];
  /** Rows per exchange before a "모두 보기" (0: all). */
  searchPreviewPerExchange: number;
  /** IANA zone used for the status-bar clock (KST for Korean users by default). */
  displayTimezone: string;
  showLogo: boolean;
  /** Ctrl/⌘+K opens symbol search (off when the page uses the shortcut for its own search). */
  searchHotkey: boolean;
  /** ChartOptions.keyboardShortcuts: false — no key hints (Ctrl+Z…) in the menus either. */
  keyboardShortcuts: boolean;
  drawingToolbar: boolean;
  /** Show the Funnest logo badge on the chart. */
  attribution: boolean;
  contextMenuItems: ContextMenuItems | undefined;
  priceAxisActions: PriceAxisActions | undefined;
  drawingActions: DrawingActions | undefined;
  toolsMenuItems: ToolsMenuItems | undefined;
  settingsToggles: SettingsToggles | undefined;
  settingsSections: SettingsSections | undefined;
  legendValues: LegendValues;
  /** The app's own indicator browser for the 지표 button (instead of the built-in picker). */
  onIndicatorsClick: ((chart: Chart) => void) | undefined;
  slots: { toolbar: HTMLElement; toolbarEnd: HTMLElement; belowToolbar: HTMLElement; footer: HTMLElement };
  setDrawbarCollapsed(collapsed: boolean): void;
  selectSymbol(symbol: string): void;
  selectResolution(resolution: Resolution): void;
  toggleFavoriteInterval(resolution: Resolution): void;
  addCustomInterval(resolution: Resolution): void;
  removeCustomInterval(resolution: Resolution): void;
  toggleFavoriteTool(tool: DrawingType): void;
  setKeepDrawing(on: boolean): void;
  setCursorMode(mode: CursorMode): void;
  /** 자석 (every pane; kept). */
  setMagnetMode(mode: MagnetMode): void;
  /** Hides or shows the drawings of every pane. */
  setDrawingsHidden(hidden: boolean): void;
  setSearchOpen(open: boolean, target?: 'symbol' | 'compare'): void;
  screenshot(): void;
  toggleFullscreen(): void;
  /** Present in the multi-chart widget: split layout and sync controls for the toolbar. */
  multi?: MultiControls | undefined;
}

/** What linked panes share in the multi-chart widget. */
export interface LayoutSync {
  /** Mirror the crosshair's time in every pane. */
  crosshair: boolean;
  /**
   * Old 시간 범위 동기화, now ChartSettings.timeLink 'follow' (같이 이동): turning it on sets that on
   * every chart; it reads false.
   */
  time: boolean;
  /** Changing the symbol changes it in every pane. */
  symbol: boolean;
  /** Changing the interval changes it in every pane. */
  interval: boolean;
  /** The same indicators in every pane: adding, removing or editing one in a pane does it in all. */
  indicators: boolean;
}

export interface MultiState {
  layout: LayoutId;
  sync: LayoutSync;
  /** Index of the pane the toolbar and drawing bar act on. */
  active: number;
  /** A pane temporarily filling the whole grid. */
  maximized: number | null;
  /** The container is too narrow to split side by side: two panes stack, more show one at a time with pane tabs. */
  narrow: boolean;
}

export interface MultiControls {
  store: Store<MultiState>;
  setLayout(layout: LayoutId): void;
  setSync(patch: Partial<LayoutSync>): void;
  activate(index: number): void;
  toggleMaximize(index?: number): void;
  /** Applies a settings patch to every pane (widget-wide looks such as the watermarks). */
  applySettings(patch: Partial<ChartSettings>): void;
}
