// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { darkTheme, directionColors, lightTheme, type CursorMode, type DirectionPreset, type DrawingDefaults, type DrawingType, type MagnetMode, type Resolution, type ThemeTokens } from '@funnest/charts';
import type { UiState } from './context.js';
import { createStorage, type WidgetStorage } from './storage.js';
import type { Store } from './store.js';
import { injectStyles } from './styles.js';

export type ColorScheme = 'light' | 'dark' | 'system';

/**
 * A person's widget preferences (what follows them, not the device): pinned and added intervals,
 * favorite drawing tools, keep-drawing, each tool's last style and settings, the cursor, the magnet. `preferences()` reads
 * them, `setPreferences()` puts them (another device's), and `preferencesChange` tells when they
 * change here — so an app can keep them on its users' accounts.
 */
export interface WidgetPreferences {
  favoriteIntervals: Resolution[];
  customIntervals: Resolution[];
  favoriteTools: DrawingType[];
  keepDrawing: boolean;
  drawingDefaults: DrawingDefaults;
  cursorMode: CursorMode;
  /** 자석: off, weak or strong (kept, so it's on again after a reload). */
  magnet: MagnetMode;
  /** The strength the magnet button turns on with (the last one picked). */
  magnetStrength: 'weak' | 'strong';
}

/**
 * Empty elements inside the widget layout where the host app mounts its own UI (any framework):
 * market stats, account info, status bars… They inherit the widget's `--fnc-*` theme variables
 * and collapse when empty.
 */
export interface TradingChartSlots {
  /** In the toolbar row, after the interval buttons. */
  readonly toolbar: HTMLElement;
  /** Right end of the toolbar, next to the settings (gear) button — for extra icon buttons. */
  readonly toolbarEnd: HTMLElement;
  /** A full-width row under the toolbar. */
  readonly belowToolbar: HTMLElement;
  /**
   * Under the chart, right of the drawing bar — for an account/positions panel that should
   * line up with the chart while the drawing bar keeps the full height (TradingView-style).
   * The host sets its height.
   */
  readonly bottom: HTMLElement;
  /** A full-width row under everything (status bar). */
  readonly footer: HTMLElement;
}

const THEME_VARS: Partial<Record<keyof ThemeTokens, string>> = {
  background: '--fnc-bg',
  surface: '--fnc-surface',
  text: '--fnc-text',
  textSecondary: '--fnc-text-2',
  border: '--fnc-border',
  up: '--fnc-up',
  down: '--fnc-down',
  accent: '--fnc-accent',
  fontFamily: '--fnc-font',
};

function applyThemeVars(el: HTMLElement, theme: ThemeTokens): void {
  for (const [key, cssVar] of Object.entries(THEME_VARS) as [keyof ThemeTokens, string][]) {
    el.style.setProperty(cssVar, String(theme[key]));
  }
  el.style.setProperty('--fnc-radius', `${theme.radius}px`);
}

export function div(className: string, parent?: HTMLElement): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  parent?.appendChild(el);
  return el;
}

/** What the shell needs from a chart pane (see pane.tsx). */
export interface ShellPane {
  readonly store: Store<UiState>;
  readonly chart: {
    setTheme(theme: Partial<ThemeTokens>): void;
    setKeepDrawingTool(on: boolean): void;
    setDrawingsHidden(hidden: boolean): void;
    setDrawingDefaults(defaults: DrawingDefaults): void;
    setCursorMode(mode: CursorMode): void;
    setMagnetMode(mode: MagnetMode): void;
  };
}

export interface ShellOptions {
  colorScheme: ColorScheme;
  theme: Partial<ThemeTokens> | undefined;
  /** Up/down colors under `theme` (TradingChartOptions.direction, resolved from the locale). */
  direction: DirectionPreset;
  storageKey: string | null;
  drawingToolbar: boolean;
  favoriteIntervals: readonly Resolution[];
  onFavoriteIntervalsChange?: ((intervals: Resolution[]) => void) | undefined;
}

