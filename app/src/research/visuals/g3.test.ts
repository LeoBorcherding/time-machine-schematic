// g3 plots carry Austin's numbers: each def runs against his unmodified lab scripts in a node vm and
// is compared with direct calls of his functions and with the numbers his GIFs print.
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import type { PlotDef } from "../plot-def";
import { defaultParams, makeSpec } from "../plots";
import { defs, visuals } from "./g3";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);
const byId = new Map(defs.map((d) => [d.id, d]));
const def = (id: string) => byId.get(id) as PlotDef;
const draw = (id: string, params: Record<string, number> = {}, t = 0) =>
  def(id).series(get, { ...defaultParams(def(id)), ...params }, t);

function checkSeries(id: string, series: Series[]) {
  expect(series.length, id).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, `${id} ${s.label}`).toBeGreaterThan(0);
      expect(s.y.length).toBe(s.x.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])])
        expect(Number.isFinite(v), `${id} ${s.label}`).toBe(true);
    } else if (s.kind === "surface" || s.kind === "heatmap") {
      const v = s.kind === "surface" ? s.z : s.v;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter((w) => Number.isFinite(w)).length, `${id} ${s.label}`).toBeGreaterThanOrEqual(
        0.9 * v.length,
      );
    }
  }
}
type XY = Extract<Series, { kind: "line" | "points" }>;
type Grid = Extract<Series, { kind: "surface" | "heatmap" }>;
const xy = (s: Series[], i: number) => s[i] as XY;
const gridOf = (s: Series[], i: number) => s[i] as Grid;
const values = (s: Grid) => (s.kind === "surface" ? s.z : s.v);

const L = () => g("fieldLab");
const CORE = [24, 0, 0];
const crystalA = {
  pattern: "sc",
  unit: "point",
  spacing: 2.818,
  radius: 11,
  cavity: 0.5,
  strength: "5",
  frequency: 50e6,
  geometry: "disk",
  cancel: "off",
  coupling: "energy",
  design: "none",
  lasers: "standard",
  stasis: { set: "cube8", phasing: "bright", outer: "none", arms: "off", outerDistance: 21 },
};
const dish = () =>
  g("emittedPulse").model({ geometry: "dish", timing: "focus", frequency: 50e6, coupling: "linear" }, L().C);
const sw = g("createStasisWave")(g("fieldLab"), g("emittedPulse"), g("temporalCrystal"));
const sitesA = () =>
  g("temporalCrystal").build({
    pattern: "sc",
    spacing: 2.818,
    radius: 11,
    cavity: 0.5,
    unit: "point",
    center: CORE,
  });
// crystalSolve of lab/viewer.js:1268-1277 with the toolkit defaults, written out as direct calls.
function oneBeam(f: number) {
  const one = { strength: "5", unit: "point" };
  const beam = g("emittedPulse").model(
    { geometry: "disk", timing: "focus", frequency: f, coupling: "square", cancel: "off" },
    L().C,
  );
  const k = (L().TAU * f) / L().C;
  const sites = g("temporalCrystal").build({
    pattern: "sc",
    spacing: 3.16,
    radius: 11,
    cavity: 1.24,
    unit: "point",
    center: CORE,
  });
  const sol = g("temporalCrystal").solve(sites, k, sw.scatteringStrength(one, k), beam.steadyWave);
  const sq = (v: number[]) => (v[0] ?? 0) ** 2 + (v[1] ?? 0) ** 2;
  return { sites, sol, core: sq(sol.field(CORE)) / sq(beam.steadyWave(CORE)) };
}

describe("g3 structure", () => {
  it("every def is drawn by a visual, every visual plot exists, ids are unique", () => {
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    expect(visuals.length).toBe(13);
    const used = new Set(visuals.flatMap((v) => v.plots));
    for (const d of defs) expect(used.has(d.id), d.id).toBe(true);
    for (const p of used) expect(byId.has(p), p).toBe(true);
    for (const v of visuals) if (v.status !== "live") expect(v.reason).toBeTruthy();
  });
  it("sliders only exist where his function takes that input", () => {
    for (const d of defs) for (const p of d.params ?? []) expect(d.calls, `${d.id}.${p.id}`).toContain(p.id);
  });
});

