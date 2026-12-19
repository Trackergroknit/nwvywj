// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import { delayLabel, formatCompact, formatPrice, type Bar, type IndicatorControl, type IndicatorLegendItem, type LegendItem, type Locale, type TextField } from '@funnest/charts';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'preact/hooks';
import type { MultiControls, WidgetContext } from '../context.js';
import { resolutionLabel, stringsOf } from '../i18n.js';
import { LAYOUTS, paneCount } from '../layouts.js';
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  EyeIcon,
  EyeOffIcon,
  FunnestMark,
  GearIcon,
  MaximizeIcon,
  LockIcon,
  MinusIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SmallPlusIcon,
  ReplayIcon,
  DiceIcon,
  CalendarIcon,
  ResetIcon,
  RestoreIcon,
  SmallCloseIcon,
  StepIcon,
  ToRealtimeIcon,
  ToChartIcon,
  ToPaneIcon,
} from '../icons.js';
import { useStore } from '../store.js';
import { ContextMenu } from './context-menu.js';
import { SelectionBar } from './drawing-toolbar.js';
import { PriceAxisPlus } from './price-axis-plus.js';
import { SymbolAvatar } from './symbol-avatar.js';

const ZOOM_STEP = 1.25;
const CONTROL_OFFSET = 52; // px above the time axis
/** The zoom/scroll buttons show while the mouse is this close above the time axis (as on TradingView). */
const NAV_NEAR = 100;

const dirClass = (v: number) => (v > 0 ? 'fnc-up' : v < 0 ? 'fnc-down' : 'fnc-flat');

/** 차트 위 컨트롤: an indicator's own controls in its legend row (a click there doesn't open its settings). */
function IndicatorControls({ ctx, id, controls }: { ctx: WidgetContext; id: string; controls: IndicatorControl[] }) {
  const set = (key: string, value: string | number | boolean) => ctx.chart.setIndicatorControl(id, key, value);
  const keep = (e: Event) => e.stopPropagation();
  return (
    <span class="fnc-ind-controls" onClick={keep} onPointerDown={keep} onKeyDown={keep}>
      {controls.map((c) => {
        if (c.kind === 'toggle')
          return (
            <button type="button" class="fnc-ind-toggle" aria-pressed={c.value === true} title={c.label} onClick={() => set(c.key, c.value !== true)}>
              {c.label}
            </button>
          );
        if (c.kind === 'select')
          return (
            <select
              class="fnc-ind-select"
              aria-label={c.label}
              title={c.label}
              value={String(c.value)}
              onChange={(e) => {
                const raw = e.currentTarget.value;
                const option = c.options?.find((o) => String(o.value) === raw);
                if (option) set(c.key, option.value);
              }}
            >
              {(c.options ?? []).map((o) => (
                <option value={String(o.value)}>{o.label}</option>
              ))}
            </select>
          );
        const n = Number(c.value);
        const step = c.step && c.step > 0 ? c.step : 1;
        const decimals = Math.max(0, (String(step).split('.')[1] ?? '').length);
        const bound = (v: number) => Math.min(c.max ?? Infinity, Math.max(c.min ?? -Infinity, Number(v.toFixed(decimals))));
        return (
          <span class="fnc-ind-step" title={c.label}>
            <button type="button" aria-label={`${c.label} −`} disabled={c.min !== undefined && n <= c.min} onClick={() => set(c.key, bound(n - step))}>
              −
            </button>
            <b>{Number.isFinite(n) ? n.toFixed(decimals) : '—'}</b>
            <button type="button" aria-label={`${c.label} +`} disabled={c.max !== undefined && n >= c.max} onClick={() => set(c.key, bound(n + step))}>
              +
            </button>
          </span>
        );
      })}
    </span>
  );
}

/**
 * A legend row under a finger (no hover to show its small buttons): a tap shows them (×, ⚙, move…)
 * on the right as hovering does with a mouse, and a press held ~0.45 s opens the row's settings.
 * Anywhere else the next tap puts them away. A mouse keeps the click (settings) and hover (buttons).
 */
