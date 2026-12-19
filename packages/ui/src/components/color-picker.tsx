// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import { createPortal, type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Strings } from '../i18n.js';
import { usePageLayer } from './page-layer.js';

/**
 * 색 고르기: a board of ready colors (grays, then ten hues from light to dark — the drawing bar's own
 * blue, red, green, orange and purple among them), the colors picked lately, R · G · B and #hex to
 * type, and the browser's picker for anything else (스포이드). Every color field of the widget opens it.
 */

const GRAYS = ['#FFFFFF', '#F2F4F6', '#D1D6DB', '#B0B8C1', '#8B95A1', '#6B7684', '#4E5968', '#333D4B', '#191F28', '#000000'];
/** Red, orange, yellow, lime, green, teal, blue, indigo, purple, pink. */
const HUES = ['#F04452', '#FF9F0A', '#FFD43B', '#94D82D', '#12B886', '#15AABF', '#3182F6', '#4C6EF5', '#7048E8', '#E64980'];

const hex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
/** `color` mixed toward white (t > 0) or black (t < 0). */
function mix(color: string, t: number): string {
  const v = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const to = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  return `#${v.map((c) => hex(c + (to - c) * k)).join('')}`.toUpperCase();
}

/** Rows of the board: grays, three lighter rows, the hues, two darker rows. */
export const PALETTE: readonly (readonly string[])[] = [GRAYS, ...[0.75, 0.5, 0.25].map((t) => HUES.map((c) => mix(c, t))), HUES, ...[-0.25, -0.5].map((t) => HUES.map((c) => mix(c, t)))];

const RECENT_KEY = 'fnc-drawing-colors';
const RECENT_MAX = 10;
export function recentColors(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}
/** A color picked with the browser's picker: first among the recent ones (shared by every field). */
export function rememberColor(color: string): string[] {
  const next = [color, ...recentColors().filter((c) => c.toLowerCase() !== color.toLowerCase())].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  return next;
}

const MARGIN = 8;
const same = (a: string, b: string) => a.slice(0, 7).toLowerCase() === b.slice(0, 7).toLowerCase();

type PaletteStrings = Pick<Strings, 'paletteCustom' | 'paletteRecent'>;

/**
 * The board itself: the ready colors, the ones picked lately, and 직접 고르기 (the browser's picker).
 * In ColorPicker's pop, or right in a menu (🖌 on the drawing bar).
 */
export function PaletteBoard({ value, label, t, onPick, onCustom }: { value: string; label: string; t: PaletteStrings; onPick(color: string): void; onCustom?(color: string): void }) {
  const [recent, setRecent] = useState<string[]>(recentColors);
  const swatch = (color: string) => (
    <button
      type="button"
      key={color}
      class="fnc-palette-cell"
      role="option"
      style={{ background: color }}
      aria-label={color}
      aria-selected={same(color, value)}
      onClick={() => onPick(color)}
    />
  );
  const hex6 = /^#[0-9a-f]{6}/i.test(value) ? value.slice(0, 7) : '';
  // RGB: typed values apply as they're typed (the board stays open); the color is kept on blur.
  const typed = onCustom ?? onPick;
  const rgb = [1, 3, 5].map((i) => (hex6 ? parseInt(hex6.slice(i, i + 2), 16) : 0)) as [number, number, number];
  const [hexText, setHexText] = useState(hex6.slice(1).toUpperCase());
  useEffect(() => setHexText(hex6.slice(1).toUpperCase()), [hex6]);
  const channel = (i: number, text: string) => {
    const n = Number(text);
    if (text === '' || !Number.isFinite(n)) return;
    const next = [...rgb];
    next[i] = Math.max(0, Math.min(255, Math.round(n)));
    typed(`#${next.map(hex).join('')}`.toUpperCase());
  };
  const keep = () => hex6 && setRecent(rememberColor(hex6.toUpperCase()));
  return (
    <div class="fnc-palette-board">
      <div class="fnc-palette-grid" role="listbox" aria-label={label}>
        {PALETTE.map((row) => row.map(swatch))}
      </div>
      {recent.length > 0 && (
        <>
          <div class="fnc-palette-title">{t.paletteRecent}</div>
          <div class="fnc-palette-grid" role="listbox" aria-label={t.paletteRecent}>
            {recent.map(swatch)}
          </div>
        </>
      )}
      <div class="fnc-palette-rgb">
        {(['R', 'G', 'B'] as const).map((name, i) => (
          <label key={name}>
            <span>{name}</span>
            <input type="number" min={0} max={255} inputMode="numeric" aria-label={name} value={rgb[i]} onInput={(e) => channel(i, (e.target as HTMLInputElement).value)} onBlur={keep} />
          </label>
        ))}
        <label class="fnc-palette-hex">
          <span>#</span>
          <input
            maxLength={6}
            spellcheck={false}
            aria-label="HEX"
            value={hexText}
            onInput={(e) => {
              const v = (e.target as HTMLInputElement).value.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase();
              setHexText(v);
              if (v.length === 6) typed(`#${v}`);
            }}
            onBlur={keep}
          />
        </label>
      </div>
      <label class="fnc-palette-custom">
        <span class="fnc-palette-custom-chip" style={{ background: hex6 || '#3182F6' }} />
        <span>{t.paletteCustom}</span>
        <input
          type="color"
          value={hex6.toLowerCase() || '#3182f6'}
          onInput={(e) => (onCustom ?? onPick)((e.target as HTMLInputElement).value)}
          onChange={(e) => setRecent(rememberColor((e.target as HTMLInputElement).value))}
        />
      </label>
    </div>
  );
}

