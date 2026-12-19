// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import { drawingLevels, drawingOption, timeZoneOffset, type CursorMode, type Drawing, type DrawingDefinition, type DrawingLevel, type DrawingStyle, type DrawingType, type Locale } from '@funnest/charts';
import { createPortal, Fragment, type JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { WidgetContext } from '../context.js';
import { stringsOf, type Strings } from '../i18n.js';
import { cleanIntervals, IntervalVisibilityEditor } from './interval-visibility.js';
import { ColorPicker } from './color-picker.js';
import { useHoverOpen } from './hover-open.js';
import { useBesideAnchor } from './keep-in-view.js';
import { usePageLayer } from './page-layer.js';
import {
  BellIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CornerIcon,
  CrossCursorIcon,
  CursorIcon,
  DemoCursorIcon,
  DotCursorIcon,
  DrawingsEyeIcon,
  EraserIcon,
  GripIcon,
  KeepDrawingIcon,
  StarIcon,
  LockIcon,
  SmallCloseIcon,
  LevelsIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  TextIcon,
  SettingsIcon,
  PaletteIcon,
  FibonacciIcon,
  HorizontalLineIcon,
  MagnetIcon,
  SvgIcon,
  TrashIcon,
  TrendLineIcon,
} from '../icons.js';
import { useStore } from '../store.js';

const BUILTIN_ICONS: Record<string, () => JSX.Element> = {
  trendline: TrendLineIcon,
  horizontal: HorizontalLineIcon,
  fibonacci: FibonacciIcon,
};

function ToolIcon({ def, locale }: { def: DrawingDefinition; locale: Locale }) {
  const Builtin = BUILTIN_ICONS[def.type];
  if (Builtin) return <Builtin />;
  if (def.icon) return <SvgIcon markup={def.icon} />;
  return <span class="fnc-tool-letter">{def.name[locale].slice(0, 1)}</span>;
}

/** Tools grouped by `DrawingDefinition.group`, in definition order. */
function toolGroups(defs: readonly DrawingDefinition[]): [string, DrawingDefinition[]][] {
  const groups = new Map<string, DrawingDefinition[]>();
  for (const def of defs) {
    const key = def.group ?? def.type;
    groups.set(key, [...(groups.get(key) ?? []), def]);
  }
  return [...groups];
}

/**
 * One drawing-bar button per tool group. It arms the group's last-used tool; groups with more
 * than one tool get a corner button that opens the list (TradingView-style).
 */
/** The device's main input can't hover (a phone, a tablet): not a computer with a touch screen. */
const touchDevice = () => typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;

function ToolGroup({
  ctx,
  tools,
  open,
  onOpen,
  onPick,
}: {
  ctx: WidgetContext;
  tools: DrawingDefinition[];
  open: boolean;
  onOpen(open: boolean): void;
  onPick(tool: DrawingType): void;
}) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const [chosen, setChosen] = useState(tools[0]!.type);
  const armed = tools.find((d) => d.type === s.drawingTool);
  const current = armed ?? tools.find((d) => d.type === chosen) ?? tools[0]!;
  const name = current.name[s.locale];
  const ref = useRef<HTMLDivElement>(null);
  // Beside the button in the viewport: a scrolling drawing bar can't clip it.
  // A finger opens the list as a sheet from the bottom of the screen (the corner button is too small
  // to hit, and a list beside a phone's drawing bar has no room).
  const [sheet, setSheet] = useState(false);
  const finger = useRef(false);
  const menu = useBesideAnchor<HTMLDivElement>(open && !sheet, ref);
  const hover = useHoverOpen(open, onOpen, ref);
  useEffect(() => {
    if (!open) setSheet(false);
  }, [open]);
  // A finger on a phone or tablet only: a computer (it can hover) keeps the list beside the bar even
  // when its screen is touched or a pen is used.
  const pointer = (e: PointerEvent) => (finger.current = e.pointerType !== 'mouse' && touchDevice());
  const openSheet = () => {
    setSheet(true);
    onOpen(true);
  };

  useEffect(() => {
    if (!open || sheet) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onOpen(false);
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', esc);
    };
  }, [open, sheet]);

  const pick = (def: DrawingDefinition) => {
    setChosen(def.type);
    onOpen(false);
    onPick(def.type);
  };

  return (
    <div class="fnc-tool-group" ref={ref} data-open={open} {...(tools.length > 1 ? { onPointerEnter: hover.onPointerEnter, onPointerLeave: hover.onPointerLeave } : {})}>
      <button class="fnc-btn" data-tip={name} aria-label={name} aria-pressed={!!armed} onPointerDown={pointer} onClick={() => (finger.current && tools.length > 1 ? openSheet() : pick(current))}>
        <ToolIcon def={current} locale={s.locale} />
      </button>
      {tools.length > 1 && (
        <button class="fnc-tool-more" aria-label={`${t.moreTools}: ${name}`} aria-haspopup="menu" aria-expanded={open} onPointerDown={pointer} onClick={() => (finger.current ? openSheet() : hover.toggle())}>
          <span class="fnc-tool-corner">
            <CornerIcon />
          </span>
          <span class="fnc-tool-chevron">
            <ChevronRightIcon />
          </span>
        </button>
      )}
      {open && sheet && (
        <ToolSheet ctx={ctx} label={name} tiles={tools.every((d) => d.tile)} onClose={() => onOpen(false)}>
          {list()}
        </ToolSheet>
      )}
      {open && !sheet && (
        <div class={`fnc-menu fnc-tool-menu${tools.every((d) => d.tile) ? ' is-tiles' : ''}`} role="menu" ref={menu}>
          {list()}
        </div>
      )}
    </div>
  );

  function list() {
    return tools.map((def, i) => {
            const section = def.section?.[s.locale];
            const heading = section && section !== tools[i - 1]?.section?.[s.locale];
            // Tiles (an emoji picker): a plain board — no titles, no tooltips (the names stay for screen
            // readers); a section starts a new block under a thin line.
            if (def.tile) {
              if (tools[i - 1]?.tile && !heading) return null;
              const run: DrawingDefinition[] = [];
              for (let j = i; j < tools.length && tools[j]!.tile && (j === i || tools[j]!.section?.[s.locale] === section); j++) run.push(tools[j]!);
              return (
                <Fragment key={def.type}>
                  <div class={`fnc-tool-tiles${i > 0 ? ' is-after' : ''}`} role="group" aria-label={section ?? name}>
                    {run.map((d) => (
                      <button class="fnc-tool-tile" role="menuitemradio" aria-checked={d.type === current.type} aria-label={d.name[s.locale]} onClick={() => pick(d)}>
                        <ToolIcon def={d} locale={s.locale} />
                      </button>
                    ))}
                  </div>
                </Fragment>
              );
            }
            return (
              <Fragment key={def.type}>
                {heading && (
                  <div class={`fnc-tool-section${i > 0 ? ' is-after' : ''}`} role="presentation">
                    {section}
                  </div>
                )}
                <div class="fnc-tool-row">
                  <button class="fnc-menu-item" role="menuitemradio" aria-checked={def.type === current.type} onClick={() => pick(def)}>
                    <ToolIcon def={def} locale={s.locale} />
                    <span>{def.name[s.locale]}</span>
                  </button>
                  <button
                    class="fnc-tool-fav"
                    aria-pressed={s.favoriteTools.includes(def.type)}
                    aria-label={`${s.favoriteTools.includes(def.type) ? t.unfavoriteTool : t.favoriteTool}: ${def.name[s.locale]}`}
                    data-tip={s.favoriteTools.includes(def.type) ? t.unfavoriteTool : t.favoriteTool}
                    onClick={() => ctx.toggleFavoriteTool(def.type)}
                  >
                    <StarIcon filled={s.favoriteTools.includes(def.type)} />
                  </button>
                </div>
              </Fragment>
            );
          });
  }
}

/**
 * A tool list as a sheet from the bottom of the screen, over the page: drag its top (or the list
 * when it's scrolled to the top) down to put it away, or tap outside it.
 */