function useRowTouch(onLong: (() => void) | undefined) {
  const [shown, setShown] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> | null; long: boolean; touch: boolean }>({ x: 0, y: 0, timer: null, long: false, touch: false });
  const stop = () => {
    if (press.current.timer) clearTimeout(press.current.timer);
    press.current.timer = null;
  };
  useEffect(() => {
    if (!shown) return;
    const away = (e: PointerEvent) => !row.current?.contains(e.target as Node) && setShown(false);
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [shown]);
  useEffect(() => stop, []);
  return {
    shown,
    props: {
      ref: row,
      onPointerDown: (e: PointerEvent) => {
        const p = press.current;
        // Phones and tablets only: a computer keeps hover and click even on a touch screen.
        p.touch = e.pointerType !== 'mouse' && typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
        p.long = false;
        stop();
        if (!p.touch || !onLong || (e.target as HTMLElement).closest('.fnc-ind-actions, .fnc-ind-eye, .fnc-ind-controls')) return;
        p.x = e.clientX;
        p.y = e.clientY;
        p.timer = setTimeout(() => {
          p.timer = null;
          p.long = true;
          setShown(false);
          onLong();
        }, 450);
      },
      onPointerMove: (e: PointerEvent) => {
        const p = press.current;
        if (p.timer && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) stop();
      },
      onPointerUp: stop,
      onPointerCancel: stop,
      onContextMenu: (e: Event) => press.current.touch && e.preventDefault(),
    },
    /** Handles a click: true when the finger already did (long press, or a tap that shows / hides). */
    tap: (e: MouseEvent): boolean => {
      const p = press.current;
      if (!p.touch) return false;
      if (p.long) {
        p.long = false;
        return true;
      }
      if ((e.target as HTMLElement).closest('.fnc-ind-actions, .fnc-ind-eye, .fnc-ind-controls')) return false;
      setShown((v) => !v);
      return true;
    },
  };
}

