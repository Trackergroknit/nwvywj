// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import type { OhlcValues, TimeLink } from '@funnest/charts';
import {
  CHART_THEMES,
  DEFAULT_CHART_SETTINGS,
  matchChartTheme,
  themeSettings,
  resolutionToMs,
  type Bar,
  type Chart,
  type ChartSettings,
  type Datafeed,
  type Palette,
  type PriceScaleMode,
  type Resolution,
  type SymbolInfo,
} from '@funnest/charts';
import { createPortal } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { LAYOUT_GROUPS, LAYOUTS, paneCount } from '../layouts.js';
import { LayoutGlyph } from './layout-menu.js';
import type { MultiControls, WidgetContext } from '../context.js';
import { stringsOf, type Strings } from '../i18n.js';
import { ColorPicker } from './color-picker.js';
import { CloseIcon, ResetIcon } from '../icons.js';
import { useStore } from '../store.js';
import { createTradingChart } from '../trading-chart.js';
import { usePageLayer } from './page-layer.js';

/** Any CSS color (incl. var(--x) already resolved by the browser) → #rrggbb for <input type=color>. */
export function toHex(color: string): string {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return '#000000';
  ctx.fillStyle = '#000000';
  ctx.fillStyle = color;
  return ctx.fillStyle.startsWith('#') ? ctx.fillStyle : '#000000';
}

type Toggle = { [K in keyof ChartSettings]: ChartSettings[K] extends boolean ? K : never }[keyof ChartSettings];
type ToggleRow = { key: Toggle; label: keyof Strings; hint?: keyof Strings };
type Tab = 'look' | 'scale' | 'view' | 'split' | 'motion' | 'symbol';

const GRID: ToggleRow[] = [
  { key: 'gridHorizontal', label: 'settingGridH' },
  { key: 'gridVertical', label: 'settingGridV' },
  { key: 'sessionBreaks', label: 'settingSessionBreaks', hint: 'settingSessionBreaksHint' },
  { key: 'sessionShade', label: 'settingSessionShade', hint: 'settingSessionShadeHint' },
];
/** 가격 축 › 눈금: how the axis counts (the scale choice sits above these). */
const AXIS_ROWS: ToggleRow[] = [
  { key: 'lockRatio', label: 'lockRatio' },
  { key: 'invertScale', label: 'invertScale' },
];
/** 가격 축 › 가격 표시: what's drawn at prices. */
const PRICE_MARK_ROWS: ToggleRow[] = [
  { key: 'lastPriceLine', label: 'settingLastPrice' },
  { key: 'countdown', label: 'settingCountdown' },
  { key: 'extendedPriceLine', label: 'settingExtendedPrice' },
  { key: 'highLowMarkers', label: 'settingHighLow' },
];
/** 표시 › 보이는 것 › 시·고·저·종 값. */
const OHLC_CHOICES: [OhlcValues, keyof Strings][] = [
  ['auto', 'ohlcAuto'],
  ['always', 'ohlcAlways'],
  ['crosshair', 'ohlcCrosshair'],
  ['off', 'ohlcOff'],
];
/** 표시 › 보이는 것. */
const VIEW_ROWS: ToggleRow[] = [{ key: 'volume', label: 'settingVolume' }];
/** 표시 › 조작: how the chart is moved. */
const CONTROL_ROWS: ToggleRow[] = [
  { key: 'navigationButtons', label: 'settingNavButtons' },
  { key: 'touchCrosshairSnap', label: 'settingTouchCrosshairSnap', hint: 'hintTouchCrosshairSnap' },
  { key: 'lockView', label: 'lockView' },
];
const WATERMARK_ROWS: ToggleRow[] = [
  { key: 'symbolWatermark', label: 'settingSymbolWatermark', hint: 'hintSymbolWatermark' },
  { key: 'replayWatermark', label: 'settingReplayWatermark', hint: 'hintReplayWatermark' },
];
/** Only in a split view (createMultiChart): how its charts share a moment. */
const SPLIT_SYNC: { key: 'crosshair' | 'symbol' | 'interval'; label: keyof Strings; hint: keyof Strings }[] = [
  { key: 'crosshair', label: 'splitSyncCrosshair', hint: 'hintSplitSyncCrosshair' },
  { key: 'symbol', label: 'splitSyncSymbol', hint: 'hintSplitSyncSymbol' },
  { key: 'interval', label: 'splitSyncInterval', hint: 'hintSplitSyncInterval' },
];
const TIME_LINK_CHOICES: { link: TimeLink; label: keyof Strings; hint: keyof Strings }[] = [
  { link: 'off', label: 'timeLinkOff', hint: 'hintTimeLinkOff' },
  { link: 'mark', label: 'timeLinkMark', hint: 'hintTimeLinkMark' },
  { link: 'jump', label: 'timeLinkJump', hint: 'hintTimeLinkJump' },
  { link: 'follow', label: 'timeLinkFollow', hint: 'hintTimeLinkFollow' },
];
const MOTION_ROWS: ToggleRow[] = [
  { key: 'zoomAnimation', label: 'settingZoomAnimation', hint: 'hintZoomAnimation' },
  // 이동 관성: how a drag eases out — a motion, with the other animations.
  { key: 'scrollInertia', label: 'settingScrollInertia', hint: 'hintScrollInertia' },
  { key: 'priceAxisAnimation', label: 'settingAxisAnimation', hint: 'hintAxisAnimation' },
  { key: 'priceAnimation', label: 'settingPriceAnimation', hint: 'hintPriceAnimation' },
  { key: 'drawOnLoad', label: 'settingDrawOnLoad', hint: 'hintDrawOnLoad' },
];