/**
 * The frame around one or more chart panes: root element with theme variables, toolbar host,
 * slots, drawing-bar host, fullscreen, and the preferences every pane shares (favorite
 * intervals, folded drawing bar). Panes register through `setPanes`.
 */
export interface Shell {
  readonly root: HTMLElement;
  readonly toolbarHost: HTMLElement;
  readonly body: HTMLElement;
  readonly drawbarHost: HTMLElement | null;
  /** Column right of the drawing bar: put the chart stage (or pane grid) here, before `rangeHost`. */
  readonly main: HTMLElement;
  /** Under the chart: the 기간 / 날짜로 이동 bar (the active pane's). */
  readonly rangeHost: HTMLElement;
  readonly slots: TradingChartSlots;
  readonly storage: WidgetStorage;
  theme(): ThemeTokens;
  /** Initial UI-state fields owned by the shell (same for every pane). */
  sharedState(): Pick<UiState, 'fullscreen' | 'favoriteIntervals' | 'customIntervals' | 'drawbarCollapsed' | 'favoriteTools' | 'keepDrawing' | 'cursorMode' | 'magnet' | 'magnetMode' | 'magnetStrength'>;
  setCursorMode(mode: CursorMode): void;
  /** 자석 for every pane (kept). */
  setMagnetMode(mode: MagnetMode): void;
  /** Each tool's last color / style (saved; every pane starts with it). */
  drawingDefaults(): DrawingDefaults;
  saveDrawingDefaults(defaults: DrawingDefaults): void;
  toggleFavoriteTool(tool: DrawingType): void;
  setKeepDrawing(on: boolean): void;
  setDrawingsHidden(hidden: boolean): void;
  setPanes(panes: () => readonly ShellPane[]): void;
  setTheme(patch: Partial<ThemeTokens>): void;
  setColorScheme(scheme: ColorScheme): void;
  isFullscreen(): boolean;
  toggleFullscreen(): void;
  setDrawbarCollapsed(collapsed: boolean): void;
  toggleFavoriteInterval(resolution: Resolution): void;
  addCustomInterval(resolution: Resolution): void;
  removeCustomInterval(resolution: Resolution): void;
  preferences(): WidgetPreferences;
  /** Puts preferences (from another device): stored, and every pane follows. Doesn't fire onPreferences. */
  setPreferences(patch: Partial<WidgetPreferences>): void;
  /** Hears every change made here (by the person), with them all. */
  onPreferences(listener: (prefs: WidgetPreferences) => void): () => void;
  destroy(): void;
}

/**
 * One tooltip per widget for every element with `data-tip` (instead of native `title`, whose look
 * and delay can't be styled). Shows after 350ms of hover or on keyboard focus; moving between
 * tipped elements shows the next one at once. Below the element (the drawing bar's too: its tool
 * lists open to the right), above the navigation buttons, flipped up near the bottom edge.
 */
