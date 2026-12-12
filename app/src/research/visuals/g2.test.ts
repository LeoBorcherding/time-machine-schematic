// g2 visuals against his unmodified scripts in a node vm: every plotted number equals a direct call of
// his functions (or a read of his data) at the same input, and the numbers his GIFs print come out.
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import { defaultParams, makeSpec } from "../plots";
import { defs, lagPerWatt, visuals } from "./g2";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
type A = any;
const g = (n: string) => get<A>(n);
const def = (id: string) => {
  const d = defs.find((x) => x.id === id);
  if (!d) throw new Error(id);
  return d;
};
const at = (id: string, params: Record<string, number> = {}, t = 0) => {
  const d = def(id);
  return d.series(get, { ...defaultParams(d), ...params }, t);
};
type XY = Extract<Series, { kind: "line" | "points" }>;
const xy = (s: Series | undefined) => {
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error("not a line/points series");
  return s as XY;
};

function check(series: Series[]) {
  expect(series.length).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length).toBeGreaterThan(0);
      expect(s.y.length).toBe(s.x.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])]) expect(Number.isFinite(v)).toBe(true);
    } else if (s.kind === "heatmap" || s.kind === "surface") {
      const v = s.kind === "heatmap" ? s.v : s.z;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter(Number.isFinite).length).toBeGreaterThanOrEqual(0.9 * v.length);
    } else if (s.kind === "vectors") {
      expect(s.dirs.length).toBe(s.origins.length);
      for (const v of [...s.origins, ...s.dirs]) expect(Number.isFinite(v)).toBe(true);
    } else if (s.kind === "hline") expect(Number.isFinite(s.y)).toBe(true);
  }
}

const light = defs.filter((d) => !d.heavy);
const level7 = () => {
  const F = g("fieldLab");
  const M = g("ringExperiment").latticeMassKg;
  const n6 = F.configuration(6, 0);
  const n7 = F.configuration(7, 0);
  const k = M / n6.m;
  return {
    F,
    M,
    n6,
    n7,
    k,
    c6: { ...n6, m: M, primaryMass: n6.primaryMass * k },
    c7: { ...n7, m: n7.m * k, primaryMass: n7.primaryMass * k },
  };
};