function ToolSheet({ ctx, label, tiles, onClose, children }: { ctx: WidgetContext; label: string; tiles: boolean; onClose(): void; children: (JSX.Element | null)[] }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const layer = usePageLayer(anchor, ctx.chart.settings);
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y0: number; t0: number; dy: number } | null>(null);
  const [dy, setDy] = useState(0);
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', esc);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', esc);
    };
  }, []);
  const close = () => {
    setLeaving(true);
    setTimeout(onClose, 180);
  };
  const start = (e: PointerEvent, fromList: boolean) => {
    if (fromList && (body.current?.scrollTop ?? 0) > 0) return;
    drag.current = { id: e.pointerId, y0: e.clientY, t0: performance.now(), dy: 0 };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dy = Math.max(0, e.clientY - d.y0);
    if (d.dy > 4 && !panel.current?.hasPointerCapture(e.pointerId)) panel.current?.setPointerCapture(e.pointerId);
    setDy(d.dy);
  };
  const end = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const speed = d.dy / Math.max(1, performance.now() - d.t0);
    if (d.dy > 90 || (d.dy > 24 && speed > 0.5)) close();
    else setDy(0);
  };
  const sheet = (
    <div class={`fnc-sheet-backdrop${shown && !leaving ? ' is-shown' : ''}`} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={panel}
        class="fnc-sheet"
        role="dialog"
        aria-label={label}
        style={{ transform: shown && !leaving ? `translateY(${dy}px)` : 'translateY(100%)', transition: drag.current ? 'none' : undefined }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div class="fnc-sheet-grip" onPointerDown={(e) => start(e, false)}>
          <span />
        </div>
        <div ref={body} class={`fnc-sheet-body fnc-tool-menu${tiles ? ' is-tiles' : ''}`} role="menu" onPointerDown={(e) => start(e, true)}>
          {children}
        </div>
      </div>
    </div>
  );
  return (
    <>
      <span ref={anchor} hidden />
      {layer && createPortal(sheet, layer)}
    </>
  );
}

const CURSORS: { mode: CursorMode; label: 'cursorCross' | 'cursorDot' | 'cursorArrow' | 'cursorDemo' | 'cursorEraser'; Icon: () => JSX.Element }[] = [
  { mode: 'cross', label: 'cursorCross', Icon: CrossCursorIcon },
  { mode: 'dot', label: 'cursorDot', Icon: DotCursorIcon },
  { mode: 'arrow', label: 'cursorArrow', Icon: CursorIcon },
  { mode: 'demo', label: 'cursorDemo', Icon: DemoCursorIcon },
  { mode: 'eraser', label: 'cursorEraser', Icon: EraserIcon },
];

