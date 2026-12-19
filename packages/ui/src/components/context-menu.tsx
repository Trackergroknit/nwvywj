// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import type { ChartContextMenu } from '@funnest/charts';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ContextMenuItem, WidgetContext } from '../context.js';
import { stringsOf } from '../i18n.js';
import { CheckIcon } from '../icons.js';
import { useStore } from '../store.js';
import { MenuIcon } from './menu-icon.js';

const MARGIN = 8;

/**
 * Right-click menu on the chart (mouse only): undo/redo, the host's own items
 * (`contextMenuItems`), go to date, lock chart, a lower pane's 자동 맞춤 and 전체 화면, reset and settings.
 */
export function ContextMenu({ ctx }: { ctx: WidgetContext }) {
  const s = useStore(ctx.store);
  const t = stringsOf(s);
  const [target, setTarget] = useState<ChartContextMenu | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => ctx.chart.on('contextMenu', setTarget), [ctx.chart]);

  useEffect(() => {
    if (!target) return;
    const close = () => setTarget(null);
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('wheel', close, { passive: true });
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', close);
      window.removeEventListener('resize', close);
    };
  }, [target]);

  // Open at the pointer, flipped/clamped to stay inside the chart.
  useLayoutEffect(() => {
    const el = ref.current;
    const stage = el?.closest('.fnc-stage');
    if (!el || !target || !stage) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const { width, height } = stage.getBoundingClientRect();
    const x = target.x + w + MARGIN > width ? Math.max(MARGIN, target.x - w) : target.x;
    const y = target.y + h + MARGIN > height ? Math.max(MARGIN, target.y - h) : target.y;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }, [target]);

  if (!target) return null;
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = mac ? '⌘' : 'Ctrl+';
  const extra = ctx.contextMenuItems?.({ ...target, chart: ctx.chart }) ?? [];

  const items: ContextMenuItem[] = [
    { label: t.undo, icon: 'undo', ...(ctx.keyboardShortcuts ? { shortcut: `${mod}Z` } : {}), disabled: !s.canUndo, onSelect: () => ctx.chart.undo() },
    { label: t.redo, icon: 'redo', ...(ctx.keyboardShortcuts ? { shortcut: `${mod}${mac ? '⇧' : 'Shift+'}Z` } : {}), disabled: !s.canRedo, onSelect: () => ctx.chart.redo() },
    'separator',
    ...(extra.length ? [...extra, 'separator' as const] : []),
  ];
  // 수평선 is in the drawing bar; 부드러운 스크롤 · 가격 축 비율 고정 in 차트 설정 (애니메이션, 가격 축).
  const { lockView } = ctx.chart.settings;
  items.push(
    { label: t.goToDateMore, icon: 'date', onSelect: () => ctx.store.set({ dialog: { kind: 'goToDate' } }) },
    { label: t.lockView, icon: 'lock', checked: lockView, onSelect: () => ctx.chart.setSettings({ lockView: !lockView }) },
  );
  // A pane below the candles (거래량, MACD …): its own 자동 맞춤. Dragging its axis turns it off,
  // and then the pane moves up and down too; this fits it to the screen again.
  if (target.pane !== 'main') {
    const pane = target.pane;
    const auto = ctx.chart.paneAutoScale(pane);
    items.push({ label: t.paneAutoScale, icon: 'fit', checked: auto, disabled: lockView, onSelect: () => ctx.chart.setPaneAutoScale(pane, !auto) });
  }
  // 이 칸 전체 화면 (also a double-click on the pane); while one is, the menu offers the way back.
  const big = ctx.chart.maximizedPane;
  // Shown as on (as 자동 맞춤 is), so the way out stands out — people got stuck in it (2026-12-16).
  if (big !== null) items.push({ label: t.restoreLowerPane, icon: 'minimize', checked: true, onSelect: () => ctx.chart.maximizePane(null) });
  else if (target.pane !== 'main') {
    const pane = target.pane;
    items.push({ label: t.maximizeLowerPane, icon: 'maximize', onSelect: () => ctx.chart.maximizePane(pane) });
  }
  items.push(
    'separator',
    { label: t.resetChart, icon: 'reset', disabled: lockView, onSelect: () => ctx.chart.resetView() },
    { label: t.chartSettingsMore, icon: 'settings', onSelect: () => ctx.store.set({ dialog: { kind: 'chartSettings' } }) },
  );

  return (
    <div class="fnc-menu fnc-ctx-menu" role="menu" ref={ref} onContextMenu={(e) => e.preventDefault()}>
      {items.map((item) =>
        item === 'separator' ? (
          <div class="fnc-ctx-sep" role="separator" />
        ) : (
          <button
            class={`fnc-menu-item${item.checked !== undefined ? ' fnc-menu-check' : ''}`}
            role={item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
            aria-checked={item.checked}
            disabled={item.disabled}
            onClick={() => {
              setTarget(null);
              item.onSelect();
            }}
          >
            {item.icon ? <MenuIcon name={item.icon} /> : <span class="fnc-menu-icon" />}
            <span class="fnc-menu-label">{item.label}</span>
            {item.shortcut && <kbd>{item.shortcut}</kbd>}
            {item.checked && (
              <span class="fnc-menu-check-mark">
                <CheckIcon />
              </span>
            )}
          </button>
        ),
      )}
    </div>
  );
}