/** `values`: show its numbers (시·고·저·종 값 'crosshair': only while the crosshair is on the chart). */
function IndicatorItem({ ctx, item, values = true }: { ctx: WidgetContext; item: IndicatorLegendItem; values?: boolean }) {
  const t = stringsOf(ctx.store.get());
  const settings = () => ctx.store.set({ dialog: { kind: 'indicatorSettings', id: item.id } });
  const touch = useRowTouch(settings);
  return (
    <div
      {...touch.props}
      class={`${item.visible && !item.offInterval ? 'fnc-ind' : 'fnc-ind fnc-ind-hidden'}${touch.shown ? ' is-touched' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={`${item.title} ${t.indicatorSettings}`}
      onClick={(e) => {
        if (touch.tap(e)) return;
        if ((e.target as HTMLElement).closest('.fnc-ind-actions')) return;
        settings();
      }}
      onKeyDown={(e) => e.key === 'Enter' && ctx.store.set({ dialog: { kind: 'indicatorSettings', id: item.id } })}
    >
      <button
        class="fnc-ind-btn fnc-ind-eye"
        data-tip={item.visible ? t.hide : t.show}
        aria-label={`${item.title} ${item.visible ? t.hide : t.show}`}
        aria-pressed={!item.visible}
        onClick={(e) => {
          e.stopPropagation();
          ctx.chart.setIndicatorVisible(item.id, !item.visible);
        }}
      >
        {item.visible ? <EyeIcon /> : <EyeOffIcon />}
      </button>
      <span class="fnc-ind-title">{item.title}</span>
      {item.controls && item.visible && <IndicatorControls ctx={ctx} id={item.id} controls={item.controls} />}
      {values && item.visible && item.values.map((v) => (
        <b style={{ color: v.color }} data-tip={v.label}>
          {v.value}
        </b>
      ))}
      <span class="fnc-ind-actions">
        {/* Order: among the overlays (legend order), or which pane comes first. */}
        {ctx.chart.canMoveIndicator(item.id, -1) && (
          <button class="fnc-ind-btn" data-tip={t.moveIndicatorUp} aria-label={`${item.title} ${t.moveIndicatorUp}`} onClick={(e) => {
              e.stopPropagation();
              ctx.chart.moveIndicator(item.id, -1);
            }}>
            <ChevronUpIcon />
          </button>
        )}
        {ctx.chart.canMoveIndicator(item.id, 1) && (
          <button class="fnc-ind-btn" data-tip={t.moveIndicatorDown} aria-label={`${item.title} ${t.moveIndicatorDown}`} onClick={(e) => {
              e.stopPropagation();
              ctx.chart.moveIndicator(item.id, 1);
            }}>
            <ChevronDownIcon />
          </button>
        )}
        {/* 위치: onto the candles (its own scale) or into a pane of its own. */}
        {!item.parent && (
          <button
            class="fnc-ind-btn"
            data-tip={item.placement === 'main' ? t.moveToPane : t.moveToChart}
            aria-label={`${item.title} ${item.placement === 'main' ? t.moveToPane : t.moveToChart}`}
            onClick={(e) => {
              e.stopPropagation();
              ctx.chart.setIndicatorPlacement(item.id, item.placement === 'main' ? 'pane' : 'main');
            }}
          >
            {item.placement === 'main' ? <ToPaneIcon /> : <ToChartIcon />}
          </button>
        )}
        {item.hostable && ctx.chart.indicatorsOnIndicator().length > 0 && (
          <button
            class="fnc-ind-btn"
            data-tip={t.addIndicatorOn}
            aria-label={`${item.title} ${t.addIndicatorOn}`}
            onClick={(e) => {
              e.stopPropagation();
              ctx.store.set({ dialog: { kind: 'indicators', on: item.id } });
            }}
          >
            <SmallPlusIcon />
          </button>
        )}
        <button
          class="fnc-ind-btn"
          data-tip={t.indicatorSettings}
          aria-label={`${item.title} ${t.indicatorSettings}`}
          onClick={() => ctx.store.set({ dialog: { kind: 'indicatorSettings', id: item.id } })}
        >
          <GearIcon />
        </button>
        <button
          class="fnc-ind-btn"
          data-tip={t.removeIndicator}
          aria-label={`${item.title} ${t.removeIndicator}`}
          onClick={() => ctx.chart.removeIndicator(item.id)}
        >
          <SmallCloseIcon />
        </button>
      </span>
    </div>
  );
}

/** An app's row (chart.addLegendItem): 👁 if it can hide, its name, ⚙ and × if it offers them. */
function AppItem({ ctx, item }: { ctx: WidgetContext; item: LegendItem }) {
  const t = stringsOf(ctx.store.get());
  const touch = useRowTouch(item.onSettings ? () => item.onSettings?.() : undefined);
  return (
    <div {...touch.props} class={`${item.visible ? 'fnc-ind' : 'fnc-ind fnc-ind-hidden'}${touch.shown ? ' is-touched' : ''}`} onClick={(e) => touch.tap(e)}>
      {item.onToggle && (
        <button
          class="fnc-ind-btn fnc-ind-eye"
          data-tip={item.visible ? t.hide : t.show}
          aria-label={`${item.name} ${item.visible ? t.hide : t.show}`}
          aria-pressed={!item.visible}
          onClick={() => ctx.chart.setLegendItemVisible(item.id, !item.visible)}
        >
          {item.visible ? <EyeIcon /> : <EyeOffIcon />}
        </button>
      )}
      <span class="fnc-ind-title">{item.name}</span>
      <span class="fnc-ind-actions">
        {item.onSettings && (
          <button class="fnc-ind-btn" data-tip={t.indicatorSettings} aria-label={`${item.name} ${t.indicatorSettings}`} onClick={() => item.onSettings?.()}>
            <GearIcon />
          </button>
        )}
        {item.onRemove && (
          <button class="fnc-ind-btn" data-tip={t.removeIndicator} aria-label={`${item.name} ${t.removeIndicator}`} onClick={() => item.onRemove?.()}>
            <SmallCloseIcon />
          </button>
        )}
      </span>
    </div>
  );
}

/**
 * The volume pane's row: its name and the bar's volume, its moving averages (MA20 12.3만, in their
 * line colors), ⚙ (거래량 설정) and × (hide the pane). Clicking the row opens 거래량 설정 too, like
 * an indicator's row (phones have no ⚙: no hover).
 */
function VolumeItem({ ctx, value, averages, locale }: { ctx: WidgetContext; value: string | null; averages: { period: number; color: string; value: number | null }[]; locale: Locale }) {
  const t = stringsOf(ctx.store.get());
  const open = () => ctx.store.set({ dialog: { kind: 'volumeSettings' } });
  const touch = useRowTouch(open);
  return (
    <div
      {...touch.props}
      class={`fnc-ind fnc-volume-item${touch.shown ? ' is-touched' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={t.volumeSettings}
      onClick={(e) => !touch.tap(e) && !(e.target as HTMLElement).closest('.fnc-ind-actions') && open()}
      onKeyDown={(e) => e.key === 'Enter' && open()}
    >
      <span class="fnc-ind-title">{t.settingVolume}</span>
      {value !== null && <b class="fnc-flat">{value}</b>}
      {averages.map((a) => (
        <span class="fnc-volume-ma">
          MA{a.period} <b style={{ color: a.color }}>{a.value === null ? '—' : formatCompact(a.value, locale)}</b>
        </span>
      ))}
      <span class="fnc-ind-actions">
        {ctx.chart.canMoveIndicator('volume', -1) && (
          <button class="fnc-ind-btn" data-tip={t.moveIndicatorUp} aria-label={`${t.settingVolume} ${t.moveIndicatorUp}`} onClick={() => ctx.chart.moveIndicator('volume', -1)}>
            <ChevronUpIcon />
          </button>
        )}
        {ctx.chart.canMoveIndicator('volume', 1) && (
          <button class="fnc-ind-btn" data-tip={t.moveIndicatorDown} aria-label={`${t.settingVolume} ${t.moveIndicatorDown}`} onClick={() => ctx.chart.moveIndicator('volume', 1)}>
            <ChevronDownIcon />
          </button>
        )}
        <button
          class="fnc-ind-btn"
          data-tip={t.volumeSettings}
          aria-label={t.volumeSettings}
          onClick={() => ctx.store.set({ dialog: { kind: 'volumeSettings' } })}
        >
          <GearIcon />
        </button>
        <button class="fnc-ind-btn" data-tip={t.hideVolume} aria-label={t.hideVolume} onClick={() => ctx.chart.setVolumeVisible(false)}>
          <SmallCloseIcon />
        </button>
      </span>
    </div>
  );
}

function Legend({ ctx }: { ctx: WidgetContext }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const [hover, setHover] = useState<{ bar: Bar; prev: Bar | undefined; index: number } | null>(null);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const offs = [
      ctx.chart.on('crosshairMove', (info) =>
        setHover(info ? { bar: info.bar, prev: ctx.chart.bars[info.index - 1], index: info.index } : null),
      ),
      ctx.chart.on('dataChange', () => refresh(undefined)),
      // 차트 설정 › 시·고·저·종 값.
      ctx.chart.on('settingsChange', () => refresh(undefined)),
      // Compare values are % from the first visible bar, so they change while scrolling.
      ctx.chart.on('visibleRangeChange', () => ctx.store.get().compares.length > 0 && refresh(undefined)),
    ];
    return () => offs.forEach((off) => off());
  }, [ctx.chart]);

  // Reserve the legend's height at the top of the price pane so it never covers candles
  // (it wraps to more lines on narrow screens).
  const ref = useRef<HTMLDivElement>(null);
  // 시·고·저·종 값: the chart's setting, else (auto) the widget's.
  const chosen = ctx.chart.settings.ohlcValues;
  const mode = chosen === 'auto' || !chosen ? ctx.legendValues : chosen;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  // 'crosshair' mode: while the crosshair is on, the values (OHLC, indicators) show over the chart.
  const tracking = useRef(false);
  tracking.current = mode === 'crosshair' && !!hover;
  // While the pointer is on the chart the values are the hovered bar's: their widths change from
  // bar to bar, and a narrow legend wraps (거래량 onto a second line) or unwraps. The room kept for
  // it stays as it was until the pointer leaves, so the candles don't grow and shrink under it.
  const hovering = useRef(false);
  hovering.current = !!hover;
  const measure = useRef<() => void>(() => {});
  // Live prices do it too: a new price, a longer volume and the line wraps, a shorter one and it
  // doesn't. So the room only grows — it starts over when what the legend holds changes (another
  // symbol or interval, another width, rows added or taken away), not with the values.
  const kept = useRef<{ key: string; px: number }>({ key: '', px: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // In 'crosshair' mode the OHLC row and the indicator values come and go over the chart: they
    // don't count, so the candles stay put when they appear.
    const update = () => {
      if (tracking.current || hovering.current) return;
      const floating = modeRef.current === 'crosshair' ? el.querySelector<HTMLElement>('.fnc-legend-values') : null;
      const px = el.offsetTop + el.offsetHeight - (floating ? floating.offsetHeight + 2 : 0) + 4;
      const { symbol, resolution } = ctx.store.get();
      const key = `${symbol?.symbol ?? ''}|${resolution}|${el.offsetWidth}|${el.getElementsByTagName('*').length}`;
      kept.current = key === kept.current.key ? { key, px: Math.max(kept.current.px, px) } : { key, px };
      ctx.chart.setTopInset(kept.current.px);
    };
    measure.current = update;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ctx.chart]);
  // The pointer left: measure the legend as it is now (the latest bar's values).
  useEffect(() => {
    if (!hover) measure.current();
  }, [!!hover]);

  if (!s.symbol) return <div class="fnc-legend" ref={ref} />;
  const bars = ctx.chart.bars;
  const bar = hover?.bar ?? bars[bars.length - 1];
  const prev = hover ? hover.prev : bars[bars.length - 2];
  const fmt = (p: number) => formatPrice(p, s.symbol!.pricePrecision);

  let values = null;
  if (bar && mode !== 'off' && (mode === 'always' || hover)) {
    const cls = dirClass(bar.close - bar.open);
    const change = prev ? bar.close - prev.close : 0;
    // Against the size of the previous close (a spread can be below zero: −30 → −28 is up).
    const pct = prev && prev.close ? (change / Math.abs(prev.close)) * 100 : 0;
    const sign = change > 0 ? '+' : '';
    values = (
      <div class={mode === 'crosshair' ? 'fnc-legend-values fnc-legend-values-float' : 'fnc-legend-values'}>
        <span>
          {t.open} <b class={cls}>{fmt(bar.open)}</b>
        </span>
        <span>
          {t.high} <b class={cls}>{fmt(bar.high)}</b>
        </span>
        <span>
          {t.low} <b class={cls}>{fmt(bar.low)}</b>
        </span>
        <span>
          {t.close_} <b class={cls}>{fmt(bar.close)}</b>
        </span>
        <b class={dirClass(change)}>
          {sign}
          {fmt(change)} ({sign}
          {pct.toFixed(2)}%)
        </b>
        {bar.volume !== undefined && (
          <span>
            {t.volume} <b class="fnc-flat">{formatCompact(bar.volume, s.locale)}</b>
          </span>
        )}
      </div>
    );
  }

  // Indicator values follow the crosshair, else the latest bar. 'crosshair' mode (phones): names
  // only until the chart is held, then the values there (as TradingView's app).
  const items = s.indicators.length ? ctx.chart.indicatorLegend(hover?.index) : [];
  const showValues = mode !== 'crosshair' || !!hover;
  const overlayItems = items.filter((i) => i.overlay);
  const paneLegends = s.layout.panes
    .filter((p) => p.kind === 'indicator')
    .map((pane) => ({ pane, item: items.find((i) => i.id === pane.id), kids: items.filter((i) => i.parent === pane.id) }));
  const volumePane = s.layout.panes.find((p) => p.kind === 'volume');
  // A lower pane full screen (double-click / menu): the price pane is hidden, and its legend with
  // it (kept in the page so its size is measured again when it comes back).
  const big = ctx.chart.maximizedPane !== null;

  return (
    <>
      <div class={tracking.current ? 'fnc-legend is-tracking' : 'fnc-legend'} ref={ref} style={{ display: big ? 'none' : '' }}>
        <div class="fnc-legend-title">
          {ctx.showLogo && <SymbolAvatar info={s.symbol} size={18} />}
          <b>{s.symbol.name}</b>
          <span>·</span>
          <span>{resolutionLabel(s.resolution, s.locale)}</span>
          <span>·</span>
          <span>{s.symbol.exchange}</span>
          {!!s.symbol.delayMinutes && (
<span class="fnc-legend-delay">{delayLabel(s.symbol.delayMinutes, s.locale)}</span>
          )}
          {s.loading && <span class="fnc-spinner" role="status" />}
        </div>
        {values}
        {s.compares.length > 0 &&
          ctx.chart.compareLegend(hover?.index).map((c) => (
            <div class="fnc-cmp">
              <i class="fnc-cmp-dot" style={{ background: c.color }} />
              <span class="fnc-cmp-name">{c.name}</span>
              <b>{c.value}</b>
              <button
                class="fnc-ind-btn"
                data-tip={t.removeCompare}
                aria-label={`${c.name} ${t.removeCompare}`}
                onClick={() => ctx.chart.removeCompare(c.symbol)}
              >
                <SmallCloseIcon />
              </button>
            </div>
          ))}
        {!collapsed && overlayItems.map((item) => <IndicatorItem ctx={ctx} item={item} values={showValues} />)}
        {!collapsed && s.legendItems.map((item) => <AppItem ctx={ctx} item={item} />)}
        {/* Collapse (an up arrow) at the end of the list; collapsed, a small bar brings it back. */}
        {overlayItems.length + s.legendItems.length > 0 &&
          (collapsed ? (
            <button class="fnc-ind-handle" aria-expanded="false" aria-label={t.expand} data-tip={t.expand} onClick={() => setCollapsed(false)}>
              <span />
            </button>
          ) : (
            <button class="fnc-ind-collapse" aria-expanded="true" aria-label={t.collapse} data-tip={t.collapse} onClick={() => setCollapsed(true)}>
              <ChevronUpIcon />
            </button>
          ))}
      </div>
      {volumePane && (
        <div class="fnc-legend fnc-pane-legend" style={{ top: `${volumePane.top + 4}px` }}>
          <VolumeItem ctx={ctx} value={bar?.volume !== undefined ? formatCompact(bar.volume, s.locale) : null} averages={ctx.chart.volumeAverages(hover?.index)} locale={s.locale} />
        </div>
      )}
      {paneLegends.map(
        ({ pane, item, kids }) =>
          item && (
            <div class={tracking.current ? 'fnc-legend fnc-pane-legend is-tracking' : 'fnc-legend fnc-pane-legend'} style={{ top: `${pane.top + 4}px` }}>
              <IndicatorItem ctx={ctx} item={item} values={showValues} />
              {kids.map((kid) => (
                <IndicatorItem ctx={ctx} item={kid} values={showValues} />
              ))}
            </div>
          ),
      )}
    </>
  );
}