/** The bar's first button: back to the pointer (no tool), and which pointer (십자, 점, 화살표, 데모, 지우개). */
function CursorGroup({ ctx, open, onOpen, onPick }: { ctx: WidgetContext; open: boolean; onOpen(open: boolean): void; onPick(): void }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const ref = useRef<HTMLDivElement>(null);
  // Beside the button in the viewport: a scrolling drawing bar can't clip it.
  const menu = useBesideAnchor<HTMLDivElement>(open, ref);
  const hover = useHoverOpen(open, onOpen, ref);
  const current = CURSORS.find((c) => c.mode === s.cursorMode) ?? CURSORS[0]!;
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onOpen(false);
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const name = `${t.cursor}: ${t[current.label]}`;
  return (
    <div class="fnc-tool-group" ref={ref} data-open={open} onPointerEnter={hover.onPointerEnter} onPointerLeave={hover.onPointerLeave}>
      <button class="fnc-btn" data-tip={name} aria-label={name} aria-pressed={s.drawingTool === null} onClick={onPick}>
        <current.Icon />
      </button>
      <button class="fnc-tool-more" aria-label={`${t.cursorModes}: ${t[current.label]}`} aria-haspopup="menu" aria-expanded={open} onClick={hover.toggle}>
        <span class="fnc-tool-corner">
          <CornerIcon />
        </span>
        <span class="fnc-tool-chevron">
          <ChevronRightIcon />
        </span>
      </button>
      {open && (
        <div class="fnc-menu fnc-tool-menu" role="menu" ref={menu}>
          <div class="fnc-tool-section" role="presentation">
            {t.cursorModes}
          </div>
          {CURSORS.map((c) => (
            <button
              key={c.mode}
              class="fnc-menu-item"
              role="menuitemradio"
              aria-checked={c.mode === current.mode}
              onClick={() => {
                ctx.setCursorMode(c.mode);
                onOpen(false);
                onPick();
              }}
            >
              <c.Icon />
              <span>{t[c.label]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * 자석: the button turns it on (with the strength last picked) or off; its list picks the strength —
 * weak (snaps only near an open / high / low / close) or strong (always). Kept for next time.
 */
function MagnetGroup({ ctx, open, onOpen }: { ctx: WidgetContext; open: boolean; onOpen(open: boolean): void }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const ref = useRef<HTMLDivElement>(null);
  const menu = useBesideAnchor<HTMLDivElement>(open, ref);
  const hover = useHoverOpen(open, onOpen, ref);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onOpen(false);
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const strengths = [
    { mode: 'weak' as const, label: t.magnetWeak, sub: t.magnetWeakSub },
    { mode: 'strong' as const, label: t.magnetStrong, sub: t.magnetStrongSub },
  ];
  const now = strengths.find((x) => x.mode === (s.magnet ? s.magnetMode : s.magnetStrength))!;
  const name = s.magnet ? `${t.magnet}: ${now.label}` : t.magnet;
  return (
    <div class="fnc-tool-group" ref={ref} data-open={open} onPointerEnter={hover.onPointerEnter} onPointerLeave={hover.onPointerLeave}>
      <button class="fnc-btn" data-tip={name} aria-label={name} aria-pressed={s.magnet} data-magnet={s.magnet ? s.magnetMode : 'off'} onClick={() => ctx.setMagnetMode(s.magnet ? 'off' : s.magnetStrength)}>
        <MagnetIcon />
      </button>
      <button class="fnc-tool-more" aria-label={`${t.magnetModes}: ${now.label}`} aria-haspopup="menu" aria-expanded={open} onClick={hover.toggle}>
        <span class="fnc-tool-corner">
          <CornerIcon />
        </span>
        <span class="fnc-tool-chevron">
          <ChevronRightIcon />
        </span>
      </button>
      {open && (
        <div class="fnc-menu fnc-tool-menu fnc-magnet-menu" role="menu" ref={menu}>
          <div class="fnc-tool-section" role="presentation">
            {t.magnetModes}
          </div>
          {strengths.map((x) => (
            <button
              key={x.mode}
              class="fnc-menu-item fnc-magnet-item"
              role="menuitemradio"
              aria-checked={s.magnet && s.magnetMode === x.mode}
              onClick={() => {
                ctx.setMagnetMode(x.mode);
                onOpen(false);
              }}
            >
              <MagnetIcon />
              <span>
                <b>{x.label}</b>
                <small>{x.sub}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Left vertical tool bar (TradingView layout). On narrow screens it slides in over the chart. */
export function DrawingToolbar({ ctx }: { ctx: WidgetContext }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // Scrolling: whether there are more tools above / below (▲ ▼ show it, and scroll to them).
  const [more, setMore] = useState({ up: false, down: false });
  const checkMore = () => {
    const el = barRef.current;
    if (!el) return;
    const scrolls = el.dataset.fit === 'scroll';
    const next = { up: scrolls && el.scrollTop > 2, down: scrolls && el.scrollTop + el.clientHeight < el.scrollHeight - 2 };
    setMore((m) => (m.up === next.up && m.down === next.down ? m : next));
  };
  // A short chart (a phone, a small split pane) can't fit every tool: closer buttons first, then
  // the bar scrolls (tool lists open beside it, so it only scrolls when it must).
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const fit = () => {
      el.removeAttribute('data-fit');
      if (el.scrollHeight > el.clientHeight) {
        el.dataset.fit = 'compact';
        if (el.scrollHeight > el.clientHeight) el.dataset.fit = 'scroll';
      }
      checkMore();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scrollBar = (by: number) => barRef.current?.scrollBy({ top: by, behavior: 'smooth' });
  // The column the bar sits in narrows with it when folded (styles: the fold slides, the chart widens along).
  useLayoutEffect(() => {
    const host = barRef.current?.parentElement;
    if (!host) return;
    host.setAttribute('data-collapsed', String(s.drawbarCollapsed));
    if (host.hasAttribute('data-fold-ready')) return;
    // Animated from the next change on (the first state shows as it is).
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => host.setAttribute('data-fold-ready', '')));
    return () => cancelAnimationFrame(frame);
  }, [s.drawbarCollapsed]);
  // Every pane gets the same definitions, so the active pane's list is the widget's list.
  const defs = ctx.chart.drawingDefinitions();
  const groups = toolGroups(defs);
  const favorites = s.favoriteTools.map((type) => defs.find((d) => d.type === type)).filter((d): d is DrawingDefinition => !!d);
  const allLocked = s.drawingsLocked;
  // One change (one undo step) for every drawing of this pane.
  const lockAll = () => ctx.chart.setDrawings(ctx.chart.getDrawings().map((d) => ({ ...d, style: { ...d.style, locked: !allLocked } })));

  const pick = (tool: DrawingType | null) => {
    ctx.chart.setDrawingTool(tool);
    // On mobile, hide the bar once a tool is armed so the whole chart is free to draw on.
    if (tool && ctx.store.get().drawbarOpen) ctx.store.set({ drawbarOpen: false });
  };

  // Folding is a desktop affordance; on mobile the toolbar pencil slides the bar in instead,
  // so the bar stays rendered and CSS decides (data-collapsed is ignored on narrow screens).
  return (
    <>
      {s.drawbarCollapsed && (
        <button class="fnc-drawbar-tab" aria-label={t.expandDrawbar} data-tip={t.expandDrawbar} onClick={() => ctx.setDrawbarCollapsed(false)}>
          <ChevronRightIcon />
        </button>
      )}
    <div
      ref={barRef}
      class="fnc-drawbar"
      role="toolbar"
      aria-label={t.drawingTools}
      aria-orientation="vertical"
      data-open={s.drawbarOpen}
      data-collapsed={s.drawbarCollapsed}
      onScroll={checkMore}
    >
      {more.up && (
        <button class="fnc-drawbar-more is-up" aria-label={t.moreToolsUp} onClick={() => scrollBar(-160)}>
          <ChevronUpIcon />
        </button>
      )}
      <CursorGroup ctx={ctx} open={openGroup === '__cursor'} onOpen={(open) => setOpenGroup((cur) => (open ? '__cursor' : cur === '__cursor' ? null : cur))} onPick={() => pick(null)} />
      {favorites.length > 0 && (
        <>
          {favorites.map((def) => (
            <button
              key={`fav-${def.type}`}
              class="fnc-btn fnc-fav-tool"
              data-tip={def.name[s.locale]}
              aria-label={def.name[s.locale]}
              aria-pressed={s.drawingTool === def.type}
              onClick={() => pick(s.drawingTool === def.type ? null : def.type)}
            >
              <ToolIcon def={def} locale={s.locale} />
            </button>
          ))}
          <div class="fnc-hsep" />
        </>
      )}
      {groups.map(([key, tools]) => (
        <ToolGroup
          key={key}
          ctx={ctx}
          tools={tools}
          open={openGroup === key}
          onOpen={(open) => setOpenGroup((cur) => (open ? key : cur === key ? null : cur))}
          onPick={pick}
        />
      ))}
      <div class="fnc-hsep" />
      <MagnetGroup ctx={ctx} open={openGroup === '__magnet'} onOpen={(open) => setOpenGroup((cur) => (open ? '__magnet' : cur === '__magnet' ? null : cur))} />
      <button class="fnc-btn" data-tip={t.keepDrawing} aria-label={t.keepDrawing} aria-pressed={s.keepDrawing} onClick={() => ctx.setKeepDrawing(!s.keepDrawing)}>
        <KeepDrawingIcon />
      </button>
      <button
        class="fnc-btn"
        data-tip={allLocked ? t.unlockAll : t.lockAll}
        aria-label={allLocked ? t.unlockAll : t.lockAll}
        aria-pressed={allLocked}
        disabled={s.drawingCount === 0}
        onClick={lockAll}
      >
        <LockIcon open={!allLocked} />
      </button>
      <button
        class="fnc-btn"
        data-tip={s.drawingsHidden ? t.showAll : t.hideAll}
        aria-label={s.drawingsHidden ? t.showAll : t.hideAll}
        aria-pressed={s.drawingsHidden}
        disabled={s.drawingCount === 0 && !s.drawingsHidden}
        onClick={() => ctx.setDrawingsHidden(!s.drawingsHidden)}
      >
        <DrawingsEyeIcon off={s.drawingsHidden} />
      </button>
      <button
        class="fnc-btn"
        data-tip={t.removeAll}
        aria-label={t.removeAll}
        disabled={s.drawingCount === 0}
        onClick={() => ctx.chart.clearDrawings()}
      >
        <TrashIcon />
      </button>
      <span class="fnc-spacer" />
      <button
        class="fnc-btn fnc-drawbar-collapse"
        data-tip={t.collapseDrawbar}
        aria-label={t.collapseDrawbar}
        onClick={() => ctx.setDrawbarCollapsed(true)}
      >
        <ChevronLeftIcon />
      </button>
      {more.down && (
        <button class="fnc-drawbar-more is-down" aria-label={t.moreToolsDown} onClick={() => scrollBar(160)}>
          <ChevronDownIcon />
        </button>
      )}
    </div>
    </>
  );
}

const SWATCHES = ['#3182F6', '#F04452', '#12B886', '#FF9F0A', '#7048E8'];
/** Shortcut keys' modifier as the system names it (⌘ on a Mac). */
const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
const WIDTHS = [1, 2, 3, 4];
const FONT_SIZES = [10, 12, 14, 16, 20, 24, 32];
const DASH_ORDER: NonNullable<DrawingStyle['dash']>[] = ['solid', 'dashed', 'dotted'];
const POS_KEY = 'fnc-selbar-pos';
/** On a phone the bar is docked along the chart's bottom: how far its grip has lifted it (px). */
const LIFT_KEY = 'fnc-selbar-lift';
/**
 * 그리기 템플릿: looks saved by name, per tool (color, width, line style, part colors, font size —
 * not the text, the lock or whether it's hidden). Kept in this browser.
 */
const TEMPLATES_KEY = 'fnc-drawing-templates';
const TEMPLATES_MAX = 20;
interface DrawingTemplate {
  name: string;
  color?: string;
  style: Pick<DrawingStyle, 'width' | 'dash' | 'fontSize' | 'colors' | 'levels' | 'options'>;
}
const lookOf = (style: DrawingStyle): DrawingTemplate['style'] => {
  const { width, dash, fontSize, colors, levels, options } = style;
  return {
    ...(width ? { width } : {}),
    ...(dash ? { dash } : {}),
    ...(fontSize ? { fontSize } : {}),
    ...(colors ? { colors: { ...colors } } : {}),
    ...(levels ? { levels: levels.map((l) => ({ ...l })) } : {}),
    ...(options ? { options: { ...options } } : {}),
  };
};
const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
};

function DashGlyph({ dash, width = 2 }: { dash: NonNullable<DrawingStyle['dash']>; width?: number }) {
  const pattern = dash === 'dashed' ? '4 3' : dash === 'dotted' ? '1 3' : undefined;
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width={width} stroke-linecap="round" aria-hidden="true">
      <path d="M3 10h14" stroke-dasharray={pattern} />
    </svg>
  );
}

/** ⋯ */
function MoreIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <circle cx="4.5" cy="10" r="1.5" />
      <circle cx="10" cy="10" r="1.5" />
      <circle cx="15.5" cy="10" r="1.5" />
    </svg>
  );
}

/**
 * Floating bar for the selected drawing: move it by its grip (remembered; double-click resets),
 * color (swatches, a custom one, recent customs), line width and style, text for text tools,
 * lock, duplicate, delete (also the only way to delete on touch).
 */
/** 좌표: each point's price and time (in the chart's time zone), typed in. */
function DrawingCoords({ ctx, drawing, t }: { ctx: WidgetContext; drawing: Drawing; t: Strings }) {
  const tz = ctx.chart.timeZone;
  const toLocal = (time: number) => new Date(time + timeZoneOffset(time, tz)).toISOString().slice(0, 16);
  const fromLocal = (text: string) => {
    const asUtc = Date.parse(`${text}:00Z`);
    if (!Number.isFinite(asUtc)) return null;
    // The offset at that moment (twice: across a DST change the first guess can be an hour off).
    const guess = asUtc - timeZoneOffset(asUtc, tz);
    return asUtc - timeZoneOffset(guess, tz);
  };
  const setPoint = (i: number, patch: { time?: number; price?: number }) =>
    ctx.chart.updateDrawing(drawing.id, { points: drawing.points.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  return (
    <div class="fnc-coords">
      {drawing.points.map((p, i) => (
        <div class="fnc-coord-row" key={`${drawing.id}:${i}:${p.time}:${p.price}`}>
          <span class="fnc-coord-name">{drawing.points.length > 1 ? `${t.point} ${i + 1}` : t.point}</span>
          <input
            class="fnc-input fnc-coord-price"
            type="number"
            step="any"
            defaultValue={String(p.price)}
            aria-label={`${t.point} ${i + 1} ${t.price}`}
            onChange={(e) => {
              const v = Number((e.target as HTMLInputElement).value);
              if (Number.isFinite(v)) setPoint(i, { price: v });
            }}
          />
          <input
            class="fnc-input fnc-coord-time"
            type="datetime-local"
            defaultValue={toLocal(p.time)}
            aria-label={`${t.point} ${i + 1} ${t.time}`}
            onChange={(e) => {
              const time = fromLocal((e.target as HTMLInputElement).value);
              if (time !== null) setPoint(i, { time });
            }}
          />
        </div>
      ))}
    </div>
  );
}

export function SelectionBar({ ctx }: { ctx: WidgetContext }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const d = s.selection;
  const [offset, setOffset] = useState<[number, number]>(() => readJson(POS_KEY, [0, 0]));
  const [lift, setLift] = useState<number>(() => readJson(LIFT_KEY, 0));
  const [menu, setMenu] = useState<null | 'colors' | 'font' | 'template' | 'levels' | 'options' | 'order' | 'coords' | 'visibility' | 'note' | 'line' | 'more'>(null);
  // Phones: everything but the color in one sheet from the bottom (⚙). The color: 🖌 opens the board.
  const [sheet, setSheet] = useState(false);
  // ⚙ on a computer: the tool's options, 좌표 and 보임 as tabs of one menu.
  const [settingsTab, setSettingsTab] = useState<'options' | 'coords' | 'visibility'>('options');
  // Another drawing picked (or none): nothing open. The bar stays mounted between selections, so the
  // last menu opened (⚙ 도구 설정…) used to open by itself on every drawing selected after it.
  const selectedId = d?.id ?? null;
  // Opened by a double-click: a quick one comes before this reset of its own first click (effects run
  // after paint), which then shut what it had just opened.
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    const keep = openedFor.current !== null && openedFor.current === selectedId;
    openedFor.current = null;
    if (keep) return;
    setMenu(null);
    setSheet(false);
    setNaming(null);
  }, [selectedId]);
  // Double-clicked (or double-tapped), TradingView's way in: its settings open, as ⚙ opens them.
  useEffect(
    () =>
      ctx.chart.on('drawingDoubleClick', (picked) => {
        openedFor.current = picked.id;
        if (touchDevice()) {
          setMenu(null);
          setSheet(true);
          return;
        }
        const def = ctx.chart.drawingDefinitions().find((x) => x.type === picked.type);
        setSettingsTab(def?.options?.length ? 'options' : 'coords');
        setMenu('options');
      }),
    [ctx.chart],
  );
  const [templates, setTemplates] = useState<Record<string, DrawingTemplate[]>>(() => readJson(TEMPLATES_KEY, {}));
  const [naming, setNaming] = useState<string | null>(null);
  // An open list (⚙ options, levels, colors…) stays inside the chart: on a phone the bar sits low and
  // its lists open upward, and a long one (a trend line's options) ran past the chart's top, cut off
  // under whatever is above it. It scrolls inside instead.
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pop = bar.current?.querySelector<HTMLElement>('.fnc-selbar-pop');
    if (!pop || !bar.current) return;
    pop.style.maxHeight = '';
    pop.style.top = '';
    pop.style.bottom = '';
    const host = ctx.root.getBoundingClientRect();
    let r = pop.getBoundingClientRect();
    const b = bar.current.getBoundingClientRect();
    let up = r.bottom <= b.top + 1;
    // A docked bar lifted high: its lists open downward when there's more room under it.
    if (up && r.height > r.bottom - Math.max(host.top, 0) - 8 && Math.min(host.bottom, innerHeight) - b.bottom > b.top - Math.max(host.top, 0)) {
      pop.style.top = 'calc(100% + 6px)';
      pop.style.bottom = 'auto';
      r = pop.getBoundingClientRect();
      up = false;
    }
    const room = up ? r.bottom - Math.max(host.top, 0) - 8 : Math.min(host.bottom, innerHeight) - r.top - 8;
    if (r.height > room) {
      pop.style.maxHeight = `${Math.max(120, Math.floor(room))}px`;
      pop.style.overflowY = 'auto';
    }
  }, [menu]);
  // A lifted bar stays on the chart when the chart gets shorter (a phone turned sideways…).
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || !lift) return;
    const over = Math.max(ctx.root.getBoundingClientRect().top, 0) + 8 - el.getBoundingClientRect().top;
    if (over > 0) setLift(Math.max(0, lift - Math.ceil(over)));
  });
  if (!d || s.layout.plotWidth <= 0) return null;

  const def = ctx.chart.drawingDefinitions().find((x) => x.type === d.type);
  const style = d.style ?? {};
  const setStyle = (patch: Partial<DrawingStyle>) => ctx.chart.updateDrawing(d.id, { style: { ...style, ...patch } });
  const setStyleRaw = (next: DrawingStyle) => ctx.chart.updateDrawing(d.id, { style: next });
  const current = d.color ?? SWATCHES[0]!;
  // A main color recolors every part too (their own colors are dropped). A tool with levels (피보나치…):
  // every level takes it (their colors come from the tool, not the drawing's, so they're set one by one).
  const pickColor = (color: string) => {
    if (def?.levels) {
      const { colors: _drop, ...rest } = style;
      ctx.chart.updateDrawing(d.id, { color, style: { ...rest, levels: drawingLevels(def, d).map((l) => ({ ...l, color })) } });
    } else if (style.colors || style.levels?.some((l) => l.color)) {
      const { colors: _drop, ...rest } = style;
      const levels = rest.levels?.map(({ color: _c, ...l }) => l);
      ctx.chart.updateDrawing(d.id, { color, style: { ...rest, ...(levels ? { levels } : {}) } });
    } else ctx.chart.updateDrawing(d.id, { color });
  };
  // Tools with editable levels color them in 레벨 설정 instead.
  const slots = def?.levels ? [] : (def?.colors ?? []);
  // 레벨 설정: every level as it stands (colors resolved), edited as a whole list.
  const levelRows: DrawingLevel[] = def?.levels ? drawingLevels(def, d) : [];
  const setLevels = (next: DrawingLevel[]) => {
    const { colors: _drop, ...rest } = style;
    setStyleRaw({ ...rest, levels: next });
  };
  const resetLevels = () => {
    const { colors: _c, levels: _l, ...rest } = style;
    setStyleRaw(rest);
  };
  const slotColor = (key: string, fallback: string) => style.colors?.[key] ?? d.color ?? fallback;
  const locked = !!style.locked;
  const dash = style.dash ?? 'solid';
  const mine = templates[d.type] ?? [];
  const keepTemplates = (next: DrawingTemplate[]) => {
    const all = { ...templates, [d.type]: next };
    if (!next.length) delete all[d.type];
    setTemplates(all);
    writeJson(TEMPLATES_KEY, all);
  };
  const saveTemplate = () => {
    const name = (naming ?? '').trim().slice(0, 30);
    if (!name) return setNaming(null);
    // The same name again replaces it.
    keepTemplates([{ name, ...(d.color ? { color: d.color } : {}), style: lookOf(style) }, ...mine.filter((x) => x.name !== name)].slice(0, TEMPLATES_MAX));
    setNaming(null);
    setMenu(null);
  };
  /** The tool's own look and settings again (what it says, its lock, 보임 stay) — and its next drawing starts so too. */
  const resetLook = () => {
    const { text, locked: lock, hidden, intervals } = style;
    ctx.chart.updateDrawing(d.id, {
      color: null,
      style: { ...(text !== undefined ? { text } : {}), ...(lock ? { locked: lock } : {}), ...(hidden ? { hidden } : {}), ...(intervals ? { intervals } : {}) },
    });
    setMenu(null);
  };
  const applyTemplate = (tpl: DrawingTemplate) => {
    // The look only: what it says, its lock and visibility stay.
    const { text, locked: lock, hidden } = style;
    ctx.chart.updateDrawing(d.id, {
      ...(tpl.color ? { color: tpl.color } : {}),
      style: { ...tpl.style, ...(text !== undefined ? { text } : {}), ...(lock ? { locked: lock } : {}), ...(hidden ? { hidden } : {}) },
    });
    setMenu(null);
  };
  // The app's own buttons for this drawing (알림 on a line…).
  const actions = ctx.drawingActions?.(d, ctx.chart) ?? [];

  const startMove = (e: PointerEvent) => {
    e.preventDefault();
    const el = bar.current;
    // Docked along the bottom (phones; the styles say so): the grip moves it up and down only.
    if (el && getComputedStyle(el).getPropertyValue('--fnc-selbar-dock').trim() === 'bottom') {
      const y0 = e.clientY;
      const from = lift;
      const top = el.getBoundingClientRect().top + from - Math.max(ctx.root.getBoundingClientRect().top, 0) - 8;
      const at = (ev: PointerEvent) => Math.round(Math.min(Math.max(0, from + y0 - ev.clientY), Math.max(0, top)));
      const move = (ev: PointerEvent) => setLift(at(ev));
      const up = (ev: PointerEvent) => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        const next = at(ev);
        setLift(next);
        writeJson(LIFT_KEY, next);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
      return;
    }
    const start = [e.clientX, e.clientY];
    const from = offset;
    const move = (ev: PointerEvent) => setOffset([from[0] + ev.clientX - start[0]!, from[1] + ev.clientY - start[1]!]);
    const up = (ev: PointerEvent) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      const next: [number, number] = [from[0] + ev.clientX - start[0]!, from[1] + ev.clientY - start[1]!];
      setOffset(next);
      writeJson(POS_KEY, next);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  };

  const phone = touchDevice();
  const hasOptions = !!def?.options && def.options.length > 0;
  const settingsTabs: (readonly ['options' | 'coords' | 'visibility', string])[] = [
    ...(hasOptions ? [['options', t.drawingOptions] as const] : []),
    ['coords', t.coordinates],
    ['visibility', t.tabVisibility],
  ];
  const widthIndex = Math.max(0, WIDTHS.indexOf((style.width ?? 2) as (typeof WIDTHS)[number]));
  const fontIndex = Math.max(0, FONT_SIZES.indexOf((style.fontSize ?? 14) as (typeof FONT_SIZES)[number]));
  // Each list's content: in its pop over the bar (a computer), or in the style sheet (a phone).
  const colorsBody = () => (
    <>
      {slots.map((slot) => {
        const c = slotColor(slot.key, slot.color);
        return (
          <div class="fnc-menu-item fnc-part">
            <ColorPicker class="fnc-swatch" style={{ background: c }} value={c} label={`${slot.name[s.locale]} ${t.color}`} t={t} onPick={(color) => setStyle({ colors: { ...style.colors, [slot.key]: color } })} />
            <span>{slot.name[s.locale]}</span>
          </div>
        );
      })}
      <button
        class="fnc-menu-item fnc-part-reset"
        role="menuitem"
        onClick={() => {
          const { colors: _drop, ...rest } = style;
          ctx.chart.updateDrawing(d.id, { style: rest });
          setMenu(null);
        }}
      >
        {t.resetColors}
      </button>
    </>
  );
  const optionsBody = () => (
    <>
      {(def?.options ?? []).map((o) => {
        const value = drawingOption(def!, d, o.key);
        const set = (v: number | boolean | string) => setStyle({ options: { ...style.options, [o.key]: v } });
        if (o.kind === 'toggle')
          return (
            <label class="fnc-menu-item fnc-option-row">
              <input type="checkbox" checked={value === true} onChange={(e) => set((e.target as HTMLInputElement).checked)} />
              <span>{o.label[s.locale]}</span>
            </label>
          );
        if (o.kind === 'choice')
          return (
            <label class="fnc-option-row fnc-option-field">
              <span>{o.label[s.locale]}</span>
              <select class="fnc-select" value={String(value)} onChange={(e) => set((e.target as HTMLSelectElement).value)}>
                {o.choices?.map((c) => (
                  <option value={c.value}>{c.label[s.locale]}</option>
                ))}
              </select>
            </label>
          );
        return (
          <label class="fnc-option-row fnc-option-field" key={`${o.key}:${String(value)}`}>
            <span>{o.label[s.locale]}</span>
            <input
              class="fnc-input fnc-option-number"
              type="number"
              step={o.step ?? 'any'}
              min={o.min}
              max={o.max}
              defaultValue={String(value)}
              onChange={(e) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v)) set(v);
              }}
            />
            {o.unit && <span class="fnc-option-unit">{o.unit}</span>}
          </label>
        );
      })}
      <div class="fnc-menu-sep" />
      <button
        class="fnc-menu-item"
        role="menuitem"
        onClick={() => {
          const { options: _drop, ...rest } = style;
          setStyleRaw(rest);
        }}
      >
        {t.resetOptions}
      </button>
    </>
  );
  const levelsBody = () => (
    <>
      <div class="fnc-levels-list fnc-scroll">
        {levelRows.map((l, i) => (
          <div class="fnc-level-row" key={`${i}:${l.value}`}>
            <input
              type="checkbox"
              checked={l.on !== false}
              aria-label={`${t.levelShown} ${l.value}`}
              onChange={(e) => setLevels(levelRows.map((x, j) => (j === i ? { ...x, on: (e.target as HTMLInputElement).checked } : x)))}
            />
            <input
              class="fnc-input fnc-level-value"
              type="number"
              step="any"
              defaultValue={String(l.value)}
              aria-label={t.levelValue}
              onChange={(e) => {
                const v = Number((e.target as HTMLInputElement).value);
                if (Number.isFinite(v) && Math.abs(v) <= 1000) setLevels(levelRows.map((x, j) => (j === i ? { ...x, value: v } : x)));
              }}
            />
            <ColorPicker
              class="fnc-swatch fnc-level-color"
              style={{ background: l.color ?? '#3182F6' }}
              tip={t.levelColor}
              value={l.color ?? ''}
              label={`${t.levelColor} ${l.value}`}
              t={t}
              onPick={(color) => setLevels(levelRows.map((x, j) => (j === i ? { ...x, color } : x)))}
            />
            <input
              class="fnc-input fnc-level-text"
              type="text"
              maxLength={40}
              defaultValue={l.text ?? ''}
              placeholder={t.levelText}
              aria-label={`${l.value} ${t.levelText}`}
              onChange={(e) => setLevels(levelRows.map((x, j) => (j === i ? { ...x, text: (e.target as HTMLInputElement).value.trim() } : x)))}
            />
            <button class="fnc-ind-btn" data-tip={t.removeLevel} aria-label={`${l.value} ${t.removeLevel}`} onClick={() => setLevels(levelRows.filter((_, j) => j !== i))}>
              <SmallCloseIcon />
            </button>
          </div>
        ))}
      </div>
      <div class="fnc-menu-sep" />
      <button
        class="fnc-menu-item"
        role="menuitem"
        onClick={() => {
          // The next one up: past the largest by the last gap (or 1).
          const values = levelRows.map((x) => x.value);
          const top = values.length ? Math.max(...values) : 0;
          const gap = values.length > 1 ? Math.abs(values[values.length - 1]! - values[values.length - 2]!) || 1 : 1;
          setLevels([...levelRows, { value: Number((top + gap).toFixed(4)), on: true, color: current }]);
        }}
      >
        + {t.addLevel}
      </button>
      <button class="fnc-menu-item" role="menuitem" onClick={resetLevels}>
        {t.resetLevels}
      </button>
    </>
  );
  const templateBody = () => (
    <>
      {mine.length === 0 && <div class="fnc-menu-note">{t.noTemplates}</div>}
      {mine.map((tpl) => (
        <div class="fnc-template-row">
          <button class="fnc-menu-item" role="menuitem" onClick={() => applyTemplate(tpl)}>
            <span class="fnc-swatch" style={{ background: tpl.color ?? current }} />
            <svg width="28" height="12" viewBox="0 0 28 12" aria-hidden="true">
              <path
                d="M2 6h24"
                stroke={tpl.color ?? current}
                stroke-width={tpl.style.width ?? 2}
                stroke-linecap="round"
                stroke-dasharray={tpl.style.dash === 'dashed' ? '4 3' : tpl.style.dash === 'dotted' ? '1 3' : undefined}
              />
            </svg>
            <span>{tpl.name}</span>
          </button>
          <button
            class="fnc-ind-btn"
            data-tip={t.deleteTemplate}
            aria-label={`${tpl.name} ${t.deleteTemplate}`}
            onClick={() => keepTemplates(mine.filter((x) => x !== tpl))}
          >
            <SmallCloseIcon />
          </button>
        </div>
      ))}
      <div class="fnc-menu-sep" />
      {naming === null ? (
        <>
          <button class="fnc-menu-item" role="menuitem" onClick={() => setNaming('')}>
            {t.saveTemplate}
          </button>
          <button class="fnc-menu-item" role="menuitem" onClick={resetLook}>
            {t.resetDrawingLook}
          </button>
        </>
      ) : (
        <input
          class="fnc-selbar-text fnc-template-name"
          value={naming}
          placeholder={t.templateName}
          aria-label={t.templateName}
          maxLength={30}
          autoFocus
          onInput={(e) => setNaming((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') saveTemplate();
            if (e.key === 'Escape') setNaming(null);
          }}
        />
      )}
    </>
  );
  const orderBody = () => (
    <>
      {(
        [
          ['front', t.bringToFront],
          ['forward', t.bringForward],
          ['backward', t.sendBackward],
          ['back', t.sendToBack],
        ] as const
      ).map(([where, label]) => (
        <button class="fnc-menu-item" role="menuitem" disabled={!ctx.chart.canMoveDrawing(d.id, where)} onClick={() => ctx.chart.moveDrawing(d.id, where)}>
          {label}
        </button>
      ))}
    </>
  );
  // 선 모양 and 선 굵기 in one popover: what the line looks like is one decision.
  const lineMenu = () => (
    <div class="fnc-selbar-menu">
      <button class="fnc-btn" data-tip={phone ? undefined : `${t.lineStyle} · ${t.lineWidth}`} aria-label={`${t.lineStyle} · ${t.lineWidth}`} aria-expanded={menu === 'line'} onClick={() => setMenu(menu === 'line' ? null : 'line')}>
        <DashGlyph dash={dash} width={style.width ?? 2} />
      </button>
      {menu === 'line' && (
        <div class={phone ? 'fnc-menu fnc-selbar-pop fnc-line-pop' : 'fnc-menu fnc-selbar-pop fnc-line-pop fnc-line-pop-compact'} role="menu">
          <div class="fnc-ss-row">
            <span>{t.lineStyle}</span>
            <div class="fnc-ss-seg" role="radiogroup" aria-label={t.lineStyle}>
              {DASH_ORDER.map((k) => (
                <button role="radio" aria-checked={dash === k} aria-label={k === 'solid' ? t.lineSolid : k === 'dashed' ? t.lineDashed : t.lineDotted} onClick={() => setStyle({ dash: k })}>
                  <DashGlyph dash={k} />
                </button>
              ))}
            </div>
          </div>
          <div class="fnc-ss-row">
            <span>{t.lineWidth}</span>
            <div class="fnc-ss-seg" role="radiogroup" aria-label={t.lineWidth}>
              {WIDTHS.map((w) => (
                <button role="radio" aria-checked={(style.width ?? 2) === w} aria-label={`${w}px`} onClick={() => setStyle({ width: w })}>
                  <DashGlyph dash="solid" width={w} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
  const noteBody = () => (
    <>
      <textarea
        key={d.id}
        defaultValue={style.text ?? ''}
        placeholder={t.noteText}
        aria-label={t.noteText}
        onInput={(e) => {
          const text = (e.target as HTMLTextAreaElement).value;
          const { text: _drop, ...rest } = style;
          setStyleRaw(text.trim() ? { ...rest, text } : rest);
        }}
      />
      <div class="fnc-note-row">
        <ColorPicker
          class="fnc-color fnc-color-btn"
          style={{ background: style.textColor ?? d.color ?? '#3182F6' }}
          value={style.textColor ?? d.color ?? ''}
          label={t.textColor}
          t={t}
          onPick={(textColor) => setStyle({ textColor })}
        />
        <select class="fnc-select" aria-label={t.fontSize} value={String(style.fontSize ?? 14)} onChange={(e) => setStyle({ fontSize: Number((e.target as HTMLSelectElement).value) })}>
          {[10, 11, 12, 14, 16, 20, 24, 28, 32, 40].map((n) => (
            <option value={String(n)}>{n}px</option>
          ))}
        </select>
        <button type="button" class="fnc-note-toggle" aria-pressed={!!style.bold} aria-label={t.bold} onClick={() => setStyle({ bold: !style.bold })}>
          <b>B</b>
        </button>
        <button type="button" class="fnc-note-toggle" aria-pressed={!!style.italic} aria-label={t.italic} onClick={() => setStyle({ italic: !style.italic })}>
          <i>I</i>
        </button>
      </div>
      <div class="fnc-note-row">
        <span>{t.noteH}</span>
        <select class="fnc-select" aria-label={t.noteH} value={style.textH ?? 'center'} onChange={(e) => setStyle({ textH: (e.target as HTMLSelectElement).value as 'left' | 'center' | 'right' })}>
          <option value="left">{t.alignLeft}</option>
          <option value="center">{t.alignCenter}</option>
          <option value="right">{t.alignRight}</option>
        </select>
        <span>{t.noteV}</span>
        <select
          class="fnc-select"
          aria-label={t.noteV}
          value={style.textV ?? (def?.note === 'line' ? 'top' : 'middle')}
          onChange={(e) => setStyle({ textV: (e.target as HTMLSelectElement).value as 'top' | 'middle' | 'bottom' })}
        >
          <option value="top">{t.alignTop}</option>
          <option value="middle">{t.alignMiddle}</option>
          <option value="bottom">{t.alignBottom}</option>
        </select>
      </div>
    </>
  );
  const coordsBody = () => (
    <>
      <DrawingCoords ctx={ctx} drawing={d} t={t} />
    </>
  );
  const visibilityBody = () => (
    <>
      <p class="fnc-hint">{t.visibilityHint}</p>
      <IntervalVisibilityEditor
        t={t}
        value={style.intervals}
        onChange={(v) => {
          const intervals = cleanIntervals(v);
          const { intervals: _drop, ...rest } = style;
          setStyleRaw(intervals ? { ...rest, intervals } : rest);
        }}
      />
    </>
  );
  return (
    <div ref={bar} class="fnc-selbar" role="toolbar" style={{ left: `${s.layout.plotWidth / 2 + offset[0]}px`, top: `${8 + offset[1]}px`, '--fnc-selbar-lift': `${lift}px` }}>
      <button
        class="fnc-btn fnc-selbar-grip"
        data-tip={t.moveBar}
        aria-label={t.moveBar}
        onPointerDown={startMove}
        onDblClick={() => {
          setOffset([0, 0]);
          writeJson(POS_KEY, [0, 0]);
          setLift(0);
          writeJson(LIFT_KEY, 0);
        }}
      >
        <GripIcon />
      </button>
      {/* 🖌: the drawing's color — one tap opens the whole color board under it (over it on a phone,
          where the bar is low), on the page: a short chart can't cut it off. On a tool with levels
          (피보나치…) it colors them all (each one's own color: 레벨 설정). Plain ones (이모지) have none. */}
      {!def?.plain && (
        <ColorPicker class="fnc-btn fnc-selbar-brush" boardClass="fnc-palette-big" value={current} label={t.color} tip={t.color} t={t} onPick={pickColor} onOpen={() => setMenu(null)}>
          <BrushIcon color={current} />
        </ColorPicker>
      )}
      {/* T (a computer): a note on the line, right beside its color. Text tools type in the bar instead. */}
      {!phone && def && !def.text && !def.plain && (
        <div class="fnc-selbar-menu">
          <button
            class={style.text ? 'fnc-btn fnc-btn-on' : 'fnc-btn'}
            data-tip={t.note}
            aria-label={t.note}
            aria-expanded={menu === 'note'}
            onClick={() => setMenu(menu === 'note' ? null : 'note')}
          >
            <TextIcon />
          </button>
          {menu === 'note' && (
            <div class="fnc-menu fnc-selbar-pop fnc-note-menu" role="menu" onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}>
              {noteBody()}
            </div>
          )}
        </div>
      )}
      {/* T: the drawing's own text (텍스트, 말풍선…) or a note on any other line — one tap from the bar, not in the sheet. */}
      {phone && def && (def.text || !def.plain) && (
        <div class="fnc-selbar-menu">
          <button
            class={style.text ? 'fnc-btn fnc-btn-on' : 'fnc-btn'}
            aria-label={def.text ? t.drawingText : t.note}
            aria-expanded={menu === 'note'}
            onClick={() => setMenu(menu === 'note' ? null : 'note')}
          >
            <TextIcon />
          </button>
          {menu === 'note' && (
            <div class="fnc-menu fnc-selbar-pop fnc-note-menu" role="menu" onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}>
              {def.text ? (
                <>
                  <input
                    class="fnc-input fnc-ss-text"
                    value={style.text ?? ''}
                    placeholder={t.textPlaceholder}
                    aria-label={t.drawingText}
                    maxLength={200}
                    onInput={(e) => setStyle({ text: (e.target as HTMLInputElement).value })}
                  />
                  <div class="fnc-ss-row">
                    <span>{t.fontSize}</span>
                    <div class="fnc-ss-step">
                      <button aria-label={`${t.fontSize} −`} disabled={fontIndex === 0} onClick={() => setStyle({ fontSize: FONT_SIZES[fontIndex - 1]! })}>−</button>
                      <b>{style.fontSize ?? 14}</b>
                      <button aria-label={`${t.fontSize} +`} disabled={fontIndex >= FONT_SIZES.length - 1} onClick={() => setStyle({ fontSize: FONT_SIZES[fontIndex + 1]! })}>+</button>
                    </div>
                  </div>
                </>
              ) : (
                noteBody()
              )}
            </div>
          )}
        </div>
      )}
      {/* The line as drawn: 선 모양 and 선 굵기 together, one button (phones and computers alike). */}
      {phone && !def?.plain && lineMenu()}
      {!phone && (
      <>
      {slots.length > 0 && (
        <div class="fnc-selbar-menu">
          <button class="fnc-btn" data-tip={t.partColors} aria-label={t.partColors} aria-expanded={menu === 'colors'} onClick={() => setMenu(menu === 'colors' ? null : 'colors')}>
            <PaletteIcon />
          </button>
          {menu === 'colors' && (
            <div class="fnc-menu fnc-selbar-pop fnc-part-menu" role="menu">
              {colorsBody()}
            </div>
          )}
        </div>
      )}
      {def?.levels && (
        <div class="fnc-selbar-menu">
          <button class="fnc-btn" data-tip={t.levels} aria-label={t.levels} aria-expanded={menu === 'levels'} onClick={() => setMenu(menu === 'levels' ? null : 'levels')}>
            <LevelsIcon />
          </button>
          {menu === 'levels' && (
            <div class="fnc-menu fnc-selbar-pop fnc-levels-menu" role="menu" onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}>
              {levelsBody()}
            </div>
          )}
        </div>
      )}
      {!def?.plain && (
      <>
      <div class="fnc-sep" />
      {lineMenu()}
      </>
      )}
      {def?.text && (
        <input
          class="fnc-selbar-text"
          value={style.text ?? ''}
          placeholder={t.textPlaceholder}
          aria-label={t.drawingText}
          maxLength={200}
          onInput={(e) => setStyle({ text: (e.target as HTMLInputElement).value })}
          onKeyDown={(e) => e.stopPropagation()}
        />
      )}
      {def?.text && (
        <div class="fnc-selbar-menu">
          <button class="fnc-btn fnc-selbar-font" data-tip={t.fontSize} aria-label={t.fontSize} aria-expanded={menu === 'font'} onClick={() => setMenu(menu === 'font' ? null : 'font')}>
            {style.fontSize ?? 14}
          </button>
          {menu === 'font' && (
            <div class="fnc-menu fnc-selbar-pop" role="menu">
              {FONT_SIZES.map((size) => (
                <button
                  class="fnc-menu-item"
                  role="menuitemradio"
                  aria-checked={(style.fontSize ?? 14) === size}
                  onClick={() => {
                    setStyle({ fontSize: size });
                    setMenu(null);
                  }}
                >
                  <span>{size}px</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      </>
      )}
      {actions.length > 0 && <div class="fnc-sep" />}
      {actions.map((a) => (
        <button
          class={`fnc-btn fnc-selbar-action${a.icon ? '' : ' is-text'}${a.icon === 'alert' ? ' is-alert' : ''}${a.pressed ? ' is-on' : ''}`}
          data-tip={a.label}
          aria-label={a.label}
          aria-pressed={a.pressed}
          onClick={() => {
            a.onSelect();
            // Done with it: the bar closes (and shows the new state when the drawing is picked again).
            ctx.chart.selectDrawing(null);
          }}
        >
          {a.icon === 'alert' ? <BellIcon /> : a.label}
        </button>
      ))}
      <div class="fnc-sep" />
      {!phone && (
      <>
      </>
      )}
      <button class="fnc-btn" data-tip={locked ? t.unlock : t.lock} aria-label={locked ? t.unlock : t.lock} aria-pressed={locked} onClick={() => setStyle({ locked: !locked })}>
        <LockIcon open={!locked} />
      </button>
      {/* ⋯ (left of the bin): 복제 · 복사 (붙여넣기 once something is copied) · 순서. */}
      <div class="fnc-selbar-menu">
        <button
          class="fnc-btn"
          data-tip={t.moreActions}
          aria-label={t.moreActions}
          aria-expanded={menu === 'more'}
          onClick={() => {
            setNaming(null);
            setMenu(menu === 'more' ? null : 'more');
          }}
        >
          <MoreIcon />
        </button>
        {menu === 'more' && (
          <div class="fnc-menu fnc-selbar-pop fnc-more-menu" role="menu">
            <button
              class="fnc-menu-item"
              role="menuitem"
              onClick={() => {
                setMenu(null);
                const id = ctx.chart.addDrawing({ type: d.type, points: d.points.map((p) => ({ ...p })), ...(d.color ? { color: d.color } : {}), style: { ...style, locked: false } });
                ctx.chart.selectDrawing(id);
              }}
            >
              <span>{t.duplicate}</span>
            </button>
            <button
              class="fnc-menu-item"
              role="menuitem"
              onClick={() => {
                ctx.chart.copyDrawing(d.id);
                setMenu(null);
              }}
            >
              <span>{t.copyDrawing}</span>
              {!phone && <kbd>{MOD}C</kbd>}
            </button>
            {ctx.chart.canPasteDrawing() && (
              <button
                class="fnc-menu-item"
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  ctx.chart.pasteDrawing();
                }}
              >
                <span>{t.pasteDrawing}</span>
                {!phone && <kbd>{MOD}V</kbd>}
              </button>
            )}
            <div class="fnc-menu-sep" role="separator" />
            <div class="fnc-more-title">{t.drawingOrder}</div>
            {orderBody()}
            {/* 템플릿 (computers; on a phone they're in the ⚙ sheet). */}
            {!phone && (
              <>
                <div class="fnc-menu-sep" role="separator" />
                <div class="fnc-more-title">{t.templates}</div>
                {templateBody()}
              </>
            )}
          </div>
        )}
      </div>
      {/* ⚙ right of ⋯: 도구 설정 · 좌표 · 보임 (a computer), the style sheet (a phone). */}
      {phone && (
        <button
          class="fnc-btn"
          aria-label={t.style}
          aria-expanded={sheet}
          onClick={() => {
            setMenu(null);
            setSheet(true);
          }}
        >
          <SettingsIcon />
        </button>
      )}
      {/* (A computer's: its own options, 좌표 and 보임 as tabs of one menu, not three buttons on the bar.) */}
      {!phone && def && (
        <div class="fnc-selbar-menu">
          <button
            class={style.intervals ? 'fnc-btn fnc-btn-on' : 'fnc-btn'}
            data-tip={t.drawingOptions}
            aria-label={t.drawingOptions}
            aria-expanded={menu === 'options'}
            onClick={() => {
              setSettingsTab(hasOptions ? 'options' : 'coords');
              setMenu(menu === 'options' ? null : 'options');
            }}
          >
            <SettingsIcon />
          </button>
          {menu === 'options' && (
            <div class="fnc-menu fnc-selbar-pop fnc-options-menu fnc-settings-pop" role="menu" onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}>
              <div class="fnc-tabs" role="tablist" aria-label={t.drawingOptions}>
                {settingsTabs.map(([k, label]) => (
                  <button type="button" class="fnc-tab" role="tab" aria-selected={settingsTab === k} onClick={() => setSettingsTab(k)}>
                    {label}
                  </button>
                ))}
              </div>
              <div class="fnc-settings-pop-body">
                {settingsTab === 'options' && hasOptions && optionsBody()}
                {settingsTab === 'coords' && coordsBody()}
                {settingsTab === 'visibility' && visibilityBody()}
              </div>
            </div>
          )}
        </div>
      )}
      <button class="fnc-btn fnc-selbar-delete" data-tip={t.remove} aria-label={t.remove} onClick={() => ctx.chart.removeDrawing(d.id)}>
        <TrashIcon />
      </button>
      {phone && sheet && (
        <StyleSheet ctx={ctx} title={t.style} resetLabel={t.resetDefaults} onReset={resetLook} onClose={() => setSheet(false)}>
          {!def?.plain && (
            <section class="fnc-ss-section">
              <div class="fnc-ss-row">
                <span>{t.color}</span>
                <ColorPicker class="fnc-swatch fnc-ss-color" style={{ background: current }} value={current} label={t.color} t={t} onPick={pickColor} />
              </div>
              <div class="fnc-ss-row">
                <span>{t.lineStyle}</span>
                <div class="fnc-ss-seg" role="radiogroup" aria-label={t.lineStyle}>
                  {DASH_ORDER.map((k) => (
                    <button role="radio" aria-checked={dash === k} aria-label={k === 'solid' ? t.lineSolid : k === 'dashed' ? t.lineDashed : t.lineDotted} onClick={() => setStyle({ dash: k })}>
                      <DashGlyph dash={k} />
                    </button>
                  ))}
                </div>
              </div>
              <div class="fnc-ss-row">
                <span>{t.lineWidth}</span>
                <div class="fnc-ss-step">
                  <button aria-label={`${t.lineWidth} −`} disabled={widthIndex === 0} onClick={() => setStyle({ width: WIDTHS[widthIndex - 1]! })}>−</button>
                  <b>{style.width ?? 2}</b>
                  <button aria-label={`${t.lineWidth} +`} disabled={widthIndex >= WIDTHS.length - 1} onClick={() => setStyle({ width: WIDTHS[widthIndex + 1]! })}>+</button>
                </div>
              </div>
            </section>
          )}
          {slots.length > 0 && (
            <section class="fnc-ss-section">
              <h3>{t.partColors}</h3>
              {colorsBody()}
            </section>
          )}
          {def?.options && def.options.length > 0 && (
            <section class="fnc-ss-section">
              <h3>{t.drawingOptions}</h3>
              {optionsBody()}
            </section>
          )}
          {def?.levels && (
            <section class="fnc-ss-section">
              <h3>{t.levels}</h3>
              {levelsBody()}
            </section>
          )}
          <section class="fnc-ss-section">
            <h3>{t.coordinates}</h3>
            {coordsBody()}
          </section>
          <section class="fnc-ss-section">
            <h3>{t.tabVisibility}</h3>
            {visibilityBody()}
          </section>
          <section class="fnc-ss-section">
            <h3>{t.drawingOrder}</h3>
            {orderBody()}
          </section>
          <section class="fnc-ss-section">
            <h3>{t.templates}</h3>
            {templateBody()}
          </section>
        </StyleSheet>
      )}
    </div>
  );
}

/**
 * 🖌 on the drawing bar: a paintbrush over a bar in the drawing's color — in the same box and stroke
 * as the bar's other icons (T…), so it doesn't look smaller or lower than them.
 */
function BrushIcon({ color }: { color: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {/* The handle, the ferrule, a full head of bristles (one strand in it) to a pointed tip. */}
      <path d="M11.4 6.8 15 3.2a1.2 1.2 0 0 1 1.7 1.7L13.1 8.5" />
      <path d="M10.4 7.5 12.4 9.5" />
      <path d="M10.4 7.5C7.8 7.3 5.6 8.6 4.9 11c-.4 1.3-.5 2.4-1.1 3.4 1.2.1 2.6 0 4-.5 3.1-1 4.6-3 4.6-4.4Z" />
      <path d="M8.3 9.9 6.4 12.6" />
      <rect x="4.2" y="15.4" width="11.6" height="2" rx="1" fill={color} stroke="none" />
    </svg>
  );
}

/**
 * A phone's style sheet for the selected drawing (⚙ on its bar): from the bottom of the screen over the
 * page, its top a grip to drag it down, 기본값으로 at the top. Same handling as ToolSheet.
 */
function StyleSheet({ ctx, title, resetLabel, onReset, onClose, children }: { ctx: WidgetContext; title: string; resetLabel: string; onReset(): void; onClose(): void; children: JSX.Element | (JSX.Element | false | null | undefined | '')[] }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const layer = usePageLayer(anchor, ctx.chart.settings);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y0: number; t0: number; dy: number } | null>(null);
  const [dy, setDy] = useState(0);
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', esc);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', esc);
    };
  }, []);
  const close = () => {
    setLeaving(true);
    setTimeout(onClose, 180);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.dy = Math.max(0, e.clientY - d.y0);
    if (d.dy > 4 && !panel.current?.hasPointerCapture(e.pointerId)) panel.current?.setPointerCapture(e.pointerId);
    setDy(d.dy);
  };
  const end = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const speed = d.dy / Math.max(1, performance.now() - d.t0);
    if (d.dy > 90 || (d.dy > 24 && speed > 0.5)) close();
    else setDy(0);
  };
  const sheet = (
    <div class={`fnc-sheet-backdrop${shown && !leaving ? ' is-shown' : ''}`} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={panel}
        class="fnc-sheet fnc-style-sheet"
        role="dialog"
        aria-label={title}
        style={{ transform: shown && !leaving ? `translateY(${dy}px)` : 'translateY(100%)', transition: drag.current ? 'none' : undefined }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div class="fnc-sheet-grip fnc-ss-head" onPointerDown={(e) => (drag.current = { id: e.pointerId, y0: e.clientY, t0: performance.now(), dy: 0 })}>
          <span />
          <h2>{title}</h2>
          <button class="fnc-ss-reset" onPointerDown={(e) => e.stopPropagation()} onClick={onReset}>
            {resetLabel}
          </button>
        </div>
        <div class="fnc-ss-body" onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}>
          {children}
        </div>
      </div>
    </div>
  );
  return (
    <>
      <span ref={anchor} hidden />
      {layer && createPortal(sheet, layer)}
    </>
  );
}
