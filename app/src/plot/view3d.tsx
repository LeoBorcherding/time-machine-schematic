import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Look } from "./contract";
import { drawCanvas } from "./draw";
import { Gizmo } from "./gizmo";
import type { Theme } from "./layout2d";
import type { PlotModel } from "./model";
import {
  defaultNav,
  frame,
  type Nav,
  navKey,
  orbit,
  pan,
  snapView,
  toggleOrtho,
  type ViewName,
  zoomAt,
} from "./three/nav";
import { type Backend, PlotScene, unitBoxRadius } from "./three/scene";

export interface ViewportApi {
  frameAll: () => void;
  toggleOrtho: () => void;
  snap?: (v: ViewName) => void;
  /** Sets the 3D camera without reporting it through onNav (linked views). */
  setNav?: (n: Nav) => void;
  /** Sets the 2D window without reporting it through onWindow (linked views). */
  setWindow?: (w: { x: [number, number]; y: [number, number] }) => void;
}

export function View3D({
  model,
  hidden,
  hovered,
  theme,
  navRef,
  apiRef,
  onNav,
  onBackend,
  forceWebGL,
}: {
  model: PlotModel;
  hidden: Set<number>;
  hovered: number | null;
  theme: Theme;
  navRef: React.RefObject<Nav | null>;
  apiRef?: React.Ref<ViewportApi>;
  onNav?: (n: Nav) => void;
  onBackend?: (b: Backend | "failed") => void;
  forceWebGL?: boolean;
  /** Lighting and material; the Rust engine reads it (this three.js view ignores it for now). */
  look?: Look;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<PlotScene | null>(null);
  const dirty = useRef(true);
  const ready = useRef(false);
  const [nav, setNavState] = useState<Nav>(() => navRef.current ?? defaultNav(unitBoxRadius));
  const live = useRef({ model, theme, hidden, hovered });
  live.current = { model, theme, hidden, hovered };

  const setNav = (n: Nav) => {
    touched.current = true;
    navRef.current = n;
    dirty.current = true;
    setNavState(n);
    onNav?.(n);
  };
  const getNav = () => navRef.current ?? nav;
  const aspect = () => {
    const r = wrap.current;
    return r?.clientHeight ? r.clientWidth / r.clientHeight : 1;
  };
  const touched = useRef(!!navRef.current);
  if (!navRef.current) navRef.current = nav;

  useImperativeHandle(apiRef, () => ({
    frameAll: () => setNav(frame(getNav(), [0, 0, 0], unitBoxRadius, aspect())),
    toggleOrtho: () => setNav(toggleOrtho(getNav())),
    snap: (v) => setNav(snapView(getNav(), v)),
    setNav: (n) => {
      touched.current = true;
      navRef.current = n;
      dirty.current = true;
      setNavState(n);
    },
  }));

  // Renderer lifetime
  // biome-ignore lint/correctness/useExhaustiveDependencies: one renderer per mount
  useEffect(() => {
    if (!canvas.current) return;
    let dead = false;
    let raf = 0;
    const sc = new PlotScene(canvas.current, { forceWebGL, theme: live.current.theme });
    sceneRef.current = sc;
    const resize = () => {
      const r = wrap.current?.getBoundingClientRect();
      if (!r || !overlay.current) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      sc.setSize(r.width, r.height, dpr);
      overlay.current.width = Math.round(r.width * dpr);
      overlay.current.height = Math.round(r.height * dpr);
      if (!touched.current && r.height > 0) {
        const n = getNav();
        navRef.current = { ...n, dist: frame(n, [0, 0, 0], unitBoxRadius, r.width / r.height).dist };
        setNavState(navRef.current);
      }
      dirty.current = true;
    };
    const ro = new ResizeObserver(resize);
    if (wrap.current) ro.observe(wrap.current);
    sc.ready
      .then((b) => {
        if (dead) return;
        ready.current = true;
        onBackend?.(b);
        resize();
        const loop = () => {
          if (dead) return;
          if (dirty.current) {
            dirty.current = false;
            const { model: m, theme: th } = live.current;
            const n = getNav();
            sc.render(n);
            const ctx = overlay.current?.getContext("2d");
            if (ctx && overlay.current) {
              const dpr = overlay.current.width / Math.max(1, wrap.current?.clientWidth ?? 1);
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.clearRect(0, 0, overlay.current.width, overlay.current.height);
              ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
              drawCanvas(
                ctx,
                sc.labels(n, m.axisColor, m.titles, th),
                getComputedStyle(wrap.current!).fontFamily,
              );
            }
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      })
      .catch((e) => {
        console.error("plot renderer failed", e);
        onBackend?.("failed");
      });
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      sc.dispose();
      sceneRef.current = null;
    };
  }, [forceWebGL]);

  // Data
  useEffect(() => {
    const sc = sceneRef.current;
    if (!sc) return;
    const apply = () => {
      sc.setTheme(theme);
      sc.setData({
        series: model.series,
        extent: model.extent,
        scales: model.scales,
        colors: model.seriesColor,
        hidden,
        hovered,
        dims: model.spec.dims,
      });
      dirty.current = true;
    };
    if (ready.current) apply();
    else void sc.ready.then(apply);
  }, [model, hidden, hovered, theme]);

  // Pointer navigation: LMB/MMB/alt-drag orbit, shift-drag pan, ctrl-drag zoom, wheel zoom to cursor.
  const drag = useRef<{ x: number; y: number; mode: "orbit" | "pan" | "zoom"; id: number } | null>(null);
  const idle = useRef(0);
  const [hint, setHint] = useState(false);
  const hintT = useRef(0);
  const coarse = (on: boolean) => {
    sceneRef.current?.setCoarse(on);
    dirty.current = true;
  };
  const settle = () => {
    clearTimeout(idle.current);
    idle.current = window.setTimeout(() => coarse(false), 180);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    wrap.current?.focus({ preventScroll: true });
    (e.target as Element).setPointerCapture(e.pointerId);
    const mode = e.shiftKey ? "pan" : e.ctrlKey || e.metaKey ? "zoom" : "orbit";
    drag.current = { x: e.clientX, y: e.clientY, mode, id: e.pointerId };
    coarse(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    const n = getNav();
    const h = wrap.current?.clientHeight ?? 1;
    if (d.mode === "orbit") setNav(orbit(n, dx, dy));
    else if (d.mode === "pan") setNav(pan(n, dx, dy, h));
    else setNav(zoomAt(n, Math.exp(dy * 0.006), 0, 0, 1));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    settle();
  };

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      // Page scroll passes through until the viewport is clicked (focused); pinch always zooms.
      if (document.activeElement !== el && !e.ctrlKey) {
        setHint(true);
        clearTimeout(hintT.current);
        hintT.current = window.setTimeout(() => setHint(false), 1400);
        return;
      }
      e.preventDefault();
      const n = navRef.current;
      if (!n) return;
      coarse(true);
      settle();
      const r = el.getBoundingClientRect();
      if (e.shiftKey && !e.ctrlKey) {
        setNav(pan(n, -e.deltaX || -e.deltaY, e.shiftKey && e.deltaX ? -e.deltaY : 0, r.height));
        return;
      }
      const k = e.ctrlKey ? 0.012 : e.deltaMode === 1 ? 0.06 : 0.0022;
      const ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ndcY = -(((e.clientY - r.top) / r.height) * 2 - 1);
      setNav(zoomAt(n, Math.exp(e.deltaY * k), ndcX, ndcY, r.width / r.height));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey || e.metaKey) return;
    const r = navKey(getNav(), e.code === "Home" ? "Home" : e.code, e.ctrlKey);
    if (!r) return;
    e.preventDefault();
    e.stopPropagation();
    if (r === "frame") setNav(frame(getNav(), [0, 0, 0], unitBoxRadius, aspect()));
    else setNav(r);
  };

  return (
    <div
      ref={wrap}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a 3D viewport is a pointer + keyboard surface
      tabIndex={0}
      role="application"
      aria-label="3D plot viewport. Drag to orbit, shift-drag to pan, scroll to zoom, numpad 1 3 7 for views, 5 for ortho, period to frame."
      className="relative h-full w-full touch-none overflow-hidden outline-none select-none focus-visible:ring-1 focus-visible:ring-accent/50"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      onAuxClick={(e) => e.preventDefault()}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <canvas ref={overlay} className="pointer-events-none absolute inset-0 h-full w-full" />
      {hint && <WheelHint />}
      <Gizmo
        nav={nav}
        axisColor={model.axisColor}
        onSnap={(v) => setNav(snapView(getNav(), v))}
        onOrbit={(dx, dy) => setNav(orbit(getNav(), dx, dy))}
        onPan={(dx, dy) => setNav(pan(getNav(), dx, dy, wrap.current?.clientHeight ?? 1))}
        onZoom={(dy) => setNav(zoomAt(getNav(), Math.exp(dy * 0.008), 0, 0, 1))}
        onToggleOrtho={() => setNav(toggleOrtho(getNav()))}
        onFrame={() => setNav(frame(getNav(), [0, 0, 0], unitBoxRadius, aspect()))}
        onDragState={(on) => (on ? coarse(true) : settle())}
      />
    </div>
  );
}

export function WheelHint() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
      <span className="rounded-full bg-surface-raised/90 px-2.5 py-1 text-[11px] text-ink-muted shadow-sm backdrop-blur">
        Click the plot, then scroll to zoom (or pinch)
      </span>
    </div>
  );
}
