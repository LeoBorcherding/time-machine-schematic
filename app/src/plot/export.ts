import { inDesktop, invoke } from "@/lib/platform";
import type { PlotSpec } from "./contract";
import type { Scales } from "./data";
import { drawCanvas, type Prim, toSVG } from "./draw";
import { LIGHT, layout2D, type Theme } from "./layout2d";
import { plotModel } from "./model";
import { toPDF } from "./pdf";
import { defaultNav, type Nav } from "./three/nav";
import { PlotScene, unitBoxRadius } from "./three/scene";
import { homeWindow, type Window2D } from "./view2d";

export interface ExportOptions {
  width: number;
  height: number;
  format: "png" | "svg" | "pdf";
  params?: Record<string, number>;
  t?: number;
  scales?: Scales;
  hidden?: Iterable<number>;
  /** 3D camera; defaults to the PlotView's opening view. */
  nav?: Nav;
  /** 2D window in working space; defaults to the data extent. */
  window?: Window2D;
  theme?: Theme;
  /** Draw the spec title on the figure (default true). */
  title?: boolean;
  /** Pixel ratio for PNG and for the 3D raster (default 2). */
  scale?: number;
  forceWebGL?: boolean;
}

const MIME = { png: "image/png", svg: "image/svg+xml", pdf: "application/pdf" } as const;

/** The figure as a display list: fully vector in 2D; in 3D a raster of the scene under vector labels. */
export async function plotPrims(spec: PlotSpec, o: Omit<ExportOptions, "format">): Promise<Prim[]> {
  const hidden = new Set(o.hidden ?? []);
  const theme = o.theme ?? LIGHT;
  const m = plotModel(spec, { params: o.params, t: o.t, scales: o.scales, hidden });
  const showTitle = o.title !== false;
  if (spec.dims === 2) {
    return layout2D({
      spec,
      series: m.series,
      seriesColor: m.seriesColor,
      axisColor: m.axisColor,
      view: o.window ?? homeWindow(m),
      scales: m.scales,
      width: o.width,
      height: o.height,
      theme,
      hidden,
      title: showTitle,
      legend: true,
      background: true,
    }).prims;
  }
  const s = o.scale ?? 2;
  const top = showTitle ? 30 : 0;
  const w = o.width;
  const h = o.height - top;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * s);
  canvas.height = Math.round(h * s);
  const sc = new PlotScene(canvas, { forceWebGL: o.forceWebGL, theme });
  try {
    await sc.ready;
    sc.setData({
      series: m.series,
      extent: m.extent,
      scales: m.scales,
      colors: m.seriesColor,
      hidden,
      hovered: null,
      dims: 3,
    });
    const nav = o.nav ?? defaultNav(unitBoxRadius, w / h);
    const iw = Math.round(w * s);
    const ih = Math.round(h * s);
    const rgba = await sc.snapshot(nav, iw, ih);
    sc.setSize(w, h, s);
    const labels = sc
      .labels(nav, m.axisColor, m.titles, theme)
      .map((p) => (p.t === "text" ? { ...p, y: p.y + top } : p));
    const prims: Prim[] = [
      { t: "rect", x: 0, y: 0, w: o.width, h: o.height, fill: theme.bg },
      { t: "image", x: 0, y: top, w, h, iw, ih, rgba },
      ...labels,
    ];
    if (showTitle)
      prims.push({
        t: "text",
        x: 16,
        y: 10,
        s: spec.title,
        size: 13,
        weight: 600,
        color: theme.ink,
        baseline: "top",
      });
    return prims;
  } finally {
    sc.dispose();
  }
}

/** Renders a plot off screen to a PNG, SVG or PDF blob (vector for 2D; 3D embeds the scene as a raster). */
export async function exportPlot(spec: PlotSpec, o: ExportOptions): Promise<Blob> {
  const prims = await plotPrims(spec, o);
  if (o.format === "svg") return new Blob([toSVG(prims, o.width, o.height)], { type: MIME.svg });
  if (o.format === "pdf")
    return new Blob([(await toPDF(prims, o.width, o.height)) as BlobPart], { type: MIME.pdf });
  const s = o.scale ?? 2;
  const c = document.createElement("canvas");
  c.width = Math.round(o.width * s);
  c.height = Math.round(o.height * s);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  ctx.scale(s, s);
  drawCanvas(ctx, prims);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), MIME.png));
}

export async function downloadBlob(blob: Blob, name: string) {
  if (inDesktop) {
    await invoke<string>("save_download", {
      name,
      bytes: Array.from(new Uint8Array(await blob.arrayBuffer())),
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
