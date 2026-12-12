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
const OL = "research-archive/temporal-field-tests/orbital-levels/time_machine.html";
/** His page driven directly: choose a level and a probe clock, let him draw, read his own text. */
const olRead = (level: number, probe?: string) =>
  JSON.parse(
    get<(expr: string) => string>(`page:${OL}`)(`JSON.stringify((()=>{
      const lv=$('level'),sel=$('clockProbe'),prev=lv.value;
      lv.value=${JSON.stringify(String(level))};orbitalLevels.switchLevel(${level});orbitalLevels.draw(${level});
      const first=sel.value;
      if(${JSON.stringify(probe ?? "")}){sel.value=${JSON.stringify(probe ?? "")};orbitalLevels.draw(${level});}
      const out={facts:[...$('orbitHierarchyFacts').children].map(c=>c.textContent),
        rate:$('clockRate').textContent,ratio:$('clockRatio').textContent,year:$('clockYear').textContent,
        label:sel.selectedOptions[0].text};
      sel.value=first;orbitalLevels.draw(${level});lv.value=prev;lv.onchange();
      return out;})())`),
  ) as { facts: string[]; rate: string; ratio: string; year: string; label: string };
/** "1 − 3.345×10⁻⁶" -> 3.345e-6 */
const ratioValue = (text: string) => {
  const m = /([0-9.]+)×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(text);
  const e = [...(m?.[2] ?? "")].map((c) => "-0123456789"["⁻⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)]).join("");
  return Number(`${m?.[1]}e${e}`);
};

describe("g2 visuals", () => {
  it("lists every GIF once, points at real defs and records the comparison", () => {
    expect(visuals.length).toBe(13);
    expect(new Set(visuals.map((v) => v.id)).size).toBe(13);
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    const ids = new Set([...defs.map((d) => d.id), "lattice-release"]);
    const used = new Set(visuals.flatMap((v) => v.plots));
    for (const d of defs) expect(used.has(d.id), `${d.id} belongs to no visual`).toBe(true);
    for (const v of visuals) {
      for (const p of v.plots) expect(ids.has(p), `${v.id}: ${p}`).toBe(true);
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      if (v.status === "live") {
        expect(v.plots.length).toBeGreaterThan(0);
        expect(v.live, v.id).toBeTruthy();
        expect(v.differences?.length, v.id).toBeGreaterThan(0);
      } else {
        expect(v.plots.length, v.id).toBe(0);
        expect(v.reason).toBeTruthy();
      }
    }
  });

  it("GIF plots have no controls except his own function arguments at the GIF's value", () => {
    const withParams = Object.fromEntries(
      defs.filter((d) => d.params?.length).map((d) => [d.id, d.params?.map((q) => [q.id, q.value])]),
    );
    expect(withParams).toEqual({
      "hyper-time-cube-geometry": [["radiusM", 7]],
      "hyper-time-cube-emitter": [["cornerStroke", 0.25]],
      "one-emitter-pulse-cut": [["frequency", 50e6]],
      "one-emitter-source-trace": [["frequency", 50e6]],
    });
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
    expect(f0[1]?.label).toContain("Spacing between rings 1.000 AU · Since release 0.00 years");
    expect(f0[2]?.label).toContain(
      "Clock at the empty center 234 ns/h · Compactness (1 = black hole) 1.3e-10",
    );
    expect(f0[0]?.label).toBe(
      "Holding the shape would take 1.45×10²² N on every ring. Magnets supply 6.4×10⁻¹⁷ of it.",
    );
    // his GIF's frames: 1.06 y -> 0.949 AU, 246 ns/h; 2.13 y -> 0.783 AU, 298; 3.19 y -> 0.436 AU, 535
    for (const [years, text, lag] of [
      [1.06, "0.949 AU · Since release 1.06 years", "246 ns/h · Compactness (1 = black hole) 1.4e-10"],
      [2.13, "0.783 AU · Since release 2.13 years", "298 ns/h · Compactness (1 = black hole) 1.7e-10"],
      [3.19, "0.436 AU · Since release 3.19 years", "535 ns/h · Compactness (1 = black hole) 3.0e-10"],
    ] as const) {
      const i = T.frames.findIndex((f: { years: number }) => Math.abs(f.years - years) < 0.006);
      const fi = at("lattice-release-scene", {}, (8 * (i + 0.5)) / T.frames.length);
      expect(xy(fi[1]).x).toEqual(T.sites.map((s: A) => s[0] * T.frames[i].spacingAU));
      expect(xy(fi[1]).z).toEqual(T.sites.map((s: A) => s[2] * T.frames[i].spacingAU));
      expect(fi[1]?.label).toContain(text);
      expect(fi[2]?.label).toContain(lag);
    }
    // the last frame is his 0.041 AU at 3.71 years
    const end = at("lattice-release-scene", {}, 8 - 1e-6);
    expect(end[1]?.label).toContain("0.041 AU · Since release 3.71 years");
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
    expect(v.origins.length).toBe(36);
    T.sites.flat().forEach((c: number, i: number) => {
      expect(v.origins[i]).toBeCloseTo(c, 6);
      expect(v.dirs[i]).toBeCloseTo(-0.1 * T.shapeCoefficient * c, 6);
    });
    expect(xy(s[1]).x).toEqual(T.sites.map((p: A) => p[0]));
    expect(s[0]?.label).toContain("0.041 AU in 3.71 years");
  });

  it("level-7-formation: his page's 3.01 years, 1 AU, 1,000 rings; positions are fieldLab.snapshot", () => {
    const F = g("fieldLab");
    const AU = g("levelEight").AU;
    const n7 = F.configuration(7, 0);
    for (const t of [0, 2.5, 7.3, 11.9]) {
      const s = at("level-7-formation", {}, t);
      const b = F.snapshot(n7, (t / 12) * n7.count).bodies;
      expect(xy(s[1]).x[0]).toBe(b[0].p[0] / AU);
      expect(xy(s[3]).x[0]).toBe(b[1].p[0] / AU);
      expect(xy(s[3]).y[0]).toBe(b[1].p[1] / AU);
      expect(xy(s[2]).x).toEqual(b.slice(2).map((q: A) => q.p[0] / AU));
      expect(xy(s[2]).x.length).toBe(11);
    }
    const page = olRead(7);
    expect(page.facts).toEqual([
      "Orbital period3.01 years",
      "Neighbor spacing1 AU",
      "Central mass / ring mass1000×",
      "Central mass compactness6.69e-6",
      "Enclosing compactness8.19e-9",
      "Exterior clock lag per hour19.913 µs/h",
    ]);
    const s = at("level-7-formation");
    expect(s[0]?.label).toBe("Ring around the center 3.01 years");
    expect(s[1]?.label).toBe("Central mass: 1,000 rings, about 0.79 Suns");
    expect(s[2]?.label).toBe("Twelve rings, 1 AU apart");
    expect(s[3]?.label).toBe("Ring 1 · ≈932 inner orbits per trip around the center");
    // the 0.79 Suns: 207,000 planets of his benchmark planet mass
    expect(n7.primaryMass / F.configuration(6, 0).m).toBeCloseTo(207000, 6);
    expect((207000 * g("ringExperiment").latticeMassKg) / g("levelEight").SUN).toBeCloseTo(0.79274, 4);
    // the rings sit on his 1.93 AU orbit, 1 AU from their neighbours
    const r = xy(s[2]);
    expect(Math.hypot(r.x[0] ?? 0, r.y[0] ?? 0, r.z?.[0] ?? 0)).toBeCloseTo(1.93185, 4);
    expect(
      Math.hypot(
        (r.x[1] ?? 0) - (r.x[0] ?? 0),
        (r.y[1] ?? 0) - (r.y[0] ?? 0),
        (r.z?.[1] ?? 0) - (r.z?.[0] ?? 0),
      ),
    ).toBeCloseTo(1, 6);
  });

  it("level-7-ring-one: his page's 28.3 hours; positions are fieldLab.snapshot", () => {
    const F = g("fieldLab");
    const n6 = F.configuration(6, 0);
    for (const t of [0, 1.3, 2.9, 3.7]) {
      const s = at("level-7-ring-one", {}, t);
      const b = F.snapshot(n6, (t / 4) * 7).bodies;
      expect(xy(s[1]).x[0]).toBe(b[0].p[0] / 1e6);
      expect(xy(s[2]).x).toEqual(b.slice(1).map((q: A) => q.p[0] / 1e6));
      expect(xy(s[2]).y).toEqual(b.slice(1).map((q: A) => q.p[1] / 1e6));
      expect(xy(s[2]).x.length).toBe(7);
    }
    expect(olRead(6).facts[0]).toBe("Orbital period28.3 hours");
    const s = at("level-7-ring-one");
    expect(s[0]?.label).toBe("Planets around their ring 28.3 hours");
    const p = xy(s[2]);
    expect(Math.hypot(p.x[0] ?? 0, p.y[0] ?? 0, p.z?.[0] ?? 0)).toBeCloseTo(300, 6); // 300,000 km orbit
  });

  it("level-7-clocks: his page's four probe clocks; 12.0 ms/h, 39.9 s, 79.5 s, 105.5 s", () => {
    const F = g("fieldLab");
    const YEAR = g("levelEight").YEAR;
    expect(YEAR / F.DAY).toBe(365.25);
    const s = at("level-7-clocks");
    // his own readouts, read here straight from the page for each probe
    const ids = ["core7", "exterior7", "rider7", "ringcore7"];
    const printed = ["12.04 ms", "19.91 µs", "46.01 µs", "90.4 µs"];
    ids.forEach((id, i) => {
      const his = olRead(7, id);
      expect(his.rate).toBe(`${printed[i]} per distant hour`);
      const l = xy(s[i]);
      expect(l.x.length).toBe(120);
      const rate = ratioValue(his.ratio); // his printed 4-digit rate, s per s
      for (const k of [0, 37, 80, 119]) {
        const lag = (l.y[k] ?? 0) / ((l.x[k] ?? 0) * F.DAY);
        expect(lag).toBeCloseTo(rate, 15);
      }
      if (i) expect(s[i]?.label).toBe(`${his.label}: ${his.rate}`);
    });
    expect(olRead(7, "core7").year).toBe("1.759 min");
    // the numbers the GIF prints for the clock on the central mass
    const core = xy(s[0]);
    const rate = (core.y[0] ?? 0) / ((core.x[0] ?? 0) * F.DAY);
    expect(rate).toBeCloseTo(3.345e-6, 15); // his 1 − 3.345×10⁻⁶
    expect(rate * 3600e3).toBeCloseTo(12.04, 2);
    expect(rate * 138 * F.DAY).toBeCloseTo(39.88, 2);
    expect(rate * 275 * F.DAY).toBeCloseTo(79.48, 2);
    expect(core.x.at(-1)).toBe(365.25);
    expect(core.y.at(-1)).toBeCloseTo(105.56, 2); // four-digit rate; the GIF prints 105.5
    expect(s[0]?.label).toBe(
      "Clock on the central mass (207,000 planets' worth of mass below it): it loses 12.0 milliseconds per distant hour, or 1.76 minutes per distant year; ten years, about 17.6 minutes",
    );
    // the marker at the GIF's days 138 and 275 and at the end of the year
    const marker = (day: number) => at("level-7-clocks", {}, (8 * (day - 1)) / 364.25).at(-1);
    expect(marker(138)?.label).toBe(
      "day 138 on the distant clock, 12:00:00 · central-mass clock 11:59:20.12, 39.9 s behind",
    );
    expect(marker(275)?.label).toBe(
      "day 275 on the distant clock, 12:00:00 · central-mass clock 11:58:40.52, 79.5 s behind",
    );
    expect(xy(marker(138)).y[0]).toBeCloseTo(rate * 138 * F.DAY, 9);
    expect(at("level-7-clocks", {}, 8 - 1e-9).at(-1)?.label).toContain("11:58:14.44, 105.6 s behind");
  });

  it("black-hole-check uses his horizon formula and his model radius", () => {
    const E = g("levelEight");
    const F = g("fieldLab");
    const mass =
      (F.configuration(7, 0).primaryMass / F.configuration(6, 0).m) * g("ringExperiment").latticeMassKg;
    const s = at("black-hole-check");
    expect(xy(s[1]).x[0]).toBe(E.setup({ mass: mass / E.SUN, spin: 0 }).horizon / 1000);
    expect(xy(s[1]).x[0]).toBeCloseTo(2.3412, 3);
    expect(xy(s[2]).x[0]).toBe(F.configuration(7, 0).primaryRadius / 1000);
    expect(xy(s[2]).x[0]).toBe(350000);
    expect(xy(s[0]).x).toEqual([xy(s[1]).x[0], 350000]);
    expect((xy(s[2]).x[0] ?? 0) / (xy(s[1]).x[0] ?? 1)).toBeCloseTo(149494, -1);
    // his page prints the same compactness: 6.69e-6 = 2.34 km / 350,000 km
    expect(((xy(s[1]).x[0] ?? 0) / 350000).toExponential(2)).toBe("6.69e-6");
    expect(s[0]?.label).toBe(
      "The modeled radius is about 150,000 times larger. Same mass in both comparisons: about 0.79 Suns",
    );
    expect(s[1]?.label).toBe("Schwarzschild radius 2.34 km");
    expect(s[2]?.label).toBe("Radius in the model 350,000 km");
  });

  it("nested-zoom plots read latticeTest.natural, latticeInspection.scene and chamberLocal", () => {
    const N = g("latticeTest").natural;
    const I = g("latticeInspection");
    const f = at("nested-zoom-formation");
    expect(xy(f[2]).x).toEqual(N.sites.map((s: A) => s[0] * N.radiusAU));
    expect(xy(f[2]).y).toEqual(N.sites.map((s: A) => s[1] * N.radiusAU));
    expect(xy(f[2]).z).toEqual(N.sites.map((s: A) => s[2] * N.radiusAU));
    expect(xy(f[2]).x.length).toBe(12);
    expect(xy(f[0]).x.length).toBe(2 * N.edges.length + 1);
    const ring = at("nested-zoom-ring");
    const R = I.scene(["0"]);
    expect(xy(ring[2]).x).toEqual(R.bodies.slice(1).map((b: A) => b.p[0]));
    expect(xy(ring[2]).y).toEqual(R.bodies.slice(1).map((b: A) => b.p[1]));
    expect(xy(ring[2]).x.length).toBe(7);
    expect(xy(ring[1]).x).toEqual([R.bodies[0].p[0]]);
    expect(xy(ring[0]).y).toEqual(R.guides[0].path.map((p: number[]) => p[1]));
    const planet = at("nested-zoom-planet");
    const P = I.scene(["0", "0"]);
    expect(planet.length).toBe(2);
    expect(xy(planet[0]).x.length + xy(planet[1]).x.length).toBe(390);
    expect(xy(planet[0]).x.length).toBe(144);
    expect(planet[0]?.label).toContain("390 sampled sites in two layers");
    const inner = P.bodies.filter((b: A) => b.kind === "inner");
    const outer = P.bodies.filter((b: A) => b.kind === "outerBand");
    expect(xy(planet[0]).x).toEqual(inner.map((b: A) => b.p[0]));
    expect(xy(planet[0]).z).toEqual(inner.map((b: A) => b.p[2]));
    expect(xy(planet[1]).y).toEqual(outer.map((b: A) => b.p[1]));
    for (const t of [0, 1.7, 4.2]) {
      const ch = at("nested-zoom-chamber", {}, t);
      const parts = g("fieldLab").chamberLocal(t, 5, "traveling");
      const of = (type: string, k: number) =>
        parts.filter((q: { type: string }) => q.type === type).map((q: A) => q.p[k]);
      expect(ch.length).toBe(3);
      expect(xy(ch[0]).x).toEqual(of("body", 0));
      expect(xy(ch[0]).z).toEqual(of("body", 2));
      expect(xy(ch[1]).y).toEqual(of("core", 1));
      expect(xy(ch[2]).x).toEqual(of("magnet", 0));
      expect(xy(ch[0]).x.length).toBe(6);
      expect(xy(ch[1]).x.length + xy(ch[2]).x.length).toBe(4); // "four magnets"
    }
  });

  it("swing-cancels equals emittedPulse lag and steadyLag; 0.9957 at ±0.13, 0.9003 at ±0.5", () => {
    const m = g("emittedPulse").model(
      { geometry: "single", timing: "flat", frequency: 50e6, coupling: "square" },
      g("fieldLab").C,
    );
    for (const t of [0, 1.9, 4, 6.2, 8, 8.7]) {
      const A = 0.25 * (1 - Math.cos(Math.PI * Math.min(1, t / 8)));
      const s = at("swing-cancels", {}, t);
      const c = xy(s[0]);
      expect(c.x.length).toBe(321);
      expect(c.x.at(-1)).toBe(4);
      c.x.forEach((x, i) => {
        expect(c.y[i]).toBe(1 - m.lag(A * Math.cos(2 * Math.PI * x)));
      });
      const h = s[1];
      if (h?.kind !== "hline") throw new Error("no hline");
      expect(h.y).toBe(1 - m.steadyLag(A));
      expect(s[0]?.label).toBe(`Swing size ±${A.toFixed(2)}`);
    }
    const full = at("swing-cancels", {}, 8);
    expect(full[0]?.label).toBe("Swing size ±0.50");
    expect(full[1]?.label).toBe("average · Average clock rate 0.9003 s/s · Lost per hour: 359 s");
    expect(at("swing-cancels", {}, 0)[1]?.label).toBe(
      "average · Average clock rate 1.0000 s/s · Lost per hour: 0 s",
    );
    // his GIF's second frame: ±0.13 -> 0.9957 s/s, 15 s lost per hour
    const t13 = (8 / Math.PI) * Math.acos(1 - 0.13 / 0.25);
    const s13 = at("swing-cancels", {}, t13);
    expect(s13[0]?.label).toBe("Swing size ±0.13");
    expect(s13[1]?.label).toBe("average · Average clock rate 0.9957 s/s · Lost per hour: 15 s");
    expect(1 - m.steadyLag(0.13)).toBeCloseTo(0.9957, 4);
  });

  for (const [id, pattern] of [
    ["base-chamber-staggered", "traveling"],
    ["base-chamber-in-step", "sync"],
  ] as const)
    it(`${id} equals fieldLab.chamberLocal(t, 5, '${pattern}'); ±0.25 m at 1.75 m`, () => {
      const F = g("fieldLab");
      for (const t of [0, 0.8, 1.25, 2.5, 4.4]) {
        const s = at(id, {}, t);
        const parts = F.chamberLocal(t, 5, pattern);
        const of = (type: string, k: number) =>
          parts.filter((q: { type: string }) => q.type === type).map((q: A) => q.p[k]);
        expect(xy(s[1]).x).toEqual(of("body", 0));
        expect(xy(s[1]).y).toEqual(of("body", 1));
        expect(xy(s[1]).z).toEqual(of("body", 2));
        expect(xy(s[2]).x).toEqual(of("core", 0));
        expect(xy(s[3]).z).toEqual(of("magnet", 2));
        expect(xy(s[1]).x.length).toBe(6);
        expect(xy(s[3]).x.length).toBe(3);
        // spokes: centre, sphere, centre, sphere, ...
        expect(xy(s[0]).x.filter((_, i) => i % 2 === 1)).toEqual(of("body", 0));
        expect(s[1]?.label).toBe("Six spheres, ±0.25 m at 1.75 m");
      }
      // sphere distances from the centre at the start, a quarter and half of the cycle
      const radii = (t: number) => {
        const b = xy(at(id, {}, t)[1]);
        return [0, 2, 4].map((i) => +Math.hypot(b.x[i] ?? 0, b.y[i] ?? 0, b.z?.[i] ?? 0).toFixed(3));
      };
      if (pattern === "sync") {
        expect(radii(0)).toEqual([2, 2, 2]);
        expect(radii(1.25)).toEqual([1.75, 1.75, 1.75]);
        expect(radii(2.5)).toEqual([1.5, 1.5, 1.5]);
      } else {
        expect(radii(0)).toEqual([2, 1.625, 1.625]);
        expect(radii(1.25)).toEqual([1.75, 1.533, 1.967]);
      }
    });

  it("hyper-time-cube plots equal chamberBeam.frame: 7.00, 7.36, 18.6 m; slide ±0.25 m", () => {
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
    const frame = (more: object, t: number) =>
      g("chamberBeam").frame(g("fieldLab"), S, { ...sel, ...more }, t);
    for (const radiusM of [7, 4.826, 9.2]) {
      const f = frame({ radiusM, stationary: true }, 0);
      const s = at("hyper-time-cube-geometry", { radiusM });
      expect(xy(s[1]).x).toEqual(f.chambers.map((c: A) => c.center[0]));
      expect(xy(s[1]).z).toEqual(f.chambers.map((c: A) => c.center[2]));
      expect(xy(s[1]).x.length).toBe(12);
      expect(xy(s[2]).x.length).toBe(72);
      expect(xy(s[2]).z?.[0]).toBe(f.chambers[0].sources[0].off[2]);
      expect(xy(s[0]).x.length).toBe(61); // 30 icosahedron edges, each walked both ways
    }
    const s = at("hyper-time-cube-geometry");
    expect(s[0]?.label).toBe("7.36 m between neighboring centers");
    expect(s[1]?.label).toBe("7.00 m to each chamber center · About 18.6 m across");
    expect(at("hyper-time-cube-geometry", { radiusM: 4.826 })[1]?.label).toContain("4.83 m");

    for (const [t, stroke, way] of [
      [0.5, 0.25 * Math.sin(2 * Math.PI * 0.1), "outward"],
      [1.25, 0.25, "outward"],
      [2, 0.25 * Math.sin(2 * Math.PI * 0.4), "inward"],
      [3.75, -0.25, "inward"],
    ] as const) {
      const e = at("hyper-time-cube-emitter", {}, t);
      const fe = frame({ cornerStroke: 0.25 }, t);
      expect(fe.chambers[0].stroke).toBeCloseTo(stroke, 12);
      expect(xy(e[2]).x).toEqual(fe.chambers.map((c: A) => c.center[0]));
      expect(xy(e[2]).y).toEqual(fe.chambers.map((c: A) => c.center[1]));
      expect(Math.hypot(xy(e[2]).x[0] ?? 0, xy(e[2]).y[0] ?? 0, xy(e[2]).z?.[0] ?? 0)).toBeCloseTo(
        7 + stroke,
        9,
      );
      expect(Math.hypot(xy(e[1]).x[0] ?? 0, xy(e[1]).y[0] ?? 0, xy(e[1]).z?.[0] ?? 0)).toBeCloseTo(7, 9);
      expect(xy(e[3]).x[0]).toBe(fe.chambers[0].sources[0].on[0]);
      if (Math.abs(stroke) < 0.249) expect(e[2]?.label).toContain(`All 12 sliding ${way}`);
    }
    expect(at("hyper-time-cube-emitter", {}, 1.25)[2]?.label).toContain("stroke +0.250 m");
    const half = at("hyper-time-cube-emitter", { cornerStroke: 0.1 }, 1.25);
    expect(xy(half[2]).x).toEqual(frame({ cornerStroke: 0.1 }, 1.25).chambers.map((c: A) => c.center[0]));
  });

  it("one-emitter plots equal emittedPulse at(p).sample(t) at the GIF's 46.5, 92.9, 139.4 and 180 ns", () => {
    const C = g("fieldLab").C;
    const model = (frequency: number) =>
      g("emittedPulse").model({ geometry: "single", timing: "flat", frequency, coupling: "square" }, C);
    const m = model(50e6);
    expect(m.pulseWidth * 1e9).toBeCloseTo(80, 9); // four cycles at 50 MHz
    const step = 110 / 80;
    for (const ns of [0, 46.5, 92.9, 139.4, 179.9]) {
      const t = (8 * ns) / 180;
      const T = ((t / 8) % 1) * 180e-9;
      const s = at("one-emitter-pulse-cut", {}, t);
      expect(s.length).toBe(2); // the cut and the emitter, nothing else
      const h = s[0];
      if (h?.kind !== "heatmap") throw new Error("no heatmap");
      expect(h.label).toBe(`ψ·r · ${ns.toFixed(1)} ns after firing`);
      expect([h.x, h.y]).toEqual([
        [-55, 55],
        [-55, 55],
      ]);
      for (const [i, j] of [
        [44, 40],
        [47, 43],
        [40, 49],
        [62, 40],
        [3, 77],
        [70, 12],
      ] as const) {
        const x = -55 + step * i;
        const y = -55 + step * j;
        expect(h.v[j * 81 + i]).toBeCloseTo((m.at([x, y, 0])?.sample(T) ?? 0) * Math.hypot(x, y), 5);
      }
      expect(xy(s[1]).x).toEqual([m.emitters[0].p[0]]);
      // the trace is drawn up to this time only
      const tr = xy(at("one-emitter-source-trace", {}, t)[0]);
      const a = m.at([0.5, 0, 0]);
      expect(tr.x.at(-1)).toBeCloseTo(ns, 9);
      expect(Math.max(...tr.x)).toBeCloseTo(ns, 9);
      expect(tr.x.length).toBeGreaterThanOrEqual(2);
      tr.x.forEach((v, i) => {
        expect(tr.y[i]).toBe(a.sample(v * 1e-9 + 0.5 / C));
      });
      expect(at("one-emitter-source-trace", {}, t)[0]?.label).toBe(`${ns.toFixed(1)} ns after firing`);
    }
    // at 46.5 ns the pulse has reached 13.9 m and not 28 m; by 139.4 ns the centre is silent again
    const cut = (ns: number) =>
      at("one-emitter-pulse-cut", {}, (8 * ns) / 180)[0] as Extract<Series, { kind: "heatmap" }>;
    expect(cut(46.5).v[40 * 81 + 44]).not.toBe(0); // 5.5 m out
    expect(cut(46.5).v[40 * 81 + 62]).toBe(0); // 30 m out
    expect(cut(139.4).v[40 * 81 + 44]).toBe(0);
    expect(cut(139.4).v[40 * 81 + 62]).not.toBe(0);
    // four cycles, then silence: nothing after 80 ns at 50 MHz, after 40 ns at 100 MHz
    const end = xy(at("one-emitter-source-trace", {}, 8 - 1e-9)[0]);
    expect(Math.max(...end.y.slice(end.x.findIndex((v) => v > 81)).map(Math.abs))).toBe(0);
    expect(Math.max(...end.y.map(Math.abs))).toBeGreaterThan(0.5);
    const at100 = xy(at("one-emitter-source-trace", { frequency: 100e6 }, 8 - 1e-9)[0]);
    const a100 = model(100e6).at([0.5, 0, 0]);
    at100.x.forEach((v, i) => {
      expect(at100.y[i]).toBe(a100.sample(v * 1e-9 + 0.5 / C));
    });
    expect(Math.max(...at100.y.slice(at100.x.findIndex((v) => v > 41)).map(Math.abs))).toBe(0);
  });

  it.skipIf(!process.env.TM_SLOW)(
    "exchange-rates: ×1, ×38 and ×12,500 from three solves of his analyze()",
    { timeout: 900_000 },
    () => {
      const d = def("exchange-rates");
      expect(d.params).toBeUndefined();
      expect(d.slowSeconds).toBeGreaterThan(0);
      const t0 = performance.now();
      const s = at("exchange-rates");
      console.log(`exchange-rates (three solves): ${((performance.now() - t0) / 1000).toFixed(1)} s`);
      check(s);
      // always the same three points, whatever was drawn before
      expect(s.length).toBe(3);
      expect(at("exchange-rates")).toEqual(s);
      expect(s.map((q) => xy(q).x[0])).toEqual([0, 1, 2]);
      const sw = g("createStasisWave")(g("fieldLab"), g("emittedPulse"), g("temporalCrystal"));
      const crystal = (design: string, lasers: string) => ({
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
        design,
        lasers,
        stasis: { set: "cube8", phasing: "bright", outer: "none", arms: "off", outerDistance: 21 },
      });
      // direct, uncached calls of his analyze for the bare crystal and the Mantle
      const bare = sw.analyze(crystal("none", "standard"), { radial: 28, radius: 46 });
      const shell = sw.analyze(crystal("shell", "standard"), { radial: 28, radius: 46 });
      expect(bare.sites).toBe(250);
      expect(shell.sites).toBe(712);
      expect(lagPerWatt(get, 2).sites).toBe(4738);
      expect(bare.lagPerW).toBeCloseTo(9.8064e-52, 55);
      expect(lagPerWatt(get, 0).lagPerW).toBe(bare.lagPerW);
      expect(xy(s[0]).y[0]).toBe(1);
      expect(xy(s[1]).y[0]).toBe(shell.lagPerW / bare.lagPerW);
      expect(xy(s[1]).y[0]).toBeCloseTo(38.53, 1);
      expect(xy(s[2]).y[0]).toBe(lagPerWatt(get, 2).lagPerW / bare.lagPerW);
      expect(xy(s[2]).y[0]).toBeGreaterThan(12500);
      expect(xy(s[2]).y[0]).toBeLessThan(12630);
      expect(s.map((q) => q.label)).toEqual([
        "×1 Bare Temporal Crystal",
        "×38.5 Temporal Mantle",
        `×${Math.round(xy(s[2]).y[0] ?? 0).toLocaleString("en-US")} Temporal Reflectors`,
      ]);
    },
  );
});
