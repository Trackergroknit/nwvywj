// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import type { MenuIconName } from '../context.js';
import { HorizontalLineIcon, Tabler } from '../icons.js';
import type { TablerName } from '../tabler-icons.js';

/** Menu-row glyphs, drawn at 16px (the row's icon column). 'line' is the drawing tool's own. */
const GLYPHS: Record<Exclude<MenuIconName, 'line'>, TablerName> = {
  alert: 'bell',
  // 주문 만들기: a long and a short.
  order: 'arrows-diff',
  date: 'calendar',
  reset: 'refresh',
  undo: 'arrow-back-up',
  redo: 'arrow-forward-up',
  // 이동 관성: something gliding.
  smooth: 'wind',
  lock: 'lock',
  // 가격 · 봉 비율 고정.
  ratio: 'aspect-ratio',
  settings: 'settings',
  eye: 'eye',
  clock: 'clock',
  // 가격 복사.
  copy: 'copy',
  // 이 칸 자동 맞춤: fit the pane top to bottom.
  fit: 'arrows-vertical',
  // 이 칸 전체 화면 / 전체 화면 닫기.
  maximize: 'arrows-maximize',
  minimize: 'arrows-minimize',
};

/** The glyph for a menu row's `icon`, sized for the row (16px). */
export function MenuIcon({ name }: { name: MenuIconName }) {
  return <span class="fnc-menu-icon">{name === 'line' ? <HorizontalLineIcon /> : <Tabler name={GLYPHS[name]} size={16} />}</span>;
}