describe("g2 visuals", () => {
  it("lists every GIF once and points at real defs", () => {
    expect(visuals.length).toBe(13);
    expect(new Set(visuals.map((v) => v.id)).size).toBe(13);
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    const ids = new Set([...defs.map((d) => d.id), "lattice-release"]);
    for (const v of visuals) {
      for (const p of v.plots) expect(ids.has(p), `${v.id}: ${p}`).toBe(true);
      if (v.status === "live") expect(v.plots.length).toBeGreaterThan(0);
      else expect(v.plots.length, v.id).toBe(0);
      if (v.status !== "live") expect(v.reason).toBeTruthy();
    }
  });

  for (const d of light)
    it(`${d.id} builds finite series`, () => {
      const spec = makeSpec(d, get);
      expect(spec.provenance).toBe("computed-from-austins-model");
      check(spec.series);
      if (d.animate) {
        check(d.series(get, defaultParams(d), 1.7));
        const t0 = performance.now();
        for (let i = 0; i < 20; i++) d.series(get, defaultParams(d), 0.31 * i);
        console.log(`${d.id}: ${((performance.now() - t0) / 20).toFixed(2)} ms/frame`);
      }
    });

  it("lattice-release-scene reads his frames", () => {
    const T = g("latticeTest");
    const f0 = at("lattice-release-scene");
    expect(xy(f0[1]).x).toEqual(T.sites.map((s: A) => s[0] * T.frames[0].spacingAU));
    expect(f0[1]?.label).toContain("1.000 AU · 0.00 years");
    expect(f0[2]?.label).toContain("234 ns/h · compactness 1.3e-10");
    expect(f0[0]?.label).toContain("1.45e+22 N");
    expect(f0[0]?.label).toContain("6.4e-17");
    // frame 165 of 193 is his 3.19-year frame: 0.436 AU, 535 ns/h
    const i = T.frames.findIndex((f: { years: number }) => Math.abs(f.years - 3.19) < 0.005);
    const fi = at("lattice-release-scene", {}, (8 * (i + 0.5)) / T.frames.length);
    expect(xy(fi[1]).z).toEqual(T.sites.map((s: A) => s[2] * T.frames[i].spacingAU));
    expect(fi[1]?.label).toContain("0.436 AU · 3.19 years");
    expect(fi[2]?.label).toContain("535 ns/h · compactness 3.0e-10");
    // the wire only walks along his 24 edges
    const w = xy(f0[0]);
    const key = (x: number, y: number, z: number) => [x, y, z].map((v) => v.toFixed(6)).join(",");
    const idx = new Map(T.sites.map((s: A, n: number) => [key(s[0], s[1], s[2]), n]));
    const edges = new Set(T.edges.flatMap(([a, b]: A) => [`${a}-${b}`, `${b}-${a}`]));
    const seen = new Set<string>();
    for (let n = 1; n < w.x.length; n++) {
      const a = idx.get(key(w.x[n - 1] ?? 0, w.y[n - 1] ?? 0, w.z?.[n - 1] ?? 0));
      const b = idx.get(key(w.x[n] ?? 0, w.y[n] ?? 0, w.z?.[n] ?? 0));
      expect(edges.has(`${a}-${b}`)).toBe(true);
      seen.add(`${a}-${b}`).add(`${b}-${a}`);
    }
    expect(seen.size).toBe(48);
  });

  it("lattice-pull-held-still is −shapeCoefficient × site, drawn ×0.1", () => {
    const T = g("latticeTest");
    const s = at("lattice-pull-held-still");
    const v = s[2];
    if (v?.kind !== "vectors") throw new Error("no vectors");
    expect(T.shapeCoefficient).toBeCloseTo(4.111807319565799, 12);
    T.sites.flat().forEach((c: number, i: number) => {
      expect(v.origins[i]).toBeCloseTo(c, 6);
      expect(v.dirs[i]).toBeCloseTo(-0.1 * T.shapeCoefficient * c, 6);
    });
    expect(s[0]?.label).toContain("0.041 AU in 3.71 years");
  });

  it("level-7-formation is fieldLab.snapshot on his Level 7 with his benchmark mass", () => {
    const { F, c7 } = level7();
    const AU = g("levelEight").AU;
    const phase = (2.5 / 12) * c7.count;
    const s = at("level-7-formation", {}, 2.5);
    const b = F.snapshot(c7, phase).bodies;
    expect(xy(s[3]).x[0]).toBe(b[1].p[0] / AU);
    expect(xy(s[3]).y[0]).toBe(b[1].p[1] / AU);
    expect(xy(s[2]).x).toEqual(b.slice(2).map((q: A) => q.p[0] / AU));
    expect(s[0]?.label).toContain("3.01 years");
    expect(s[1]?.label).toContain("1000 rings, about 0.79 Suns");
    expect(s[2]?.label).toContain("1.00 AU apart");
    expect(s[3]?.label).toContain("≈932 inner orbits");
  });

  it("level-7-ring-one is fieldLab.snapshot on his seven-planet ring", () => {
    const { F, c6 } = level7();
    const s = at("level-7-ring-one", {}, 1.3);
    const b = F.snapshot(c6, (1.3 / 4) * 7).bodies;
    expect(xy(s[2]).x).toEqual(b.slice(1).map((q: A) => q.p[0] / 1e6));
    expect(xy(s[2]).x.length).toBe(7);
    expect(s[0]?.label).toContain("28.3 hours");
    expect(s[1]?.label).toContain("200 planets");
  });

  it("level-7-clocks reproduces 12.0 ms/h, 1.76 min/year, 39.9 s at day 138", () => {
    const { F, c7 } = level7();
    const a = Math.PI / 12;
    const r = c7.primaryRadius * (1 + 1e-7);
    const core = F.gravity(c7, F.snapshot(c7, 0), r * Math.cos(a), r * Math.sin(a), 0);
    const exterior = F.gravity(c7, F.snapshot(c7, 0), c7.near, 0, 0);
    expect(core * 3600e3).toBeCloseTo(12.0408, 3);
    expect(exterior * 3600e6).toBeCloseTo(19.91, 2);
    const s = at("level-7-clocks");
    const line = xy(s[0]);
    line.x.forEach((d, i) => {
      expect(line.y[i]).toBe(core * d * F.DAY);
    });
    expect(line.y.at(-1)).toBeCloseTo(105.55, 2);
    xy(s[1]).x.forEach((d, i) => {
      expect(xy(s[1]).y[i]).toBe(exterior * d * F.DAY);
    });
    expect(core * 138 * F.DAY).toBeCloseTo(39.879, 2);
    expect(s[0]?.label).toContain("207,000 planets' worth");
    expect(s[0]?.label).toContain("12.0 ms per distant hour, 1.76 minutes per distant year");
    expect(s[1]?.label).toContain("19.9 µs");
  });

  it("black-hole-check uses his horizon formula and his model radius", () => {
    const { c7 } = level7();
    const E = g("levelEight");
    const s = at("black-hole-check");
    expect(xy(s[1]).x[0]).toBe(E.setup({ mass: c7.primaryMass / E.SUN, spin: 0 }).horizon / 1000);
    expect(xy(s[1]).x[0]).toBeCloseTo(2.3412, 3);
    expect(xy(s[2]).x[0]).toBe(350000);
    expect((xy(s[2]).x[0] ?? 0) / (xy(s[1]).x[0] ?? 1)).toBeCloseTo(149494, -1);
    expect(s[0]?.label).toContain("0.79 Suns");
  });

  it("nested-zoom plots read latticeTest.natural and latticeInspection.scene", () => {
    const N = g("latticeTest").natural;
    const I = g("latticeInspection");
    const f = at("nested-zoom-formation");
    expect(xy(f[2]).x).toEqual(N.sites.map((s: A) => s[0] * N.radiusAU));
    expect(xy(f[2]).x.length).toBe(12);
    const ring = at("nested-zoom-ring");
    const R = I.scene(["0"]);
    expect(xy(ring[2]).x).toEqual(R.bodies.slice(1).map((b: A) => b.p[0]));
    expect(xy(ring[2]).x.length).toBe(7);
    expect(xy(ring[0]).y).toEqual(R.guides[0].path.map((p: number[]) => p[1]));
    const planet = at("nested-zoom-planet");
    const P = I.scene(["0", "0"]);
    expect(xy(planet[2]).x.length + xy(planet[3]).x.length).toBe(390);
    expect(xy(planet[2]).x.length).toBe(144);
    expect(planet[1]?.label).toContain("816 bonds");
    expect(planet[3]?.label).toContain("390 sampled FCC sites");
    expect(xy(planet[3]).x[0]).toBe(P.bodies[0].p[0]);
    // the surface polyline never jumps: consecutive points stay one circle step apart
    const g0 = xy(planet[0]);
    for (let i = 1; i < g0.x.length; i++)
      expect(
        Math.hypot(
          (g0.x[i] ?? 0) - (g0.x[i - 1] ?? 0),
          (g0.y[i] ?? 0) - (g0.y[i - 1] ?? 0),
          (g0.z?.[i] ?? 0) - (g0.z?.[i - 1] ?? 0),
        ),
      ).toBeLessThan(0.14);
    // every bond segment of the wire is one of his edges
    const key = (p: number[]) => p.map((v) => v.toFixed(6)).join(",");
    const edges = new Set(P.edges.flatMap(([a, b]: A) => [`${key(a)}|${key(b)}`, `${key(b)}|${key(a)}`]));
    const w = xy(planet[1]);
    const seen = new Set<string>();
    for (let i = 1; i < w.x.length; i++) {
      const k = `${key([w.x[i - 1] ?? 0, w.y[i - 1] ?? 0, w.z?.[i - 1] ?? 0])}|${key([w.x[i] ?? 0, w.y[i] ?? 0, w.z?.[i] ?? 0])}`;
      expect(edges.has(k)).toBe(true);
      seen.add(k);
    }
    expect(seen.size).toBe(edges.size);
    const ch = at("nested-zoom-chamber", {}, 1.7);
    const parts = g("fieldLab").chamberLocal(1.7, 5, "traveling");
    expect(xy(ch[1]).x).toEqual(
      parts.filter((q: { type: string }) => q.type === "body").map((q: A) => q.p[0]),
    );
    expect(xy(ch[1]).x.length).toBe(6);
    expect(xy(ch[3]).x.length).toBe(3);
    expect(ch[2]?.label).toContain("10 cm diameter · 10 cm long.");
  });

  it("swing-cancels equals emittedPulse lag and steadyLag; 0.9003 at ±0.5", () => {
    const m = g("emittedPulse").model(
      { geometry: "single", timing: "flat", frequency: 50e6, coupling: "square" },
      g("fieldLab").C,
    );
    const s = at("swing-cancels", {}, 4); // A = 0.5
    const c = xy(s[0]);
    c.x.forEach((x, i) => {
      expect(c.y[i]).toBe(1 - m.lag(0.5 * Math.cos(2 * Math.PI * x)));
    });
    const h = s[1];
    if (h?.kind !== "hline") throw new Error("no hline");
    expect(h.y).toBe(1 - m.steadyLag(0.5));
    expect(h.y).toBeCloseTo(0.9003, 4);
    expect(s[0]?.label).toContain("±0.50");
    // his GIF's second frame: ±0.13 -> 0.9957 s/s, 15 s lost per hour
    expect(1 - m.steadyLag(0.13)).toBeCloseTo(0.9957, 4);
    expect(3600 * m.steadyLag(0.13)).toBeCloseTo(15, 0);
    const q = at("swing-cancels", {}, 0)[1];
    expect(q?.kind === "hline" && q.y).toBe(1);
  });

  it("rule5-energy-vs-active-source equals run.energy and run.activeDensity", () => {
    const sw = g("createStasisWave")(g("fieldLab"), g("emittedPulse"), g("temporalCrystal"));
    const crystal = {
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
    const run = sw.solve(crystal, 50e6);
    expect(run.core).toBeCloseTo(456.175335165939, 6);
    const s = at("rule5-energy-vs-active-source");
    const e = xy(s[0]);
    const a = xy(s[1]);
    expect(e.x.length).toBeGreaterThan(100);
    e.x.forEach((x, i) => {
      expect(e.y[i]).toBe(run.energy([24 + x, 0.37, 0.21]) / run.u0);
    });
    a.x.forEach((x, i) => {
      expect(a.y[i]).toBe(run.activeDensity([24 + x, 0.37, 0.21]) / run.u0);
    });
  });

  it("base-chamber plots equal fieldLab.chamberLocal; 1.75 ± 0.25 m, staggered mean stays flat", () => {
    const F = g("fieldLab");
    const r = (t: number, pattern: string, i: number) =>
      Math.hypot(...(F.chamberLocal(t, 5, pattern)[2 * i + 1].p as number[]));
    const sync = at("base-chamber-pair-radii", { pattern: 1 }, 1.25);
    const l0 = xy(sync[0]);
    l0.x.forEach((t, i) => {
      expect(l0.y[i]).toBeCloseTo(r(t, "sync", 0), 12);
    });
    expect(Math.max(...l0.y)).toBeCloseTo(2, 9);
    expect(Math.min(...l0.y)).toBeCloseTo(1.5, 9);
    expect(xy(sync[4]).y[0]).toBeCloseTo(1.75, 9);
    const trav = at("base-chamber-pair-radii", { pattern: 3 }, 0);
    const l2 = xy(trav[2]);
    l2.x.forEach((t, i) => {
      expect(l2.y[i]).toBeCloseTo(r(t, "traveling", 2), 12);
    });
    expect(xy(trav[4]).y.map((v) => +v.toFixed(3))).toEqual([2, 1.625, 1.625]);
    for (const v of xy(trav[3]).y) expect(v).toBeCloseTo(1.75, 9);
    const scene = at("base-chamber-patterns", { pattern: 3 }, 0.8);
    const parts = F.chamberLocal(0.8, 5, "traveling");
    expect(xy(scene[1]).x).toEqual(parts.slice(0, 6).map((q: A) => q.p[0]));
    expect(parts.slice(0, 6).every((q: { type: string }) => q.type === "body")).toBe(true);
  });

  it("hyper-time-cube-geometry equals chamberBeam.frame: 7.00, 7.36, 18.6 m", () => {
    const S = g("clockRateSweepData");
    const sel = {
      lengthScale: 1,
      mass: S.massKg,
      control: true,
      channel: "extraLagPerHour",
      selected: S.readings.find((r: { frequencyHz: number }) => r.frequencyHz === 0.2),
      pattern: "sync",
      radiusM: 7,
    };
    const f = g("chamberBeam").frame(g("fieldLab"), S, { ...sel, stationary: true }, 0);
    const s = at("hyper-time-cube-geometry");
    expect(xy(s[1]).x).toEqual(f.chambers.map((c: A) => c.center[0]));
    expect(xy(s[1]).x.length).toBe(12);
    expect(xy(s[2]).x.length).toBe(72);
    expect(xy(s[2]).z?.[0]).toBe(f.chambers[0].sources[0].off[2]);
    expect(s[0]?.label).toContain("7.36 m between");
    expect(s[1]?.label).toContain("7.00 m to each chamber center · about 18.6 m across");
    expect(at("hyper-time-cube-geometry", { radiusM: 4.826 })[1]?.label).toContain("4.83 m");
    // 30 icosahedron edges, each walked both ways
    expect(xy(s[0]).x.length).toBe(61);

    const t = 1.25; // a quarter of the 0.2 Hz slide: full +0.25 m
    const e = at("hyper-time-cube-emitter", {}, t);
    const fe = g("chamberBeam").frame(g("fieldLab"), S, { ...sel, cornerStroke: 0.25 }, t);
    expect(fe.chambers[0].stroke).toBeCloseTo(0.25, 12);
    expect(xy(e[2]).y).toEqual(fe.chambers.map((c: A) => c.center[1]));
    expect(Math.hypot(xy(e[2]).x[0] ?? 0, xy(e[2]).y[0] ?? 0, xy(e[2]).z?.[0] ?? 0)).toBeCloseTo(7.25, 9);
    expect(Math.hypot(xy(e[1]).x[0] ?? 0, xy(e[1]).y[0] ?? 0, xy(e[1]).z?.[0] ?? 0)).toBeCloseTo(7, 9);
    expect(xy(e[3]).x[0]).toBe(fe.chambers[0].sources[0].on[0]);
    expect(e[2]?.label).toContain("stroke +0.250 m");
    expect(at("hyper-time-cube-emitter", {}, 0.5)[2]?.label).toContain("outward");
    expect(at("hyper-time-cube-emitter", {}, 2)[2]?.label).toContain("inward");
  });

  it("one-emitter plots equal emittedPulse at(p).sample(t); 80 ns pulse, front at 13.9 m by 46.5 ns", () => {
    const C = g("fieldLab").C;
    const m = g("emittedPulse").model(
      { geometry: "single", timing: "flat", frequency: 50e6, coupling: "square" },
      C,
    );
    expect(m.pulseWidth * 1e9).toBeCloseTo(80, 9);
    const t = (8 * 46.5) / 150;
    const T = ((t / 8) % 1) * 150e-9;
    const s = at("one-emitter-pulse-cut", {}, t);
    const h = s[0];
    if (h?.kind !== "heatmap") throw new Error("no heatmap");
    expect(h.label).toContain("46.5 ns after firing · front at 13.9 m · pulse lasts 80 ns");
    const step = 90 / 80;
    for (const [i, j] of [
      [44, 40],
      [47, 43],
      [40, 49],
      [70, 40],
      [3, 77],
    ] as const) {
      const x = -45 + step * i;
      const y = -45 + step * j;
      expect(h.v[j * 81 + i]).toBeCloseTo((m.at([x, y, 0])?.sample(T) ?? 0) * Math.hypot(x, y), 5);
    }
    expect(h.v[40 * 81 + 44]).not.toBe(0);
    expect(h.v[40 * 81 + 70]).toBe(0); // 28 m out: the front has not arrived
    const front = xy(s[1]);
    expect(Math.hypot(front.x[9] ?? 0, front.y[9] ?? 0)).toBeCloseTo(T * C, 9);
    expect(m.at([T * C + 0.2, 0, 0]).sample(T)).toBe(0);
    expect(m.at([T * C - 0.5, 0, 0]).sample(T)).not.toBe(0);
    const tr = xy(at("one-emitter-source-trace", {}, t)[0]);
    const a = m.at([0.5, 0, 0]);
    tr.x.forEach((ns, i) => {
      expect(tr.y[i]).toBe(a.sample(ns * 1e-9 + 0.5 / C));
    });
    expect(Math.max(...tr.y.slice(tr.x.findIndex((v) => v > 81)).map(Math.abs))).toBe(0);
    const at100 = xy(at("one-emitter-source-trace", { frequency: 100e6 }, 0)[0]);
    expect(Math.max(...at100.y.slice(at100.x.findIndex((v) => v > 41)).map(Math.abs))).toBe(0);
  });

  it("exchange-rates: ×38 for the Temporal Mantle from his analyze()", { timeout: 300_000 }, () => {
    const t0 = performance.now();
    const s = at("exchange-rates", { design: 1 });
    console.log(`exchange-rates (bare + shell): ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    check(s);
    expect(s.length).toBe(2);
    const bare = lagPerWatt(get, 0);
    const shell = lagPerWatt(get, 1);
    expect(bare.sites).toBe(250);
    expect(shell.sites).toBe(712);
    expect(bare.lagPerW).toBeCloseTo(9.8064e-52, 55);
    expect(xy(s[0]).y[0]).toBe(1);
    expect(xy(s[1]).y[0]).toBe(shell.lagPerW / bare.lagPerW);
    expect(xy(s[1]).y[0]).toBeCloseTo(38.53, 1);
    expect(s[1]?.label).toContain("×38.5 Temporal Mantle (712 sites)");
    // a direct, uncached call of his analyze for the bare crystal gives the same number
    const sw = g("createStasisWave")(g("fieldLab"), g("emittedPulse"), g("temporalCrystal"));
    const direct = sw.analyze(
      {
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
      },
      { radial: 28, radius: 46 },
    );
    expect(bare.lagPerW).toBe(direct.lagPerW);
  });

  it("exchange-rates: ×12,500 for the Temporal Reflectors (one long solve)", { timeout: 600_000 }, () => {
    const t0 = performance.now();
    const s = at("exchange-rates", { design: 2 });
    console.log(`exchange-rates (+ reflector): ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    check(s);
    const last = xy(s.at(-1));
    expect(last.x[0]).toBe(2);
    expect(last.y[0]).toBe(lagPerWatt(get, 2).lagPerW / lagPerWatt(get, 0).lagPerW);
    expect(lagPerWatt(get, 2).sites).toBe(4738);
    expect(last.y[0]).toBeGreaterThan(12500);
    expect(last.y[0]).toBeLessThan(12630);
    expect(s.at(-1)?.label).toContain("Temporal Reflectors (4,738 sites)");
  });
});
