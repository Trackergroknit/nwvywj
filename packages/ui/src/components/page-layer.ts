// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import type { ChartSettings } from '@funnest/charts';
import { useLayoutEffect, useState } from 'preact/hooks';
import { bindTooltips } from '../shell.js';

/** The CSS variables the widget's look is made of (copied onto the page layer). */
const LOOK_VARS = ['--fnc-accent', '--fnc-bg', '--fnc-border', '--fnc-danger', '--fnc-down', '--fnc-font', '--fnc-radius', '--fnc-shadow', '--fnc-surface', '--fnc-text', '--fnc-text-2', '--fnc-text-3', '--fnc-tip-bg', '--fnc-tip-text', '--fnc-up'];

/**
 * A layer over the whole page (or over the fullscreen element, when the chart is fullscreen) that
 * looks like the chart it came from: its color scheme, direction and CSS variables (a chart theme's
 * colors too), copied again whenever the settings change.
 */
export function usePageLayer(anchor: { current: HTMLElement | null }, settings?: ChartSettings): HTMLElement | null {
  const [layer, setLayer] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const at = anchor.current;
    if (!at) return;
    const doc = at.ownerDocument;
    const el = doc.createElement('div');
    el.className = 'fnc-root fnc-layer';
    el.translate = false; // as the widget's root (shell.ts): a translator would freeze live text
    (doc.fullscreenElement ?? doc.body).appendChild(el);
    // The dialog lives outside the widget: its [data-tip] hints need their own tip.
    const unbindTips = bindTooltips(el);
    setLayer(el);
    return () => {
      unbindTips();
      el.remove();
    };
  }, []);
  useLayoutEffect(() => {
    const at = anchor.current;
    if (!at || !layer) return;
    const copy = () => {
      const widget = at.closest<HTMLElement>('.fnc-root');
      const from = at.closest<HTMLElement>('.fnc-stage') ?? widget ?? at;
      if (widget?.dataset.colorScheme) layer.dataset.colorScheme = widget.dataset.colorScheme;
      const dir = widget?.closest('[dir]')?.getAttribute('dir');
      if (dir) layer.setAttribute('dir', dir);
      const cs = getComputedStyle(from);
      for (const name of LOOK_VARS) {
        const value = cs.getPropertyValue(name).trim();
        if (value) layer.style.setProperty(name, value);
        else layer.style.removeProperty(name);
      }
    };
    copy();
    // The chart repaints its colors after this setting change: copy those too.
    const frame = requestAnimationFrame(copy);
    return () => cancelAnimationFrame(frame);
  }, [layer, settings]);
  return layer;
}
