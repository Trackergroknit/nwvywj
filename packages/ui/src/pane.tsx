// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import { browserLocale, createChart, type Chart, type ChartOptions, type ChartSettings, type ChartType, type Datafeed, type Resolution } from '@funnest/charts';
import { render } from 'preact';
import { Overlay } from './components/overlay.js';
import type { ContextMenuItems, DrawingActions, IntervalGroup, LegendValues, MultiControls, PriceAxisActions, SearchCategory, SearchExchange, SettingsSections, SettingsToggles, ToolsMenuItems, UiState, WidgetContext } from './context.js';
import { div, type Shell } from './shell.js';
import type { Strings } from './i18n.js';
import { Store } from './store.js';

export interface PaneConfig {
  datafeed: Datafeed;
  chartOptions: Omit<ChartOptions, 'datafeed' | 'theme'>;
  displayTimezone: string;
  resolution: Resolution;
  chartType: ChartType;
  intervalGroups: readonly IntervalGroup[];
  searchCategories: readonly SearchCategory[];
  searchExchanges?: readonly SearchExchange[];
  searchPreviewPerExchange?: number;
  symbolLogo: boolean;
  drawingToolbar: boolean;
  attribution: boolean;
  /** Ctrl/⌘+K opens this widget's symbol search (its footer shows the hint only then). */
  searchHotkey: boolean;
  contextMenuItems?: ContextMenuItems | undefined;
  priceAxisActions?: PriceAxisActions | undefined;
  drawingActions?: DrawingActions | undefined;
  toolsMenuItems?: ToolsMenuItems | undefined;
  settingsToggles?: SettingsToggles | undefined;
  settingsSections?: SettingsSections | undefined;
  legendValues?: LegendValues | undefined;
  onIndicatorsClick?: ((chart: Chart) => void) | undefined;
  multi?: MultiControls | undefined;
  strings?: Partial<Strings> | undefined;
}

/**
 * One chart with its legend/navigation overlay and UI state. The toolbar and drawing bar
 * belong to the shell and are pointed at whichever pane is active.
 */
export interface Pane {
  /** `.fnc-stage`: chart canvas + overlay. The owner places it in the layout. */
  readonly stage: HTMLElement;
  readonly chart: Chart;
  readonly store: Store<UiState>;
  readonly ctx: WidgetContext;
  readonly canSearch: boolean;
  load(symbol: string, resolution: Resolution): Promise<void>;
  /** Every time in this pane in `timeZone` from now on. */
  setDisplayTimezone(timeZone: string): void;
  destroy(): void;
}

