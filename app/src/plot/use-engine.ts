import { useEffect, useRef, useState } from "react";
import { type Backend, PlotEngine } from "./engine";
import { renderDpr, useQuality } from "./quality";

/** Smoothed frame timing of the plot drawn most recently (ms). */
export const perf = { frame: 0, draw: 0, build: 0, last: 0 };

export interface ViewSize {
  w: number;
  h: number;
  dpr: number;
}

/**
 * One Rust engine per viewport: created on mount, resized with its wrapper, drawn on demand
 * (`touch()`), and parked while scrolled out of view so a page full of plots stays cheap.
 */
export function useEngine(o: {
  wrap: React.RefObject<HTMLElement | null>;
  canvas: React.RefObject<HTMLCanvasElement | null>;
  forceWebGL?: boolean;
  onBackend?: (b: Backend | "failed") => void;
  /** The engine exists and has its size; restore saved view state here. */
  onReady?: (e: PlotEngine) => void;
  /** After each drawn frame: read the view back, draw labels. */
  onFrame?: (e: PlotEngine, size: ViewSize) => void;
}) {
  const engine = useRef<PlotEngine | null>(null);
  const dirty = useRef(true);
  const [ready, setReady] = useState(0);
  const cb = useRef(o);
  cb.current = o;

  // biome-ignore lint/correctness/useExhaustiveDependencies: one engine per mount and backend
  useEffect(() => {
    const wrap = o.wrap.current;
    const canvas = o.canvas.current;
    if (!wrap || !canvas) return;
    let dead = false;
    let raf = 0;
    let eng: PlotEngine | null = null;
    let visible = true;
    const size: ViewSize = { w: 0, h: 0, dpr: 1 };

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      if (!eng || r.width < 1 || r.height < 1) return;
      size.w = r.width;
      size.h = r.height;
      size.dpr = renderDpr(useQuality.getState());
      eng.resize(size.w, size.h, size.dpr);
      dirty.current = true;
    };
    const loop = () => {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      if (!eng || !visible || !size.w) return;
      const moving = eng.wasm.tick(performance.now());
      if (!dirty.current && !moving) return;
      dirty.current = false;
      try {
        const a = performance.now();
        eng.render();
        cb.current.onFrame?.(eng, size);
        const b = performance.now();
        // Rolling frame stats for the header readout: time between drawn frames, and our own draw cost.
        if (perf.last) perf.frame += ((b - perf.last > 250 ? perf.frame : b - perf.last) - perf.frame) * 0.1;
        perf.draw += (b - a - perf.draw) * 0.1;
        perf.last = b;
      } catch (e) {
        console.error("plot engine: frame failed", e);
      }
    };
    const applyQuality = () => {
      const q = useQuality.getState();
      eng?.wasm.set_quality(q.aa, q.lineWidth, q.lineGlow);
      resize();
    };
    const unsubQuality = useQuality.subscribe(applyQuality);
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              visible = entry?.isIntersecting ?? true;
              if (visible) dirty.current = true;
              else eng?.wasm.suspend();
            },
            { rootMargin: "200px" },
          );
    io?.observe(wrap);

    PlotEngine.create(canvas, { forceWebGL: o.forceWebGL })
      .then((e) => {
        if (dead) {
          e.dispose();
          return;
        }
        eng = e;
        engine.current = e;
        cb.current.onBackend?.(e.backend);
        applyQuality();
        cb.current.onReady?.(e);
        setReady((n) => n + 1);
        loop();
      })
      .catch((e) => {
        if (dead) return;
        console.error("plot engine failed to start", e);
        cb.current.onBackend?.("failed");
      });

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      unsubQuality();
      ro.disconnect();
      io?.disconnect();
      engine.current = null;
      eng?.dispose();
    };
  }, [o.forceWebGL]);

  return {
    engine,
    /** Ask for a redraw on the next animation frame. */
    touch: () => {
      dirty.current = true;
    },
    /** Counts engine starts, so effects can re-send state to a new engine. */
    ready,
  };
}