/** Hover / focus tips for every [data-tip] inside `root` (the widget, or a dialog's page layer). */
export function bindTooltips(root: HTMLElement): () => void {
  const tip = div('fnc-tip', root);
  tip.setAttribute('role', 'tooltip');
  tip.id = `fnc-tip-${Math.random().toString(36).slice(2, 8)}`;
  let current: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hiddenAt = 0;

  const place = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let side: 'top' | 'bottom' = el.closest('.fnc-nav') ? 'top' : 'bottom';
    if (side === 'bottom' && r.bottom + h + 10 > vh) side = 'top';
    // The drawing bar's: from the button's left edge (centred, the first ones would run off the widget).
    let left = el.closest('.fnc-drawbar') ? r.left : r.left + r.width / 2 - w / 2;
    const top = side === 'top' ? r.top - h - 6 : r.bottom + 6;
    left = Math.max(4, Math.min(vw - w - 4, left));
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
    tip.dataset.side = side;
  };
  const show = (el: HTMLElement) => {
    const text = el.dataset.tip;
    // A tool list open beside it already names everything.
    if (!text || !el.isConnected || el.closest('.fnc-tool-group[data-open="true"]')) return;
    tip.textContent = text;
    el.setAttribute('aria-describedby', tip.id);
    place(el);
    tip.classList.add('is-on');
  };
  const hide = () => {
    clearTimeout(timer);
    if (tip.classList.contains('is-on')) hiddenAt = Date.now();
    tip.classList.remove('is-on');
    current?.removeAttribute('aria-describedby');
    current = null;
  };
  const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null);

  const onOver = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const el = target(e);
    if (el === current) return;
    hide();
    if (!el || !root.contains(el)) return;
    current = el;
    // Sliding from one button to the next shouldn't wait again.
    timer = setTimeout(() => show(el), Date.now() - hiddenAt < 300 ? 0 : 350);
  };
  const onFocus = (e: FocusEvent) => {
    const el = target(e);
    if (!el || !(e.target as HTMLElement).matches?.(':focus-visible')) return;
    hide();
    current = el;
    show(el);
  };
  root.addEventListener('pointerover', onOver);
  root.addEventListener('pointerleave', hide);
  root.addEventListener('pointerdown', hide, true);
  root.addEventListener('wheel', hide, { passive: true });
  root.addEventListener('focusin', onFocus);
  root.addEventListener('focusout', hide);
  root.addEventListener('fnc-hide-tip', hide);
  return () => {
    hide();
    root.removeEventListener('pointerover', onOver);
    root.removeEventListener('pointerleave', hide);
    root.removeEventListener('pointerdown', hide, true);
    root.removeEventListener('wheel', hide);
    root.removeEventListener('focusin', onFocus);
    root.removeEventListener('focusout', hide);
    root.removeEventListener('fnc-hide-tip', hide);
    tip.remove();
  };
}