describe("g3 defs return finite numbers", () => {
  for (const d of defs)
    it(d.id, { timeout: 170_000 }, () => {
      const t0 = performance.now();
      const spec = makeSpec(d, get);
      const first = performance.now() - t0;
      expect(spec.provenance).toBe("computed-from-austins-model");
      checkSeries(d.id, spec.series);
      if (d.animate) {
        const p = defaultParams(d);
        const t1 = performance.now();
        const frames = [1.7, 2.9, 5.3, 8.1].map((t) => d.series(get, p, t));
        const ms = (performance.now() - t1) / frames.length;
        for (const f of frames) checkSeries(d.id, f);
        console.log(`${d.id}: first ${first.toFixed(0)} ms, frame ${ms.toFixed(1)} ms`);
      } else console.log(`${d.id}: ${first.toFixed(0)} ms`);
    });
});

describe("g3 plotted values are his", () => {
  it("laser-dish-assembly: 48 emitters, 48.1 m, 160.4 ns", () => {
    const s = draw("laser-dish-assembly");
    const d = dish();
    expect(xy(s, 0).x.length).toBe(48);
    d.emitters.forEach((e: { p: number[] }, i: number) => {
      expect([xy(s, 0).x[i], xy(s, 0).y[i], xy(s, 0).z?.[i]]).toEqual(e.p);
    });
    expect(xy(s, 1).label).toContain("48.1 m");
    expect(d.at(d.focus).earliest * 1e9).toBeCloseTo(160.445, 2);
    expect(xy(s, 1).label).toContain("160.4 ns");
  });

  it("laser-timing-fronts: fronts move at c from his delays and meet at the focus on arrival", () => {
    const d = dish();
    const arrive = d.at(d.focus).earliest;
    const done = draw("laser-timing-fronts", {}, 0);
    // t = 0 shows the finished picture: every front at the focus (equal paths, to within 0.3 mm)
    for (let i = 0; i < 48; i++) expect(xy(done, 2).x[i]).toBeCloseTo(24, 3);
    const half = draw("laser-timing-fronts", {}, 4); // half of the 8 s loop
    const now = 0.5 * arrive;
    d.emitters.forEach((e: { p: number[]; delay: number }, i: number) => {
      const len = Math.hypot(e.p[0]! - 24, e.p[1]!, e.p[2]!);
      const s = ((now - e.delay) * L().C) / len;
      expect(xy(half, 2).x[i]).toBeCloseTo(e.p[0]! + s * (24 - e.p[0]!), 9);
    });
    expect(Math.max(...d.emitters.map((e: { delay: number }) => e.delay))).toBeLessThan(2e-12);
  });

  it("beam-pulse-slice: heatmap equals at(p).sample(t, true), capped at compareScale", () => {
    const d = dish();
    const s = draw("beam-pulse-slice", {}, 4.5);
    const now = 0.5 * d.period;
    const hm = gridOf(s, 0);
    for (const [i, j] of [
      [40, 34],
      [10, 5],
      [60, 50],
    ] as const) {
      const p = [-36 + (108 * i) / 72, -51 + (102 * j) / 68, 0];
      expect(values(hm)[j * 73 + i]).toBeCloseTo(Math.min(d.at(p).sample(now, true), d.compareScale), 9);
    }
    expect(d.pulseWidth).toBe(8e-8);
    expect(d.at(d.focus).sample(200.4e-9, true)).toBeCloseTo(0.0093555, 6);
    expect(d.at(d.focus).sample(117e-9, true)).toBe(0);
  });

  it("crystal-a-layers: 250 sites in 7 layers of 21, 37, 45, 44, 45, 37, 21", () => {
    const all = draw("crystal-a-layers");
    expect(xy(all, 0).x.length).toBe(250);
    const direct = g("temporalCrystal").build({
      pattern: "sc",
      spacing: 2.818,
      radius: 11,
      cavity: 0.5,
      unit: "point",
      center: [0, 0, 0],
    });
    expect(Array.from(xy(all, 0).x)).toEqual(direct.map((p: number[]) => p[0]));
    const counts = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5].map(
      (t) => xy(draw("crystal-a-layers", {}, t), 0).x.length,
    );
    expect(counts).toEqual([21, 58, 103, 147, 192, 229, 250]);
    expect(xy(draw("crystal-a-layers", {}, 0.5), 0).label).toContain(
      "21 of 250 sites shown · 1 of 7 grid layers",
    );
  });

  it("hyper-time-cube plots: 250 sites, 12 chambers × 6 spheres from chamberBeam.frame", () => {
    const study = g("clockRateSweepData");
    const frame = (lengthScale: number) =>
      g("chamberBeam").frame(
        L(),
        study,
        {
          lengthScale,
          mass: 1,
          stationary: true,
          pattern: "sync",
          radiusM: 7,
          channel: "extraLagPerHour",
          selected: study.readings[0],
        },
        0,
      ).chambers;
    const full = draw("hyper-time-cube-chambers");
    const body = frame(1).flatMap((c: { sources: { type: string; off: number[] }[] }) =>
      c.sources.filter((q) => q.type === "body").map((q) => q.off),
    );
    expect(body.length).toBe(72);
    expect(Array.from(xy(full, 1).x)).toEqual(body.map((p: number[]) => p[0]));
    expect(Array.from(xy(full, 1).z ?? [])).toEqual(body.map((p: number[]) => p[2]));
    expect(xy(full, 0).label).toContain("30 edges");
    // every step of the frame polyline is an icosahedron edge of his 7 m cube
    const fx = xy(full, 0);
    for (let i = 1; i < fx.x.length; i++) {
      const dd = Math.hypot(fx.x[i]! - fx.x[i - 1]!, fx.y[i]! - fx.y[i - 1]!, fx.z![i]! - fx.z![i - 1]!);
      expect(dd).toBeGreaterThan(7);
      expect(dd).toBeLessThan(7.5);
    }
    const site = draw("hyper-time-cube-site");
    expect(xy(site, 0).x.length).toBe(250);
    const small = frame(0.151)[0].sources[0].off;
    expect(xy(site, 3).x[0]).toBeCloseTo(small[0] + 24 + 2.818, 12);
  });

  it("one-beam-crystal-wave: 178 cubes, surface is Re[field e^{iωt}], core 216.56×", () => {
    const r = oneBeam(50e6);
    expect(r.sites.length).toBe(178);
    expect(r.core).toBeCloseTo(216.56, 1);
    const s0 = draw("one-beam-crystal-wave", {}, 0);
    const s1 = draw("one-beam-crystal-wave", {}, 1); // a quarter of the 4 s phase loop
    expect(gridOf(s0, 0).label).toContain("178 cubes · core intensity 216.6× bare beam");
    expect(xy(s0, 1).x.length).toBe(36);
    for (const [i, j] of [
      [5, 7],
      [30, 20],
      [44, 33],
    ] as const) {
      const v = r.sol.field([8 + (32 * i) / 48, -16 + (32 * j) / 36, 0]);
      expect(values(gridOf(s0, 0))[j * 49 + i]).toBeCloseTo(v[0], 6);
      expect(values(gridOf(s1, 0))[j * 49 + i]).toBeCloseTo(-v[1], 6);
    }
  });

  it("one-beam-crystal-tune: the GIF's four readouts and the peak", { timeout: 60_000 }, () => {
    const s = draw("one-beam-crystal-tune");
    const { x, y } = xy(s, 0);
    expect(x.length).toBe(41);
    const at = (f: number) => y[Array.from(x).indexOf(f)] as number;
    expect(at(49)).toBeCloseTo(4.06, 2);
    expect(at(49.55)).toBeCloseTo(25.17, 2);
    expect(at(50.1)).toBeCloseTo(135.58, 2);
    expect(at(50.65)).toBeCloseTo(15.37, 2);
    expect(at(49.95)).toBeCloseTo(224.77, 2);
    expect(at(50.1)).toBe(oneBeam(50.1e6).core);
    expect(xy(s, 1).label).toBe("peak 224.8× at 49.95 MHz");
    expect(xy(s, 2).label).toContain("49.00 MHz 4.1×, 49.55 MHz 25.2×, 50.10 MHz 135.6×, 50.65 MHz 15.4×");
  });

  it("eight-lasers-layout: 250 sites and eight sources 24 m out on the cube diagonals", () => {
    const run = sw.solve(crystalA);
    const s = draw("eight-lasers-layout");
    expect(xy(s, 0).x.length).toBe(250);
    expect(xy(s, 1).x.length).toBe(8);
    run.frames.forEach((f: { toWorld: (p: number[]) => number[] }, i: number) => {
      const p = f.toWorld([0, 0, 0]);
      expect([xy(s, 1).x[i], xy(s, 1).y[i], xy(s, 1).z?.[i]]).toEqual(p);
      expect(Math.abs(p[1]!)).toBeCloseTo(13.856, 3);
    });
    expect(xy(s, 2).x.length).toBe(8 * 113);
    expect(xy(s, 1).label).toContain("24.0 m");
  });

  it("one-chamber-wave and reflector-sheet-wave equal his solver's field", () => {
    const k = (L().TAU * 50e6) / L().C;
    const inc = (p: number[]) => [Math.cos(k * p[0]!), -Math.sin(k * p[0]!)];
    const one = g("temporalCrystal").solve([[0, 0, 0]], k, -1.2, inc);
    const v = one.field([-3, 1.5, 0]);
    expect(v[0]).toBeCloseTo(-0.808, 3);
    expect(v[1]).toBeCloseTo(0.103, 3);
    const c = draw("one-chamber-wave");
    expect(values(gridOf(c, 0))[21 * 43 + 18]).toBeCloseTo(v[0], 6); // x = −3, z = 0

    const sites: number[][] = [];
    for (let l = 0; l < 2; l++)
      for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) sites.push([l * 3, (i - 6) * 3, (j - 6) * 3]);
    const sol = g("temporalCrystal").solve(sites, k, -0.6, inc);
    const s = draw("reflector-sheet-wave", { layers: 2, tuning: -0.6 });
    expect(gridOf(s, 0).label).toContain("2 layers of 13 × 13 chambers (338)");
    for (const [i, j] of [
      [4, 28],
      [40, 10],
      [52, 30],
    ] as const) {
      const w = sol.field([-21 + (42 * i) / 56, 1.5, -21 + (42 * j) / 56]);
      expect(values(gridOf(s, 0))[j * 57 + i]).toBeCloseTo(w[0], 6);
    }
    expect(xy(s, 1).x.length).toBe(26);
  });

  it("sculpt plots: 462 Mantle sites at 11.2-18.7 m, 4,488 reflector sites out to 40 m", () => {
    const DS = g("createDesignedStructures")();
    const shell = DS.sites("shell", CORE, sitesA());
    const m = draw("sculpt-mantle-sites");
    expect(xy(m, 0).x.length).toBe(250);
    expect(xy(m, 1).x.length).toBe(462);
    expect(Array.from(xy(m, 1).x)).toEqual(shell.sites.slice(250).map((p: number[]) => p[0]));
    expect(xy(m, 1).label).toBe("462 of 462 added sites · 11.2 to 18.7 m from center");
    const r = draw("sculpt-reflector-sites");
    expect(xy(r, 1).x.length).toBe(4488);
    expect(xy(r, 1).label).toBe("4,488 of 4,488 added sites · 8.5 to 40.0 m from center");
    const part = draw("sculpt-reflector-sites", {}, 3);
    expect(xy(part, 1).x.length).toBeLessThan(4488);
    expect(Array.from(xy(part, 1).y)).toEqual(
      DS.sites("reflector", CORE, sitesA())
        .sites.slice(250, 250 + xy(part, 1).x.length)
        .map((p: number[]) => p[1]),
    );
  });

  it("mantle maps: core ×18.3 with the Mantle, ×0.42 moved out; map equals run.energy / u0", {
    timeout: 120_000,
  }, () => {
    const rA = sw.solve(crystalA);
    const rS = sw.solve({ ...crystalA, design: "shell" });
    expect(rA.core).toBeCloseTo(456.175, 2);
    expect(rS.core / rA.core).toBeCloseTo(18.28, 2);
    const a = draw("mantle-energy-a");
    const s = draw("mantle-energy-shell");
    const o = draw("mantle-energy-out");
    expect(gridOf(a, 0).label).toContain("×1.00 of Crystal A");
    expect(gridOf(s, 0).label).toContain("×18.3 of Crystal A");
    expect(gridOf(o, 0).label).toContain("×0.422 of Crystal A");
    expect(xy(a, 1).x.length).toBe(30);
    expect(xy(s, 1).x.length + xy(s, 2).x.length).toBe(44);
    for (const [i, j] of [
      [3, 4],
      [13, 21],
      [25, 9],
    ] as const) {
      const h = -20 + (40 * i) / 28;
      const v = -20 + (40 * j) / 28;
      const p = [24 + h / Math.SQRT2, h / Math.SQRT2, v];
      expect(values(gridOf(a, 0))[j * 29 + i]).toBeCloseTo(Math.log10(rA.energy(p) / rA.u0), 5);
      expect(values(gridOf(s, 0))[j * 29 + i]).toBeCloseTo(Math.log10(rS.energy(p) / rA.u0), 5);
    }
  });

  it("mantle-per-watt: ≈40× with the Mantle, 0.25× moved out", { timeout: 120_000 }, () => {
    const s = draw("mantle-per-watt");
    const perW = xy(s, 0).y;
    expect(perW[0]).toBe(1);
    expect(perW[1]).toBeCloseTo(39.42, 1);
    expect(perW[2]).toBeCloseTo(0.2476, 3);
    expect(xy(s, 1).y[1]).toBeCloseTo(18.28, 2);
    expect(xy(s, 1).y[2]).toBeCloseTo(0.4223, 3);
    const a = sw.analyze(crystalA).lagPerW;
    expect(a).toBeCloseTo(9.508e-52, 54);
    expect(perW[1]).toBe(sw.analyze({ ...crystalA, design: "shell" }).lagPerW / a);
  });

  it("reflector-slice-sites: 4,738 cubes out to 40 m, 122 sites and 52 emitters in the slice", () => {
    const rR = sw.solve({ ...crystalA, design: "reflector", lasers: "mirror" });
    expect(rR.sites.length).toBe(4738);
    expect(rR.solver).toBe("symmetric");
    const s = draw("reflector-slice-sites");
    expect(xy(s, 0).x.length + xy(s, 1).x.length + xy(s, 2).x.length).toBe(122);
    expect(xy(s, 3).x.length).toBe(52);
    expect(xy(s, 2).label).toContain("out to 40 m · 4,738 cubes");
    expect(xy(s, 4).label).toBe(`core · energy gain ${rR.core.toFixed(0)}×`);
    expect(rR.core).toBeCloseTo(3237.7, 0);
  });

  it("reflector-return-fraction: two truePower outputs, ratio 0.04% / 99.96%", { timeout: 120_000 }, () => {
    const s = draw("reflector-return-fraction");
    const [bare, kept] = xy(s, 0).y as number[];
    expect(bare).toBe(sw.truePower(sw.solve({ ...crystalA, lasers: "mirror", cavity: 12 })));
    expect(1 - kept! / bare!).toBeCloseTo(0.99958, 4);
    expect(xy(s, 0).label).toContain("0.04% topped up by lasers, 99.96% sent back");
    expect(xy(s, 0).label).toContain("ratio inferred from his wording, not a function of his");
  });

  it("reflector-per-watt: about 12,500× Crystal A (one run of his two analyses)", {
    timeout: 170_000,
  }, () => {
    const s = draw("reflector-per-watt");
    const [a, r] = xy(s, 0).y as number[];
    expect(a).toBeCloseTo(9.806e-52, 54);
    expect(r! / a!).toBeGreaterThan(12_400);
    expect(r! / a!).toBeLessThan(12_700);
  });

  it("calm-room-rule: the GIF's four rates, and one rate across the room", () => {
    const ch = g("calmChamber").create("calm-all");
    expect(ch.rateAt(0, 0)).toBeCloseTo(0.5517, 4);
    expect(ch.rateAt(0, 0.18627)).toBeCloseTo(0.3536, 4);
    expect(ch.rateAt(0, 0.57727)).toBeCloseTo(0.0987, 4);
    expect(ch.rateAt(0, 0.92098)).toBeCloseTo(0.0158, 4);
    const full = draw("calm-room-rule");
    expect(xy(full, 1).label).toBe("every clock in the room runs at 0.0086 s/s");
    const t = 2.5; // a quarter of the 10 s loop
    const fill = ch.fillAt(0.25 * ch.period);
    const s = draw("calm-room-rule", {}, t);
    const radii: number[] = g("calmChamberData").radii;
    expect(Array.from(xy(s, 0).y)).toEqual(radii.map((r) => ch.rateAt(r, fill)));
    const room = xy(s, 1).y;
    expect(room[0]).toBe(ch.rateAt(0.5, fill));
    expect(room[1]).toBeCloseTo(room[0]!, 12);
    expect(room[2]).toBeCloseTo(room[0]!, 12);
  });
});