function NavControls({ ctx }: { ctx: WidgetContext }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  // Chart settings → "확대·이동 버튼" hides the zoom/scroll group (the jump-to-latest button stays).
  const [showButtons, setShowButtons] = useState(ctx.chart.settings.navigationButtons);
  const [locked, setLocked] = useState(ctx.chart.settings.lockView);
  useEffect(
    () =>
      ctx.chart.on('settingsChange', (settings) => {
        setShowButtons(settings.navigationButtons);
        setLocked(settings.lockView);
      }),
    [ctx.chart],
  );
  // Shown only while the mouse is near the chart's bottom (not over the whole chart), so they don't
  // sit over the lowest pane (an indicator) while you look at it.
  const nav = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const { plotWidth, panesHeight } = s.layout;
  const shown = (showButtons || locked) && !(s.replay.active || s.replay.selecting);
  useEffect(() => {
    const overlay = nav.current?.closest<HTMLElement>('.fnc-overlay');
    const host = overlay?.parentElement;
    if (!shown || !overlay || !host) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = overlay.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      setNear(x >= 0 && x <= plotWidth && y >= panesHeight - NAV_NEAR && y <= panesHeight + 30);
    };
    const leave = () => setNear(false);
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', leave);
    return () => {
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerleave', leave);
    };
  }, [shown, plotWidth, panesHeight]);
  if (plotWidth <= 0) return null;
  const top = panesHeight - CONTROL_OFFSET;
  const page = () => Math.max(1, Math.round(plotWidth / ctx.chart.timeScale.barSpacing / 3));

  const button = (label: string, onClick: () => void, icon: JSX.Element) => (
    <button class="fnc-btn" data-tip={label} aria-label={label} onClick={onClick}>
      {icon}
    </button>
  );

  return (
    <>
      {shown && (
      <div ref={nav} class={`fnc-nav${locked ? ' fnc-nav-locked' : ''}${near ? ' is-near' : ''}`} style={{ left: `${plotWidth / 2}px`, top: `${top}px` }}>
        {/* 차트 고정: only the lock shows (pressed), to unlock. */}
        {!locked && button(t.zoomOut, () => ctx.chart.zoom(1 / ZOOM_STEP), <MinusIcon />)}
        {!locked && button(t.zoomIn, () => ctx.chart.zoom(ZOOM_STEP), <PlusIcon />)}
        {!locked && button(t.scrollBack, () => ctx.chart.scrollBars(-page()), <ChevronLeftIcon />)}
        {!locked && button(t.scrollForward, () => ctx.chart.scrollBars(page()), <ChevronRightIcon />)}
        {!locked && button(t.resetView, () => ctx.chart.resetView(), <ResetIcon />)}
        <button
          class={locked ? 'fnc-btn fnc-btn-on' : 'fnc-btn'}
          data-tip={locked ? t.unlockView : t.lockView}
          aria-label={locked ? t.unlockView : t.lockView}
          aria-pressed={locked}
          onClick={() => ctx.chart.setSettings({ lockView: !locked })}
        >
          <LockIcon open={!locked} />
        </button>
        {/* ✕: hides these buttons (차트 설정 → 확대·이동 버튼 turns them back on). */}
        {!locked && (
          <>
            <div class="fnc-sep" />
            {button(t.hideNavButtons, () => ctx.chart.setSettings({ navigationButtons: false }), <SmallCloseIcon />)}
          </>
        )}
      </div>
      )}
      {!s.atRealtime && (
        <button
          class="fnc-realtime"
          style={{ left: `${plotWidth - 44}px`, top: `${top}px` }}
          data-tip={t.toRealtime}
          aria-label={t.toRealtime}
          onClick={() => ctx.chart.scrollToRealtime()}
        >
          <ToRealtimeIcon />
        </button>
      )}
    </>
  );
}

