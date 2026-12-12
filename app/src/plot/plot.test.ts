import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BAD, PALETTE } from "@/symbols/contract";
import type { PlotSpec } from "./contract";
import { computeExtent, parsePlot, revivePlotJSON, serializePlot, toPlotJSON, withAxisRange } from "./data";
import { toSVG } from "./draw";
import { LIGHT, layout2D } from "./layout2d";
import { plotModel } from "./model";
import { toPDF } from "./pdf";
import { formatNumber, ticks } from "./scale";
import { getPlot, listPlots, savePlot } from "./store";
import { seriesColors } from "./style";
import { basis, defaultNav, eye, frame, navKey, orbit, pan, snapView, viewLabel, zoomAt } from "./three/nav";

const close = (a: number[], b: number[], eps = 1e-9) => {
  for (const [i, v] of a.entries()) expect(v).toBeCloseTo(b[i]!, -Math.log10(eps));
};

describe("navigation", () => {
  it("numpad 1/3/7 look from -Y, +X, +Z and go ortho (auto perspective)", () => {
    const n = defaultNav();
    const f = navKey(n, "Numpad1", false);
    expect(f).not.toBe("frame");
    if (f === "frame" || !f) throw new Error();
    close(eye({ ...f, target: [0, 0, 0], dist: 1 }), [0, -1, 0]);
    expect(f.ortho).toBe(true);
    expect(viewLabel(f)).toBe("Front Orthographic");
    const r = navKey(n, "Numpad3", false) as ReturnType<typeof snapView>;
    close(eye({ ...r, dist: 1 }), [1, 0, 0]);
    const t = navKey(n, "Numpad7", false) as ReturnType<typeof snapView>;
    close(eye({ ...t, dist: 1 }), [0, 0, 1]);
    // Top view: screen right is +X and screen up is +Y, as in Blender.
    close(basis(t).right, [1, 0, 0]);
    close(basis(t).up, [0, 1, 0]);
    const back = navKey(n, "Numpad1", true) as ReturnType<typeof snapView>;
    close(eye({ ...back, dist: 1 }), [0, 1, 0]);
    expect(navKey(n, "Digit7", false)).toBeTruthy();
    expect(navKey(n, "Period", false)).toBe("frame");
  });

  it("orbiting out of an auto-ortho view returns to perspective; 5 toggles", () => {
    const top = snapView(defaultNav(), "top");
    expect(orbit(top, 10, 0).ortho).toBe(false);
    const p = navKey(defaultNav(), "Numpad5", false) as ReturnType<typeof snapView>;
    expect(p.ortho).toBe(true);
    expect(orbit(p, 10, 0).ortho).toBe(true);
  });

  it("zoom keeps the point under the cursor fixed", () => {
    const n = { ...defaultNav(), target: [0.3, -0.2, 0.1] as [number, number, number] };
    const aspect = 1.5;
    const ndc: [number, number] = [0.4, -0.3];
    const point = (m: typeof n) => {
      const hh = Math.tan(((35 / 2) * Math.PI) / 180) * m.dist;
      const { right, up } = basis(m);
      return [0, 1, 2].map((i) => m.target[i]! + right[i]! * ndc[0] * hh * aspect + up[i]! * ndc[1] * hh);
    };
    const z = zoomAt(n, 0.5, ndc[0], ndc[1], aspect);
    expect(z.dist).toBeCloseTo(n.dist * 0.5);
    close(point(z), point(n), 1e-6);
  });

  it("pan moves the target in the view plane and frame fits narrow viewports", () => {
    const n = defaultNav();
    const p = pan(n, 100, 0, 500);
    const d = p.target.map((v, i) => v - n.target[i]!);
    const { back } = basis(n);
    expect(d[0]! * back[0] + d[1]! * back[1] + d[2]! * back[2]).toBeCloseTo(0);
    expect(frame(n, [0, 0, 0], 1, 0.5).dist).toBeGreaterThan(frame(n, [0, 0, 0], 1, 1.5).dist);
  });
});

describe("ticks and numbers", () => {
  it("nice linear ticks", () => {
    expect(ticks(0, 10, "linear", 5).map((t) => t.value)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticks(-0.3, 0.3, "linear", 6).map((t) => t.label)).toEqual([
      "-0.3",
      "-0.2",
      "-0.1",
      "0",
      "0.1",
      "0.2",
      "0.3",
    ]);
  });
  it("log decades with superscript exponents and minors", () => {
    const t = ticks(-2, 3, "log");
    const major = t.filter((k) => !k.minor);
    expect(major.map((k) => k.sup)).toEqual(["-2", "-1", "0", "1", "2", "3"]);
    expect(major[0]?.label).toBe("10⁻²");
    expect(t.some((k) => k.minor)).toBe(true);
  });
  it("formats extremes as a×10ⁿ", () => {
    expect(formatNumber(1.5e-7)).toBe("1.5×10⁻⁷");
    expect(formatNumber(1e6)).toBe("10⁶");
    expect(formatNumber(0.1 + 0.2, 0.1)).toBe("0.3");
  });
});

const spec: PlotSpec = {
  id: "t",
  title: "test",
  dims: 2,
  axes: { x: { label: "x", sym: "a" }, y: { label: "y", scale: "log" } },
  params: [{ id: "k", label: "k", min: 0, max: 2, value: 1 }],
  series: [],
  build: (p) => [
    { kind: "line", sym: "a", label: "a", x: [1, 2, 3], y: [1, 10 * p.k!, 100] },
    { kind: "points", label: "b", x: [1], y: [5], measured: true },
    {
      kind: "heatmap",
      label: "h",
      nx: 2,
      ny: 2,
      x: [0, 1],
      y: [1, 2],
      v: new Float32Array([1, 2, 3, Number.NaN]),
    },
    { kind: "hline", label: "limit", y: 50, bad: true },
  ],
  provenance: "agent-generated",
};