export function createShell(container: HTMLElement, options: ShellOptions): Shell {
  injectStyles(container.ownerDocument);
  const storage = createStorage(options.storageKey);
  const win = container.ownerDocument.defaultView;
  const darkQuery = win?.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
  let scheme = options.colorScheme;
  let themePatch: Partial<ThemeTokens> = { ...options.theme };
  let panes: () => readonly ShellPane[] = () => [];
  const isDark = () => (scheme === 'system' ? !!darkQuery?.matches : scheme === 'dark');
  const resolveTheme = (): ThemeTokens => ({ ...(isDark() ? darkTheme : lightTheme), ...directionColors(options.direction), ...themePatch });
  let theme = resolveTheme();

  const root = div('fnc-root', container);
  // A page translator (Chrome's, Edge's…) swaps text nodes for its own: the legend and every other
  // live label would then stay frozen on the values of the moment it ran (and read "1米" for 1m).
  // The chart's words come in its own locale; its numbers are left alone.
  root.translate = false;
  const applyScheme = () => {
    root.dataset.colorScheme = isDark() ? 'dark' : 'light';
    root.style.colorScheme = isDark() ? 'dark' : 'light';
    applyThemeVars(root, theme);
  };
  applyScheme();
  const toolbarHost = div('fnc-toolbar-host', root);
  const slots: TradingChartSlots = {
    toolbar: div('fnc-slot fnc-slot-toolbar'),
    toolbarEnd: div('fnc-slot fnc-slot-toolbar-end'),
    belowToolbar: div('fnc-slot fnc-slot-below-toolbar', root),
    bottom: div('fnc-slot fnc-slot-bottom'),
    footer: div('fnc-slot fnc-slot-footer'),
  };
  const unbindTips = bindTooltips(root);
  const body = div('fnc-body', root);
  const drawbarHost = options.drawingToolbar ? div('fnc-drawbar-host', body) : null;
  const main = div('fnc-main', body);
  const rangeHost = div('fnc-rangebar-host', main);
  main.appendChild(slots.bottom);
  root.appendChild(slots.footer);

  const refreshScheme = () => {
    theme = resolveTheme();
    applyScheme();
    for (const p of panes()) p.chart.setTheme(theme);
  };
  const onSchemeChange = () => scheme === 'system' && refreshScheme();
  darkQuery?.addEventListener?.('change', onSchemeChange);

  let favoriteIntervals = storage.get<Resolution[]>('favorite-intervals', [...options.favoriteIntervals]);
  let customIntervals = storage.get<Resolution[]>('custom-intervals', []);
  let drawbarCollapsed = storage.get('drawbar-collapsed', false);
  let favoriteTools = storage.get<DrawingType[]>('favorite-tools', []);
  let keepDrawing = storage.get('keep-drawing', false);
  let drawingDefaults = storage.get<DrawingDefaults>('drawing-defaults', {});
  let cursorMode = storage.get<CursorMode>('cursor-mode', 'cross');
  const isMagnet = (m: unknown): m is MagnetMode => m === 'off' || m === 'weak' || m === 'strong';
  let magnetMode: MagnetMode = isMagnet(storage.get<unknown>('magnet', 'off')) ? storage.get<MagnetMode>('magnet', 'off') : 'off';
  let magnetStrength: 'weak' | 'strong' = storage.get<string>('magnet-strength', 'strong') === 'weak' ? 'weak' : 'strong';
  const magnetState = () => ({ magnet: magnetMode !== 'off', magnetMode, magnetStrength });
  const applyMagnet = () => {
    for (const p of panes()) p.chart.setMagnetMode(magnetMode);
    broadcast(magnetState());
  };
  const broadcast = (patch: Partial<UiState>) => {
    for (const p of panes()) p.store.set(patch);
  };
  const prefListeners = new Set<(prefs: WidgetPreferences) => void>();
  const prefs = (): WidgetPreferences => ({ favoriteIntervals: [...favoriteIntervals], customIntervals: [...customIntervals], favoriteTools: [...favoriteTools], keepDrawing, drawingDefaults: { ...drawingDefaults }, cursorMode, magnet: magnetMode, magnetStrength });
  /** A preference changed here: whoever keeps them hears it. */
  const changed = () => {
    const now = prefs();
    for (const l of prefListeners) l(now);
  };

  // ── Fullscreen (native API with a CSS fallback for iOS Safari) ──
  const isNativeFullscreen = () => document.fullscreenElement === root;
  const isFullscreen = () => isNativeFullscreen() || root.classList.contains('fnc-pseudo-fullscreen');
  const onFullscreenChange = () => broadcast({ fullscreen: isFullscreen() });
  document.addEventListener('fullscreenchange', onFullscreenChange);
  const pseudo = (on: boolean) => {
    root.classList.toggle('fnc-pseudo-fullscreen', on);
    onFullscreenChange();
  };

  return {
    root,
    toolbarHost,
    body,
    drawbarHost,
    main,
    rangeHost,
    slots,
    storage,
    theme: () => theme,
    sharedState: () => ({ fullscreen: isFullscreen(), favoriteIntervals, customIntervals, drawbarCollapsed, favoriteTools, keepDrawing, cursorMode, ...magnetState() }),
    setMagnetMode: (mode) => {
      if (!isMagnet(mode)) return;
      magnetMode = mode;
      storage.set('magnet', mode);
      if (mode !== 'off') storage.set('magnet-strength', (magnetStrength = mode));
      applyMagnet();
      changed();
    },
    setCursorMode: (mode) => {
      cursorMode = mode;
      storage.set('cursor-mode', mode);
      for (const p of panes()) p.chart.setCursorMode(mode);
      broadcast({ cursorMode });
      changed();
    },
    drawingDefaults: () => drawingDefaults,
    saveDrawingDefaults: (defaults) => {
      drawingDefaults = defaults;
      storage.set('drawing-defaults', defaults);
      for (const p of panes()) p.chart.setDrawingDefaults(defaults);
      changed();
    },
    toggleFavoriteTool: (tool) => {
      favoriteTools = favoriteTools.includes(tool) ? favoriteTools.filter((x) => x !== tool) : [...favoriteTools, tool];
      storage.set('favorite-tools', favoriteTools);
      broadcast({ favoriteTools });
      changed();
    },
    setKeepDrawing: (on) => {
      keepDrawing = on;
      storage.set('keep-drawing', on);
      for (const p of panes()) p.chart.setKeepDrawingTool(on);
      broadcast({ keepDrawing });
      changed();
    },
    setDrawingsHidden: (hidden) => {
      for (const p of panes()) p.chart.setDrawingsHidden(hidden);
    },
    setPanes: (get) => {
      panes = get;
    },
    setTheme: (patch) => {
      themePatch = { ...themePatch, ...patch };
      refreshScheme();
    },
    setColorScheme: (next) => {
      scheme = next;
      refreshScheme();
    },
    isFullscreen,
    toggleFullscreen: () => {
      if (isNativeFullscreen()) void document.exitFullscreen();
      else if (root.classList.contains('fnc-pseudo-fullscreen')) pseudo(false);
      else if (root.requestFullscreen && document.fullscreenEnabled) root.requestFullscreen().catch(() => pseudo(true));
      else pseudo(true);
    },
    setDrawbarCollapsed: (collapsed) => {
      drawbarCollapsed = collapsed;
      storage.set('drawbar-collapsed', collapsed);
      broadcast({ drawbarCollapsed });
    },
    addCustomInterval: (res) => {
      if (customIntervals.includes(res)) return;
      customIntervals = [...customIntervals, res];
      storage.set('custom-intervals', customIntervals);
      broadcast({ customIntervals });
      changed();
    },
    removeCustomInterval: (res) => {
      customIntervals = customIntervals.filter((r) => r !== res);
      storage.set('custom-intervals', customIntervals);
      // Not pinned any more either.
      if (favoriteIntervals.includes(res)) {
        favoriteIntervals = favoriteIntervals.filter((r) => r !== res);
        storage.set('favorite-intervals', favoriteIntervals);
      }
      broadcast({ customIntervals, favoriteIntervals });
      changed();
    },
    toggleFavoriteInterval: (res) => {
      favoriteIntervals = favoriteIntervals.includes(res) ? favoriteIntervals.filter((r) => r !== res) : [...favoriteIntervals, res];
      storage.set('favorite-intervals', favoriteIntervals);
      broadcast({ favoriteIntervals });
      options.onFavoriteIntervalsChange?.(favoriteIntervals);
      changed();
    },
    preferences: prefs,
    setPreferences: (patch) => {
      const list = <T,>(v: unknown, ok: (x: unknown) => boolean): T[] | undefined => (Array.isArray(v) && v.every(ok) ? (v as T[]) : undefined);
      const str = (x: unknown) => typeof x === 'string' && x.length > 0 && x.length < 40;
      const fav = list<Resolution>(patch.favoriteIntervals, str);
      const custom = list<Resolution>(patch.customIntervals, str);
      const tools = list<DrawingType>(patch.favoriteTools, str);
      if (fav) storage.set('favorite-intervals', (favoriteIntervals = fav));
      if (custom) storage.set('custom-intervals', (customIntervals = custom));
      if (tools) storage.set('favorite-tools', (favoriteTools = tools));
      if (typeof patch.keepDrawing === 'boolean') {
        storage.set('keep-drawing', (keepDrawing = patch.keepDrawing));
        for (const p of panes()) p.chart.setKeepDrawingTool(keepDrawing);
      }
      if (patch.drawingDefaults && typeof patch.drawingDefaults === 'object') {
        storage.set('drawing-defaults', (drawingDefaults = patch.drawingDefaults));
        for (const p of panes()) p.chart.setDrawingDefaults(drawingDefaults);
      }
      if (patch.cursorMode === 'cross' || patch.cursorMode === 'dot' || patch.cursorMode === 'arrow') {
        storage.set('cursor-mode', (cursorMode = patch.cursorMode));
        for (const p of panes()) p.chart.setCursorMode(cursorMode);
      }
      if (patch.magnetStrength === 'weak' || patch.magnetStrength === 'strong') storage.set('magnet-strength', (magnetStrength = patch.magnetStrength));
      if (isMagnet(patch.magnet)) {
        storage.set('magnet', (magnetMode = patch.magnet));
        applyMagnet();
      }
      broadcast({ favoriteIntervals, customIntervals, favoriteTools, keepDrawing, cursorMode, ...magnetState() });
    },
    onPreferences: (listener) => {
      prefListeners.add(listener);
      return () => prefListeners.delete(listener);
    },
    destroy: () => {
      unbindTips();
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      darkQuery?.removeEventListener?.('change', onSchemeChange);
      if (isNativeFullscreen()) void document.exitFullscreen();
      root.remove();
    },
  };
}