/**
 * A button (`children`: what it shows) that opens the board under it — or above when there's no room.
 * The board is on a layer over the page: a scrolling list, a menu or a moved (transformed) bar it
 * sits in can't cut it off.
 */
export function ColorPicker({
  value,
  label,
  t,
  onPick,
  class: cls,
  style,
  tip,
  boardClass,
  onOpen,
  children,
}: {
  /** #rrggbb (anything else: nothing marked). */
  value: string;
  label: string;
  t: PaletteStrings;
  onPick(color: string): void;
  class?: string;
  style?: Record<string, string>;
  tip?: string;
  /** A class for the board (fnc-palette-big: bigger cells for a finger). */
  boardClass?: string;
  /** The board opened (e.g. to close the menus beside the button). */
  onOpen?(): void;
  children?: ComponentChildren;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', esc, true);
    };
  }, [open]);

  return (
    <span class="fnc-palette-wrap" ref={wrap}>
      <button
        type="button"
        ref={button}
        class={cls}
        style={style}
        data-tip={tip}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
        }}
      >
        {children}
      </button>
      {open && (
        <FloatingBoard anchor={button} pop={pop} label={label} class={boardClass}>
          <PaletteBoard
            value={value}
            label={label}
            t={t}
            onPick={(color) => {
              onPick(color);
              setOpen(false);
            }}
            onCustom={onPick}
          />
        </FloatingBoard>
      )}
    </span>
  );
}

/** The board on a page layer, under its button (or above it), kept in the viewport. */
function FloatingBoard({ anchor, pop, label, class: cls, children }: { anchor: { current: HTMLElement | null }; pop: { current: HTMLDivElement | null }; label: string; class?: string | undefined; children: ComponentChildren }) {
  const layer = usePageLayer(anchor);
  useLayoutEffect(() => {
    const el = pop.current;
    const a = anchor.current;
    if (!layer || !el || !a) return;
    // Only the board takes taps: the rest of the page stays live under the layer.
    layer.classList.add('fnc-layer-pass');
    const place = () => {
      const r = a.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = document.documentElement.clientHeight;
      const below = r.bottom + 6;
      const top = below + el.offsetHeight + MARGIN <= vh ? below : Math.max(MARGIN, r.top - 6 - el.offsetHeight);
      const left = Math.max(MARGIN, Math.min(vw - MARGIN - el.offsetWidth, r.left));
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [layer]);
  if (!layer) return null;
  return createPortal(
    <div class={cls ? `fnc-palette ${cls}` : 'fnc-palette'} ref={pop} role="dialog" aria-label={label} onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}>
      {children}
    </div>,
    layer,
  );
}