type ColorKey = { [K in keyof ChartSettings]: ChartSettings[K] extends string | null ? (K extends 'priceScale' | 'backgroundStyle' | 'timeLink' | 'ohlcValues' ? never : K) : never }[keyof ChartSettings];
type ColorRow = { key: ColorKey; label: keyof Strings; shown: (p: Palette) => string; seeThrough?: boolean };

const CHART_COLORS: ColorRow[] = [
  { key: 'gridColor', label: 'settingGridColor', shown: (p) => p.grid },
  { key: 'paneBorderColor', label: 'settingPaneBorder', shown: (p) => p.border },
  { key: 'crosshairColor', label: 'settingCrosshair', shown: (p) => p.crosshair },
  { key: 'axisTextColor', label: 'settingAxisText', shown: (p) => p.axisText },
  { key: 'axisBackground', label: 'settingAxisBg', shown: (p) => p.axisBackground },
];
const CANDLE_COLORS: ColorRow[] = [
  { key: 'upColor', label: 'settingUpBody', shown: (p) => p.up },
  { key: 'downColor', label: 'settingDownBody', shown: (p) => p.down },
  { key: 'upBorderColor', label: 'settingUpBorder', shown: (p) => p.upBorder },
  { key: 'downBorderColor', label: 'settingDownBorder', shown: (p) => p.downBorder },
  { key: 'upWickColor', label: 'settingUpWick', shown: (p) => p.upWick },
  { key: 'downWickColor', label: 'settingDownWick', shown: (p) => p.downWick },
];
const VOLUME_COLORS: ColorRow[] = [
  { key: 'volumeUpColor', label: 'settingVolumeUp', shown: (p) => p.volumeUp, seeThrough: true },
  { key: 'volumeDownColor', label: 'settingVolumeDown', shown: (p) => p.volumeDown, seeThrough: true },
];

const SCALES: { mode: PriceScaleMode; label: keyof Strings }[] = [
  { mode: 'normal', label: 'scaleNormal' },
  { mode: 'percent', label: 'scalePercentLong' },
  { mode: 'indexed', label: 'scaleIndexed' },
  { mode: 'log', label: 'scaleLog' },
];

/**
 * Chart settings ("차트 설정"), in tabs, with a live demo chart beside them (above them on a
 * phone) drawn with the settings as they are now. Changes apply to the chart immediately, like
 * TradingView; "기본값으로" restores DEFAULT_CHART_SETTINGS.
 */
