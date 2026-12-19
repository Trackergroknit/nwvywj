// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
/**
 * 리플레이 시작 날짜 — designbookmark.com/motion/date-range, rebuilt for the chart (plain DOM, the
 * same springs as its tokens.css: fade 420/32, soft 260/24, the month push 420/41).
 *
 * Nothing sweeps. Tapping a day opens a dot on it (the start); tapping a later day — or dragging
 * to it — fades a band in from the start to there and opens the end's dot (the end is optional:
 * replay stops by itself there). While choosing, a light band follows the pointer at once. Tapping
 * the start again clears. Each mark has one fade value eased out over FADE seconds, the same way
 * in and out; day text turns with the band; a dot carries its own number, so the switch is exactly
 * where it covers. Months slide sideways (‹ ›), years too (« »), and the grid's height follows the
 * month's rows. Texts (the month, the sentence under the grid, the day count) roll.
 *
 * Days are whole UTC days (the chart's bars are UTC); days after today can't be picked.
 */

type Spring = { x: number; v: number; t: number; k: number; c: number };
const reduce = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const S = (x: number, k: number, c: number): Spring => ({ x, v: 0, t: x, k, c: reduce() ? 2 * Math.sqrt(k) : c });
const step = (s: Spring, dt: number) => {
  const a = -s.k * (s.x - s.t) - s.c * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const f2 = (n: number) => n.toFixed(2);

/** tokens.css: --spring-fade, --spring-soft; the month push of the original. */
const FADE_SPRING: [number, number] = [420, 32];
const SOFT: [number, number] = [260, 24];
const PUSH: [number, number] = [420, 41];
const FADE = 0.19;
const PREVIEW = 0.5;
const CAP = 18;
const CH = 40;
const R = 18;
const DAY = 86_400_000;

export interface ReplayRangeText {
  /** "2026년 3월" for a month. */
  month(y: number, m: number): string;
  /** "3월 11일" for a day (index from 1970-01-01, UTC). */
  day(d: number): string;
  /** Short weekday names, Sunday first. */
  weekdays: string[];
  /** The sentence under the grid. */
  pickStart: string;
  startOnly(start: string): string;
  range(start: string, end: string): string;
  /** The chip: how many days the range has. */
  days(n: number): string;
  prevMonth: string;
  nextMonth: string;
  prevYear: string;
  nextYear: string;
  grid: string;
}

export interface ReplayRange {
  destroy(): void;
}

/** Mounts the picker into `root`; `onChange` gets the start and end (UTC ms of the days, or null). */
export function mountReplayRange(root: HTMLElement, opts: { text: ReplayRangeText; at: number; onChange(start: number | null, end: number | null): void }): ReplayRange {
  const { text } = opts;
  const TODAY = Math.floor(Date.now() / DAY);
  const el = (tag: string, cls: string, parent: HTMLElement = root) => {
    const e = parent.appendChild(document.createElement(tag));
    e.className = cls;
    return e;
  };
  let clock = 0;
  const out = (u: number) => 1 - Math.pow(1 - u, 3);
  const inn = (u: number) => u * u * u;
  type Fade = { from: number; to: number; t0: number };
  const F = (v = 0): Fade => ({ from: v, to: v, t0: -1e3 });
  const val = (f: Fade) => {
    const u = reduce() ? 1 : clamp((clock - f.t0) / FADE, 0, 1);
    return f.from + (f.to - f.from) * (f.to >= f.from ? out(u) : inn(u));
  };
  const fadeTo = (f: Fade, to: number) => {
    if (f.to === to) return;
    f.from = val(f);
    f.to = to;
    f.t0 = clock;
  };
  const snap = (f: Fade, v: number) => {
    f.from = f.to = v;
    f.t0 = -1e3;
  };
  const done = (f: Fade) => clock - f.t0 >= FADE;
  root.style.setProperty('--fnc-rd-fade', `${FADE}s`);

  // Text that rolls up (or down) to a new one; a new text mid-roll replaces the incoming one.
  function roller(host: HTMLElement) {
    const a = host.appendChild(document.createElement('span'));
    const b = host.appendChild(document.createElement('span'));
    const P = S(0, ...FADE_SPRING);
    let cur = a;
    let old = b;
    let dir = 1;
    return {
      set(t: string, d = 1) {
        if (cur.textContent === t) return;
        if (P.x > 0.02 && cur.textContent) {
          cur.textContent = t;
          return;
        }
        dir = d;
        old.textContent = t;
        [cur, old] = [old, cur];
        P.x = 1;
        P.v = 0;
        P.t = 0;
      },
      put(t: string) {
        cur.textContent = t;
        old.textContent = '';
        P.x = P.t = P.v = 0;
      },
      frame: (dt: number) => step(P, dt),
      render() {
        const p = clamp(P.x, 0, 1);
        cur.style.transform = `translateY(${f2(p * 100 * dir)}%)`;
        cur.style.opacity = (1 - p).toFixed(3);
        cur.style.filter = `blur(${f2(p * 2)}px)`;
        cur.style.visibility = 'visible';
        old.style.transform = `translateY(${f2((p - 1) * 100 * dir)}%)`;
        old.style.opacity = p.toFixed(3);
        old.style.filter = `blur(${f2((1 - p) * 2)}px)`;
        old.style.visibility = p < 0.002 ? 'hidden' : 'visible';
      },
    };
  }

  // ── The card ──
  const head = el('div', 'fnc-rd-head');
  const titleEl = el('span', 'fnc-rd-title fnc-rd-roll', head);
  const nav = el('div', 'fnc-rd-nav', head);
  const arrow = (label: string, path: string) => {
    const b = el('button', 'fnc-rd-arrow', nav) as HTMLButtonElement;
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.dataset.tip = label;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    return b;
  };
  const prevYear = arrow(text.prevYear, 'M12.5 6l-6 6 6 6M18.5 6l-6 6 6 6');
  const prev = arrow(text.prevMonth, 'M14.5 6l-6 6 6 6');
  const next = arrow(text.nextMonth, 'M9.5 6l6 6-6 6');
  const nextYear = arrow(text.nextYear, 'M5.5 6l6 6-6 6M11.5 6l6 6-6 6');
  const week = el('div', 'fnc-rd-week');
  for (const w of text.weekdays) el('span', '', week).textContent = w;
  const view = el('div', 'fnc-rd-view');
  view.setAttribute('role', 'grid');
  view.setAttribute('aria-label', text.grid);
  const foot = el('div', 'fnc-rd-foot');
  const sumEl = el('span', 'fnc-rd-sum fnc-rd-roll', foot);
  const chip = el('span', 'fnc-rd-chip', foot);
  const nightsEl = el('span', 'fnc-rd-roll', chip);
  const sr = el('p', 'fnc-rd-sr');
  sr.setAttribute('role', 'status');
  const title = roller(titleEl);
  const sum = roller(sumEl);
  const nights = roller(nightsEl);

  // A month: its first day's index, length, and the weekday it starts on (Sunday first).
  type Month = { y: number; m: number; first: number; len: number; offset: number };
  const monthOf = (y: number, m: number): Month => {
    const d0 = Date.UTC(y, m, 1);
    const n = new Date(d0);
    return { y: n.getUTCFullYear(), m: n.getUTCMonth(), first: Math.round(d0 / DAY), len: new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 0)).getUTCDate(), offset: n.getUTCDay() };
  };
  const todayDate = new Date(TODAY * DAY);
  const atDate = new Date(Math.min(opts.at, TODAY * DAY));
  let cur = monthOf(atDate.getUTCFullYear(), atDate.getUTCMonth());
  const rowsOf = (M: Month) => Math.ceil((M.offset + M.len) / 7);

  // State: a = start, b = end, hover = preview end; marks = what's drawn.
  let a: number | null = null;
  let b: number | null = null;
  let hover: number | null = null;
  let mode: 'idle' | 'end' | 'done' = 'idle';
  let drag = false;
  type Band = { a: number; b: number; f: Fade; live: boolean };
  type Dot = { d: number; f: Fade; role: 'a' | 'b' | null };
  const bands: Band[] = [];
  const dots: Dot[] = [];
  const H = S(rowsOf(cur) * CH, ...SOFT);
  const CHIP = F(0);
  type Shown = { M: Month; el: HTMLElement; rows: number; bl: HTMLElement; dl: HTMLElement; bandEls: HTMLElement[][]; dotEls: HTMLElement[]; cells: { e: HTMLElement; d: number; col: number; row: number }[]; X: Spring; A: Spring };
  const live: Shown[] = [];
  let active: Shown;
  const timers: { t: number; fn(): void }[] = [];
  const after = (sec: number, fn: () => void) => timers.push({ t: sec, fn });

  const band = () => bands.find((x) => x.live);
  const killBand = () => {
    const x = band();
    if (x) {
      x.live = false;
      fadeTo(x.f, 0);
    }
  };
  function setPreview(e: number | null) {
    let x = band();
    if (a === null || e === null || e <= a) {
      if (x && x.f.to !== 1) {
        x.live = false;
        snap(x.f, 0);
      }
      return;
    }
    if (!x) {
      x = { a, b: e, f: F(0), live: true };
      bands.push(x);
    }
    x.a = a;
    x.b = e;
    snap(x.f, PREVIEW);
  }
  function commitBand() {
    if (a === null || b === null) return;
    let x = band();
    if (!x) {
      x = { a, b, f: F(0), live: true };
      bands.push(x);
    }
    x.a = a;
    x.b = b;
    fadeTo(x.f, 1);
  }
  function setDot(role: 'a' | 'b', d: number | null) {
    const m = dots.find((x) => x.role === role);
    if (m && m.d === d) {
      fadeTo(m.f, 1);
      return;
    }
    if (m) {
      m.role = null;
      fadeTo(m.f, 0);
    }
    if (d === null) return;
    // The same day fading out comes back from where it is: never two circles on one day.
    let n = dots.find((x) => x.role === null && x.d === d);
    if (!n) {
      n = { d, f: F(0), role };
      dots.push(n);
    }
    n.role = role;
    fadeTo(n.f, 1);
  }

  function texts() {
    if (a === null) sum.set(text.pickStart);
    else if (b === null) sum.set(text.startOnly(text.day(a)));
    else sum.set(text.range(text.day(a), text.day(b)));
    // The chip rolls its number only while it shows; hidden, it takes the new text before fading in.
    if (a !== null && b !== null) {
      const t = text.days(b - a + 1);
      if (val(CHIP) < 0.02) nights.put(t);
      else nights.set(t);
      fadeTo(CHIP, 1);
    } else fadeTo(CHIP, 0);
    paint();
    opts.onChange(a === null ? null : a * DAY, b === null ? null : b * DAY);
  }

  function build(M: Month): Shown {
    const host = el('div', 'fnc-rd-month', view);
    const rows = rowsOf(M);
    const bl = el('div', 'fnc-rd-layer', host);
    const cells = Array.from({ length: M.len }, (_, k) => {
      const e = el('div', 'fnc-rd-day', host);
      e.textContent = String(k + 1);
      const d = M.first + k;
      e.setAttribute('role', 'gridcell');
      e.setAttribute('aria-label', text.day(d));
      if (d > TODAY) e.classList.add('is-future');
      if (d === TODAY) e.classList.add('is-today');
      return { e, d, col: (M.offset + k) % 7, row: Math.floor((M.offset + k) / 7) };
    });
    const dl = el('div', 'fnc-rd-layer', host);
    return { M, el: host, rows, bl, dl, bandEls: [], dotEls: [], cells, X: S(0, ...PUSH), A: S(1, ...PUSH) };
  }
  const cw = () => view.clientWidth / 7;
  const place = (o: Shown) => {
    const w = cw();
    o.cells.forEach((c) => {
      c.e.style.width = `${f2(w)}px`;
      c.e.style.transform = `translate(${f2(c.col * w)}px,${c.row * CH}px)`;
    });
  };
  const track = (o: Shown, d: number) => (o.M.offset + d - o.M.first) * cw() + cw() / 2;
  function paint() {
    const x = band();
    const on = !!x && x.f.to === 1;
    live.forEach((o) => o.cells.forEach((c) => c.e.classList.toggle('is-in', on && c.d >= x!.a && c.d <= x!.b)));
  }
  const canGo = (M: Month) => M.first <= TODAY;
  function navState() {
    const nm = monthOf(cur.y, cur.m + 1);
    const ny = monthOf(cur.y + 1, cur.m);
    next.disabled = !canGo(nm);
    nextYear.disabled = !canGo(ny) && !canGo(nm);
  }
  function go(y: number, m: number, dir: number) {
    let M = monthOf(y, m);
    // A year on past today: today's month.
    if (!canGo(M)) M = monthOf(todayDate.getUTCFullYear(), todayDate.getUTCMonth());
    if (M.first === cur.first) return;
    const old = active;
    const W = view.clientWidth;
    old.X.t = -dir * W;
    old.A.t = 0;
    after(0.9, () => {
      old.el.remove();
      live.splice(live.indexOf(old), 1);
    });
    cur = M;
    active = build(M);
    live.push(active);
    place(active);
    paint();
    active.X.x = old.X.x + dir * W;
    active.X.t = 0;
    active.X.v = old.X.v;
    active.A.x = 0.4;
    active.A.t = 1;
    active.A.v = 0;
    H.t = rowsOf(M) * CH;
    title.set(text.month(M.y, M.m), dir);
    navState();
  }
  prev.onclick = () => go(cur.y, cur.m - 1, -1);
  next.onclick = () => go(cur.y, cur.m + 1, 1);
  prevYear.onclick = () => go(cur.y - 1, cur.m, -1);
  nextYear.onclick = () => go(cur.y + 1, cur.m, 1);

  // Input: tap the start then the end, or drag; tap the start again to clear.
  const dayAt = (e: PointerEvent) => {
    const r = view.getBoundingClientRect();
    const w = cw();
    const col = Math.floor((e.clientX - r.left - active.X.x) / w);
    const row = Math.floor((e.clientY - r.top) / CH);
    const c = active.cells.find((x) => x.col === col && x.row === row);
    return c && c.d <= TODAY ? c.d : null;
  };
  function clear() {
    killBand();
    setDot('a', null);
    setDot('b', null);
    a = b = hover = null;
    mode = 'idle';
    drag = false;
    texts();
  }
  function commit(d: number) {
    b = d;
    hover = null;
    mode = 'done';
    drag = false;
    commitBand();
    setDot('b', b);
    texts();
    if (a !== null) sr.textContent = text.range(text.day(a), text.day(b));
  }
  function down(d: number | null) {
    if (d === null) return;
    if (mode !== 'idle' && d === a) {
      clear();
      return;
    }
    if (mode === 'end' && a !== null && d > a) {
      commit(d);
      return;
    }
    killBand();
    setDot('b', null);
    a = d;
    b = null;
    hover = null;
    mode = 'end';
    drag = true;
    setDot('a', a);
    texts();
    sr.textContent = text.startOnly(text.day(a));
  }
  function move(d: number | null) {
    if (mode !== 'end' || d === hover) return;
    hover = d;
    setPreview(d);
  }
  function up() {
    if (!drag) return;
    drag = false;
    if (mode === 'end' && a !== null && hover !== null && hover > a) commit(hover);
  }
  view.addEventListener('pointerdown', (e) => {
    view.setPointerCapture(e.pointerId);
    down(dayAt(e));
  });
  view.addEventListener('pointermove', (e) => {
    if (!drag && !(e.pointerType === 'mouse' && mode === 'end')) return;
    move(dayAt(e));
  });
  view.addEventListener('pointerleave', (e) => {
    if (!drag && e.pointerType === 'mouse' && mode === 'end') move(null);
  });
  view.addEventListener('pointerup', up);
  view.addEventListener('pointercancel', up);

  active = build(cur);
  live.push(active);
  title.put(text.month(cur.y, cur.m));
  navState();
  texts();
  const ro = new ResizeObserver(() => live.forEach(place));
  ro.observe(view);
  place(active);

  function frame(dt: number) {
    clock += dt;
    for (let i = timers.length - 1; i >= 0; i--) if ((timers[i]!.t -= dt) <= 0) timers.splice(i, 1)[0]!.fn();
    step(H, dt);
    title.frame(dt);
    sum.frame(dt);
    nights.frame(dt);
    live.forEach((o) => {
      step(o.X, dt);
      step(o.A, dt);
    });
    for (let i = bands.length - 1; i >= 0; i--) if (!bands[i]!.live && done(bands[i]!.f) && val(bands[i]!.f) < 0.001) bands.splice(i, 1);
    for (let i = dots.length - 1; i >= 0; i--) if (dots[i]!.role === null && done(dots[i]!.f)) dots.splice(i, 1);
  }
  function render() {
    view.style.height = `${f2(H.x)}px`;
    const cp = val(CHIP);
    chip.style.opacity = cp.toFixed(3);
    chip.style.transform = `scale(${f2(0.9 + 0.1 * cp)})`;
    title.render();
    sum.render();
    nights.render();
    const w = cw();
    const rowLen = 7 * w;
    live.forEach((o) => {
      o.el.style.transform = `translateX(${f2(o.X.x)}px)`;
      o.el.style.opacity = clamp(o.A.x, 0, 1).toFixed(3);
      const m0 = o.M.offset * w;
      const m1 = (o.M.offset + o.M.len) * w;
      // Bands: one element per row, cut to this month's days.
      bands.forEach((x, i) => {
        const els = (o.bandEls[i] ??= Array.from({ length: o.rows }, () => el('span', 'fnc-rd-band', o.bl)));
        const al = val(x.f);
        const sy = 0.9 + 0.1 * clamp(al / PREVIEW, 0, 1);
        const lo0 = track(o, x.a) - CAP;
        const hi0 = track(o, x.b) + CAP;
        const lo = Math.max(lo0, m0);
        const hi = Math.min(hi0, m1);
        els.forEach((e, r) => {
          const r0 = r * rowLen;
          const l = Math.max(lo, r0 + 2);
          const rr = Math.min(hi, r0 + rowLen - 2);
          if (al < 0.002 || rr - l < 1) {
            e.style.opacity = '0';
            return;
          }
          e.style.opacity = al.toFixed(3);
          e.style.width = `${f2(rr - l)}px`;
          e.style.transform = `translate(${f2(l - r0)}px,${r * CH + 2}px) scaleY(${sy.toFixed(4)})`;
          const capL = l === lo0 ? CAP : 8;
          const capR = rr === hi0 ? CAP : 8;
          e.style.borderRadius = `${capL}px ${capR}px ${capR}px ${capL}px`;
        });
      });
      for (let i = bands.length; i < o.bandEls.length; i++) o.bandEls[i]!.forEach((e) => (e.style.opacity = '0'));
      // Dots: a circle that opens from its centre and carries its own number.
      dots.forEach((x, i) => {
        const e = (o.dotEls[i] ??= el('span', 'fnc-rd-dot', o.dl));
        e.classList.toggle('is-today', x.d === TODAY);
        const p = val(x.f);
        const k = x.d - o.M.first;
        if (p < 0.002 || k < 0 || k >= o.M.len) {
          e.style.visibility = 'hidden';
          return;
        }
        const n = String(k + 1);
        if (e.textContent !== n) e.textContent = n;
        const x0 = track(o, x.d);
        const row = Math.floor(x0 / rowLen);
        e.style.visibility = 'visible';
        e.style.transform = `translate(${f2(x0 - row * rowLen)}px,${row * CH + CH / 2}px)`;
        e.style.clipPath = `circle(${f2(R * p)}px at 50% 50%)`;
      });
      for (let i = dots.length; i < o.dotEls.length; i++) o.dotEls[i]!.style.visibility = 'hidden';
    });
  }

  // One rAF loop while it's open (4 sub-steps a frame, as motion.js).
  let last = performance.now();
  let raf = requestAnimationFrame(function loop(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    for (let k = 0; k < 4; k++) frame(dt / 4);
    render();
    raf = requestAnimationFrame(loop);
  });
  return {
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      root.textContent = '';
    },
  };
}
