// The shape of a research plot and the helpers its factories share. Every factory only calls
// Austin's functions through `get`; sampling density, camera and colors are the only choices here.
import type { Param, PlotSpec, Series } from "@/plot/contract";
import type { SourceRef } from "@/symbols/contract";

/** Reads one of his globals: research() in the app, the node vm in tests. */
export type LabGetter = <T = unknown>(name: string) => T;

// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped classic-script objects
export type Any = any;

export interface PlotDef {
  id: string;
  title: string;
  topics: string[];
  source: SourceRef;
  /** Austin's functions called, as written, for the provenance line under the plot. */
  calls: string;
  formulas?: string[];
  params?: Param[];
  /** Heavy factories (crystal solves) are drawn once on demand instead of live. */
  heavy?: boolean;
  axes: PlotSpec["axes"];
  dims?: 2 | 3;
  note?: string;
  /** `p` holds the slider values, keyed by Param.id (always filled from the defaults). */
  /** `t` is the animation clock in seconds (0 for a still). */
  series: (get: LabGetter, p: Any, t: number) => Series[];
  /** Plays on its own: `series` is called again each frame with the clock. */
  animate?: boolean;
  /** Extra classic scripts (beyond the lab set) the factory reads, e.g. assets/sim/lattice-data.js. */
  extraScripts?: string[];
}

export const lin = (a: number, b: number, n: number) =>
  Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
export const log = (a: number, b: number, n: number) =>
  lin(Math.log10(a), Math.log10(b), n).map((e) => 10 ** e);

/** Calls `f` on each x and keeps only finite results (his functions return null where undefined). */
export function line(
  label: string,
  xs: number[],
  f: (x: number) => number | null | undefined,
  extra: Partial<Series> = {},
): Series {
  const x: number[] = [];
  const y: number[] = [];
  for (const v of xs) {
    const r = f(v);
    if (typeof r === "number" && Number.isFinite(r)) {
      x.push(v);
      y.push(r);
    }
  }
  return { kind: "line", label, x, y, ...extra } as Series;
}

/** One result per (reader, key): his heavier setups are built once, not once per frame. */
const memos = new WeakMap<LabGetter, Map<string, unknown>>();
export function memo<T>(get: LabGetter, key: string, make: () => T): T {
  let m = memos.get(get);
  if (!m) {
    m = new Map();
    memos.set(get, m);
  }
  if (!m.has(key)) m.set(key, make());
  return m.get(key) as T;
}

/** A regular nx×ny grid of f(x, y), row-major with x fastest (the engine's surface/heatmap layout). */
export function grid(
  x: [number, number],
  y: [number, number],
  nx: number,
  ny: number,
  f: (x: number, y: number) => number | null | undefined,
): Float32Array {
  const out = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const v = f(x[0] + ((x[1] - x[0]) * i) / (nx - 1), y[0] + ((y[1] - y[0]) * j) / (ny - 1));
      out[j * nx + i] = typeof v === "number" ? v : Number.NaN;
    }
  return out;
}