const ATTRIBUTION_URL = 'https://charts.funnest.xyz/?utm_source=chart&utm_medium=attribution';

/** Bottom-left logo badge (like the TradingView mark): "Charts by Funnest". */
function Attribution({ ctx }: { ctx: WidgetContext }) {
  const s = useStore(ctx.store);
  const { panesHeight, plotWidth } = s.layout;
  if (!ctx.attribution || plotWidth <= 0) return null;
  const label = s.locale === 'ko' ? 'Funnest 차트' : 'Charts by Funnest';
  return (
    <a
      class="fnc-attribution"
      href={ATTRIBUTION_URL}
      target="_blank"
      rel="noopener"
      data-tip={label}
      aria-label={label}
      style={{ top: `${panesHeight - 36}px` }}
    >
      <FunnestMark />
      <span>funnest</span>
    </a>
  );
}

/** Multi-chart: maximize/restore button at the pane's top-right corner (left of the price axis). */
function PaneTools({ ctx }: { ctx: WidgetContext }) {
  return ctx.multi ? <PaneMaximize ctx={ctx} multi={ctx.multi} /> : null;
}

function PaneMaximize({ ctx, multi }: { ctx: WidgetContext; multi: MultiControls }) {
  const s = useStore(ctx.store);
  const m = useStore(multi.store);
  // A phone: two stacked panes can each fill the screen; with more it's one at a time already.
  if (s.layout.plotWidth <= 0 || (m.narrow && paneCount(LAYOUTS[m.layout]) > 2) || (m.layout === '1' && m.maximized === null)) return null;
  const t = stringsOf(s);
  const maximized = m.maximized !== null;
  const label = maximized ? t.restorePane : t.maximizePane;
  return (
    <button
      class="fnc-btn fnc-pane-max"
      style={{ left: `${s.layout.plotWidth - 36}px` }}
      data-tip={`${label} (Alt+Enter)`}
      aria-label={label}
      aria-pressed={maximized}
      onClick={() => {
        const index = multi.store.get().active;
        multi.toggleMaximize(index);
      }}
    >
      {maximized ? <RestoreIcon /> : <MaximizeIcon />}
    </button>
  );
}

