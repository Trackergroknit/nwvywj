// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/** @jsxImportSource preact */
import { VOLUME_MA_COLORS, VOLUME_MA_MAX, VOLUME_MA_PERIOD_MAX, type ChartSettings, type VolumeMa } from '@funnest/charts';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { WidgetContext } from '../context.js';
import { stringsOf } from '../i18n.js';
import { SmallCloseIcon } from '../icons.js';
import { ColorPicker } from './color-picker.js';
import { toHex } from './settings-dialog.js';

/** Periods offered when a line is added, the first one not on the chart yet. */
const NEXT_PERIODS = [20, 5, 10, 60, 120];

/** #rrggbb of any color the chart draws with (palette colors can be rgb() or names). */
const hex6 = (c: string) => (/^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7) : toHex(c));

/**
 * 거래량 설정, from the volume pane's ⚙: its moving averages (a period and a color each, up to
 * VOLUME_MA_MAX) and the bars' colors. Changes show on the chart at once; 취소 puts back what was.
 */
export function VolumeSettings({ ctx, Dialog }: { ctx: WidgetContext; Dialog: (p: { title: string; onClose: () => void; children: ComponentChildren }) => JSX.Element }) {
  const t = stringsOf(ctx.store.get());
  const [before] = useState<Pick<ChartSettings, 'volumeMa' | 'volumeUpColor' | 'volumeDownColor'>>(() => {
    const s = ctx.chart.settings;
    return { volumeMa: s.volumeMa, volumeUpColor: s.volumeUpColor, volumeDownColor: s.volumeDownColor };
  });
  const [settings, setSettings] = useState(ctx.chart.settings);
  useEffect(() => ctx.chart.on('settingsChange', setSettings), [ctx.chart]);
  // What's typed in each period box (a box being cleared to type a new number isn't a period yet).
  const [typed, setTyped] = useState<string[]>(() => settings.volumeMa.map((m) => String(m.period)));
  const lines = settings.volumeMa;
  const palette = ctx.chart.paletteInUse;

  const close = () => ctx.store.set({ dialog: null });
  const cancel = () => (ctx.chart.setSettings(before), close());
  const setLines = (next: VolumeMa[]) => ctx.chart.setSettings({ volumeMa: next });
  const colorOf = (m: VolumeMa, i: number) => m.color ?? VOLUME_MA_COLORS[i % VOLUME_MA_COLORS.length]!;

  const add = () => {
    const used = new Set(lines.map((m) => m.period));
    const period = NEXT_PERIODS.find((p) => !used.has(p)) ?? Math.min(VOLUME_MA_PERIOD_MAX, (lines[lines.length - 1]?.period ?? 10) * 2);
    setLines([...lines, { period, color: null }]);
    setTyped([...typed.slice(0, lines.length), String(period)]);
  };
  const remove = (i: number) => {
    setLines(lines.filter((_, j) => j !== i));
    setTyped(typed.filter((_, j) => j !== i));
  };
  const setPeriod = (i: number, text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 3);
    setTyped(typed.map((x, j) => (j === i ? digits : x)));
    const period = Number(digits);
    if (period >= 1) setLines(lines.map((m, j) => (j === i ? { ...m, period: Math.min(VOLUME_MA_PERIOD_MAX, period) } : m)));
  };

  return (
    <Dialog title={t.volumeSettings} onClose={cancel}>
      <form class="fnc-form" onSubmit={(e) => (e.preventDefault(), close())}>
        <div class="fnc-section">{t.volumeMa}</div>
        <div class="fnc-rows">
          {lines.length === 0 && <p class="fnc-hint">{t.volumeMaNone}</p>}
          {lines.map((m, i) => (
            <div class="fnc-row">
              <span class="fnc-row-label">{t.period}</span>
              <input
                class="fnc-input fnc-input-period"
                inputMode="numeric"
                value={typed[i] ?? String(m.period)}
                aria-label={`${t.volumeMa} ${i + 1} ${t.period}`}
                onInput={(e) => setPeriod(i, e.currentTarget.value)}
                onBlur={() => setTyped(typed.map((x, j) => (j === i ? String(lines[i]!.period) : x)))}
              />
              <ColorPicker
                class="fnc-color fnc-color-btn"
                style={{ background: hex6(colorOf(m, i)) }}
                value={hex6(colorOf(m, i))}
                label={`${t.volumeMa} ${i + 1} ${t.color}`}
                t={t}
                onPick={(color) => setLines(lines.map((x, j) => (j === i ? { ...x, color } : x)))}
              />
              <button type="button" class="fnc-ind-btn" aria-label={`${t.volumeMa} ${i + 1} ${t.removePeriod}`} data-tip={t.removePeriod} onClick={() => remove(i)}>
                <SmallCloseIcon />
              </button>
            </div>
          ))}
          {lines.length < VOLUME_MA_MAX && (
            <button type="button" class="fnc-add-row" onClick={add}>
              + {t.addVolumeMa}
            </button>
          )}
        </div>
        <div class="fnc-section">{t.color}</div>
        {(
          [
            ['volumeUpColor', t.settingVolumeUp, palette.volumeUp],
            ['volumeDownColor', t.settingVolumeDown, palette.volumeDown],
          ] as const
        ).map(([key, label, shown]) => (
          <div class="fnc-row">
            <span class="fnc-row-label fnc-row-label-wide">{label}</span>
            <ColorPicker class="fnc-color fnc-color-btn" style={{ background: hex6(shown) }} value={hex6(shown)} label={label} t={t} onPick={(c) => ctx.chart.setSettings({ [key]: c })} />
          </div>
        ))}
        <div class="fnc-form-actions">
          <button type="button" class="fnc-action" onClick={cancel}>
            {t.cancel}
          </button>
          <button type="submit" class="fnc-action fnc-action-primary">
            {t.ok}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