export function createPane(shell: Shell, config: PaneConfig): Pane {
  const stage = div('fnc-stage');
  const chartHost = div('fnc-chart-host', stage);
  const overlayHost = div('fnc-overlay', stage);
  const chart = createChart(chartHost, {
    ...config.chartOptions,
    theme: shell.theme(),
    datafeed: config.datafeed,
    displayTimezone: config.displayTimezone,
  });
  chart.setChartType(config.chartType);
  // Shared drawing preferences: 연속 그리기, and each tool's last color / style.
  chart.setKeepDrawingTool(shell.sharedState().keepDrawing);
  chart.setCursorMode(shell.sharedState().cursorMode);
  chart.setMagnetMode(shell.sharedState().magnetMode);
  chart.setDrawingDefaults(shell.drawingDefaults());

  // A chart theme (or custom candle colors) recolors the canvas; what sits on it (legend, buttons, dialogs) follows
  // through the stage's CSS variables so it stays readable on a light or dark canvas.
  const canvasVars = (s: ChartSettings) => {
    const muted = s.textColor && /^#[0-9a-f]{6}$/i.test(s.textColor) ? `${s.textColor}99` : null;
    const vars: [string, string | null][] = [
      ['--fnc-bg', s.background],
      ['--fnc-text', s.textColor],
      ['--fnc-text-2', muted],
      ['--fnc-border', s.gridColor],
      ['--fnc-surface', s.gridColor],
      // Legend values and other up/down text match the candles.
      ['--fnc-up', s.upColor],
      ['--fnc-down', s.downColor],
    ];
    for (const [name, value] of vars) {
      if (value) stage.style.setProperty(name, value);
      else stage.style.removeProperty(name);
    }
    chart.refreshTheme();
  };
  canvasVars(chart.settings);
  chart.on('settingsChange', canvasVars);

  const store = new Store<UiState>({
    locale: config.chartOptions.locale ?? browserLocale(),
    strings: config.strings,
    symbol: null,
    resolution: config.resolution,
    loading: false,
    layout: chart.layout,
    atRealtime: true,
    searchOpen: false,
    searchTarget: 'symbol',
    canUndo: chart.canUndo,
    canRedo: chart.canRedo,
    compares: chart.getCompares(),
    legendItems: chart.legendItems,
    replay: chart.replay,
    chartType: config.chartType,
    drawingTool: null,
    selection: null,
    drawingCount: 0,
    drawingsLocked: false,
    drawbarOpen: false,
    drawingsHidden: chart.drawingsHidden,
    indicators: chart.getIndicators(),
    dialog: null,
    ...shell.sharedState(),
  });

  const syncRealtime = () => store.set({ atRealtime: chart.isAtRealtime() });
  const offs = [
    chart.on('symbolChange', (info) => store.set({ symbol: info, resolution: chart.currentResolution ?? store.get().resolution })),
    chart.on('loadingChange', (loading) => store.set({ loading })),
    chart.on('layoutChange', (layout) => store.set({ layout })),
    chart.on('visibleRangeChange', syncRealtime),
    chart.on('dataChange', syncRealtime),
    chart.on('drawingToolChange', (drawingTool) => store.set({ drawingTool })),
    chart.on('selectionChange', (selection) => store.set({ selection })),
    chart.on('drawingsChange', (drawings) => store.set({ drawingCount: drawings.length, drawingsLocked: drawings.length > 0 && drawings.every((d) => d.style?.locked) })),
    chart.on('indicatorsChange', (indicators) => store.set({ indicators })),
    chart.on('magnetModeChange', (magnetMode) => store.set({ magnet: magnetMode !== 'off', magnetMode })),
    chart.on('drawingsHiddenChange', (drawingsHidden) => store.set({ drawingsHidden })),
    chart.on('cursorModeChange', (cursorMode) => store.set({ cursorMode })),
    // A color or style picked for a drawing: remembered for the tool, in every pane.
    chart.on('drawingDefaultsChange', (defaults) => shell.saveDrawingDefaults(defaults)),
    chart.on('chartTypeChange', (chartType) => store.set({ chartType })),
    chart.on('historyChange', ({ canUndo, canRedo }) => store.set({ canUndo, canRedo })),
    chart.on('comparesChange', (compares) => store.set({ compares })),
    chart.on('legendItemsChange', (legendItems) => store.set({ legendItems })),
    chart.on('replayChange', (replay) => store.set({ replay })),
  ];

  const load = (sym: string, res: Resolution) => {
    store.set({ resolution: res });
    return chart.setSymbol(sym, res).catch((error: unknown) => {
      console.error('funnest-charts: failed to load', sym, res, error);
      store.set({ loading: false });
    });
  };

  const ctx: WidgetContext = {
    root: shell.root,
    chart,
    datafeed: config.datafeed,
    store,
    storage: shell.storage,
    intervalGroups: config.intervalGroups,
    searchCategories: config.searchCategories,
    searchExchanges: config.searchExchanges ?? [],
    searchPreviewPerExchange: config.searchPreviewPerExchange ?? 0,
    displayTimezone: config.displayTimezone,
    showLogo: config.symbolLogo,
    searchHotkey: config.searchHotkey,
    keyboardShortcuts: config.chartOptions.keyboardShortcuts !== false,
    drawingToolbar: config.drawingToolbar,
    attribution: config.attribution,
    contextMenuItems: config.contextMenuItems,
    priceAxisActions: config.priceAxisActions,
    drawingActions: config.drawingActions,
    toolsMenuItems: config.toolsMenuItems,
    settingsToggles: config.settingsToggles,
    settingsSections: config.settingsSections,
    legendValues: config.legendValues ?? 'always',
    onIndicatorsClick: config.onIndicatorsClick,
    slots: shell.slots,
    multi: config.multi,
    setDrawbarCollapsed: shell.setDrawbarCollapsed,
    selectSymbol: (sym) => void load(sym, store.get().resolution),
    selectResolution: (res) => {
      const current = store.get().symbol;
      if (current) void load(current.symbol, res);
    },
    toggleFavoriteInterval: shell.toggleFavoriteInterval,
    addCustomInterval: shell.addCustomInterval,
    removeCustomInterval: shell.removeCustomInterval,
    toggleFavoriteTool: shell.toggleFavoriteTool,
    setKeepDrawing: shell.setKeepDrawing,
    setCursorMode: shell.setCursorMode,
    setMagnetMode: shell.setMagnetMode,
    setDrawingsHidden: shell.setDrawingsHidden,
    setSearchOpen: (open, target = 'symbol') => store.set(open ? { searchOpen: true, searchTarget: target } : { searchOpen: false }),
    screenshot: () => {
      const s = store.get();
      chart.takeScreenshot({ legend: true }).toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${s.symbol?.symbol ?? 'chart'}_${s.resolution}_${new Date().toISOString().slice(0, 10)}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      });
    },
    toggleFullscreen: shell.toggleFullscreen,
  };

  render(<Overlay ctx={ctx} />, overlayHost);

  return {
    stage,
    chart,
    store,
    ctx,
    canSearch: typeof config.datafeed.searchSymbols === 'function',
    load,
    setDisplayTimezone: (timeZone) => {
      chart.setDisplayTimezone(timeZone);
      ctx.displayTimezone = timeZone;
    },
    destroy: () => {
      offs.forEach((off) => off());
      render(null, overlayHost);
      chart.destroy();
      stage.remove();
    },
  };
}