/** Bars per second ↔ ms per bar. */
const REPLAY_SPEEDS = [
  { label: '1x', interval: 1000 },
  { label: '3x', interval: 333 },
  { label: '10x', interval: 100 },
];

/** Bottom-center bar while replaying (or a hint while picking the start bar). */
function ReplayBar({ ctx }: { ctx: WidgetContext }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const r = s.replay;
  const { plotWidth, panesHeight } = s.layout;
  if (plotWidth <= 0 || (!r.active && !r.selecting)) return null;
  const style = { left: `${plotWidth / 2}px`, top: `${panesHeight - CONTROL_OFFSET}px` };

  // The other ways to start (TradingView's): 날짜 선택 (the calendar) and 무작위 봉.
  const pickDate = () => ctx.store.set({ dialog: { kind: 'goToDate', replay: true } });
  const pickRandom = () => void ctx.chart.startReplayRandom();
  if (!r.active) {
    return (
      <div class="fnc-replay fnc-replay-hint" style={style} role="status">
        <ReplayIcon />
        <span>{t.replayPick}</span>
        <button class="fnc-btn fnc-replay-word" data-tip={t.replayDate} onClick={pickDate}>
          <CalendarIcon />
          <span>{t.replayDate}</span>
        </button>
        <button class="fnc-btn fnc-replay-word" data-tip={t.replayRandom} onClick={pickRandom}>
          <DiceIcon />
          <span>{t.replayRandom}</span>
        </button>
        <button class="fnc-ind-btn" aria-label={t.cancel} data-tip={`${t.cancel} (Esc)`} onClick={() => ctx.chart.setReplaySelecting(false)}>
          <SmallCloseIcon />
        </button>
      </div>
    );
  }
  const done = r.remaining === 0;
  const button = (label: string, onClick: () => void, icon: JSX.Element, disabled = false, shortcut = '') => (
    <button class="fnc-btn" data-tip={shortcut ? `${label} (${shortcut})` : label} aria-label={label} disabled={disabled} onClick={onClick}>
      {icon}
    </button>
  );
  return (
    <div class="fnc-replay" style={style} role="toolbar" aria-label={t.replay}>
      {r.playing
        ? button(t.replayPause, () => ctx.chart.replayPause(), <PauseIcon />, false, t.replayShortcutPlay)
        : button(t.replayPlay, () => ctx.chart.replayPlay(), <PlayIcon />, done, t.replayShortcutPlay)}
      {button(t.replayStep, () => ctx.chart.replayStep(), <StepIcon />, done, t.replayShortcutStep)}
      <div class="fnc-seg fnc-seg-sm" role="radiogroup" aria-label={t.replaySpeed}>
        {REPLAY_SPEEDS.map((speed) => (
          <button
            type="button"
            role="radio"
            aria-checked={r.interval === speed.interval}
            onClick={() => ctx.chart.setReplayInterval(speed.interval)}
          >
            {speed.label}
          </button>
        ))}
      </div>
      {done && <span class="fnc-replay-note">{t.replayDone}</span>}
      <div class="fnc-sep" />
      {button(t.replayRestart, () => ctx.chart.setReplaySelecting(true), <ReplayIcon />)}
      {button(t.replayDate, pickDate, <CalendarIcon />)}
      {button(t.replayRandom, pickRandom, <DiceIcon />)}
      {button(t.replayExit, () => ctx.chart.stopReplay(), <SmallCloseIcon />)}
    </div>
  );
}

