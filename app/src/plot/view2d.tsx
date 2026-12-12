import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { Extent } from "./data";
import { drawCanvas } from "./draw";
import { type Layout2D, layout2D, pick2D, type Theme } from "./layout2d";
import type { PlotModel } from "./model";
import { formatNumber, mapFrom, mapTo } from "./scale";
import { isGrid } from "./style";
import { type ViewportApi, WheelHint } from "./view3d";

export type Window2D = { x: [number, number]; y: [number, number] };

/** The default 2D window: the data extent, padded unless a grid fills it exactly. */
export function homeWindow(m: Pick<PlotModel, "extent" | "series" | "spec">): Window2D {
  const pad = (r: [number, number], k: number): [number, number] => [
    r[0] - (r[1] - r[0]) * k,
    r[1] + (r[1] - r[0]) * k,
  ];
  const onlyGrids = m.series.length > 0 && m.series.every((s) => isGrid(s) || s.kind === "hline");
  const e: Extent = m.extent;
  return {
    x: m.spec.axes.x.range || onlyGrids ? e.x : pad(e.x, 0.03),
    y: m.spec.axes.y.range || onlyGrids ? e.y : pad(e.y, 0.06),
  };
}

export function View2D({
  model,
  hidden,
  hovered,
  theme,
  windowRef,
  apiRef,
  onHoverSeries,
  onWindow,
}: {
  model: PlotModel;
  hidden: Set<number>;
  hovered: number | null;
  theme: Theme;
  windowRef: React.RefObject<Window2D | null>;
  apiRef?: React.Ref<ViewportApi>;
  onHoverSeries?: (i: number | null) => void;
  /** Called when the user pans or zooms (not when the window follows the data). */
  onWindow?: (w: Window2D) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, dpr: 1 });
  const [win, setWin] = useState<Window2D>(() => windowRef.current ?? homeWindow(model));
  const moved = useRef(false);
  const [hint, setHint] = useState(false);
  const hintT = useRef(0);
  const layout = useRef<Layout2D | null>(null);
  const [cross, setCross] = useState<{ x: number; y: number; snap: ReturnType<typeof pick2D> } | null>(null);

  const put = (w: Window2D, user = true) => {
    windowRef.current = w;
    moved.current = user;
    setWin(w);
    if (user) onWindow?.(w);
  };
  useImperativeHandle(apiRef, () => ({
    frameAll: () => put(homeWindow(model), false),
    toggleOrtho: () => {},
    setWindow: (w) => {
      windowRef.current = w;
      moved.current = true;
      setWin(w);
    },
  }));

  // Follow the data until the user pans or zooms.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the extent moves
  useEffect(() => {
    if (!moved.current) put(homeWindow(model), false);
  }, [model.extent]);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height, dpr: Math.min(2, window.devicePixelRatio || 1) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !size.w) return;
    c.width = Math.round(size.w * size.dpr);
    c.height = Math.round(size.h * size.dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const l = layout2D({
      spec: model.spec,
      series: model.series,
      seriesColor: model.seriesColor,
      axisColor: model.axisColor,
      view: win,
      scales: model.scales,
      width: size.w,
      height: size.h,
      theme,
      hidden,
      hovered,
      legend: true,
    });
    layout.current = l;
    ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    drawCanvas(ctx, l.prims, getComputedStyle(c).fontFamily);
  }, [model, win, size, theme, hidden, hovered]);

  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const toWorking = (px: number, py: number) => {
    const l = layout.current!;
    return {
      x: l.xm.d0 + ((px - l.xm.r0) / (l.xm.r1 - l.xm.r0)) * (l.xm.d1 - l.xm.d0),
      y: l.ym.d0 + ((py - l.ym.r0) / (l.ym.r1 - l.ym.r0)) * (l.ym.d1 - l.ym.d0),
    };
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!layout.current) return;
      if (document.activeElement !== el && !e.ctrlKey) {
        setHint(true);
        clearTimeout(hintT.current);
        hintT.current = window.setTimeout(() => setHint(false), 1400);
        return;
      }
      e.preventDefault();
      const w = windowRef.current ?? win;
      if (e.shiftKey && !e.ctrlKey) {
        const l = layout.current;
        const kx = (w.x[1] - w.x[0]) / l.rect.w;
        const ky = (w.y[1] - w.y[0]) / l.rect.h;
        const dx = e.deltaX || e.deltaY;
        put({
          x: [w.x[0] + dx * kx, w.x[1] + dx * kx],
          y: [w.y[0] - (e.deltaX ? e.deltaY : 0) * ky, w.y[1] - (e.deltaX ? e.deltaY : 0) * ky],
        });
        return;
      }
      const [px, py] = local(e);
      const c = toWorking(px, py);
      const k = Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : e.deltaMode === 1 ? 0.06 : 0.0022));
      const zx = !e.altKey;
      const zy = true;
      put({
        x: zx ? [c.x + (w.x[0] - c.x) * k, c.x + (w.x[1] - c.x) * k] : w.x,
        y: zy ? [c.y + (w.y[0] - c.y) * k, c.y + (w.y[1] - c.y) * k] : w.y,
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    wrap.current?.focus({ preventScroll: true });
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const l = layout.current;
    if (!l) return;
    const d = drag.current;
    if (d && d.id === e.pointerId) {
      const w = windowRef.current ?? win;
      const kx = (w.x[1] - w.x[0]) / l.rect.w;
      const ky = (w.y[1] - w.y[0]) / l.rect.h;
      const dx = (e.clientX - d.x) * kx;
      const dy = (e.clientY - d.y) * ky;
      d.x = e.clientX;
      d.y = e.clientY;
      put({ x: [w.x[0] - dx, w.x[1] - dx], y: [w.y[0] + dy, w.y[1] + dy] });
    }
    const [px, py] = local(e);
    const inside = px >= l.rect.x && px <= l.rect.x + l.rect.w && py >= l.rect.y && py <= l.rect.y + l.rect.h;
    if (!inside) {
      if (cross) setCross(null);
      return;
    }
    const snap = pick2D(l, model.series, hidden, px, py);
    setCross({ x: px, y: py, snap });
    onHoverSeries?.(snap?.series ?? null);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const l = layout.current;
  let readout: React.ReactNode = null;
  if (cross && l) {
    const sx = cross.snap ? cross.snap.x : mapFrom(l.xm, cross.x);
    const sy = cross.snap ? cross.snap.y : mapFrom(l.ym, cross.y);
    const xs = (l.xm.d1 - l.xm.d0) / l.rect.w;
    const ys = (l.ym.d1 - l.ym.d0) / l.rect.h;
    const fmt = (v: number, step: number, log?: string) =>
      formatNumber(v, log === "log" ? Math.abs(v) * step * 2.3 : step);
    readout = (
      <div className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 rounded-md bg-surface-raised/90 px-2 py-1 font-mono text-[11px] text-ink shadow-sm backdrop-blur">
        {cross.snap && (
          <span
            className="mr-2 font-sans font-medium"
            style={{ color: model.seriesColor[cross.snap.series] }}
          >
            {model.series[cross.snap.series]?.label}
          </span>
        )}
        <span style={{ color: model.axisColor.x }}>{model.spec.axes.x.label}</span> ={" "}
        {fmt(sx, xs, model.scales.x)}
        <span className="mx-1.5 text-ink-muted">·</span>
        <span style={{ color: model.axisColor.y }}>{model.spec.axes.y.label}</span> ={" "}
        {fmt(sy, ys, model.scales.y)}
      </div>
    );
  }
  const snapPx =
    cross?.snap && l ? { x: mapTo2(l, "x", cross.snap.x), y: mapTo2(l, "y", cross.snap.y) } : null;

  return (
    <div
      ref={wrap}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a plot viewport is a pointer + keyboard surface
      tabIndex={0}
      role="application"
      aria-label="2D plot. Drag to pan, scroll to zoom at the cursor, alt-scroll zooms y only, period or Home resets."
      className="relative h-full w-full cursor-crosshair touch-none overflow-hidden outline-none select-none focus-visible:ring-1 focus-visible:ring-accent/50"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        setCross(null);
        onHoverSeries?.(null);
      }}
      onKeyDown={(e) => {
        if (e.code === "Home" || e.code === "Period" || e.code === "NumpadDecimal") {
          e.preventDefault();
          put(homeWindow(model), false);
        }
      }}
      onDoubleClick={() => put(homeWindow(model), false)}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      {cross && l && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <line
            x1={l.rect.x}
            x2={l.rect.x + l.rect.w}
            y1={snapPx?.y ?? cross.y}
            y2={snapPx?.y ?? cross.y}
            stroke="currentColor"
            className="text-ink-muted"
            strokeWidth={0.75}
            strokeDasharray="3 3"
          />
          <line
            y1={l.rect.y}
            y2={l.rect.y + l.rect.h}
            x1={snapPx?.x ?? cross.x}
            x2={snapPx?.x ?? cross.x}
            stroke="currentColor"
            className="text-ink-muted"
            strokeWidth={0.75}
            strokeDasharray="3 3"
          />
          {snapPx && (
            <circle
              cx={snapPx.x}
              cy={snapPx.y}
              r={5}
              fill="none"
              stroke={model.seriesColor[cross.snap!.series]}
              strokeWidth={2}
            />
          )}
        </svg>
      )}
      {readout}
      {hint && <WheelHint />}
    </div>
  );
}

function mapTo2(l: Layout2D, k: "x" | "y", v: number) {
  return mapTo(k === "x" ? l.xm : l.ym, v);
}
