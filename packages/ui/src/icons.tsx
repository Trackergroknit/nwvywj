// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import { h, type ComponentChildren } from 'preact';
import { TABLER_FILLED, TABLER_OUTLINE, type TablerFilledName, type TablerName } from './tabler-icons.js';

/**
 * UI icons come from Tabler (https://tabler.io/icons, MIT; the few used are in tabler-icons.ts),
 * stroke 1.75 on its 24-unit grid. Chart types, drawing tools and cursors keep their own drawings
 * (Icon, 20-unit grid): they picture the chart or the tool itself.
 */
export const TABLER_STROKE = 1.75;

export function Tabler({ name, size = 20 }: { name: TablerName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={TABLER_STROKE} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {TABLER_OUTLINE[name].map(([tag, attrs], i) => h(tag, { key: i, ...attrs }))}
    </svg>
  );
}

export function TablerFilled({ name, size = 20 }: { name: TablerFilledName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {TABLER_FILLED[name].map(([tag, attrs], i) => h(tag, { key: i, ...attrs }))}
    </svg>
  );
}

function Icon({ children, size = 20 }: { children: ComponentChildren; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const SearchIcon = () => <Tabler name="search" size={18} />;

export const CloseIcon = () => <Tabler name="x" />;

export const CameraIcon = () => <Tabler name="camera" />;

export const ExpandIcon = () => <Tabler name="maximize" />;

export const CollapseIcon = () => <Tabler name="minimize" />;

export const MinusIcon = () => <Tabler name="minus" size={18} />;

export const CheckIcon = () => <Tabler name="check" size={16} />;

export const BellIcon = () => <Tabler name="bell" size={18} />;

export const PlusIcon = () => <Tabler name="plus" size={18} />;

export const ChevronLeftIcon = () => <Tabler name="chevron-left" size={18} />;

export const ChevronRightIcon = () => <Tabler name="chevron-right" size={18} />;

export const ResetIcon = () => <Tabler name="refresh" size={18} />;

export const ToRealtimeIcon = () => <Tabler name="chevrons-right" size={18} />;

export const ChevronDownIcon = () => <Tabler name="chevron-down" size={14} />;

export const CursorIcon = () => <Tabler name="pointer" />;

export const TrendLineIcon = () => (
  <Icon>
    <path d="M5 15L15 5" />
    <circle cx="5" cy="15" r="1.6" fill="currentColor" />
    <circle cx="15" cy="5" r="1.6" fill="currentColor" />
  </Icon>
);

export const HorizontalLineIcon = () => (
  <Icon>
    <path d="M3 10h14" />
    <circle cx="10" cy="10" r="1.6" fill="currentColor" />
  </Icon>
);

/** Retracement levels at their real (uneven) spacing, with the swing they're drawn on. */
export const FibonacciIcon = () => (
  <Icon>
    <path d="M3 3.5h14M3 7.4h14M3 9.9h14M3 12.3h14M3 16.5h14" />
    <path d="M4.5 16.5 15.5 3.5" stroke-dasharray="1.6 1.8" opacity="0.7" />
  </Icon>
);

export const TrashIcon = () => <Tabler name="trash" />;

export const PencilIcon = () => <Tabler name="pencil" />;

export const CandlesIcon = () => (
  <Icon>
    <path d="M6.5 3.5v13M13.5 3.5v13" />
    <rect x="4.5" y="6" width="4" height="6" rx="0.8" fill="currentColor" />
    <rect x="11.5" y="8" width="4" height="5" rx="0.8" />
  </Icon>
);

export const HollowCandlesIcon = () => (
  <Icon>
    <path d="M6.5 3.5v2.5M6.5 12v4.5M13.5 3.5v4.5M13.5 13v3.5" />
    <rect x="4.5" y="6" width="4" height="6" rx="0.8" />
    <rect x="11.5" y="8" width="4" height="5" rx="0.8" fill="currentColor" />
  </Icon>
);

export const HeikinAshiIcon = () => (
  <Icon>
    <path d="M5 4v12M10 3v12M15 5v11" />
    <rect x="3.3" y="7" width="3.4" height="5" rx="0.7" fill="currentColor" />
    <rect x="8.3" y="5.5" width="3.4" height="6" rx="0.7" fill="currentColor" />
    <rect x="13.3" y="7.5" width="3.4" height="5" rx="0.7" />
  </Icon>
);

export const LineChartIcon = () => (
  <Icon>
    <path d="M3 14l4.5-5 3.5 3 6-7" />
  </Icon>
);

export const OhlcBarsIcon = () => (
  <Icon>
    <path d="M6 4v12M3.5 7H6M6 13h2.5M14 3v13M11.5 12H14M14 6h2.5" />
  </Icon>
);

export const StepLineIcon = () => (
  <Icon>
    <path d="M3 14h4V9h4v3h3V5h3" />
  </Icon>
);

export const BaselineIcon = () => (
  <Icon>
    <path d="M3 10h14" stroke-dasharray="2 2" />
    <path d="M3 12l3.5-5 3.5 3 3-6 4 9" />
  </Icon>
);

export const AreaChartIcon = () => (
  <Icon>
    <path d="M3 14l4.5-5 3.5 3 6-7" />
    <path d="M3 14l4.5-5 3.5 3 6-7V17H3z" fill="currentColor" fill-opacity="0.25" stroke="none" />
  </Icon>
);

export const VolumeCandlesIcon = () => (
  <Icon>
    <path d="M4.5 4v12M10 3v14M15.5 6v9" />
    <rect x="3.6" y="7" width="1.8" height="5" rx="0.5" fill="currentColor" />
    <rect x="7" y="6" width="6" height="7" rx="0.8" fill="currentColor" />
    <rect x="14" y="8" width="3" height="4" rx="0.6" />
  </Icon>
);

/** 볼륨 풋프린트: a bar split into rows, two columns of numbers-ish cells. */
export const FootprintIcon = () => (
  <Icon>
    <path d="M4 3v14" />
    <rect x="3.2" y="6" width="1.6" height="7" rx="0.4" fill="currentColor" />
    <rect x="7" y="4" width="4.5" height="2.6" rx="0.5" />
    <rect x="12.5" y="4" width="4.5" height="2.6" rx="0.5" fill="currentColor" />
    <rect x="7" y="8.7" width="4.5" height="2.6" rx="0.5" fill="currentColor" />
    <rect x="12.5" y="8.7" width="4.5" height="2.6" rx="0.5" />
    <rect x="7" y="13.4" width="4.5" height="2.6" rx="0.5" />
    <rect x="12.5" y="13.4" width="4.5" height="2.6" rx="0.5" fill="currentColor" />
  </Icon>
);

export const RenkoIcon = () => (
  <Icon>
    <rect x="2.5" y="11" width="4" height="4" rx="0.5" fill="currentColor" />
    <rect x="7.5" y="7" width="4" height="4" rx="0.5" fill="currentColor" />
    <rect x="12.5" y="3" width="4" height="4" rx="0.5" fill="currentColor" />
    <rect x="12.5" y="7.5" width="4" height="4" rx="0.5" />
  </Icon>
);

export const KagiIcon = () => (
  <Icon>
    <path d="M3 15V8h4v5h4V4h5v8" />
    <path d="M11 4v5" stroke-width="2.8" />
  </Icon>
);

export const LineBreakIcon = () => (
  <Icon>
    <rect x="2.5" y="11" width="3.5" height="5" rx="0.5" fill="currentColor" />
    <rect x="6.5" y="6" width="3.5" height="5" rx="0.5" fill="currentColor" />
    <rect x="10.5" y="3" width="3.5" height="3" rx="0.5" fill="currentColor" />
    <rect x="14.5" y="3" width="3.5" height="9" rx="0.5" />
  </Icon>
);

export const PointFigureIcon = () => (
  <Icon>
    <path d="M3 12l3 3M6 12l-3 3M3 8l3 3M6 8l-3 3M3 4l3 3M6 4l-3 3" stroke-width="1.3" />
    <circle cx="11" cy="7.5" r="1.6" />
    <circle cx="11" cy="11.5" r="1.6" />
    <path d="M14 10l3 3M17 10l-3 3M14 6l3 3M17 6l-3 3" stroke-width="1.3" />
  </Icon>
);

export const IndicatorIcon = () => <Tabler name="chart-line" />;

export const GearIcon = () => <Tabler name="settings" size={14} />;

/** 순서 (layers). */
export const LayersIcon = () => <Tabler name="stack-2" />;

/** 레벨 설정: lines at different heights with a value tick. */
export const LevelsIcon = () => (
  <Icon>
    <path d="M3 5h9M3 10h14M3 15h11" />
    <circle cx="15" cy="5" r="1.4" />
    <circle cx="17" cy="15" r="1.4" />
  </Icon>
);

/** 그리기 템플릿. */
export const TemplateIcon = () => <Tabler name="template" />;

export const SmallPlusIcon = () => <Tabler name="plus" size={14} />;

export const SmallCloseIcon = () => <Tabler name="x" size={14} />;

export const EyeIcon = () => <Tabler name="eye" size={14} />;

export const EyeOffIcon = () => <Tabler name="eye-off" size={14} />;

export const ChevronUpIcon = () => <Tabler name="chevron-up" size={14} />;

/** 차트 위로: up out of its pane onto the candles. */
export const ToChartIcon = () => <Tabler name="arrow-bar-to-up" size={14} />;

/** 아래 칸으로: down into a pane of its own. */
export const ToPaneIcon = () => <Tabler name="arrow-bar-to-down" size={14} />;

export const MagnetIcon = () => <Tabler name="magnet" />;

export const StarIcon = ({ filled = false }: { filled?: boolean }) => (filled ? <TablerFilled name="star" size={16} /> : <Tabler name="star" size={16} />);

export const CalendarIcon = () => <Tabler name="calendar" size={16} />;

/** 무작위 봉 (리플레이). */
export const DiceIcon = () => <Tabler name="dice-3" size={16} />;

export const ClockIcon = () => <Tabler name="clock" size={13} />;

export const WifiIcon = ({ bars = 3 }: { bars?: 0 | 1 | 2 | 3 }) => (
  <Icon size={14}>
    <path d="M3 8.5a10 10 0 0 1 14 0" opacity={bars >= 3 ? 1 : 0.25} />
    <path d="M5.5 11a6.5 6.5 0 0 1 9 0" opacity={bars >= 2 ? 1 : 0.25} />
    <path d="M8 13.5a3 3 0 0 1 4 0" opacity={bars >= 1 ? 1 : 0.25} />
    <circle cx="10" cy="16" r="0.9" fill="currentColor" />
  </Icon>
);

export const CollapseLeftIcon = () => <Tabler name="chevrons-left" size={14} />;

export const SettingsIcon = () => <Tabler name="settings" />;

/** Funnest brand mark (brand/logo-mark.svg). Colors are fixed on purpose. */
export const FunnestMark = () => (
  <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="#6C4DFF" />
    <path d="M7 13.5C9.5 21.5 17 23.5 23.4 11.2" stroke="#fff" stroke-width="3.2" stroke-linecap="round" />
    <circle cx="24.6" cy="8.6" r="2.9" fill="#FFD43B" />
  </svg>
);

export const LinkIcon = () => <Tabler name="link" />;

export const MaximizeIcon = () => <Tabler name="arrows-maximize" size={16} />;

export const RestoreIcon = () => <Tabler name="arrows-minimize" size={16} />;

/** 비교 종목. */
export const CompareIcon = () => <Tabler name="arrows-diff" />;

export const ReplayIcon = () => <Tabler name="player-skip-back" />;

export const PlayIcon = () => <TablerFilled name="player-play" size={18} />;

export const PauseIcon = () => <TablerFilled name="player-pause" size={18} />;

export const StepIcon = () => <Tabler name="player-skip-forward" size={18} />;

/** Plugin tool icon: SVG markup from DrawingDefinition.icon (whole <svg> or just its children). */
export const SvgIcon = ({ markup }: { markup: string }) =>
  markup.trim().startsWith('<svg') ? (
    <span class="fnc-svg-icon" dangerouslySetInnerHTML={{ __html: markup }} />
  ) : (
    <svg
      width={20}
      height={20}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );

/** Tiny corner triangle on drawing-bar buttons that hold more tools. */
export const CornerIcon = () => (
  <svg width="6" height="6" viewBox="0 0 6 6" aria-hidden="true">
    <path d="M6 0v6H0z" fill="currentColor" />
  </svg>
);

/** 도구 menu. */
export const ToolsIcon = () => <Tabler name="adjustments-horizontal" size={18} />;

export const GripIcon = () => <Tabler name="grip-vertical" />;
/** Several colors (a tool's parts). */
export const PaletteIcon = () => <Tabler name="palette" />;
export const LockIcon = ({ open = false }: { open?: boolean }) => (open ? <Tabler name="lock-open" /> : <Tabler name="lock" />);
export const CrossCursorIcon = () => (
  <Icon>
    <path d="M10 3v14M3 10h14" />
  </Icon>
);
export const DotCursorIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="2.6" fill="currentColor" />
  </Icon>
);
export const DemoCursorIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="6.5" opacity="0.5" />
    <circle cx="10" cy="10" r="2.2" fill="currentColor" />
  </Icon>
);
export const EraserIcon = () => <Tabler name="eraser" />;
/** 연속 그리기: a pencil that keeps going. */
export const KeepDrawingIcon = () => (
  <Icon>
    <path d="M3.5 13.5 11 6l3 3-7.5 7.5H3.5z" />
    <path d="M13 3.5a3.5 3.5 0 0 1 3.5 3.5M15 2l1.5 1.5L15 5" />
  </Icon>
);
export const DrawingsEyeIcon = ({ off = false }: { off?: boolean }) => (off ? <Tabler name="eye-off" /> : <Tabler name="eye" />);
export const CopyIcon = () => <Tabler name="copy" />;
export const TextIcon = () => <Tabler name="letter-t" />;