const TEXT_MAX = 200;

/**
 * Typing a text drawing's text where it sits on the chart: opens when a text tool is placed, or
 * when a selected text drawing is clicked again (chart event `drawingTextEdit`). The text shows on
 * the chart as it's typed. Enter (or clicking elsewhere) keeps it; Shift+Enter adds a line; Esc
 * puts back what was there.
 */
function TextEditor({ ctx }: { ctx: WidgetContext }) {
  const t = stringsOf(useStore(ctx.store));
  const [edit, setEdit] = useState<{ id: string; x: number; y: number; field: TextField | undefined; before: string } | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    // The request comes while the button is still down (placing, or the second click): open the
    // field once it's released, or the release would take the focus straight back out of it.
    let pressed = false;
    let pending: (() => void) | null = null;
    const down = () => (pressed = true);
    const up = () => {
      pressed = false;
      const open = pending;
      pending = null;
      if (open) setTimeout(open, 0);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    const off = ctx.chart.on('drawingTextEdit', ({ id, x, y, field }) => {
      const open = () => {
        const d = ctx.chart.getDrawings().find((x) => x.id === id);
        if (d) setEdit({ id, x, y, field, before: d.style?.text ?? '' });
      };
      if (pressed) pending = open;
      else open();
    });
    return () => {
      off();
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
    };
  }, [ctx.chart]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !edit) return;
    el.value = edit.before;
    el.focus();
    el.select();
    fit(el);
  }, [edit]);
  if (!edit) return null;

  const write = (text: string) => {
    const d = ctx.chart.getDrawings().find((x) => x.id === edit.id);
    if (d) ctx.chart.updateDrawing(edit.id, { style: { ...d.style, text } });
  };
  const close = (keep: boolean) => {
    if (!keep) write(edit.before);
    setEdit(null);
  };
  // Keep it on the chart: from the left edge, and from the bottom when near it. A drawing that
  // says where its field goes (a card: under it, as wide) gets it there.
  const plot = ctx.chart.layout.plotWidth;
  const f = edit.field;
  const width = f ? Math.max(160, Math.min(f.width, plot - 8)) : 220;
  const left = Math.max(4, Math.min(f ? f.x : edit.x - 8, plot - width - 4));
  const top = Math.max(4, f ? f.y : edit.y - 18);
  return (
    <div class="fnc-text-edit" style={{ left: `${left}px`, top: `${top}px`, width: `${width}px` }}>
      <textarea
        ref={ref}
        rows={1}
        maxLength={TEXT_MAX}
        aria-label={t.drawingText}
        placeholder={f?.placeholder ?? t.textPlaceholder}
        onInput={(e) => {
          const el = e.target as HTMLTextAreaElement;
          fit(el);
          write(el.value);
        }}
        onKeyDown={(e) => {
          // The chart's shortcuts (Delete removes the drawing, arrows pan…) don't apply while typing.
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            close(false);
          } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            close(true);
          }
        }}
        onBlur={() => close(true)}
        onPointerDown={(e) => e.stopPropagation()}
      />
      <small>{t.textEditHint}</small>
    </div>
  );
}

/** Grows the field with its lines (up to five). */
function fit(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 5 * 20 + 8)}px`;
}

export function Overlay({ ctx }: { ctx: WidgetContext }) {
  return (
    <>
      <Attribution ctx={ctx} />
      <Legend ctx={ctx} />
      <NavControls ctx={ctx} />
      <PriceAxisPlus ctx={ctx} />
      <ReplayBar ctx={ctx} />
      <SelectionBar ctx={ctx} />
      <TextEditor ctx={ctx} />
      <PaneTools ctx={ctx} />
      <ContextMenu ctx={ctx} />
    </>
  );
}