/**
 * Ctrl/⌘+K and Escape handling for the pane that currently owns the toolbar.
 * Returns a cleanup function.
 */
export function bindWidgetKeys(
  shell: Shell,
  active: () => { store: Store<UiState>; canSearch: boolean; chart: { undo(): void; redo(): void } } | null,
  searchHotkey: boolean,
  extra?: (e: KeyboardEvent) => boolean,
  /** ChartOptions.keyboardShortcuts: false leaves Ctrl+Z / Ctrl+Y and `extra` to the app (Esc still closes). */
  shortcuts = true,
): () => void {
  const { root } = shell;
  // Undo/redo only when the user last clicked inside this widget (pages may host several, or forms).
  let focused = false;
  const onPointerDown = (e: PointerEvent) => (focused = root.contains(e.target as Node));
  const onKeyDown = (e: KeyboardEvent) => {
    const pane = active();
    if (!pane) return;
    const s = pane.store.get();
    const target = e.target as HTMLElement | null;
    const typing = !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
    const key = e.key.toLowerCase();
    if (shortcuts && focused && !typing && !s.dialog && !s.searchOpen && (e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) pane.chart.redo();
      else pane.chart.undo();
      return;
    }
    // Ctrl/⌘ + K opens symbol search from anywhere on the page.
    if (searchHotkey && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && pane.canSearch && !s.dialog) {
      e.preventDefault();
      pane.store.set({ searchOpen: true });
      return;
    }
    // Escape closes the top-most layer even when focus has left the dialog (clicking empty
    // space inside a dialog moves focus to <body>, so the dialog's own handler never sees it).
    if (e.key === 'Escape' && !e.defaultPrevented && (s.searchOpen || s.dialog)) {
      e.preventDefault();
      pane.store.set(s.searchOpen ? { searchOpen: false } : { dialog: null });
      return;
    }
    if (e.key === 'Escape' && root.classList.contains('fnc-pseudo-fullscreen') && !s.searchOpen && !s.dialog) {
      shell.toggleFullscreen();
      return;
    }
    if (shortcuts && extra?.(e)) e.preventDefault();
  };
  // Korean/Japanese IME: while composing, the first Escape only ends the composition and
  // keydown reports "Process" (keyCode 229). The key-up still says "Escape", so close then.
  const onKeyUp = (e: KeyboardEvent) => {
    const pane = active();
    if (!pane) return;
    const s = pane.store.get();
    if (e.key === 'Escape' && (s.searchOpen || s.dialog)) pane.store.set(s.searchOpen ? { searchOpen: false } : { dialog: null });
  };
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('pointerdown', onPointerDown, true);
  return () => {
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('pointerdown', onPointerDown, true);
  };
}