describe("plot data", () => {
  it("bakes build into JSON and round-trips typed arrays through text", () => {
    const j = toPlotJSON(spec, { k: 2 });
    expect("build" in j).toBe(false);
    expect(j.params?.[0]?.value).toBe(2);
    expect(j.series[0]).toMatchObject({ y: [1, 20, 100] });
    const back = parsePlot(serializePlot(j));
    const h = back.series[2] as Extract<(typeof back.series)[number], { kind: "heatmap" }>;
    expect(h.v).toBeInstanceOf(Float32Array);
    expect(Number.isNaN(h.v[3]!)).toBe(true);
    expect(revivePlotJSON(back)).toEqual(back);
  });

  it("extent works in log space and counts hlines on the value axis", () => {
    const m = plotModel(spec);
    expect(m.extent.y[0]).toBeCloseTo(0);
    expect(m.extent.y[1]).toBeCloseTo(2);
    const e = computeExtent({ ...spec, axes: { x: spec.axes.x, y: { label: "y" } } }, [
      { kind: "hline", label: "", y: 7 },
    ]);
    expect(e.y[0]).toBeLessThan(7);
    expect(e.y[1]).toBeGreaterThan(7);
  });

  it("series colors follow symbols, never BAD unless bad", () => {
    const m = plotModel(spec);
    expect(m.seriesColor[0]).toBe(m.symbolColors.a);
    expect(m.seriesColor[3]).toBe(BAD);
    expect(PALETTE).toContain(m.seriesColor[1]);
    expect(m.axisColor.x).toBe(m.symbolColors.a);
    const c = seriesColors(
      Array.from({ length: 12 }, (_, i) => ({ kind: "line" as const, label: `${i}`, x: [0], y: [0] })),
      {},
    );
    expect(c).not.toContain(BAD);
  });
});

describe("export writers", () => {
  const m = plotModel(spec);
  const l = layout2D({
    spec,
    series: m.series,
    seriesColor: m.seriesColor,
    axisColor: m.axisColor,
    view: { x: m.extent.x, y: m.extent.y },
    scales: m.scales,
    width: 640,
    height: 400,
    theme: LIGHT,
    title: true,
    legend: true,
    background: true,
  });

  it("SVG is well formed and carries the axis title color", () => {
    const svg = toSVG(l.prims, 640, 400, () => "data:image/png;base64,");
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(svg).toContain(m.axisColor.x!);
    expect(svg).toContain("<image");
  });

  it("PDF has a valid xref table, Greek via Symbol, and images", async () => {
    const prims = [...l.prims, { t: "text" as const, x: 10, y: 10, s: "μ₀ ρ×10⁻³", size: 12, color: "#000" }];
    const bytes = await toPDF(prims, 640, 400);
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    const xref = Number(text.match(/startxref\n(\d+)/)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    const offs = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((x) => Number(x[1]));
    for (const [i, o] of offs.entries())
      expect(text.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
    expect(text).toContain("/BaseFont /Symbol");
    expect(text).toContain("/Subtype /Image");
    if (process.env.PLOT_PDF_OUT) writeFileSync(process.env.PLOT_PDF_OUT, bytes);
  });
});

describe("saved plots", () => {
  it("saves, lists and gets with provenance", async () => {
    const id = await savePlot(spec, { params: { k: 1.5 }, thumbnail: false });
    const all = await listPlots();
    expect(all.some((p) => p.id === id)).toBe(true);
    const got = await getPlot(id);
    expect(got?.provenance).toBe("agent-generated");
    expect(got?.params).toEqual({ k: 1.5 });
    expect(got?.json.series[2]).toMatchObject({ kind: "heatmap" });
  });
});

describe("axisRange", () => {
  const spec: PlotSpec = {
    id: "win",
    title: "Scrolling window",
    dims: 2,
    axes: { x: { label: "t", range: [0, 10] }, y: { label: "v", range: [-1, 1] } },
    params: [{ id: "w", label: "window", min: 1, max: 20, value: 5 }],
    series: [{ kind: "line", label: "v", x: [0, 100], y: [0, 1] }],
    axisRange: (p, t) => ({ x: [t, t + p.w!], y: [Number.NaN, 1] }),
  };

  it("follows params and time, over the static range, axis by axis", () => {
    const s = withAxisRange(spec, { w: 8 }, 3);
    expect(s.axes.x.range).toEqual([3, 11]);
    expect(s.axes.y.range).toEqual([-1, 1]); // a broken range leaves the axis alone
    expect(withAxisRange(spec, undefined, 0).axes.x.range).toEqual([0, 5]); // default params
    expect(
      withAxisRange({
        ...spec,
        axisRange: () => {
          throw new Error("x");
        },
      }).axes.x.range,
    ).toEqual([0, 10]);
  });

  it("drives the model's extent", () => {
    const m = plotModel(spec, { params: { w: 2 }, t: 40 });
    expect(m.spec.axes.x.range).toEqual([40, 42]);
    expect([m.extent.x[0], m.extent.x[1]]).toEqual([40, 42]);
  });

  it("is baked into toPlotJSON", () => {
    const json = toPlotJSON(spec, { w: 4 }, 1);
    expect(json.axes.x.range).toEqual([1, 5]);
    expect("axisRange" in json).toBe(false);
    expect(JSON.parse(JSON.stringify(json)).axes.x.range).toEqual([1, 5]);
  });
});
