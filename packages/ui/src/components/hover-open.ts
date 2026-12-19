// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { useEffect, useRef } from 'preact/hooks';

/** Asks the widget's tooltip to hide (shell.ts bindTooltips listens for it). */
export const HIDE_TIP = 'fnc-hide-tip';

/** A moment on the button before its list opens (passing over the bar doesn't flash every list). */
const OPEN_MS = 140;
/** Time to cross the gap from the button to its list (or come back) before it closes. */
const CLOSE_MS = 260;

/**
 * The drawing bar's tool lists open when a mouse rests on the group (the corner button still opens
 * them with a click, and touch only by tapping). One opened this way closes when the pointer has
 * left the group and its list for a moment; one opened with a click stays until a click outside.
 * Spread the returned handlers on the group's element (its list is inside it).
 */
export function useHoverOpen(open: boolean, onOpen: (open: boolean) => void, group?: { current: HTMLElement | null }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const byHover = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  // Closed some other way (a pick, a click outside, another group): not hover's any more.
  useEffect(() => {
    // Open: the button's tooltip goes (the list names everything, and would sit under it).
    if (open) {
      group?.current?.dispatchEvent(new CustomEvent(HIDE_TIP, { bubbles: true }));
      return;
    }
    byHover.current = false;
    clear();
  }, [open]);
  useEffect(() => clear, []);
  return {
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      clear();
      if (open) return;
      timer.current = setTimeout(() => {
        byHover.current = true;
        onOpen(true);
      }, OPEN_MS);
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      clear();
      if (!open || !byHover.current) return;
      timer.current = setTimeout(() => onOpen(false), CLOSE_MS);
    },
    /** The corner button: opens or closes the list — or, when hovering opened it, keeps it open until a click outside. */
    toggle: () => {
      clear();
      if (open && byHover.current) {
        byHover.current = false;
        return;
      }
      onOpen(!open);
    },
  };
}