export function SettingsDialog({ ctx }: { ctx: WidgetContext }) {
  const { locale } = useStore(ctx.store);
  const t = stringsOf(ctx.store.get());
  const [settings, setSettings] = useState(ctx.chart.settings);
  const [tab, setTab] = useState<Tab>('look');
  // The app's switches (asked again after each change, so they show what they did).
  const [, bump] = useState(0);
  const appToggles = ctx.settingsToggles?.(ctx.chart) ?? [];
  useEffect(() => ctx.chart.on('settingsChange', setSettings), [ctx.chart]);

  const close = () => ctx.store.set({ dialog: null });
  // 적용 범위 (a split view): this chart only, or every chart — remembered in this browser.
  const split = useSplitCount(ctx) > 1;
  const [scope, setScope] = useState<'one' | 'all'>(() => (readScope() === 'one' ? 'one' : 'all'));
  const pickScope = (next: 'one' | 'all') => {
    setScope(next);
    writeScope(next);
  };
  // 모든 차트 (the default) reaches the charts a smaller layout hides too, so a split shows them as set.
  const set = (patch: Partial<ChartSettings>) => (scope === 'all' && ctx.multi ? ctx.multi.applySettings(patch) : ctx.chart.setSettings(patch));
  const appSections = ctx.settingsSections?.(ctx.chart) ?? [];
  // Show the effective theme colors when no override is set.
  const themeColor = (name: '--fnc-up' | '--fnc-down' | '--fnc-bg' | '--fnc-border') => toHex(getComputedStyle(ctx.root).getPropertyValue(name).trim());
  const currentTheme = matchChartTheme(settings);
  // The colors drawn now (asked again on each render: settings changes re-render).
  const palette = ctx.chart.paletteInUse;
  const colorRow = ({ key, label, shown, seeThrough }: ColorRow) => (
    <div class="fnc-row fnc-color-row">
      <span class="fnc-toggle-label">{t[label]}</span>
      {settings[key] && (
        <button type="button" class="fnc-color-reset" title={t.followTheme} aria-label={`${t[label]} ${t.followTheme}`} onClick={() => set({ [key]: null })}>
          <ResetIcon />
        </button>
      )}
      <Swatch t={t} label={t[label]} color={toHex(shown(palette))} seeThrough={seeThrough} onPick={(c) => set({ [key]: c })} />
    </div>
  );

  // 장 시작 선 · 마감 선: 굵기, 모양 and 색 on one row each.
  const sessionLineRow = (kind: 'open' | 'close') => {
    const open = kind === 'open';
    const colorKey = open ? 'sessionOpenColor' : 'sessionCloseColor';
    const widthKey = open ? 'sessionOpenWidth' : 'sessionCloseWidth';
    const styleKey = open ? 'sessionOpenStyle' : 'sessionCloseStyle';
    const label = t[open ? 'settingSessionOpenColor' : 'settingSessionCloseColor'];
    return (
      <div class="fnc-row fnc-color-row">
        <span class="fnc-toggle-label">{label}</span>
        {settings[colorKey] && (
          <button type="button" class="fnc-color-reset" title={t.followTheme} aria-label={`${label} ${t.followTheme}`} onClick={() => set({ [colorKey]: null })}>
            <ResetIcon />
          </button>
        )}
        <select class="fnc-settings-select" aria-label={`${label} ${t.lineWidth}`} value={String(settings[widthKey])} onChange={(e) => set({ [widthKey]: Number(e.currentTarget.value) })}>
          {[1, 2, 3, 4].map((w) => (
            <option value={String(w)}>{w}px</option>
          ))}
        </select>
        <select class="fnc-settings-select" aria-label={`${label} ${t.lineStyle}`} value={settings[styleKey]} onChange={(e) => set({ [styleKey]: e.currentTarget.value as ChartSettings['sessionOpenStyle'] })}>
          <option value="solid">{t.lineSolid}</option>
          <option value="dashed">{t.lineDashed}</option>
          <option value="dotted">{t.lineDotted}</option>
        </select>
        <Swatch t={t} label={label} color={toHex(ctx.chart.sessionLineColors[kind])} onPick={(c) => set({ [colorKey]: c })} />
      </div>
    );
  };

  const tabs: [Tab, string][] = [
    ['look', t.settingsTabLook],
    ['scale', t.settingsScale],
    ['view', t.settingsDisplay],
    // 화면 분할: only in the split-view widget (its layout, what its charts share, one moment).
    ...(ctx.multi ? [['split', t.layout] as [Tab, string]] : []),
    ['motion', t.settingsTabMotion],
    ...(appToggles.length > 0 ? [['symbol', t.settingsSymbol] as [Tab, string]] : []),
  ];
  const shown: Tab = tabs.some(([k]) => k === tab) ? tab : 'look';

  // The watermarks are one look for the whole widget: in a split view every pane shows them.
  const setRow = (key: ToggleRow['key'], on: boolean) =>
    ctx.multi && WATERMARK_ROWS.some((r) => r.key === key) ? ctx.multi.applySettings({ [key]: on }) : set({ [key]: on });

  /** The app's sections for a tab (차트 설정 › 가격 축 / 표시): switches, choices, links to its own dialogs. */
  const appRows = (tab: 'scale' | 'view') =>
    appSections
      .filter((sec) => sec.tab === tab && sec.rows.length)
      .map((sec) => (
        <>
          <div class="fnc-section">{sec.title}</div>
          {sec.rows.map((row) =>
            'checked' in row ? (
              <label class="fnc-row fnc-toggle-row">
                <span class="fnc-toggle-label">{row.label}</span>
                {row.hint && <Info text={row.hint} />}
                <input type="checkbox" role="switch" class="fnc-switch" checked={row.checked} onChange={(e) => (row.onChange(e.currentTarget.checked), bump((n) => n + 1))} />
              </label>
            ) : 'options' in row ? (
              <label class="fnc-row fnc-toggle-row">
                <span class="fnc-toggle-label">{row.label}</span>
                {row.hint && <Info text={row.hint} />}
                <select class="fnc-settings-select fnc-app-select" value={row.value} onChange={(e) => (row.onChange(e.currentTarget.value), bump((n) => n + 1))}>
                  {row.options.map((o) => (
                    <option value={o.value}>{o.label}</option>
                  ))}
                </select>
              </label>
            ) : (
              <div class="fnc-row fnc-toggle-row">
                <span class="fnc-toggle-label">{row.label}</span>
                {row.hint && <Info text={row.hint} />}
                <button type="button" class="fnc-action fnc-app-link" onClick={() => (close(), row.onSelect())}>
                  {row.action}
                </button>
              </div>
            ),
          )}
        </>
      ));

  const toggles = (rows: ToggleRow[]) =>
    rows.map(({ key, label, hint }) => (
      <label class="fnc-row fnc-toggle-row">
        <span class="fnc-toggle-label">{t[label]}</span>
        {hint && <Info text={t[hint]} />}
        <input type="checkbox" role="switch" class="fnc-switch" checked={settings[key]} onChange={(e) => setRow(key, e.currentTarget.checked)} />
      </label>
    ));

  // 자동 맞춤: the chart's own state (dragging the price axis turns it off), not a saved setting.
  const [autoScale, setAutoScale] = useState(() => ctx.chart.priceAutoScale);
  const autoScaleRow = (
    <label class="fnc-row fnc-toggle-row">
      <span class="fnc-toggle-label">{t.settingAutoScale}</span>
      <Info text={t.hintAutoScale} />
      <input
        type="checkbox"
        role="switch"
        class="fnc-switch"
        checked={autoScale}
        disabled={settings.lockView}
        onChange={(e) => {
          ctx.chart.setPriceAutoScale(e.currentTarget.checked);
          setAutoScale(ctx.chart.priceAutoScale);
        }}
      />
    </label>
  );

  const anchor = useRef<HTMLSpanElement>(null);
  const layer = usePageLayer(anchor, settings);

  const dialog = (
    <div class="fnc-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div class="fnc-dialog fnc-settings-dialog" role="dialog" aria-modal="true" aria-label={t.chartSettings} onKeyDown={(e) => e.key === 'Escape' && close()}>
        <div class="fnc-dialog-head">
          <b>{t.chartSettings}</b>
          {split && (
            <div class="fnc-seg fnc-scope-seg" role="radiogroup" aria-label={t.settingsScope}>
              {(['one', 'all'] as const).map((k) => (
                <button type="button" role="radio" aria-checked={scope === k} data-tip={k === 'one' ? t.hintScopeOne : t.hintScopeAll} onClick={() => pickScope(k)}>
                  {k === 'one' ? t.scopeOne : t.scopeAll}
                </button>
              ))}
            </div>
          )}
          <button class="fnc-btn" aria-label={t.close} onClick={close}>
            <CloseIcon />
          </button>
        </div>
        <div class="fnc-settings-body">
          <div class="fnc-settings-side">
            <div class="fnc-tabs fnc-settings-tabs" role="tablist" aria-label={t.chartSettings}>
              {tabs.map(([k, label]) => (
                <button type="button" class="fnc-tab" role="tab" aria-selected={shown === k} onClick={() => setTab(k)}>
                  {label}
                </button>
              ))}
            </div>
            <form class="fnc-form fnc-settings-form" onSubmit={(e) => (e.preventDefault(), close())}>
              {shown === 'look' && (
                <>
                  <div class="fnc-section">{t.settingsTheme}</div>
                  <div class="fnc-themes" role="radiogroup" aria-label={t.settingsTheme}>
                    {CHART_THEMES.map((theme) => {
                      const c = theme.colors;
                      const bg = c.background ?? themeColor('--fnc-bg');
                      const grid = c.gridColor ?? themeColor('--fnc-border');
                      const up = c.upColor ?? themeColor('--fnc-up');
                      const down = c.downColor ?? themeColor('--fnc-down');
                      return (
                        <button type="button" role="radio" class="fnc-theme" aria-checked={currentTheme?.id === theme.id} onClick={() => set(themeSettings(theme))}>
                          {/* Two candles on the theme's canvas. */}
                          <svg class="fnc-theme-swatch" viewBox="0 0 56 36" aria-hidden="true">
                            <rect x="0.5" y="0.5" width="55" height="35" rx="5" fill={bg} stroke={grid} />
                            <path d="M4 12h48M4 24h48" stroke={grid} />
                            <path d="M21 6v24" stroke={up} stroke-width="1.5" />
                            <rect x="17" y="11" width="8" height="13" rx="1" fill={up} />
                            <path d="M35 8v22" stroke={down} stroke-width="1.5" />
                            <rect x="31" y="13" width="8" height="11" rx="1" fill={down} />
                          </svg>
                          <span>{theme.name[locale === 'en' ? 'en' : 'ko']}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div class="fnc-section">{t.settingsChart}</div>
                  <div class="fnc-row fnc-color-row">
                    <span class="fnc-toggle-label">{t.settingBackground}</span>
                    {(settings.background || settings.backgroundBottom || settings.backgroundStyle !== 'solid') && (
                      <button
                        type="button"
                        class="fnc-color-reset"
                        title={t.followTheme}
                        aria-label={`${t.settingBackground} ${t.followTheme}`}
                        onClick={() => set({ background: null, backgroundBottom: null, backgroundStyle: 'solid' })}
                      >
                        <ResetIcon />
                      </button>
                    )}
                    <select
                      class="fnc-settings-select"
                      aria-label={t.settingBackground}
                      value={settings.backgroundStyle}
                      onChange={(e) => set({ backgroundStyle: e.currentTarget.value as ChartSettings['backgroundStyle'] })}
                    >
                      <option value="solid">{t.bgSolid}</option>
                      <option value="gradient">{t.bgGradient}</option>
                    </select>
                    <Swatch t={t} label={t.settingBackground} color={toHex(palette.background)} onPick={(c) => set({ background: c })} />
                    {settings.backgroundStyle === 'gradient' && (
                      <Swatch t={t} label={t.bgGradientBottom} color={toHex(palette.backgroundBottom ?? palette.background)} onPick={(c) => set({ backgroundBottom: c })} />
                    )}
                  </div>
                  {CHART_COLORS.map(colorRow)}
                  <div class="fnc-section">{t.settingsCandles}</div>
                  {CANDLE_COLORS.map(colorRow)}
                  <div class="fnc-section">{t.settingVolume}</div>
                  {VOLUME_COLORS.map(colorRow)}
                  {/* 이동평균선: in 거래량 설정 (the volume pane's ⚙), one click away. */}
                  <div class="fnc-row fnc-toggle-row">
                    <span class="fnc-toggle-label">{t.volumeMa}</span>
                    <button type="button" class="fnc-action fnc-app-link" onClick={() => ctx.store.set({ dialog: { kind: 'volumeSettings' } })}>
                      {settings.volumeMa.length ? settings.volumeMa.map((m) => `MA${m.period}`).join(' · ') : t.addVolumeMa}
                    </button>
                  </div>
                  <div class="fnc-section">{t.settingsGrid}</div>
                  {toggles(GRID)}
                  {settings.sessionBreaks && (
                    <>
                      {sessionLineRow('open')}
                      {sessionLineRow('close')}
                      {toggles([{ key: 'sessionCloseDate', label: 'settingSessionCloseDate' }])}
                    </>
                  )}
                </>
              )}
              {shown === 'scale' && (
                <>
                  <div class="fnc-section">{t.settingsAxis}</div>
                  <div class="fnc-seg fnc-settings-seg" role="radiogroup" aria-label={t.settingsScale}>
                    {SCALES.map(({ mode, label }) => (
                      <button type="button" role="radio" aria-checked={settings.priceScale === mode} onClick={() => set({ priceScale: mode })}>
                        {t[label]}
                      </button>
                    ))}
                  </div>
                  {autoScaleRow}
                  {toggles(AXIS_ROWS)}
                  <div class="fnc-section">{t.settingsPriceMarks}</div>
                  {toggles(PRICE_MARK_ROWS)}
                  {appRows('scale')}
                </>
              )}
              {shown === 'view' && (
                <>
                  <div class="fnc-section">{t.settingsShown}</div>
                  {toggles(VIEW_ROWS)}
                  <label class="fnc-row fnc-toggle-row">
                    <span class="fnc-toggle-label">{t.settingOhlcValues}</span>
                    <Info text={t.hintOhlcValues} />
                    <select
                      class="fnc-settings-select fnc-app-select"
                      aria-label={t.settingOhlcValues}
                      value={settings.ohlcValues}
                      onChange={(e) => set({ ohlcValues: e.currentTarget.value as OhlcValues })}
                    >
                      {OHLC_CHOICES.map(([v, label]) => (
                        <option value={v}>{t[label]}</option>
                      ))}
                    </select>
                  </label>
                  <div class="fnc-section">{t.settingsControl}</div>
                  {toggles(CONTROL_ROWS)}
                  <div class="fnc-section">{t.settingsWatermark}</div>
                  {toggles(WATERMARK_ROWS)}
                  {appRows('view')}
                </>
              )}
              {shown === 'split' && ctx.multi && <SplitSettings multi={ctx.multi} timeLink={settings.timeLink} t={t} />}
              {shown === 'motion' && (
                <>
                  <div class="fnc-section">{t.settingsTabMotion}</div>
                  {toggles(MOTION_ROWS)}
                </>
              )}
              {shown === 'symbol' &&
                appToggles.map((item) => (
                  <label class="fnc-row fnc-toggle-row">
                    <span class="fnc-toggle-label">
                      {item.label}
                      {item.hint && <small class="fnc-toggle-hint">{item.hint}</small>}
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      class="fnc-switch"
                      checked={item.checked}
                      onChange={(e) => {
                        item.onChange(e.currentTarget.checked);
                        bump((n) => n + 1);
                      }}
                    />
                  </label>
                ))}
            </form>
          </div>
          <Preview ctx={ctx} settings={settings} t={t} />
        </div>
        <div class="fnc-form-actions fnc-settings-actions">
          <button type="button" class="fnc-action fnc-action-danger" onClick={() => set(DEFAULT_CHART_SETTINGS)}>
            {t.resetDefaults}
          </button>
          <button type="button" class="fnc-action fnc-action-primary" onClick={close}>
            {t.done}
          </button>
        </div>
      </div>
    </div>
  );
  // Over the whole page (the middle of the screen, not of this chart), in a layer of its own;
  // the marker stays where the dialog was asked for, to read the chart's colors from.
  return (
    <>
      <span ref={anchor} hidden />
      {layer && createPortal(dialog, layer)}
    </>
  );
}


/**
 * A color square that opens the palette (and the browser's picker from it). `seeThrough`: shown over a checkerboard at
 * the strength the chart draws it (volume bars), so it reads as the bars do.
 */
function Swatch({ label, color, seeThrough, t, onPick }: { label: string; color: string; seeThrough?: boolean | undefined; t: Strings; onPick(color: string): void }) {
  return (
    <ColorPicker class={seeThrough ? 'fnc-swatch-pick is-see-through' : 'fnc-swatch-pick'} tip={label} value={color} label={label} t={t} onPick={onPick}>
      <span style={{ background: color }} />
    </ColorPicker>
  );
}

/** ⓘ beside a setting: what it does, on hover or focus (a press doesn't flip the switch). */
function Info({ text }: { text: string }) {
  return (
    <span class="fnc-info" tabIndex={0} role="img" aria-label={text} onClick={(e) => e.preventDefault()}>
      {/* The i drawn, not typed: a letter sits where its font puts it, this in the middle. */}
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="5.6" r="1.25" fill="currentColor" />
        <rect x="8" y="7.9" width="2" height="5.6" rx="1" fill="currentColor" />
      </svg>
      <span class="fnc-info-tip" aria-hidden="true">{text}</span>
    </span>
  );
}

/**
 * The demo chart: the real chart widget (legend, volume, buttons, axes) as the chart behind the
 * dialog has it, without indicators, on a made-up market (펀네스트, the Funnest mark, made-up prices) at its
 * interval — a new price every
 * few hundred ms (a new bar every few) so the animations show. Only the toolbar and the drawing bar
 * are left out. It takes every setting as it changes; turning 로드 시 그리기 효과 on loads it again.
 * Nothing of it is stored (storageKey: null), so the real chart's saved layout stays as it is.
 */
function Preview({ ctx, settings, t }: { ctx: WidgetContext; settings: ChartSettings; t: Strings }) {
  const host = useRef<HTMLDivElement>(null);
  const demo = useRef<Chart | null>(null);
  const reload = useRef<() => void>(() => {});

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const real = ctx.chart;
    const locale = ctx.store.get().locale;
    const resolution: Resolution = real.currentResolution ?? '1D';
    const interval = Math.min(resolutionToMs(resolution), 7 * 86_400_000);
    // A made-up market of its own (not the real symbol, not its prices): 펀네스트, with the Funnest mark.
    const symbol: SymbolInfo = {
      symbol: PREVIEW_SYMBOL,
      name: locale === 'en' ? 'Funnest' : '펀네스트',
      exchange: locale === 'en' ? 'Demo' : '데모',
      timezone: real.symbolInfo?.timezone ?? 'Asia/Seoul',
      session: '24x7',
      pricePrecision: 0,
      tickSize: 1,
      logoUrl: FUNNEST_LOGO,
      supportedResolutions: [resolution],
    };
    // Enough history for long indicators (MA 120…) to draw across the screen.
    const volume = 1_200_000;
    const bars = demoBars(PREVIEW_PRICE, interval, 400, volume);
    let timer: ReturnType<typeof setInterval> | null = null;
    const feed: Datafeed = {
      resolveSymbol: async () => symbol,
      getBars: async () => ({ bars: bars.slice(), noMoreData: true }),
      subscribeBars: (_s, _r, onBar) => {
        let ticks = 0;
        timer = setInterval(() => {
          const last = bars[bars.length - 1]!;
          const close = Math.round(last.close + last.close * 0.0025 * (Math.random() - 0.48));
          if (++ticks % 8 === 0) {
            bars.push({ time: last.time + interval, open: last.close, high: Math.max(last.close, close), low: Math.min(last.close, close), close, volume: volume * 0.05 * Math.random() });
          } else {
            bars[bars.length - 1] = { ...last, close, high: Math.max(last.high, close), low: Math.min(last.low, close), volume: (last.volume ?? 0) + volume * 0.04 * Math.random() };
          }
          onBar(bars[bars.length - 1]!);
        }, 450);
        return () => {
          if (timer) clearInterval(timer);
          timer = null;
        };
      },
    };
    const scheme = (ctx.root.closest('[data-color-scheme]') as HTMLElement | null)?.dataset.colorScheme === 'dark' ? 'dark' : 'light';
    const widget = createTradingChart(el, {
      datafeed: feed,
      symbol: PREVIEW_SYMBOL,
      resolution,
      storageKey: null,
      searchHotkey: false,
      drawingToolbar: false,
      attribution: false,
      chartType: real.type,
      colorScheme: scheme,
      theme: real.themeTokens,
      locale,
      settings: real.settings,
      pauseWhenHidden: false,
    });
    demo.current = widget.chart;
    // The real chart's layout: chart type, settings and zoom. Not its indicators (their lines,
    // legends and axis labels would cover the few candles a preview has room for), drawings or
    // comparisons (they belong to real prices).
    const state = { ...real.save(), symbol: PREVIEW_SYMBOL, resolution, indicators: [], drawings: {}, compares: [], paneWeights: {} };
    const load = () => void widget.load(state).catch(() => {});
    reload.current = load;
    load();
    return () => {
      demo.current = null;
      widget.destroy();
    };
  }, [ctx.chart]);

  // Every change on the real chart, on the demo too; 로드 시 그리기 효과 turned on shows itself.
  const drawOnLoad = useRef(settings.drawOnLoad);
  useEffect(() => {
    demo.current?.setSettings(settings);
    if (settings.drawOnLoad && !drawOnLoad.current) reload.current();
    drawOnLoad.current = settings.drawOnLoad;
  }, [settings]);

  return (
    <div class="fnc-settings-preview">
      <div class="fnc-section">{t.settingsPreview}</div>
      <div class="fnc-settings-preview-chart" ref={host} />
      <small class="fnc-toggle-hint">{t.settingsPreviewHint}</small>
    </div>
  );
}

const PREVIEW_SYMBOL = '__fnc_preview';
/** Where the made-up prices end. */
const PREVIEW_PRICE = 12_500;
/** The Funnest mark (as in @internal/brand's LogoMark). */
const FUNNEST_LOGO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8B6CFF"/><stop offset="1" stop-color="#5A3BF0"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#g)"/><path d="M7 13.5C9.5 21.5 17 23.5 23.4 11.2" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><circle cx="24.6" cy="8.6" r="2.9" fill="#FFD43B"/></svg>',
)}`;

/** A made-up random walk of `count` bars ending now at about `price`, volumes around `volume`. */
function demoBars(price: number, interval: number, count: number, volume: number): Bar[] {
  const bars: Bar[] = [];
  const end = Math.floor(Date.now() / interval) * interval;
  let close = price * (1 + (Math.random() - 0.5) * 0.04);
  for (let i = count - 1; i >= 0; i--) {
    const open = close;
    close = open * (1 + (Math.random() - 0.49) * 0.012);
    const high = Math.max(open, close) * (1 + Math.random() * 0.004);
    const low = Math.min(open, close) * (1 - Math.random() * 0.004);
    bars.push({ time: end - i * interval, open, high, low, close, volume: volume * (0.3 + Math.random() * 1.4) });
  }
  // End at `price`, in whole won (the preview's tick).
  const shift = price - close;
  const won = (v: number) => Math.round(v + shift);
  return bars.map((b) => ({ ...b, open: won(b.open), high: won(b.high), low: won(b.low), close: won(b.close) }));
}

/**
 * 화면 분할 tab: the layout (as in 도구 › 화면 분할), what the charts share when one changes
 * (같이 바꾸기), and how they share a moment (시점 맞추기).
 */
function SplitSettings({ multi, timeLink, t }: { multi: MultiControls; timeLink: TimeLink; t: Strings }) {
  const m = useStore(multi.store);
  const [help, setHelp] = useState(false);
  return (
    <>
      <div class="fnc-section">{t.settingsSplitLayout}</div>
      <div class="fnc-tools-layouts fnc-settings-layouts" role="radiogroup" aria-label={t.layout}>
        {LAYOUT_GROUPS.map((group) => (
          <div class="fnc-layout-row">
            <span class="fnc-layout-count">{group[0]!.split('-')[0]}</span>
            {group.map((id) => (
              <button type="button" class="fnc-layout-opt" role="radio" aria-checked={id === m.layout} aria-label={`${t.layout} ${id}`} data-layout={id} onClick={() => multi.setLayout(id)}>
                <LayoutGlyph id={id} />
              </button>
            ))}
          </div>
        ))}
      </div>
      <div class="fnc-section">{t.settingsSplit}</div>
      {SPLIT_SYNC.map(({ key, label, hint }) => (
        <label class="fnc-row fnc-toggle-row">
          <span class="fnc-toggle-label">{t[label]}</span>
          <Info text={t[hint]} />
          <input type="checkbox" role="switch" class="fnc-switch" checked={m.sync[key]} onChange={(e) => multi.setSync({ [key]: e.currentTarget.checked })} />
        </label>
      ))}
      {/* What each choice does: the i opens it under the title (a phone has no hover, and a floating
          tip would be cut by the scrolling list); on a computer each choice also has its own tip. */}
      <div class="fnc-section fnc-section-info">
        <span>{t.settingsTimeLink}</span>
        <button type="button" class="fnc-info fnc-info-btn" aria-expanded={help} aria-label={t.settingsTimeLinkHelp} data-tip={help ? undefined : t.settingsTimeLinkHelp} onClick={() => setHelp(!help)}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="5.6" r="1.25" fill="currentColor" />
            <rect x="8" y="7.9" width="2" height="5.6" rx="1" fill="currentColor" />
          </svg>
        </button>
      </div>
      {help && (
        <div class="fnc-help" role="note">
          <p>{t.hintTimeLink}</p>
          <dl>
            {TIME_LINK_CHOICES.map((c) => (
              <>
                <dt>{t[c.label]}</dt>
                <dd>{t[c.hint]}</dd>
              </>
            ))}
          </dl>
        </div>
      )}
      <div class="fnc-seg fnc-settings-seg fnc-timelink-seg" role="radiogroup" aria-label={t.settingsTimeLink}>
        {TIME_LINK_CHOICES.map(({ link, label, hint }) => (
          <button type="button" role="radio" aria-checked={timeLink === link} data-tip={t[hint]} onClick={() => multi.applySettings({ timeLink: link })}>
            {t[label]}
          </button>
        ))}
      </div>
    </>
  );
}

const SCOPE_KEY = 'fnc-settings-scope';
const readScope = () => {
  try {
    return localStorage.getItem(SCOPE_KEY);
  } catch {
    return null;
  }
};
const writeScope = (v: string) => {
  try {
    localStorage.setItem(SCOPE_KEY, v);
  } catch {
    /* storage blocked: for this visit only */
  }
};
/** Charts on screen in the split view (0 outside one). */
function useSplitCount(ctx: WidgetContext): number {
  const m = ctx.multi ? useStore(ctx.multi.store) : null;
  return m ? paneCount(LAYOUTS[m.layout]) : 0;
}
