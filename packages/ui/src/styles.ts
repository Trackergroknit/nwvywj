// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/**
 * Widget styles, injected once per document. Everything is scoped under `.fnc-root`
 * and themed through `--fnc-*` custom properties (set from ThemeTokens), so the host
 * page's CSS is never touched and the host can override any token.
 */
const CSS = /* css */ `
.fnc-root {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--fnc-bg);
  color: var(--fnc-text);
  font-family: var(--fnc-font);
  font-size: 14px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
  overflow: hidden;
}
.fnc-root *, .fnc-root *::before, .fnc-root *::after { box-sizing: border-box; }
.fnc-root.fnc-pseudo-fullscreen { position: fixed; inset: 0; z-index: 2147483000; }
:where(.fnc-root) button {
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  margin: 0;
  padding: 0;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.fnc-root button:focus-visible { outline: 2px solid var(--fnc-accent); outline-offset: 1px; }

/* ── Toolbar ─────────────────────────────────────────── */
.fnc-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 48px;
  padding: 0 8px;
  border-bottom: 1px solid var(--fnc-border);
  flex: none;
}
.fnc-symbol {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  max-width: 220px;
  padding: 0 10px 0 8px;
  border-radius: var(--fnc-radius);
  font-weight: 700;
  font-size: 15px;
  /* The symbol gives way first when the toolbar is tight: its name truncates, never overlaps. */
  flex: 0 1 auto;
  min-width: 36px;
  overflow: hidden;
}
.fnc-symbol .fnc-icon { color: var(--fnc-text-2); display: flex; }
.fnc-symbol-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fnc-symbol:not(:disabled):hover, .fnc-btn:hover, .fnc-chip:hover { background: var(--fnc-surface); }
.fnc-symbol:disabled { cursor: default; }
.fnc-sep { width: 1px; height: 20px; background: var(--fnc-border); margin: 0 4px; flex: none; }
.fnc-intervals {
  display: flex;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;
  min-width: 0;
}
.fnc-intervals::-webkit-scrollbar { display: none; }
.fnc-chip {
  height: 32px;
  padding: 0 10px;
  border-radius: var(--fnc-radius);
  font-size: 13px;
  font-weight: 600;
  color: var(--fnc-text-2);
  white-space: nowrap;
  flex: none;
}
.fnc-chip[aria-pressed='true'] { color: var(--fnc-text); background: var(--fnc-surface); }
.fnc-spacer { flex: 1; min-width: 8px; }
.fnc-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: var(--fnc-radius);
  color: var(--fnc-text-2);
  flex: none;
}
.fnc-btn:hover { color: var(--fnc-text); }
.fnc-btn[aria-pressed='true'] { color: var(--fnc-text); background: var(--fnc-surface); }
.fnc-btn:disabled { opacity: 0.35; cursor: default; background: none; }
.fnc-btn-wide { width: auto; gap: 2px; padding: 0 6px 0 8px; }
.fnc-btn-drawbar { display: none; }
.fnc-btn-label { font-size: 13px; font-weight: 600; gap: 4px; padding: 0 10px 0 8px; }

.fnc-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  border-radius: 50%;
  object-fit: cover;
  font-weight: 700;
  line-height: 1;
  background: var(--fnc-surface);
}

/* ── Menus ───────────────────────────────────────────── */
.fnc-menu-wrap { position: relative; flex: none; }
.fnc-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  min-width: 140px;
  padding: 6px;
  border-radius: 12px;
  background: var(--fnc-bg);
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.16), 0 0 0 1px var(--fnc-border);
}
.fnc-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 10px;
  border-radius: var(--fnc-radius);
  font-size: 14px;
  color: var(--fnc-text-2);
  text-align: left;
}
.fnc-menu-item:hover, .fnc-menu-item[aria-checked='true'] { background: var(--fnc-surface); color: var(--fnc-text); }

/* ── Chart body & overlays ───────────────────────────── */
.fnc-body { position: relative; display: flex; flex: 1; min-height: 0; }
.fnc-main { position: relative; display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
.fnc-stage { position: relative; flex: 1; min-width: 0; min-height: 0; }
.fnc-slot-bottom { flex: none; min-width: 0; }
.fnc-chart-host, .fnc-overlay { position: absolute; inset: 0; }

/* ── Drawing tool bar (left) ─────────────────────────── */
/* Folding (desktop): the bar's column narrows to the tab while the bar slides out to the left, and
   back — the chart widens and narrows along with it instead of jumping. The column says it's folded
   (data-collapsed, set by DrawingToolbar); the bar sits in it absolutely so it can slide. */
.fnc-drawbar-host { position: relative; flex: none; display: flex; width: 48px; }
/* Only once it's on screen: a bar folded last time opens the page folded, without sliding shut. */
.fnc-drawbar-host[data-fold-ready] { transition: width 0.24s cubic-bezier(0.22, 0.61, 0.36, 1); }
.fnc-drawbar-host[data-collapsed='true'] { width: 16px; }
.fnc-drawbar-host > .fnc-drawbar { position: absolute; top: 0; bottom: 0; left: 0; }
.fnc-drawbar-host[data-fold-ready] > .fnc-drawbar { transition: transform 0.24s cubic-bezier(0.22, 0.61, 0.36, 1), opacity 0.2s ease, visibility 0s; }
.fnc-drawbar {
  /* Above the plot, so a tool list tab (it sticks out over the chart) can be clicked. */
  position: relative;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 48px;
  padding: 8px 0;
  border-right: 1px solid var(--fnc-border);
  background: var(--fnc-bg);
}
.fnc-hsep { width: 20px; height: 1px; background: var(--fnc-border); margin: 4px 0; flex: none; }
/* Too short for every tool (DrawingToolbar sets data-fit): closer buttons, then scrolling. */
.fnc-drawbar[data-fit] { gap: 2px; padding: 4px 0; }
.fnc-drawbar[data-fit] .fnc-btn { width: 32px; height: 32px; }
.fnc-drawbar[data-fit] .fnc-hsep { margin: 2px 0; }
.fnc-drawbar[data-fit='scroll'] { overflow-y: auto; scrollbar-width: none; }
.fnc-drawbar[data-fit='scroll']::-webkit-scrollbar { display: none; }
/* More tools that way: a strip stuck to the bar's top / bottom edge, fading the tools under it. */
.fnc-drawbar-more {
  position: sticky;
  z-index: 1;
  flex: none;
  display: grid;
  place-items: center;
  width: 100%;
  height: 24px;
  margin: -4px 0;
  color: var(--fnc-text-2);
  background: var(--fnc-bg);
}
.fnc-drawbar-more.is-up { top: -4px; box-shadow: 0 6px 8px -4px var(--fnc-bg); }
.fnc-drawbar-more.is-down { bottom: -4px; box-shadow: 0 -6px 8px -4px var(--fnc-bg); }
.fnc-drawbar-more:hover { color: var(--fnc-text); }

/* Selected drawing: floating color/delete bar */
.fnc-selbar {
  position: absolute;
  top: 8px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 4px 4px 10px;
  transform: translateX(-50%);
  border-radius: calc(var(--fnc-radius) + 4px);
  background: var(--fnc-bg);
  box-shadow: 0 2px 12px rgb(0 0 0 / 0.12), 0 0 0 1px var(--fnc-border);
  pointer-events: auto;
}
.fnc-swatch {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  flex: none;
}
.fnc-swatch[aria-pressed='true'] { box-shadow: 0 0 0 2px var(--fnc-bg), 0 0 0 4px var(--fnc-text-2); }
.fnc-selbar .fnc-btn { width: 32px; height: 32px; }
.fnc-selbar { padding-left: 4px; }
.fnc-selbar-grip { cursor: grab; touch-action: none; }
.fnc-selbar-grip:active { cursor: grabbing; }
.fnc-swatch-add { position: relative; display: grid; place-items: center; box-sizing: border-box; overflow: hidden; border: 1px dashed var(--fnc-text-2); color: var(--fnc-text-2); cursor: pointer; }
.fnc-swatch-add svg { display: block; }
.fnc-swatch-add input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.fnc-selbar-menu { position: relative; }
.fnc-selbar-pop { top: calc(100% + 6px); left: 50%; transform: translateX(-50%); min-width: 110px; }
.fnc-selbar-pop .fnc-menu-item { gap: 10px; }
.fnc-part-menu { min-width: 150px; max-height: 320px; overflow-y: auto; }
.fnc-part { position: relative; cursor: pointer; }
.fnc-part .fnc-swatch { width: 14px; height: 14px; box-shadow: 0 0 0 1px var(--fnc-border); }
.fnc-part input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.fnc-part-reset { margin-top: 4px; border-top: 1px solid var(--fnc-border); color: var(--fnc-text-2); }
.fnc-selbar-text { width: 150px; height: 28px; padding: 0 8px; border: 1px solid var(--fnc-border); border-radius: var(--fnc-radius); background: var(--fnc-surface); color: var(--fnc-text); font: inherit; font-size: 13px; outline: none; }
.fnc-selbar-text:focus { border-color: var(--fnc-text-2); }
.fnc-text-edit { position: absolute; z-index: 30; display: flex; flex-direction: column; gap: 4px; pointer-events: auto; }
.fnc-text-edit textarea { width: 100%; min-height: 32px; padding: 6px 8px; border: 1px solid var(--fnc-text-2); border-radius: var(--fnc-radius); background: var(--fnc-surface); color: var(--fnc-text); font: inherit; font-size: 13px; line-height: 20px; resize: none; outline: none; box-shadow: var(--fnc-shadow, 0 6px 20px rgba(0,0,0,.25)); }
.fnc-text-edit small { color: var(--fnc-text-3, var(--fnc-text-2)); font-size: 11px; white-space: nowrap; text-shadow: 0 0 3px var(--fnc-bg, transparent); }
.fnc-overlay { pointer-events: none; }
.fnc-overlay button { pointer-events: auto; }

.fnc-legend {
  position: absolute;
  left: 12px;
  top: 8px;
  right: 80px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  color: var(--fnc-text-2);
  font-variant-numeric: tabular-nums;
}
.fnc-legend-title { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.fnc-legend-title b { color: var(--fnc-text); font-weight: 700; }
.fnc-legend-delay { padding: 0 6px; border: 1px solid var(--fnc-border); border-radius: 5px; font-size: 11px; font-weight: 600; line-height: 16px; white-space: nowrap; }
.fnc-legend-values { display: flex; flex-wrap: wrap; gap: 0 10px; }
.fnc-legend-values b { font-weight: 600; }
/* legendValues: 'crosshair' — over the chart while it shows, so it gets a backing. */
.fnc-legend-values-float {
  width: fit-content;
  margin-left: -4px;
  padding: 0 4px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--fnc-bg) 88%, transparent);
}
/* …and the indicator rows' values with it: each row gets the same backing while they show. */
.fnc-legend.is-tracking .fnc-ind {
  width: fit-content;
  margin-left: -4px;
  padding: 0 4px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--fnc-bg) 88%, transparent);
}
/* Indicator legend rows */
.fnc-ind {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 8px;
  min-height: 20px;
  pointer-events: auto;
  width: fit-content;
  max-width: 100%;
  border-radius: 6px;
}
.fnc-ind-title { color: var(--fnc-text-2); }
.fnc-volume-ma { color: var(--fnc-text-2); white-space: nowrap; }
.fnc-volume-ma b { font-weight: 600; }
.fnc-ind-hidden .fnc-ind-title { opacity: 0.5; text-decoration: line-through; }
.fnc-ind-eye { margin-left: -4px; }
.fnc-ind-hidden .fnc-ind-eye { color: var(--fnc-text-2); opacity: 0.7; }
.fnc-ind-collapse, .fnc-ind-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: fit-content;
  height: 20px;
  margin-top: 2px;
  border-radius: 6px;
  color: var(--fnc-text-2);
  pointer-events: auto;
}
.fnc-ind-collapse { width: 24px; margin-left: -4px; }
.fnc-ind-collapse:hover, .fnc-ind-handle:hover { background: var(--fnc-surface); color: var(--fnc-text); }
/* Collapsed: a small horizontal bar centered in a comfortable tap target. */
.fnc-ind-handle { width: 40px; margin-left: -6px; }
.fnc-ind-handle span { width: 24px; height: 4px; border-radius: 2px; background: currentColor; opacity: 0.55; }
.fnc-ind-handle:hover span { opacity: 0.9; }
.fnc-ind b { font-weight: 600; }
/* 차트 위 컨트롤: small, in the row's text size. */
.fnc-ind-controls { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.fnc-ind-toggle, .fnc-ind-select, .fnc-ind-step {
  height: 20px;
  border: 1px solid var(--fnc-border);
  border-radius: 6px;
  background: var(--fnc-bg);
  color: var(--fnc-text-2);
  font: inherit;
  font-size: 11.5px;
}
.fnc-ind-toggle { padding: 0 7px; cursor: pointer; }
.fnc-ind-toggle:hover, .fnc-ind-select:hover, .fnc-ind-step button:hover { color: var(--fnc-text); }
.fnc-ind-toggle[aria-pressed='true'] { border-color: var(--fnc-accent); background: color-mix(in srgb, var(--fnc-accent) 14%, transparent); color: var(--fnc-accent); }
.fnc-ind-select { padding: 0 2px 0 5px; cursor: pointer; }
.fnc-ind-step { display: inline-flex; align-items: center; }
.fnc-ind-step button { width: 18px; height: 18px; border: 0; background: none; color: var(--fnc-text-2); font: inherit; cursor: pointer; }
.fnc-ind-step button:disabled { opacity: 0.35; cursor: default; }
.fnc-ind-step b { min-width: 22px; color: var(--fnc-text); text-align: center; font-variant-numeric: tabular-nums; }
.fnc-ind-actions { display: inline-flex; gap: 2px; opacity: 0; transition: opacity 0.12s; }
.fnc-ind:hover .fnc-ind-actions, .fnc-ind:focus-within .fnc-ind-actions { opacity: 1; }
.fnc-ind-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  color: var(--fnc-text-2);
}
.fnc-ind-btn:hover { background: var(--fnc-surface); color: var(--fnc-text); }
.fnc-ind { cursor: pointer; }
.fnc-ind:hover .fnc-ind-title { color: var(--fnc-text); }
/* Touch (no hover): the row's buttons come out when the row is tapped (useRowTouch); a long press
   opens its settings. No text selection or callout from that press. */
@media (hover: none) {
  .fnc-ind-actions { display: none; }
  .fnc-ind.is-touched .fnc-ind-actions { display: inline-flex; opacity: 1; }
  .fnc-ind.is-touched { background: color-mix(in srgb, var(--fnc-bg) 88%, transparent); box-shadow: 0 0 0 1px var(--fnc-border); padding-right: 2px; }
  .fnc-ind { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
}
.fnc-pane-legend { right: auto; }

/* ── Thin, quiet scrollbars for every scroll area in the widget ── */
.fnc-root .fnc-scroll, .fnc-root .fnc-menu, .fnc-root .fnc-dialog form {
  scrollbar-width: thin;
  scrollbar-color: var(--fnc-border) transparent;
}
.fnc-root ::-webkit-scrollbar { width: 10px; height: 10px; }
.fnc-root ::-webkit-scrollbar-track { background: transparent; }
.fnc-root ::-webkit-scrollbar-thumb {
  background: var(--fnc-border);
  border-radius: 10px;
  border: 3px solid transparent;
  background-clip: padding-box;
}
.fnc-root ::-webkit-scrollbar-thumb:hover { background-color: var(--fnc-text-2); }

/* ── Interval picker ─────────────────────────────────── */
.fnc-interval-picker { position: relative; display: flex; align-items: center; min-width: 0; }
.fnc-interval-trigger { gap: 2px; padding: 0 6px; }
.fnc-interval-current { display: none; font-size: 13px; color: var(--fnc-text); }
.fnc-chip:disabled { opacity: 0.35; cursor: default; background: none; }
.fnc-interval-menu {
  width: 208px;
  max-height: min(440px, 70vh);
  overflow-y: auto;
  gap: 0;
}
.fnc-menu-group + .fnc-menu-group { border-top: 1px solid var(--fnc-border); margin-top: 4px; padding-top: 4px; }
.fnc-menu-title { padding: 8px 10px 4px; font-size: 11px; font-weight: 700; color: var(--fnc-text-2); letter-spacing: 0.02em; }
.fnc-menu-row { display: flex; align-items: center; border-radius: var(--fnc-radius); }
.fnc-menu-row:hover { background: var(--fnc-surface); }
.fnc-menu-row .fnc-menu-item { flex: 1; background: none; }
.fnc-menu-row .fnc-menu-item[aria-checked='true'] { color: var(--fnc-accent); font-weight: 700; }
.fnc-menu-item:disabled { opacity: 0.35; cursor: default; }
.fnc-star {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex: none;
  color: var(--fnc-text-2);
  opacity: 0;
  transition: opacity 0.12s, color 0.12s;
}
.fnc-menu-row:hover .fnc-star, .fnc-star:focus-visible { opacity: 1; }
.fnc-star:hover { color: #FF9F0A; }
.fnc-menu-row.is-favorite .fnc-star { opacity: 1; color: #FF9F0A; }
@media (hover: none) { .fnc-star { opacity: 0.5; } }

/* 직접 추가: the interval menu's last part — a number, its unit, 추가. */
.fnc-interval-remove:hover { color: var(--fnc-down, #f04452); }
.fnc-menu-row.is-favorite .fnc-interval-remove { color: var(--fnc-text-2); }
.fnc-interval-add { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; padding: 2px 6px 6px; border-top: 1px solid var(--fnc-border); }
.fnc-interval-add .fnc-menu-title { padding: 6px 4px 0; }
.fnc-interval-add-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.fnc-interval-add .fnc-input { flex: 0 0 64px; height: 32px; padding: 0 8px; font-size: 13px; }
.fnc-interval-add-go { flex: 1; height: 32px; border-radius: var(--fnc-radius); background: var(--fnc-accent); color: #fff; font-size: 13px; font-weight: 700; }
.fnc-interval-units { order: 3; display: flex; flex: 1 1 100%; flex-wrap: wrap; gap: 4px; }
.fnc-interval-units button { height: 28px; padding: 0 9px; border: 1px solid var(--fnc-border); border-radius: 7px; background: transparent; color: var(--fnc-text-2); font-size: 12px; cursor: pointer; }
.fnc-interval-units button.is-on { border-color: var(--fnc-text); color: var(--fnc-text); font-weight: 700; }

/* Interval buttons keep their width; host content in the toolbar slot shrinks first. */
.fnc-interval-picker { flex: none; }

/* ── Slots: host-app UI inside the widget (collapse when empty) ── */
.fnc-slot:empty { display: none; }
.fnc-slot-host { display: flex; align-self: stretch; min-width: 0; flex: 0 1 auto; }
/* Buttons next to the gear keep their size (they'd otherwise slide under it on phones). */
.fnc-slot-host-fixed { flex: none; }
.fnc-slot-toolbar { position: relative; display: flex; align-items: center; min-width: 0; padding-left: 9px; margin-left: 4px; }
.fnc-slot-toolbar::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  width: 1px;
  height: 20px;
  margin-top: -10px;
  background: var(--fnc-border);
}
.fnc-slot-below-toolbar, .fnc-slot-footer { flex: none; min-width: 0; }
.fnc-slot-toolbar-end { display: flex; align-items: center; gap: 2px; flex: none; }

/* ── Drawing bar fold (desktop) ── */
.fnc-drawbar .fnc-spacer { flex: 1; min-height: 8px; }
.fnc-drawbar[data-collapsed='true'] {
  transform: translateX(-100%);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}
.fnc-drawbar-host[data-fold-ready] > .fnc-drawbar[data-collapsed='true'] { transition: transform 0.24s cubic-bezier(0.22, 0.61, 0.36, 1), opacity 0.2s ease, visibility 0s 0.24s; }
.fnc-drawbar-tab {
  position: absolute;
  top: 50%;
  left: 0;
  margin-top: -28px;
  animation: fnc-tab-in 0.2s ease 0.1s both;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 56px;
  border: 1px solid var(--fnc-border);
  border-left: 0;
  border-radius: 0 8px 8px 0;
  color: var(--fnc-text-2);
  background: var(--fnc-bg);
}
.fnc-drawbar-tab:hover { color: var(--fnc-text); background: var(--fnc-surface); }
@keyframes fnc-tab-in { from { opacity: 0; transform: translateX(-6px); } }
@media (prefers-reduced-motion: reduce) {
  .fnc-drawbar-host[data-fold-ready], .fnc-drawbar-host[data-fold-ready] > .fnc-drawbar, .fnc-drawbar-host[data-fold-ready] > .fnc-drawbar[data-collapsed='true'] { transition: none; }
  .fnc-drawbar-tab { animation: none; }
}

/* ── Symbol search ───────────────────────────────────── */
.fnc-dialog.fnc-search-dialog { width: min(880px, calc(100% - 32px)); height: min(640px, 100%); max-height: none; }
.fnc-sr-body { display: flex; flex: 1; min-height: 0; }
.fnc-sr-side {
  width: 196px;
  flex: none;
  padding: 8px;
  border-right: 1px solid var(--fnc-border);
  overflow-y: auto;
}
.fnc-sr-side-title { padding: 12px 10px 6px; font-size: 12px; font-weight: 700; color: var(--fnc-text-2); }
.fnc-sr-side-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border-radius: var(--fnc-radius);
  font-size: 14px;
  color: var(--fnc-text);
  text-align: left;
}
.fnc-sr-side-item span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fnc-sr-side-item em { font-style: normal; font-size: 12px; color: var(--fnc-text-2); }
.fnc-sr-side-logo { flex: none; width: 18px; height: 18px; border-radius: 5px; object-fit: cover; background: var(--fnc-surface); }
.fnc-sr-spark-slot { display: inline-flex; flex: none; width: 72px; height: 24px; }
.fnc-sr-more { display: block; width: calc(100% - 16px); margin: 2px 8px 8px; padding: 8px 12px; border-radius: var(--fnc-radius); background: var(--fnc-surface); color: var(--fnc-text-2); font-size: 13px; font-weight: 600; text-align: left; }
.fnc-sr-more:hover { color: var(--fnc-text); }
.fnc-sr-end { height: 1px; }
.fnc-sr-side-item:hover { background: var(--fnc-surface); }
.fnc-sr-side-item[aria-pressed='true'] { background: var(--fnc-surface); font-weight: 700; }
.fnc-chip-token {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
  height: 28px;
  padding: 0 4px 0 10px;
  border: 1px solid var(--fnc-border);
  border-radius: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--fnc-text);
}
.fnc-chip-token button { display: flex; color: var(--fnc-text-2); }
.fnc-chip-token button:hover { color: var(--fnc-text); }
.fnc-kbd {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 6px;
  border: 1px solid var(--fnc-border);
  border-radius: 6px;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  color: var(--fnc-text-2);
  background: var(--fnc-surface);
}
.fnc-sr-star {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex: none;
  margin-right: -4px;
  color: var(--fnc-text-2);
  opacity: 0.45;
  border-radius: 6px;
}
.fnc-sr-star:hover { opacity: 1; color: #ff9f0a; }
.fnc-sr-star.is-on { opacity: 1; color: #ff9f0a; }
.fnc-sr-spark { flex: none; }
.fnc-sr-quote { display: flex; flex-direction: column; align-items: flex-end; flex: none; min-width: 84px; line-height: 1.25; font-variant-numeric: tabular-nums; }
.fnc-sr-quote b { font-size: 14px; font-weight: 700; }
.fnc-sr-quote span { font-size: 12px; font-weight: 600; }
.fnc-search mark { background: none; color: var(--fnc-accent); font-weight: 700; }
.fnc-tabs {
  display: flex;
  gap: 4px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--fnc-border);
  overflow-x: auto;
  scrollbar-width: none;
  flex: none;
}
.fnc-tabs::-webkit-scrollbar { display: none; }
.fnc-tab {
  height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: var(--fnc-text-2);
  white-space: nowrap;
  flex: none;
}
.fnc-tab:hover { color: var(--fnc-text); }
.fnc-tab[aria-selected='true'] { background: var(--fnc-text); color: var(--fnc-bg); }
.fnc-sr-list { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 8px 8px; }
.fnc-sr-section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 8px 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--fnc-text-2);
}
.fnc-link { font-size: 12px; color: var(--fnc-text-2); }
.fnc-link:hover { color: var(--fnc-text); text-decoration: underline; }
.fnc-sr-row {
  width: 100%;
  text-align: left;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 8px;
  border-radius: 12px;
  cursor: pointer;
}
.fnc-sr-row[aria-selected='true'] { background: var(--fnc-surface); }
.fnc-sr-main { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.fnc-sr-name { font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fnc-sr-meta { font-size: 12px; color: var(--fnc-text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fnc-sr-name mark, .fnc-sr-meta mark { background: none; color: var(--fnc-accent); font-weight: 700; }
.fnc-sr-current { margin-left: 6px; font-size: 11px; font-weight: 700; color: var(--fnc-accent); }
.fnc-sr-skeleton {
  height: 48px;
  margin: 8px;
  border-radius: 12px;
  background: linear-gradient(90deg, var(--fnc-surface) 0%, var(--fnc-bg) 50%, var(--fnc-surface) 100%);
  background-size: 200% 100%;
  animation: fnc-shimmer 1.2s ease-in-out infinite;
}
@keyframes fnc-shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
.fnc-sr-footer {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 16px;
  border-top: 1px solid var(--fnc-border);
  font-size: 12px;
  color: var(--fnc-text-2);
  flex: none;
}

/* Tooltip (data-tip). Hosts can restyle it with --fnc-tip-bg / --fnc-tip-text. */
.fnc-tip {
  position: fixed;
  z-index: 2147483001;
  max-width: 240px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--fnc-tip-bg, #24242b);
  color: var(--fnc-tip-text, #f2f2f4);
  font-family: var(--fnc-font);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  /* A short label stays on one line; a longer hint wraps inside the bubble (Korean at spaces). */
  width: max-content;
  white-space: normal;
  word-break: keep-all;
  overflow-wrap: anywhere;
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.28);
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
  transition: opacity 120ms cubic-bezier(0.4, 0, 1, 1), transform 120ms cubic-bezier(0.4, 0, 1, 1), visibility 0s 120ms;
}
.fnc-tip[data-side='bottom'] { transform: translateY(-4px); }
.fnc-tip[data-side='top'] { transform: translateY(4px); }
.fnc-tip.is-on {
  opacity: 1;
  visibility: visible;
  transform: none;
  transition: opacity 180ms cubic-bezier(0.16, 1, 0.3, 1), transform 180ms cubic-bezier(0.16, 1, 0.3, 1), visibility 0s;
}
@media (prefers-reduced-motion: reduce) { .fnc-tip, .fnc-tip.is-on { transform: none; } }
@media (hover: none) { .fnc-tip { display: none; } }

.fnc-tools { display: flex; align-items: center; gap: 4px; flex: none; }
/* Right-hand menus open toward the left so they stay on screen. */
.fnc-tools .fnc-menu { left: auto; right: 0; }
.fnc-kbd-btn { cursor: pointer; }
.fnc-kbd-btn:hover, .fnc-sr-foot-btn:hover { color: var(--fnc-text); }
.fnc-sr-foot-btn { display: inline-flex; align-items: center; gap: 4px; font-size: inherit; color: inherit; cursor: pointer; }

.fnc-up { color: var(--fnc-up); }
.fnc-down { color: var(--fnc-down); }
.fnc-flat { color: var(--fnc-text); }
.fnc-spinner {
  width: 12px;
  height: 12px;
  border: 2px solid var(--fnc-border);
  border-top-color: var(--fnc-text-2);
  border-radius: 50%;
  animation: fnc-spin 0.8s linear infinite;
}
@keyframes fnc-spin { to { transform: rotate(360deg); } }

.fnc-attribution {
  position: absolute;
  left: 10px;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 4px;
  border-radius: 14px;
  color: var(--fnc-text);
  font-weight: 800;
  font-size: 13px;
  letter-spacing: -0.3px;
  text-decoration: none;
  pointer-events: auto;
  opacity: 0.85;
  transition: opacity 0.15s, background 0.15s;
}
.fnc-attribution:hover { opacity: 1; background: var(--fnc-bg); box-shadow: 0 0 0 1px var(--fnc-border); }
.fnc-attribution svg { flex: none; }
.fnc-attribution span { max-width: 0; overflow: hidden; transition: max-width 0.2s; }
.fnc-attribution:hover span, .fnc-attribution:focus-visible span { max-width: 80px; }

.fnc-nav {
  position: absolute;
  display: flex;
  gap: 4px;
  padding: 4px;
  transform: translateX(-50%);
  border-radius: calc(var(--fnc-radius) + 4px);
  background: var(--fnc-bg);
  box-shadow: 0 2px 12px rgb(0 0 0 / 0.12), 0 0 0 1px var(--fnc-border);
  opacity: 0;
  transition: opacity 0.15s;
}
/* Shown while the mouse is near the chart's bottom (overlay.tsx): unseen, they don't take clicks either. */
.fnc-nav.is-near, .fnc-nav:focus-within { opacity: 1; }
.fnc-nav:not(.is-near):not(:focus-within):not(.fnc-nav-locked) .fnc-btn { pointer-events: none; }
.fnc-nav .fnc-btn { width: 32px; height: 32px; }
.fnc-nav .fnc-sep { align-self: center; height: 18px; margin: 0 1px; }
.fnc-realtime {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--fnc-bg);
  color: var(--fnc-text);
  box-shadow: 0 2px 12px rgb(0 0 0 / 0.12), 0 0 0 1px var(--fnc-border);
}
@media (hover: none) {
  .fnc-nav { display: none; }
}
/* 차트 설정: an app switch's line under its label. */
.fnc-toggle-hint { display: block; margin-top: 2px; font-size: 12px; color: var(--fnc-text-2); }

/* A setting in a menu (부드러운 스크롤·확대): the check at the end. */
.fnc-menu-check svg { margin-left: auto; color: var(--fnc-accent); }
/* The row's own glyph stays neutral; only the check mark is in the accent. */
.fnc-menu-check .fnc-menu-icon svg { margin-left: 0; color: var(--fnc-text-2); }

/* 날짜로 이동: a date typed or picked on a month calendar. */
.fnc-goto-dialog { width: min(320px, calc(100% - 32px)); }
.fnc-goto-body { display: flex; flex-direction: column; gap: 10px; padding: 4px 16px 16px; }
/* flex: none — the base .fnc-input grows (flex: 1), which in this column squeezed it to its text height. */
.fnc-goto-dialog .fnc-goto-input { flex: none; height: 42px; padding: 0 12px; font-size: 16px; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
.fnc-goto-input[aria-invalid="true"] { box-shadow: 0 0 0 1px var(--fnc-down, #f04452); }
.fnc-cal-head { display: flex; align-items: center; gap: 2px; }
.fnc-cal-head b { flex: 1; text-align: center; font-size: 14px; }
.fnc-cal-head .fnc-btn { width: 30px; height: 30px; font-size: 16px; }
.fnc-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; margin-top: 4px; }
.fnc-cal-wd { padding: 4px 0; text-align: center; font-size: 11px; color: var(--fnc-text-2); }
.fnc-cal-day { height: 34px; border-radius: var(--fnc-radius); font-size: 13px; font-variant-numeric: tabular-nums; color: var(--fnc-text); }
.fnc-cal-day:hover:not(:disabled) { background: var(--fnc-surface); }
.fnc-cal-day.is-today { box-shadow: inset 0 0 0 1px var(--fnc-border); }
.fnc-cal-day.is-on { background: var(--fnc-accent); color: #fff; font-weight: 700; }
.fnc-cal-day:disabled { opacity: 0.3; cursor: default; }
.fnc-goto-actions { display: flex; gap: 8px; }
/* 리플레이 날짜 (replay-range.ts): designbookmark's date range in the chart's own colors and radius. */
.fnc-rd-dialog { width: min(340px, calc(100% - 32px)); padding: 16px 14px 14px; }
/* A card on phones too (other dialogs fill the screen there): it's small, and the chart stays behind it. */
.fnc-root .fnc-dialog.fnc-rd-dialog { align-self: center; height: auto; max-height: none; width: min(360px, calc(100% - 24px)); border-radius: 16px; }
.fnc-rd { position: relative; user-select: none; -webkit-user-select: none; }
.fnc-rd-head { display: flex; align-items: center; justify-content: space-between; height: 32px; padding: 0 2px 0 6px; }
.fnc-rd-title { font-size: 16px; font-weight: 700; letter-spacing: -0.01em; color: var(--fnc-text); }
.fnc-rd-nav { display: flex; gap: 4px; }
.fnc-rd-arrow { width: 30px; height: 30px; border: 0; border-radius: 50%; background: var(--fnc-surface); color: var(--fnc-text); display: grid; place-items: center; cursor: pointer; transition: background-color .15s, opacity .2s; }
.fnc-rd-arrow:hover:not(:disabled) { background: color-mix(in srgb, var(--fnc-text) 12%, transparent); }
.fnc-rd-arrow:disabled { opacity: .3; cursor: default; }
.fnc-rd-arrow svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.fnc-rd-arrow:focus-visible { outline: 2px solid var(--fnc-text-2); outline-offset: 2px; }
.fnc-rd-week { display: grid; grid-template-columns: repeat(7, 1fr); margin-top: 12px; height: 20px; font-size: 11.5px; font-weight: 500; color: var(--fnc-text-2); text-align: center; }
.fnc-rd-view { position: relative; margin-top: 4px; overflow: hidden; touch-action: none; will-change: height; }
.fnc-rd-month { position: absolute; left: 0; top: 0; width: 100%; will-change: transform, opacity; }
.fnc-rd-layer { position: absolute; inset: 0; pointer-events: none; }
.fnc-rd-band { position: absolute; left: 0; top: 0; height: 36px; background: color-mix(in srgb, var(--fnc-accent) 16%, transparent); opacity: 0; will-change: transform, width, opacity; }
.fnc-rd-dot { position: absolute; left: 0; top: 0; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%; background: var(--fnc-accent); color: #fff; display: grid; place-items: center; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; visibility: hidden; will-change: transform, clip-path; }
.fnc-rd-dot.is-today::after { content: ''; position: absolute; left: 50%; bottom: 3px; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: #fff; }
.fnc-rd-day { position: absolute; left: 0; top: 0; height: 40px; display: grid; place-items: center; cursor: pointer; font-size: 13px; font-weight: 500; color: var(--fnc-text-2); font-variant-numeric: tabular-nums; will-change: transform; transition: color var(--fnc-rd-fade, .19s) cubic-bezier(.55, .055, .675, .19); }
.fnc-rd-day.is-in { color: var(--fnc-text); transition-timing-function: cubic-bezier(.215, .61, .355, 1); }
.fnc-rd-day.is-future { opacity: .35; cursor: default; }
.fnc-rd-day.is-today::after { content: ''; position: absolute; left: 50%; bottom: 5px; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: var(--fnc-text-2); }
.fnc-rd-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; height: 32px; padding: 0 2px 0 6px; }
.fnc-rd-sum { min-width: 0; font-size: 13px; font-weight: 500; color: var(--fnc-text-2); }
.fnc-rd-chip { flex: none; height: 26px; padding: 0 11px; border-radius: 999px; background: color-mix(in srgb, var(--fnc-accent) 14%, transparent); color: var(--fnc-accent); display: grid; place-items: center; font-size: 12px; font-weight: 700; opacity: 0; will-change: transform, opacity; }
.fnc-rd-roll { display: inline-grid; overflow: hidden; }
.fnc-rd-roll span { grid-area: 1 / 1; white-space: nowrap; will-change: transform, opacity, filter; }
.fnc-rd-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.fnc-rd-actions { display: flex; gap: 8px; margin-top: 12px; }
.fnc-rd-dialog .fnc-rd-cancel { flex: none; width: auto; white-space: nowrap; height: 38px; padding: 0 16px; border-radius: var(--fnc-radius); background: var(--fnc-surface); font-weight: 600; }
.fnc-rd-dialog .fnc-rd-go { flex: 1; width: auto; height: 38px; border-radius: var(--fnc-radius); background: var(--fnc-accent); color: #fff; font-weight: 700; }
.fnc-rd-dialog .fnc-rd-go:disabled { opacity: .4; cursor: default; }
.fnc-goto-dialog .fnc-goto-today { flex: none; width: auto; white-space: nowrap; height: 36px; padding: 0 16px; border-radius: var(--fnc-radius); background: var(--fnc-surface); font-weight: 600; }
.fnc-goto-dialog .fnc-goto-go { flex: 1; height: 36px; }

/* The + on the price axis at the crosshair price, and its menu (a phone's: larger, on a long-press crosshair). */
.fnc-axis-plus { position: absolute; z-index: 25; }
/* As tall as the price label beside it (20px, BADGE_HEIGHT), its ring inside: 20px is what shows. */
.fnc-axis-plus-btn { display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 4px; background: var(--fnc-bg); color: var(--fnc-text-2); box-shadow: inset 0 0 0 1px var(--fnc-border); }
.fnc-axis-plus-btn:hover, .fnc-axis-plus-btn[aria-expanded="true"] { color: var(--fnc-text); background: var(--fnc-surface); }
.fnc-axis-plus-menu { position: absolute; top: 24px; left: auto; right: 0; min-width: 200px; white-space: nowrap; }
@media (hover: none) {
  .fnc-axis-plus:not(.is-touch) { display: none; }
}
/* Touch: drawn as small as with a mouse (32px sat too big beside the axis); the finger gets 44px tall, 38px wide — not over the axis. */
.fnc-axis-plus.is-touch .fnc-axis-plus-btn { position: relative; color: var(--fnc-text); }
.fnc-axis-plus.is-touch .fnc-axis-plus-btn::after { content: ''; position: absolute; inset: -12px -4px -12px -14px; }
.fnc-axis-plus.is-touch .fnc-menu-item { min-height: 44px; font-size: 13px; }
.fnc-selbar-action.is-text { width: auto; padding: 0 8px; font-size: 12px; font-weight: 600; }
.fnc-selbar-action.is-on { color: var(--fnc-accent); }
/* 삭제 turns red and 알림 yellow under the mouse. */
.fnc-selbar .fnc-selbar-delete:hover { background: color-mix(in srgb, var(--fnc-danger, #F04452) 14%, transparent); color: var(--fnc-danger, #F04452); }
.fnc-selbar .fnc-selbar-action.is-alert:hover { background: color-mix(in srgb, #FFB400 20%, transparent); color: #D99A00; }
.fnc-selbar-action.is-on svg path:first-child { fill: currentColor; }
.fnc-axis-plus-menu .fnc-menu-item { color: var(--fnc-text); font-size: 13px; font-weight: 500; }
/* A menu row's glyph: one 18px column, so every label starts at the same x. */
.fnc-menu-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 18px; height: 18px; color: var(--fnc-text-2); }
.fnc-menu-icon svg { width: 16px; height: 16px; }

/* 기간 · 날짜로 이동: a row under the chart. */
.fnc-rangebar-host { flex: none; border-top: 1px solid var(--fnc-border); }
.fnc-rangebar-host:empty { display: none; }
.fnc-ranges { position: relative; display: flex; align-items: center; gap: 2px; height: 32px; padding: 0 6px; }
.fnc-ranges-scroll { display: flex; align-items: center; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.fnc-ranges-scroll::-webkit-scrollbar { display: none; }
.fnc-range-sep { flex: none; width: 1px; height: 16px; margin: 0 4px; background: var(--fnc-border); }
.fnc-range { flex: none; height: 26px; padding: 0 8px; border-radius: var(--fnc-radius); color: var(--fnc-text-2); font-size: 12px; font-weight: 600; white-space: nowrap; }
.fnc-range:hover:not(:disabled) { background: var(--fnc-surface); color: var(--fnc-text); }
.fnc-range:disabled { opacity: 0.35; cursor: default; }
.fnc-range-date { display: flex; align-items: center; padding: 0 6px; }
.fnc-goto {
  position: absolute;
  z-index: 30;
  bottom: calc(100% + 6px);
  left: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px;
  border-radius: calc(var(--fnc-radius) + 4px);
  background: var(--fnc-bg);
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.2), 0 0 0 1px var(--fnc-border);
  white-space: nowrap;
  font-size: 12px;
  color: var(--fnc-text-2);
}
.fnc-goto .fnc-input { height: 32px; font-size: 13px; color-scheme: light dark; }
.fnc-goto-go { height: 32px; padding: 0 12px; border-radius: var(--fnc-radius); background: var(--fnc-accent); color: #fff; font-weight: 700; }


/* ── Symbol search ───────────────────────────────────── */
.fnc-backdrop {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 24px 16px;
  background: rgb(0 0 0 / 0.32);
}
.fnc-dialog {
  display: flex;
  flex-direction: column;
  width: min(480px, calc(100% - 32px));
  max-height: min(560px, 100%);
  border-radius: 16px;
  background: var(--fnc-bg);
  box-shadow: 0 12px 40px rgb(0 0 0 / 0.2);
  overflow: hidden;
}
.fnc-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 56px;
  padding: 0 8px 0 16px;
  border-bottom: 1px solid var(--fnc-border);
  color: var(--fnc-text-2);
}
.fnc-search input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--fnc-text);
  font: inherit;
  font-size: 16px;
}
.fnc-search input::placeholder { color: var(--fnc-text-2); }
.fnc-dialog-wide { width: min(600px, calc(100% - 32px)); }
.fnc-dialog form { overflow-y: auto; }
.fnc-section { font-size: 12px; font-weight: 700; color: var(--fnc-text-2); margin-top: 2px; }
.fnc-rows { display: flex; flex-direction: column; gap: 8px; }
.fnc-row { display: flex; align-items: center; gap: 8px; min-height: 40px; }
.fnc-row-label { width: 44px; flex: none; font-size: 13px; color: var(--fnc-text-2); white-space: nowrap; }
.fnc-row-label-wide { width: 88px; }
.fnc-check { width: 18px; height: 18px; flex: none; accent-color: var(--fnc-accent); margin: 0; cursor: pointer; }
/* A row under a checked one (배경 · 하락): lines up with the row above's label. */
.fnc-check-space { width: 18px; flex: none; }
.fnc-color {
  width: 32px;
  height: 32px;
  flex: none;
  padding: 0;
  border: 1px solid var(--fnc-border);
  border-radius: var(--fnc-radius);
  background: none;
  cursor: pointer;
}
.fnc-color::-webkit-color-swatch-wrapper { padding: 3px; }
.fnc-color::-webkit-color-swatch { border: 0; border-radius: 4px; }
.fnc-select, .fnc-input {
  height: 40px;
  min-width: 0;
  padding: 0 10px;
  border: 1px solid var(--fnc-border);
  border-radius: var(--fnc-radius);
  background: var(--fnc-bg);
  color: var(--fnc-text);
  font: inherit;
  font-size: 14px;
  outline: none;
}
.fnc-select:focus, .fnc-input:focus { border-color: var(--fnc-accent); }
.fnc-input { flex: 1; font-size: 16px; }
.fnc-input-period { flex: 0 0 72px; text-align: right; }
.fnc-select-width { flex: 0 0 72px; }
.fnc-select-source { flex: 1; }
.fnc-select-style { flex: 0 0 76px; }
.fnc-select-kind { flex: 1; min-width: 88px; }
.fnc-settings-tabs { gap: 22px; padding: 8px 16px; }
.fnc-style-row .fnc-row-label-wide { overflow: hidden; text-overflow: ellipsis; }
.fnc-check-row { gap: 10px; min-height: 34px; font-size: 14px; color: var(--fnc-text); cursor: pointer; }
.fnc-hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--fnc-text-2); }
.fnc-vis .fnc-row { min-height: 40px; }
.fnc-vis-unit { display: flex; align-items: center; gap: 10px; width: 96px; flex: none; font-size: 14px; color: var(--fnc-text); cursor: pointer; }
.fnc-input-num { flex: 0 0 72px; text-align: right; }
.fnc-input-num:disabled { opacity: 0.4; }
.fnc-vis-dash { color: var(--fnc-text-2); }
.fnc-coords-menu, .fnc-visibility-menu { padding: 10px 12px; min-width: 300px; }
.fnc-visibility-menu .fnc-hint { margin-bottom: 6px; max-width: 320px; }
.fnc-visibility-menu .fnc-row { min-height: 34px; }
.fnc-visibility-menu .fnc-input-num { height: 30px; flex-basis: 56px; font-size: 13px; }
.fnc-coords { display: flex; flex-direction: column; gap: 8px; }
.fnc-coord-row { display: flex; align-items: center; gap: 6px; }
.fnc-coord-name { width: 40px; flex: none; font-size: 12px; color: var(--fnc-text-2); }
.fnc-coord-price { flex: 1 1 96px; min-width: 0; height: 32px; font-size: 13px; }
.fnc-coord-time { flex: 1.6 1 150px; min-width: 0; height: 32px; font-size: 13px; }
/* Narrow phones: the time goes under the price (a date-time field needs the width). */
@media (max-width: 400px) {
  .fnc-coord-row { flex-wrap: wrap; row-gap: 4px; }
  .fnc-coord-time { flex: 1 1 100%; margin-left: 46px; }
}
.fnc-btn-on { color: var(--fnc-accent); }
/* 차트 고정: the bar shows just the lock, always (not only on hover). */
.fnc-nav.fnc-nav-locked { opacity: 1; display: flex; }
.fnc-color-field { display: flex; align-items: center; gap: 6px; flex: none; }
.fnc-opacity { width: 64px; accent-color: var(--fnc-accent); }
.fnc-level-values { flex-wrap: wrap; row-gap: 6px; }
.fnc-level-values .fnc-input-num { flex: 0 0 64px; height: 34px; font-size: 14px; }
.fnc-note-menu { padding: 10px 12px; width: 300px; display: flex; flex-direction: column; gap: 8px; }
.fnc-note-menu textarea {
  min-height: 64px;
  padding: 8px 10px;
  border: 1px solid var(--fnc-border);
  border-radius: var(--fnc-radius);
  background: var(--fnc-bg);
  color: var(--fnc-text);
  font: inherit;
  font-size: 14px;
  resize: vertical;
  outline: none;
}
.fnc-note-menu textarea:focus { border-color: var(--fnc-accent); }
.fnc-note-row { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--fnc-text-2); }
.fnc-note-row .fnc-select { height: 32px; font-size: 13px; flex: 1; }
.fnc-note-toggle { height: 32px; min-width: 36px; padding: 0 8px; border: 1px solid var(--fnc-border); border-radius: 6px; font-size: 13px; color: var(--fnc-text); }
.fnc-note-toggle[aria-pressed='true'] { background: var(--fnc-text); color: var(--fnc-bg); border-color: var(--fnc-text); }
.fnc-form-actions-split .fnc-defaults { position: relative; flex: 1; display: flex; }
.fnc-form-actions-split .fnc-defaults > .fnc-action { flex: 1; }
.fnc-defaults-menu {
  position: absolute;
  left: 0;
  bottom: calc(100% + 6px);
  min-width: 200px;
  display: flex;
  flex-direction: column;
  padding: 6px;
  border: 1px solid var(--fnc-border);
  border-radius: var(--fnc-radius);
  background: var(--fnc-bg);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
  z-index: 2;
}
.fnc-defaults-menu button { height: 38px; padding: 0 12px; border-radius: 6px; text-align: left; font-size: 14px; color: var(--fnc-text); }
.fnc-defaults-menu button:hover { background: var(--fnc-surface); }
.fnc-defaults-menu .fnc-danger { color: var(--fnc-down, #f04452); }
.fnc-toggle-row { justify-content: space-between; min-height: 36px; cursor: pointer; font-size: 14px; }
.fnc-switch {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  width: 40px;
  height: 24px;
  flex: none;
  margin: 0;
  border-radius: 12px;
  background: var(--fnc-border);
  cursor: pointer;
  transition: background 0.15s;
}
.fnc-switch::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
  transition: transform 0.15s;
}
.fnc-switch:checked { background: var(--fnc-accent); }
.fnc-switch:checked::after { transform: translateX(16px); }
.fnc-switch:focus-visible { outline: 2px solid var(--fnc-accent); outline-offset: 2px; }
.fnc-add-row {
  height: 40px;
  border: 1px dashed var(--fnc-border);
  border-radius: var(--fnc-radius);
  color: var(--fnc-text-2);
  font-size: 14px;
  font-weight: 600;
}
.fnc-add-row:hover { color: var(--fnc-text); border-color: var(--fnc-text-2); }
.fnc-empty { padding: 32px 16px; text-align: center; color: var(--fnc-text-2); }
.fnc-dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 8px 0 20px;
  border-bottom: 1px solid var(--fnc-border);
  font-size: 16px;
}
.fnc-group { padding: 12px 12px 4px; font-size: 12px; font-weight: 600; color: var(--fnc-text-2); }
.fnc-form { display: flex; flex-direction: column; gap: 14px; padding: 20px; }
.fnc-field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--fnc-text-2); }
.fnc-field input {
  height: 44px;
  padding: 0 14px;
  border: 1px solid var(--fnc-border);
  border-radius: var(--fnc-radius);
  background: var(--fnc-bg);
  color: var(--fnc-text);
  font: inherit;
  font-size: 16px;
  outline: none;
}
.fnc-field input:focus { border-color: var(--fnc-accent); }
/* Actions stay pinned to the bottom of long, scrolling dialogs (indicator / chart settings). */
.fnc-form-actions {
  position: sticky;
  bottom: -20px;
  display: flex;
  gap: 8px;
  margin: 6px -20px -20px;
  padding: 12px 20px 20px;
  border-top: 1px solid var(--fnc-border);
  background: var(--fnc-bg);
}
.fnc-action {
  flex: 1;
  height: 48px;
  border-radius: var(--fnc-radius);
  background: var(--fnc-surface);
  font-size: 15px;
  font-weight: 600;
}
.fnc-action-primary { background: var(--fnc-accent); color: #fff; }
.fnc-action-danger { flex: 0 0 auto; padding: 0 16px; color: var(--fnc-danger, #F04452); background: none; }

/* ── Narrow widgets (split screens next to side panels): the widget's own width decides, so
   every toolbar button stays reachable. Ctrl/⌘+Z still undoes when the buttons are hidden. ── */
.fnc-root { container: fnc / inline-size; }
@container fnc (max-width: 1100px) {
  .fnc-btn-label span { display: none; }
  .fnc-toolbar .fnc-btn-label { padding: 0 6px; }
}
/* A narrower widget (beside a book and an order panel): the pinned intervals stay, as a strip that
   scrolls sideways and gives up room before the buttons do; phones (≤ 480px) keep only the menu. */
@container fnc (max-width: 940px) {
  .fnc-interval-picker { flex: 0 1 auto; min-width: 88px; }
  .fnc-intervals { flex: 0 1 auto; }
  .fnc-chip { padding: 0 8px; }
  /* The host's toolbar content (market stats) gives up its room first. */
  .fnc-toolbar > .fnc-slot-host:not(.fnc-slot-host-fixed) { flex-shrink: 100; }
}
@container fnc (max-width: 480px) {
  .fnc-intervals { display: none; }
  .fnc-interval-current { display: inline; }
}

/* ── Narrow phones (≤ 400px): drop the menu chevrons and separators so every button fits ── */
@media (max-width: 400px) {
  .fnc-toolbar .fnc-btn-wide > svg:last-child { display: none; }
  .fnc-toolbar .fnc-btn-wide { padding: 0 3px; }
  .fnc-toolbar > .fnc-sep { display: none; }
  .fnc-toolbar > .fnc-spacer { min-width: 0; }
}

/* ── Multi-chart (split panes) ──────────────────────── */
.fnc-grid { display: flex; flex: 1; min-width: 0; min-height: 0; }
.fnc-split { display: flex; min-width: 0; min-height: 0; }
.fnc-split-row { flex-direction: row; }
.fnc-split-col { flex-direction: column; }
.fnc-pane { position: relative; display: flex; min-width: 0; min-height: 0; }
.fnc-pane > .fnc-stage { flex: 1; min-height: 0; }
.fnc-split-on .fnc-pane-active::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 1px solid var(--fnc-text-2);
  pointer-events: none;
  z-index: 3;
}
.fnc-splitter { position: relative; flex: none; background: var(--fnc-border); z-index: 4; touch-action: none; }
.fnc-splitter::after { content: ''; position: absolute; }
.fnc-splitter-row { width: 1px; cursor: col-resize; }
.fnc-splitter-row::after { inset: 0 -4px; }
.fnc-splitter-col { height: 1px; cursor: row-resize; }
.fnc-splitter-col::after { inset: -4px 0; }
.fnc-splitter:hover { background: var(--fnc-text-2); }
.fnc-resizing-x, .fnc-resizing-x * { cursor: col-resize !important; user-select: none; }
.fnc-resizing-y, .fnc-resizing-y * { cursor: row-resize !important; user-select: none; }
.fnc-parking { display: none; }
.fnc-pane-max {
  position: absolute;
  top: 6px;
  width: 28px;
  height: 28px;
  opacity: 0;
  background: var(--fnc-bg);
  pointer-events: auto;
  z-index: 2;
}
.fnc-stage:hover .fnc-pane-max, .fnc-pane-max:focus-visible, .fnc-pane-max[aria-pressed='true'] { opacity: 1; }
@media (hover: none) { .fnc-pane-max { opacity: 0.7; } }
.fnc-pane-tabs {
  display: flex;
  gap: 4px;
  padding: 4px 8px;
  overflow-x: auto;
  scrollbar-width: none;
  border-bottom: 1px solid var(--fnc-border);
}
.fnc-pane-tab {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  height: 30px;
  padding: 0 10px 0 6px;
  border-radius: var(--fnc-radius);
  font-size: 13px;
  font-weight: 600;
  color: var(--fnc-text-2);
  white-space: nowrap;
}
.fnc-pane-tab small { font-size: 12px; font-weight: 400; color: var(--fnc-text-2); }
.fnc-pane-tab[aria-selected='true'] { background: var(--fnc-surface); color: var(--fnc-text); }
.fnc-pane-tab-num {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: var(--fnc-surface);
  font-size: 11px;
}
.fnc-pane-tab[aria-selected='true'] .fnc-pane-tab-num { background: var(--fnc-text-2); color: var(--fnc-bg); }
.fnc-layout-menu { min-width: 0; gap: 2px; padding: 8px; }
.fnc-layout-row { display: flex; align-items: center; gap: 2px; }
.fnc-layout-count { width: 16px; flex: none; font-size: 12px; color: var(--fnc-text-2); text-align: center; }
.fnc-layout-opt {
  display: grid;
  place-items: center;
  width: 36px;
  height: 32px;
  border-radius: var(--fnc-radius);
  color: var(--fnc-text-2);
}
.fnc-layout-opt:hover { background: var(--fnc-surface); color: var(--fnc-text); }
.fnc-layout-opt[aria-checked='true'] { background: var(--fnc-surface); color: var(--fnc-text); }
.fnc-sync-menu { min-width: 220px; }
.fnc-menu-title { display: flex; flex-direction: column; gap: 2px; padding: 6px 10px 8px; font-size: 13px; font-weight: 600; color: var(--fnc-text); }
.fnc-menu-title small { font-size: 12px; font-weight: 400; color: var(--fnc-text-2); }
.fnc-sync-item { justify-content: space-between; }
.fnc-sync-item[aria-checked='true'] { background: none; color: var(--fnc-text-2); }
.fnc-sync-item:hover { color: var(--fnc-text); }
.fnc-sync-item:hover { background: var(--fnc-surface); }
.fnc-sync-item .fnc-switch { display: inline-block; transform: scale(0.8); transform-origin: right center; }
.fnc-switch[data-on='true'] { background: var(--fnc-text-2); }
.fnc-switch[data-on='true']::after { transform: translateX(16px); }

/* ── Right-click menu ────────────────────────────────── */
.fnc-ctx-menu { top: 0; left: 0; z-index: 40; min-width: 220px; pointer-events: auto; }
.fnc-ctx-menu .fnc-menu-item { gap: 10px; color: var(--fnc-text); }
.fnc-ctx-menu .fnc-menu-label { flex: 1; min-width: 0; margin-right: 14px; }
.fnc-menu-check-mark { display: inline-flex; flex: none; color: var(--fnc-accent); }
.fnc-ctx-menu .fnc-menu-item:disabled { color: var(--fnc-text-2); }
.fnc-ctx-menu kbd { font: inherit; font-size: 12px; color: var(--fnc-text-2); }
.fnc-ctx-sep { height: 1px; margin: 4px 6px; background: var(--fnc-border); }

/* ── 도구 menu: chart type, split, compare, replay, axis, screenshot, settings ── */
.fnc-tools-menu { width: 300px; padding: 8px; gap: 2px; max-height: 72vh; overflow-y: auto; }
.fnc-tools-section { padding: 8px 6px 6px; font-size: 12px; font-weight: 700; color: var(--fnc-text-2); }
.fnc-tools-fold { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 6px; border-radius: 6px; text-align: left; cursor: pointer; }
/* The sections read as rows of the menu (as big as the items under them), not as small captions. */
.fnc-tools-section.fnc-tools-fold { height: 36px; padding: 0 10px; font-size: 14px; font-weight: 400; color: var(--fnc-text-2); }
.fnc-tools-fold .fnc-tools-fold-now { font-size: 13px; font-weight: 400; }
.fnc-tools-fold:hover { background: var(--fnc-surface); color: var(--fnc-text); }
.fnc-tools-fold > span:first-child { flex: 1; }
.fnc-tools-fold-now { display: inline-flex; align-items: center; gap: 5px; font-weight: 400; color: var(--fnc-text-2); }
.fnc-tools-fold-now svg { width: 15px; height: 15px; }
.fnc-tools-fold-now { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fnc-tools-fold > svg { width: 14px; height: 14px; transition: transform 0.15s; transform: rotate(-90deg); }
.fnc-tools-fold[aria-expanded="true"] > svg { transform: none; }
.fnc-tools-seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; margin: 0 2px 4px; }
.fnc-tools-seg[data-count="5"], .fnc-tools-seg[data-count="8"], .fnc-tools-seg[data-count="13"], .fnc-tools-seg[data-count="14"] { display: grid; grid-auto-flow: row; grid-template-columns: repeat(3, 1fr); gap: 2px; }
.fnc-tools-seg[data-count="8"], .fnc-tools-seg[data-count="13"], .fnc-tools-seg[data-count="14"] { grid-template-columns: repeat(4, 1fr); }
.fnc-tools-seg[data-count="5"] button, .fnc-tools-seg[data-count="8"] button, .fnc-tools-seg[data-count="13"] button, .fnc-tools-seg[data-count="14"] button { flex-direction: column; gap: 2px; height: auto; min-height: 40px; padding: 5px 4px; font-size: 12px; white-space: normal; word-break: keep-all; text-align: center; line-height: 1.25; }
.fnc-tools-seg button { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; padding: 0 6px; }
.fnc-tools-seg svg { width: 16px; height: 16px; flex: none; }
.fnc-template-menu { min-width: 220px; }
.fnc-timelink-seg button { flex: 1; white-space: nowrap; }
.fnc-settings-layouts { padding: 2px 0 6px; }
.fnc-settings-layouts .fnc-layout-opt { width: 40px; height: 32px; }
.fnc-section-info { display: flex; align-items: center; gap: 4px; }
/* 적용 범위 (split view), in the dialog's head between its title and ×. */
.fnc-settings-dialog .fnc-dialog-head { gap: 12px; }
.fnc-settings-dialog .fnc-dialog-head > b { flex: 1; }
.fnc-scope-seg button { min-width: 0; height: 28px; padding: 0 10px; font-size: 12.5px; }
.fnc-app-select { max-width: 55%; }
.fnc-app-link { flex: none; height: 30px; padding: 0 12px; font-size: 12.5px; }
/* 시점 연동's i: a button that opens what each choice does right under the title. */
.fnc-info-btn { border: 0; padding: 0; cursor: pointer; }
.fnc-info-btn[aria-expanded='true'] { color: var(--fnc-text); }
.fnc-help { margin: 0 0 8px; padding: 10px 12px; border-radius: 8px; background: var(--fnc-surface); font-size: 12px; line-height: 1.5; color: var(--fnc-text-2); }
.fnc-help p { margin: 0 0 6px; }
.fnc-help dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; margin: 0; }
.fnc-help dt { font-weight: 600; color: var(--fnc-text); white-space: nowrap; }
.fnc-help dd { margin: 0; }
/* Narrow (a phone): the four choices two by two, so none is cut. */
@container fnc (max-width: 480px) {
  .fnc-seg.fnc-timelink-seg { display: grid; grid-template-columns: 1fr 1fr; }
}
.fnc-levels-menu { min-width: 340px; }
.fnc-level-text { flex: 1; min-width: 0; width: 110px; height: 28px; padding: 0 8px; font-size: 13px; }
.fnc-options-menu { min-width: 280px; max-height: min(70vh, 560px); overflow-y: auto; }
/* ⚙ on a computer: 옵션 · 좌표 · 보임 as tabs over one body. */
.fnc-menu.fnc-settings-pop { width: 340px; padding: 0; }
.fnc-settings-pop .fnc-tabs { position: sticky; top: 0; z-index: 1; padding: 8px 10px; background: var(--fnc-bg); }
.fnc-settings-pop-body { display: flex; flex-direction: column; padding: 6px; }
.fnc-settings-pop-body > .fnc-coords, .fnc-settings-pop-body > .fnc-hint { padding: 4px 6px; }
.fnc-option-row { display: flex; align-items: center; gap: 8px; }
.fnc-option-row input[type='checkbox'] { width: 15px; height: 15px; margin: 0; accent-color: var(--fnc-accent, #3182f6); }
.fnc-option-field { justify-content: space-between; padding: 4px 10px; font-size: 13px; color: var(--fnc-text); }
.fnc-option-field > span:first-child { flex: 1; }
.fnc-option-number { flex: none; width: 90px; height: 28px; padding: 0 8px; font-size: 13px; }
.fnc-option-unit { color: var(--fnc-text-2); font-size: 12px; }
.fnc-option-field .fnc-select { height: 28px; font-size: 13px; }
.fnc-levels-list { max-height: min(55vh, 420px); overflow-y: auto; padding: 2px 0; }
.fnc-level-row { display: flex; align-items: center; gap: 8px; padding: 3px 8px; }
.fnc-level-row input[type='checkbox'] { width: 15px; height: 15px; margin: 0; accent-color: var(--fnc-accent, #3182f6); }
.fnc-level-value { flex: none; width: 84px; height: 28px; padding: 0 8px; font-size: 13px; }
.fnc-level-color { position: relative; flex: none; overflow: hidden; }
.fnc-level-color input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.fnc-template-row { display: flex; align-items: center; }
.fnc-template-row .fnc-menu-item { flex: 1; min-width: 0; gap: 8px; }
.fnc-template-row .fnc-menu-item span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fnc-template-name { width: calc(100% - 8px); margin: 4px; }
.fnc-menu-note { padding: 8px 10px; color: var(--fnc-text-2); font-size: 12px; }
.fnc-menu-sep { height: 1px; margin: 4px 6px; background: var(--fnc-border); }
/* ⋯ on the drawing bar: 복제 · 복사 · 붙여넣기, then 순서. */
.fnc-more-menu { min-width: 220px; }
.fnc-more-menu .fnc-menu-item kbd { margin-left: auto; font: inherit; font-size: 12px; color: var(--fnc-text-3); }
.fnc-more-title { padding: 6px 10px 2px; font-size: 11px; font-weight: 700; color: var(--fnc-text-2); }
.fnc-tools-layouts { display: flex; flex-direction: column; gap: 2px; padding: 0 2px 4px; }
.fnc-tools-sep { height: 1px; margin: 6px 4px; background: var(--fnc-border); }
.fnc-tools-icon { display: inline-flex; width: 20px; height: 20px; flex: none; }
.fnc-tools-icon svg { width: 100%; height: 100%; }
.fnc-tools-item svg { flex: none; color: var(--fnc-text-2); }
.fnc-tools-item[aria-pressed='true'] { background: var(--fnc-surface); color: var(--fnc-text); }
/* Why an item is off (리플레이 on a renko chart…). */
.fnc-tools-note { margin: -2px 12px 4px 40px; font-size: 11.5px; line-height: 1.4; color: var(--fnc-text-2); white-space: normal; }

/* ── Drawing tool groups ─────────────────────────────── */
.fnc-tool-group { position: relative; display: flex; }
.fnc-tool-group[data-open='true'] { z-index: 30; }
/* The list opener: a corner mark on the group's button (a click on it opens the list; a mouse
   resting on the group opens it too). Every tool in the bar lights up on hover the same way.
   Touch screens show a chevron instead (no hover to open with). */
.fnc-drawbar .fnc-btn:hover { background: var(--fnc-surface); }
.fnc-tool-more {
  position: absolute;
  top: 0;
  right: -2px;
  bottom: 0;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  width: 12px;
  padding: 0 0 2px;
  color: var(--fnc-text-2);
}
.fnc-tool-corner { display: flex; opacity: 0.7; }
.fnc-tool-chevron { display: none; }
.fnc-tool-chevron svg { width: 12px; height: 12px; }
/* A mouse opens a group's list by resting on it (hover-open.ts): no tab or chevron grows out on
   hover — the corner mark stays (a group; a click on it keeps the list open), the button stays lit
   while its list is open. */
@media (hover: hover) {
  .fnc-tool-group[data-open='true'] > .fnc-btn { background: var(--fnc-surface); }
  .fnc-tool-group:hover .fnc-tool-more,
  .fnc-tool-more[aria-expanded='true'] { color: var(--fnc-text); }
  .fnc-tool-more:focus-visible { outline: 2px solid var(--fnc-accent); outline-offset: 1px; border-radius: 3px; }
}
@media (hover: none) {
  .fnc-tool-more { right: -8px; width: 10px; align-items: center; justify-content: center; padding: 0; }
  .fnc-tool-corner { display: none; }
  .fnc-tool-chevron { display: flex; }
}
.fnc-tool-menu { top: 0; left: calc(100% + 8px); min-width: 200px; max-height: min(640px, calc(100vh - 120px)); overflow-y: auto; }
.fnc-tool-section { padding: 8px 10px 4px; color: var(--fnc-text-2); font-size: 11px; font-weight: 600; }
.fnc-tool-section.is-after { margin-top: 4px; padding-top: 10px; border-top: 1px solid var(--fnc-border); }
.fnc-tool-menu .fnc-menu-item { white-space: nowrap; }
.fnc-tool-menu.is-tiles { min-width: 0; }
.fnc-tool-tiles { display: grid; grid-template-columns: repeat(8, 34px); gap: 2px; padding: 6px; }
.fnc-tool-tiles.is-after { border-top: 1px solid var(--fnc-border); }
.fnc-tool-tile { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 7px; cursor: pointer; }
.fnc-tool-tile:hover { background: var(--fnc-surface); }
.fnc-tool-tile[aria-checked='true'] { background: var(--fnc-surface); box-shadow: inset 0 0 0 1.5px var(--fnc-accent); }
.fnc-tool-tile svg { width: 24px; height: 24px; }
.fnc-tool-row { position: relative; display: flex; align-items: center; }
/* A finger's tool list (drawing-toolbar ToolSheet): a sheet from the bottom of the screen, its top
   a grip to drag it down; tap outside to close. */
.fnc-sheet-backdrop { position: absolute; inset: 0; display: flex; align-items: flex-end; background: rgb(0 0 0 / 0); transition: background 0.18s; }
.fnc-sheet-backdrop.is-shown { background: rgb(0 0 0 / 0.32); }
.fnc-sheet {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: min(70dvh, 560px);
  padding-bottom: env(safe-area-inset-bottom);
  border-radius: 16px 16px 0 0;
  background: var(--fnc-bg);
  box-shadow: 0 -8px 28px rgb(0 0 0 / 0.18);
  transition: transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.fnc-sheet-grip { flex: none; display: flex; align-items: center; justify-content: center; height: 30px; touch-action: none; cursor: grab; }
.fnc-sheet-grip span { width: 40px; height: 5px; border-radius: 3px; background: var(--fnc-border); }
.fnc-sheet .fnc-sheet-body { min-width: 0; max-height: none; padding: 0 8px 12px; overflow-y: auto; overscroll-behavior: contain; }
.fnc-sheet .fnc-sheet-body .fnc-menu-item { min-height: 44px; font-size: 15px; white-space: normal; }
.fnc-sheet .fnc-sheet-body .fnc-tool-fav { opacity: 1; }
.fnc-sheet .fnc-sheet-body .fnc-tool-tiles { grid-template-columns: repeat(auto-fill, minmax(40px, 1fr)); }
.fnc-sheet .fnc-sheet-body .fnc-tool-tile { width: 100%; height: 44px; }
/* A phone's drawing style sheet (drawing-toolbar StyleSheet): title and 기본값으로 at the top, sections
   (선 · 텍스트 · 옵션 · 레벨 · 메모 · 좌표 · 보이는 주기 · 순서 · 템플릿) under it. */
.fnc-sheet.fnc-style-sheet { max-height: min(82dvh, 720px); }
.fnc-sheet .fnc-ss-head { position: relative; display: flex; align-items: center; justify-content: space-between; height: auto; padding: 20px 16px 6px; }
.fnc-ss-head > span { position: absolute; top: 8px; left: 50%; margin-left: -20px; }
.fnc-ss-head h2 { margin: 0; color: var(--fnc-text); font-size: 18px; font-weight: 700; }
.fnc-ss-reset { padding: 6px 4px; border: 0; background: none; color: var(--fnc-text-2); font: inherit; font-size: 14px; cursor: pointer; }
.fnc-ss-body { flex: 1; min-height: 0; padding: 0 16px 16px; overflow-y: auto; overscroll-behavior: contain; }
.fnc-ss-section { padding: 8px 0; border-top: 1px solid var(--fnc-border); }
.fnc-ss-section:first-child { border-top: 0; }
.fnc-ss-section h3 { margin: 6px 0 6px; color: var(--fnc-text-2); font-size: 13px; font-weight: 600; }
.fnc-ss-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 46px; color: var(--fnc-text); font-size: 15px; }
.fnc-sheet .fnc-ss-color { width: 32px; height: 32px; border-radius: 50%; }
.fnc-ss-seg { display: inline-flex; gap: 4px; padding: 3px; border-radius: 10px; background: var(--fnc-surface); }
.fnc-ss-seg button { display: grid; place-items: center; width: 46px; height: 32px; border-radius: 8px; color: var(--fnc-text-2); }
.fnc-ss-seg button[aria-checked='true'] { background: var(--fnc-bg); color: var(--fnc-text); box-shadow: 0 0 0 1px var(--fnc-border); }
.fnc-ss-step { display: inline-flex; align-items: center; gap: 2px; padding: 3px; border-radius: 999px; background: var(--fnc-surface); }
.fnc-ss-step button { width: 38px; height: 32px; border-radius: 999px; color: var(--fnc-text); font-size: 18px; }
.fnc-ss-step button:disabled { opacity: 0.35; }
.fnc-ss-step b { min-width: 30px; text-align: center; font-variant-numeric: tabular-nums; }
.fnc-ss-text { box-sizing: border-box; width: 100%; height: 42px; font-size: 15px; }
.fnc-ss-body .fnc-menu-item { min-height: 44px; font-size: 15px; }
.fnc-ss-body .fnc-levels-list { max-height: none; }
/* A list over the bar that's taller than the room scrolls, but shows no scroll bar. */
.fnc-selbar-pop { scrollbar-width: none; }
.fnc-selbar-pop::-webkit-scrollbar { display: none; }
.fnc-selbar-pop.fnc-note-menu { width: auto; }
.fnc-line-pop { padding: 6px 14px; }
.fnc-line-pop .fnc-ss-seg button { width: 42px; }
.fnc-line-pop { width: max-content; }
.fnc-line-pop .fnc-ss-row > span { white-space: nowrap; }
/* On a computer: the same two rows, mouse-sized. */
.fnc-line-pop-compact { padding: 4px 10px; }
.fnc-line-pop-compact .fnc-ss-row { min-height: 36px; gap: 16px; color: var(--fnc-text-2); font-size: 12px; }
.fnc-line-pop-compact .fnc-ss-seg button { width: 34px; height: 26px; cursor: pointer; }
.fnc-line-pop-compact .fnc-ss-seg button:hover { color: var(--fnc-text); }
.fnc-note-menu .fnc-ss-row { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: var(--fnc-text-2); }
.fnc-tool-row .fnc-menu-item { flex: 1; padding-right: 36px; }
.fnc-tool-fav { position: absolute; right: 6px; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 6px; color: var(--fnc-text-2); opacity: 0; cursor: pointer; }
.fnc-tool-row:hover .fnc-tool-fav, .fnc-tool-fav:focus-visible, .fnc-tool-fav[aria-pressed='true'] { opacity: 1; }
.fnc-tool-fav[aria-pressed='true'] { color: #FFB400; }
.fnc-tool-fav:hover { background: var(--fnc-surface); color: var(--fnc-text); }
@media (hover: none) { .fnc-tool-fav { opacity: 1; } }
.fnc-selbar-font { min-width: 32px; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
.fnc-tool-letter { font-size: 13px; font-weight: 700; }
.fnc-svg-icon { display: inline-flex; }
.fnc-svg-icon svg { width: 20px; height: 20px; }

/* ── Segmented control (price scale, replay speed) ──── */
.fnc-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: calc(var(--fnc-radius) + 2px); background: var(--fnc-surface); }
.fnc-seg button {
  min-width: 56px;
  height: 30px;
  padding: 0 12px;
  border-radius: var(--fnc-radius);
  font-size: 13px;
  color: var(--fnc-text-2);
}
.fnc-seg button[aria-checked='true'] { background: var(--fnc-bg); color: var(--fnc-text); font-weight: 700; box-shadow: 0 1px 3px rgb(0 0 0 / 0.12); }
.fnc-seg-sm button { min-width: 36px; height: 26px; padding: 0 6px; font-size: 12px; }

/* ── 차트 설정: tabs and settings on the left, a live demo chart on the right (on top on a phone) ── */
/* The settings dialog's own layer over the page (above a fullscreen chart too). */
.fnc-root.fnc-layer { position: fixed; inset: 0; z-index: 2147483001; width: auto; height: auto; background: transparent; overflow: visible; }
.fnc-dialog.fnc-settings-dialog { width: min(940px, calc(100% - 32px)); height: min(660px, 100%); max-height: none; }
.fnc-settings-body { display: flex; flex: 1; min-height: 0; }
.fnc-settings-side { display: flex; flex-direction: column; flex: 1 1 0; min-width: 0; border-right: 1px solid var(--fnc-border); }
/* Tabs as words with a line under the chosen one (nothing reaches past the words): the row has
   the form's side padding, so the first word starts where the sections' titles (테마, 차트…) do. */
.fnc-settings-side .fnc-settings-tabs { flex: none; gap: 22px; padding: 0 20px; }
.fnc-settings-tabs .fnc-tab { display: inline-flex; align-items: center; flex: none; height: 46px; padding: 0; border-radius: 0; font-size: 14px; }
.fnc-settings-tabs .fnc-tab[aria-selected='true'] { background: none; color: var(--fnc-text); box-shadow: inset 0 -2px 0 var(--fnc-text); }
/* Settings rows packed like a list; section titles (테마, 차트, 캔들…) in the text color, set apart. */
.fnc-root .fnc-dialog form.fnc-settings-form { gap: 2px; }
.fnc-settings-form .fnc-section { margin: 14px 0 4px; color: var(--fnc-text); font-size: 13px; font-weight: 700; }
.fnc-settings-form .fnc-section:first-child { margin-top: 0; }
.fnc-settings-form .fnc-toggle-row { min-height: 40px; }
.fnc-settings-form .fnc-themes, .fnc-settings-form .fnc-settings-seg { margin-bottom: 4px; }
/* A choice bar right under its title: as far from it as a switch row's text is (a row has its own air). */
.fnc-settings-form .fnc-section + .fnc-settings-seg, .fnc-settings-form .fnc-help + .fnc-settings-seg { margin-top: 6px; }
/* Color rows: the name, then (when changed) back-to-theme, then the square. */
.fnc-color-row { gap: 8px; min-height: 40px; }
.fnc-color-reset { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 8px; color: var(--fnc-text-2); }
.fnc-color-reset:hover { background: var(--fnc-surface); color: var(--fnc-text); }
.fnc-color-reset svg { width: 16px; height: 16px; }
.fnc-swatch-pick { position: relative; display: inline-flex; flex: none; width: 26px; height: 26px; border-radius: 7px; overflow: hidden; cursor: pointer; box-shadow: inset 0 0 0 1px var(--fnc-border); }
.fnc-swatch-pick > span { position: absolute; inset: 3px; border-radius: 5px; box-shadow: inset 0 0 0 1px rgb(127 127 127 / 0.25); }
.fnc-swatch-pick.is-see-through { background: repeating-conic-gradient(#8885 0% 25%, transparent 0% 50%) 50% / 8px 8px; }
.fnc-swatch-pick.is-see-through > span { opacity: 0.35; }
.fnc-swatch-pick input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; border: 0; padding: 0; }
.fnc-swatch-pick:focus-within { outline: 2px solid var(--fnc-accent); outline-offset: 2px; }
.fnc-settings-select {
  height: 32px;
  padding: 0 28px 0 12px;
  border: 0;
  border-radius: 8px;
  background: var(--fnc-surface) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M3 4.5l3 3 3-3' fill='none' stroke='%23888' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 10px center;
  color: var(--fnc-text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  appearance: none;
  cursor: pointer;
}
.fnc-root .fnc-dialog form.fnc-settings-form { flex: 1; min-height: 0; overflow-y: auto; }
.fnc-settings-preview { display: flex; flex-direction: column; gap: 8px; flex: 1.2 1 0; min-width: 0; padding: 20px; }
.fnc-settings-preview-chart { position: relative; flex: 1; min-height: 160px; border: 1px solid var(--fnc-border); border-radius: 12px; overflow: hidden; }
/* A phone on its side (short, touch): the whole screen, the settings and the preview side by side. */
@media (max-height: 500px) and (pointer: coarse) {
  .fnc-backdrop:has(> .fnc-settings-dialog) { padding: 0; align-items: stretch; }
  .fnc-dialog.fnc-settings-dialog { width: 100%; height: 100%; border-radius: 0; }
  .fnc-settings-dialog .fnc-dialog-head { height: 44px; }
  .fnc-settings-side .fnc-settings-tabs { gap: 18px; padding: 0 16px; }
  .fnc-settings-tabs .fnc-tab { height: 38px; }
  .fnc-settings-preview { padding: 8px 12px; }
  .fnc-settings-preview .fnc-section, .fnc-settings-preview .fnc-toggle-hint { display: none; }
  .fnc-settings-preview-chart .fnc-ranges { display: none; }
  .fnc-form-actions.fnc-settings-actions { padding: 6px 16px; }
}
/* The preview is the real widget without its toolbar (and drawing bar, off by option). */
.fnc-settings-preview-chart > .fnc-root { position: absolute; inset: 0; }
.fnc-settings-preview-chart .fnc-toolbar { display: none; }
.fnc-form-actions.fnc-settings-actions { position: static; flex: none; margin: 0; padding: 12px 20px; }
.fnc-settings-seg { display: flex; }
.fnc-settings-seg button { flex: 1; min-width: 0; padding: 0 6px; white-space: nowrap; }
.fnc-toggle-label { flex: 1; min-width: 0; }
.fnc-info {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--fnc-surface);
  color: var(--fnc-text-2);
  cursor: help;
}
.fnc-info:focus-visible { outline: 2px solid var(--fnc-accent); outline-offset: 2px; }
.fnc-info-tip {
  position: absolute;
  top: calc(100% + 6px);
  right: -8px;
  z-index: 2;
  width: max-content;
  max-width: 240px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--fnc-text);
  color: var(--fnc-bg);
  font-size: 12px;
  font-weight: 400;
  line-height: 1.45;
  text-align: left;
  white-space: normal;
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.18);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity 0.12s;
}
.fnc-info:hover .fnc-info-tip, .fnc-info:focus .fnc-info-tip { opacity: 1; visibility: visible; }
/* Stacked when the widget is narrow (a phone, or one pane of a split screen). */
@container fnc (max-width: 720px) {
  /* The whole screen: the preview and the settings both need the height. */
  .fnc-backdrop:has(> .fnc-settings-dialog) { padding: 0; align-items: stretch; }
  .fnc-dialog.fnc-settings-dialog { width: 100%; height: 100%; border-radius: 0; }
  .fnc-settings-dialog .fnc-dialog-head { height: 48px; }
  .fnc-settings-body { flex-direction: column; }
  .fnc-settings-preview { order: -1; flex: none; padding: 12px 16px 4px; }
  .fnc-settings-preview .fnc-section, .fnc-settings-preview .fnc-toggle-hint { display: none; }
  /* Room for the real widget's legend and a few candles; the settings keep the rest. */
  .fnc-settings-preview-chart { flex: none; height: clamp(170px, 34dvh, 280px); min-height: 0; }
  .fnc-settings-preview-chart .fnc-ranges { display: none; }
  .fnc-settings-side { flex: 1; min-height: 0; border-right: 0; }
  .fnc-settings-side .fnc-settings-tabs { gap: 18px; padding: 0 20px; }
  .fnc-settings-tabs .fnc-tab { height: 42px; }
  .fnc-form-actions.fnc-settings-actions { padding: 8px 16px; }
}

/* ── Chart themes (settings dialog) ──────────────────── */
.fnc-themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 6px; padding: 2px 0 6px; }
.fnc-theme {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px 4px;
  border: 1px solid transparent;
  border-radius: var(--fnc-radius);
  font-size: 12px;
  color: var(--fnc-text-2);
}
.fnc-theme:hover { background: var(--fnc-surface); }
.fnc-theme[aria-checked='true'] { border-color: var(--fnc-text-2); color: var(--fnc-text); font-weight: 700; }
.fnc-theme-swatch { width: 56px; height: 36px; display: block; }

/* ── Compare legend rows ─────────────────────────────── */
.fnc-cmp { display: flex; align-items: center; gap: 6px; min-height: 22px; font-size: 12px; color: var(--fnc-text-2); pointer-events: auto; }
.fnc-cmp-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.fnc-cmp-name { color: var(--fnc-text); }
.fnc-cmp b { color: var(--fnc-text); font-weight: 600; font-variant-numeric: tabular-nums; }
.fnc-cmp .fnc-ind-btn { opacity: 0; }
.fnc-cmp:hover .fnc-ind-btn, .fnc-cmp .fnc-ind-btn:focus-visible { opacity: 1; }
@media (hover: none) { .fnc-cmp .fnc-ind-btn { opacity: 1; } }

/* ── Replay ──────────────────────────────────────────── */
.fnc-replay {
  position: absolute;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  transform: translateX(-50%);
  border-radius: calc(var(--fnc-radius) + 4px);
  background: var(--fnc-bg);
  box-shadow: 0 2px 12px rgb(0 0 0 / 0.12), 0 0 0 1px var(--fnc-border);
  white-space: nowrap;
  pointer-events: auto;
}
.fnc-replay .fnc-btn { width: 32px; height: 32px; }
.fnc-replay .fnc-sep { height: 20px; margin: 0 2px; }
.fnc-replay-hint { gap: 8px; padding: 4px 4px 4px 12px; font-size: 13px; color: var(--fnc-text); }
.fnc-replay-hint svg { color: var(--fnc-text-2); }
.fnc-replay-note { padding: 0 6px; font-size: 12px; color: var(--fnc-text-2); }
/* 날짜 선택 · 무작위 봉 while picking the start: an icon and a word. */
.fnc-replay .fnc-btn.fnc-replay-word { width: auto; gap: 5px; padding: 0 10px; font-size: 12.5px; font-weight: 600; color: var(--fnc-text); }

/* Indicator picker search (shown when custom indicators make the list long) */
.fnc-ind-search { height: 48px; padding: 0 16px; }
.fnc-ind-search input { font-size: 15px; }

/* Touch: the legend's small buttons and the ×s in lists are hard to hit with a finger — a larger
   invisible area around each (they look the same); the period chips grow a little. */
@media (pointer: coarse) {
  .fnc-ind-btn, .fnc-ind-collapse { position: relative; }
  .fnc-ind-btn::after, .fnc-ind-collapse::after { content: ''; position: absolute; inset: -6px; }
  .fnc-ranges { height: 40px; }
  .fnc-range { height: 32px; }
}

/* ── Mobile ──────────────────────────────────────────── */
/* A phone turned sideways (short, touch): the tool bar slides in from the pencil instead of
   taking the chart's width all the time. */
@media (max-height: 500px) and (pointer: coarse) {
  .fnc-btn-drawbar { display: flex; }
  .fnc-drawbar-tab, .fnc-drawbar-collapse { display: none; }
  .fnc-drawbar[data-collapsed='true'] { display: flex; opacity: 1; visibility: visible; pointer-events: auto; }
  .fnc-drawbar-host { position: absolute; left: 0; top: 0; bottom: 0; z-index: 5; pointer-events: none; width: auto; transition: none; }
  .fnc-drawbar-host > .fnc-drawbar { position: relative; }
  .fnc-drawbar {
    pointer-events: auto;
    transform: translateX(-100%);
    transition: transform 0.18s ease;
    box-shadow: 4px 0 16px rgb(0 0 0 / 0.08);
  }
  .fnc-drawbar[data-open='true'] { transform: none; }
  .fnc-selbar-menu { position: static; }
  .fnc-selbar-pop {
    left: 0;
    right: 0;
    transform: none;
    min-width: 0;
    /* Ends above the period bar under the chart. */
    max-height: max(120px, calc(100dvh - 210px));
    overflow-y: auto;
    z-index: 30;
  }
  .fnc-levels-list { max-height: none; }
  /* T's note on a phone on its side: a shorter field, so it fits over the chart without scrolling. */
  .fnc-note-menu { gap: 6px; padding: 8px 12px; }
  .fnc-note-menu textarea { min-height: 36px; }
  /* Thin indicator panes: their legend stays on one line (not over the pane below). */
  .fnc-pane-legend .fnc-ind { flex-wrap: nowrap; white-space: nowrap; }
  .fnc-backdrop { padding: 0; align-items: stretch; }
  .fnc-dialog { max-height: none; height: 100%; border-radius: 0; }
  .fnc-dialog-head { height: 44px; }
  .fnc-settings-tabs { padding: 4px 16px; }
  .fnc-form { padding: 12px 16px; gap: 10px; }
  .fnc-form-actions { bottom: -12px; margin: 4px -16px -12px; padding: 8px 16px; }
  .fnc-action { height: 40px; }
}

@media (max-width: 640px) {
  .fnc-toolbar { padding: 0 4px; gap: 2px; }
  .fnc-toolbar .fnc-btn { width: 32px; height: 32px; }
  .fnc-toolbar .fnc-btn-wide, .fnc-toolbar .fnc-btn-label { width: auto; padding: 0 6px; }
  .fnc-toolbar .fnc-sep { margin: 0 2px; }
  .fnc-symbol { max-width: 140px; padding: 0 8px 0 6px; }
  /* Logo only on phones; the name is in the chart legend right below. */
  .fnc-toolbar .fnc-symbol:has(.fnc-avatar) :is(.fnc-symbol-name, .fnc-icon) { display: none; }
  .fnc-chip { padding: 0 8px; }
  .fnc-btn-label span { display: none; }
  .fnc-intervals { display: none; }
  .fnc-interval-current { display: inline; }
  .fnc-interval-menu { left: auto; right: -40px; }
  .fnc-btn-drawbar { display: flex; }
  .fnc-drawbar-tab, .fnc-drawbar-collapse { display: none; }
  .fnc-drawbar[data-collapsed='true'] { display: flex; opacity: 1; visibility: visible; pointer-events: auto; }
  /* The drawing bar slides over the chart instead of taking width. */
  .fnc-drawbar-host { position: absolute; left: 0; top: 0; bottom: 0; z-index: 5; pointer-events: none; width: auto; transition: none; }
  .fnc-drawbar-host > .fnc-drawbar { position: relative; }
  .fnc-drawbar {
    pointer-events: auto;
    transform: translateX(-100%);
    transition: transform 0.18s ease;
    box-shadow: 4px 0 16px rgb(0 0 0 / 0.08);
  }
  .fnc-drawbar[data-open='true'] { transform: none; }
  /* The selected drawing's bar: the width of the chart, at its bottom, in as many rows as it takes;
     its menus open upward over the chart, as wide as the bar. */
  .fnc-selbar {
    top: auto !important;
    bottom: 56px;
    left: 8px !important;
    right: 8px;
    /* Docked: its grip (first, on the left) lifts it up the chart and back. */
    --fnc-selbar-dock: bottom;
    transform: translateY(calc(-1 * var(--fnc-selbar-lift, 0px)));
    flex-wrap: wrap;
    justify-content: center;
    row-gap: 4px;
  }
  .fnc-selbar-grip { width: 24px !important; }
  .fnc-selbar-menu { position: static; }
  .fnc-selbar-pop {
    top: auto;
    bottom: calc(100% + 6px);
    left: 0;
    right: 0;
    transform: none;
    min-width: 0;
    max-height: 55vh;
    overflow-y: auto;
  }
  .fnc-legend { left: 10px; right: 64px; }
  .fnc-backdrop { padding: 0; align-items: stretch; }
  .fnc-dialog { width: 100%; max-height: none; border-radius: 0; }
  .fnc-dialog.fnc-search-dialog { width: 100%; height: 100%; }
  .fnc-sr-footer, .fnc-sr-side, .fnc-hide-mobile, .fnc-sr-spark { display: none; }
  /* The interval button must stay whole; the symbol name truncates instead. */
  .fnc-symbol { flex: 0 1 auto; min-width: 36px; }
  /* MA rows wrap to two lines: [label ✓ color width ×] / [source period] */
  .fnc-rows .fnc-row { flex-wrap: wrap; row-gap: 8px; padding-bottom: 10px; border-bottom: 1px solid var(--fnc-border); }
  /* Basis = row − indent(52) − gap(8) − period(72): too wide for line 1, so it always wraps. */
  .fnc-rows .fnc-select-source { order: 10; flex: 0 0 calc(100% - 132px); margin-left: 52px; }
  .fnc-rows .fnc-input-period { order: 11; }
  .fnc-rows .fnc-ind-btn { margin-left: auto; }
}

/* ── 색 고르기 (color-picker.tsx): a board of ready colors, the recent ones, and the browser's picker ── */
.fnc-palette-wrap { display: inline-flex; flex: none; }
.fnc-palette-wrap > button { padding: 0; border: 0; font: inherit; }
.fnc-palette-wrap > .fnc-swatch { border-radius: 50%; cursor: pointer; }
.fnc-palette {
  position: fixed;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: max-content;
  padding: 10px;
  border-radius: 12px;
  background: var(--fnc-bg);
  color: var(--fnc-text);
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.16), 0 0 0 1px var(--fnc-border);
  cursor: default;
}
@media (pointer: coarse) {
  /* 🖌's board for a finger: cells up to 30px, as many as the screen's width and height leave room for. */
  .fnc-palette-big .fnc-palette-grid { --cell: min(30px, calc((100vw - 81px) / 10), calc((100dvh - 142px) / 8)); grid-template-columns: repeat(10, var(--cell)); gap: 5px; }
  .fnc-palette-big .fnc-palette-cell { width: var(--cell); height: var(--cell); }
}
.fnc-palette-board { display: flex; flex-direction: column; gap: 6px; }
/* The board's page layer: only the board takes taps, the page under it stays live. */
.fnc-root.fnc-layer.fnc-layer-pass { pointer-events: none; }
.fnc-layer-pass > * { pointer-events: auto; }
.fnc-palette-grid { display: grid; grid-template-columns: repeat(10, 20px); gap: 4px; }
.fnc-palette-cell { width: 20px; height: 20px; padding: 0; border: 0; border-radius: 5px; cursor: pointer; box-shadow: inset 0 0 0 1px rgb(127 127 127 / 0.22); }
.fnc-palette-cell:hover { transform: scale(1.12); }
.fnc-palette-cell[aria-selected='true'] { box-shadow: 0 0 0 2px var(--fnc-bg), 0 0 0 4px var(--fnc-text); }
.fnc-palette-cell:focus-visible { outline: 2px solid var(--fnc-accent); outline-offset: 1px; }
/* As wide as the board's grid, no wider (width 0 adds nothing to the board's own width). */
.fnc-palette-rgb { width: 0; min-width: 100%; box-sizing: border-box; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.5fr); gap: 4px; padding-top: 4px; border-top: 1px solid var(--fnc-border); }
.fnc-palette-rgb label { display: flex; align-items: center; gap: 3px; min-width: 0; height: 28px; padding: 0 5px; border-radius: 6px; background: var(--fnc-surface); font-size: 11px; font-weight: 600; color: var(--fnc-text-2); }
.fnc-palette-rgb label:focus-within { box-shadow: inset 0 0 0 1px var(--fnc-accent); }
.fnc-palette-rgb input { flex: 1; min-width: 0; width: 100%; padding: 0; border: 0; background: none; font: inherit; font-size: 12px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--fnc-text); outline: none; -moz-appearance: textfield; }
.fnc-palette-rgb input::-webkit-outer-spin-button, .fnc-palette-rgb input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.fnc-palette-title { padding-top: 4px; font-size: 11px; font-weight: 600; color: var(--fnc-text-2); }
.fnc-palette-custom { position: relative; display: flex; align-items: center; gap: 8px; height: 32px; margin-top: 2px; padding: 0 8px; border-top: 1px solid var(--fnc-border); font-size: 13px; color: var(--fnc-text); cursor: pointer; }
.fnc-palette-custom:hover { background: var(--fnc-surface); border-radius: 8px; }
.fnc-palette-custom-chip { width: 16px; height: 16px; border-radius: 4px; box-shadow: inset 0 0 0 1px rgb(127 127 127 / 0.3); }
.fnc-palette-custom input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; border: 0; padding: 0; }
.fnc-color-btn { box-shadow: inset 0 0 0 3px var(--fnc-bg); }
.fnc-part { gap: 10px; }

/* 자석 세기: two lines each (name, what it does) — the row grows to hold them. */
.fnc-magnet-menu { width: max-content; min-width: 240px; }
.fnc-tool-menu .fnc-magnet-item { height: auto; padding: 9px 10px; align-items: flex-start; gap: 10px; white-space: normal; }
.fnc-magnet-item > svg { flex: none; margin-top: 1px; }
.fnc-magnet-item > span { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.fnc-magnet-item b { font-size: 14px; font-weight: 600; line-height: 20px; color: var(--fnc-text); }
.fnc-magnet-item small { font-size: 12px; line-height: 17px; color: var(--fnc-text-2); white-space: nowrap; }
.fnc-magnet-item + .fnc-magnet-item { margin-top: 2px; }
`;

const STYLE_ID = 'fnc-styles';

export function injectStyles(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}
