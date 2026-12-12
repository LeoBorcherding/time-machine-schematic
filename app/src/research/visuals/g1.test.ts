// Group g1: every def builds finite series from his unmodified scripts, and the plotted numbers equal
// direct calls of his functions (and the numbers his GIFs print).
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import { defaultParams, makeSpec } from "../plots";
import { binary, CLIP, defs, frameAt, outsideScene, ring200, SLOW, visuals } from "./g1";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);
const L = g("fieldLab");
const E = g("ringExperiment");
const def = (id: string) => {
  const d = defs.find((q) => q.id === id);
  if (!d) throw new Error(id);
  return d;
};
const at = (id: string, t = 0, params: Record<string, number> = {}) =>
  def(id).series(get, { ...defaultParams(def(id)), ...params }, t);
function find<K extends Series["kind"]>(ss: Series[], kind: K, label: string) {
  const s = ss.find((q) => q.kind === kind && q.label.startsWith(label));
  if (!s) throw new Error(`no ${kind} "${label}" in ${ss.map((q) => q.label).join(" | ")}`);
  return s as Extract<Series, { kind: K }>;
}
const xyz = (s: Extract<Series, { kind: "points" | "line" }>, i = 0) =>
  [s.x[i], s.y[i], s.z?.[i] ?? 0] as [number, number, number];

function check(ss: Series[]) {
  expect(ss.length).toBeGreaterThan(0);
  for (const s of ss) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, s.label).toBeGreaterThan(0);
      expect(s.y.length).toBe(s.x.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])]) expect(Number.isFinite(v), s.label).toBe(true);
    } else if (s.kind === "surface" || s.kind === "heatmap") {
      const v = s.kind === "surface" ? s.z : s.v;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter(Number.isFinite).length).toBeGreaterThanOrEqual(0.9 * v.length);
    } else if (s.kind === "vectors") {
      for (const v of [...s.origins, ...s.dirs]) expect(Number.isFinite(v)).toBe(true);
    }
  }
}

describe("g1 defs build from his scripts", () => {
  for (const d of defs)
    it(`${d.id} is finite at t = 0 and while playing`, () => {
      const spec = makeSpec(d, get);
      expect(spec.dims).toBe(d.dims ?? 2);
      check(spec.series);
      if (d.animate) {
        check(d.series(get, defaultParams(d), 1.7));
        const t0 = performance.now();
        for (let i = 0; i < 20; i++) d.series(get, defaultParams(d), 2 + i * 0.016);
        console.log(`${d.id}: ${((performance.now() - t0) / 20).toFixed(2)} ms/frame`);
      }
    });

  it("ids are unique and every visual points at real defs", () => {
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    expect(visuals.length).toBe(13);
    const used = new Set<string>();
    for (const v of visuals) {
      expect(v.kind).toBe("gif");
      expect(v.plots.length).toBeGreaterThan(0);
      for (const p of v.plots) {
        expect(
          defs.some((d) => d.id === p),
          p,
        ).toBe(true);
        used.add(p);
      }
    }
    expect(used.size).toBe(defs.length);
  });
});

describe("g1 plotted values equal his functions", () => {
  it("core-magnet-axes draws chamberLocal's core axis", () => {
    const t = 1.7;
    const ss = at("core-magnet-axes", t);
    const n = L.chamberLocal(t * SLOW, 5)[6].n; // slider default 2 Hz is his default (null)
    const axis = find(ss, "line", "Spin axis");
    [0, 1, 2].forEach((k) => {
      expect(xyz(axis, 1)[k]).toBeCloseTo(0.4 * n[k], 12);
    });
    expect(g("temporalSources").defaultSpin()).toBe(2);
    expect(find(at("core-magnet-axes"), "line", "Spin axis").label).toContain("45.0°");
    const n3 = L.chamberLocal(t * SLOW, 5, "traveling", 3.5)[6].n;
    expect(xyz(find(at("core-magnet-axes", t, { precessionHz: 3.5 }), "line", "Spin axis"), 1)[0]).toBe(
      0.4 * n3[0],
    );
  });

  it("orbit-magnets-paths draws chamberLocal's three magnets", () => {
    const t = 1.7;
    const ss = at("orbit-magnets-paths", t);
    const parts = L.chamberLocal(t * SLOW, 5);
    ["XY", "YZ", "ZX"].forEach((name, i) => {
      expect(xyz(find(ss, "points", `${name} electromagnet`))).toEqual(parts[7 + i].p);
    });
    expect(find(at("orbit-magnets-paths"), "points", "XY electromagnet").label).toContain("0.65 m");
  });

  it("time-chamber-ten-parts draws chamberLocal's ten parts", () => {
    const t = 1.7;
    for (const [pattern, name] of [
      [3, "traveling"],
      [0, "fixed"],
    ] as const) {
      const ss = at("time-chamber-ten-parts", t, { pattern });
      const parts = L.chamberLocal(t * SLOW, 5, name);
      const spheres = find(ss, "points", "6 Mass Spheres");
      expect(spheres.x.length).toBe(6);
      for (let i = 0; i < 6; i++) expect(xyz(spheres, i)).toEqual(parts[i].p);
      expect(xyz(find(ss, "points", "3 Orbit Magnets"), 2)).toEqual(parts[9].p);
    }
    expect(find(at("time-chamber-ten-parts"), "points", "1 Core Magnet").label).toContain(
      "5,050 t, 4.6 m across",
    );
  });

  it("time-cube-corners and six-cube-network draw his placements", () => {
    const t = 1.7;
    const corners = find(at("time-cube-corners", t), "points", "8 Time Chambers");
    L.cubePlacements(t * 0.5).forEach((p: { c: number[] }, i: number) => {
      expect(xyz(corners, i)).toEqual(p.c);
    });
    const edges = find(at("time-cube-corners", 0), "line", "Cube edges");
    // every stroke of the edge path is a real cube edge: exactly one coordinate changes
    for (let i = 1; i < edges.x.length; i++)
      expect([0, 1, 2].filter((k) => xyz(edges, i)[k] !== xyz(edges, i - 1)[k]).length).toBe(1);
    const all = L.placements({ level: 3, layout: "research" }, t * 0.5);
    const net = find(at("six-cube-network", t), "points", "48 Time Chambers (6 cubes × 8)");
    expect(net.x.length).toBe(48);
    all.forEach((p: { c: number[] }, i: number) => {
      expect(xyz(net, i)).toEqual(p.c);
    });
  });

  it("layered-lattice-cutaway draws inspectionData's sites", () => {
    const I = g("inspectionData");
    const ss = at("layered-lattice-cutaway");
    const inner = find(ss, "points", "Inner band (144");
    const outer = find(ss, "points", "Outer band (246");
    expect(inner.x.length + outer.x.length).toBe(I.sites.length);
    expect(xyz(outer)).toEqual(I.sites.find((s: { inner: boolean }) => !s.inner).p);
    expect(find(ss, "line", "Cavity").x[0]).toBe(I.inner);
    expect(find(ss, "line", "Planet radius, 6,371 km").x[0]).toBe(I.radius);
  });

  it("moving-temporal-wells is fieldLab.gravity on his binary and prints the GIF's numbers", () => {
    const c5 = binary(get);
    expect(c5.m).toBe(7.615178607309e24);
    expect(L.configuration(5, 0).m).not.toBe(c5.m); // his cached config is not mutated
    const lag = (t: number, x: number, y: number) =>
      3600e9 * L.gravity(c5, L.snapshot(c5, (2 * t) / 8), x, y, 0);
    for (const t of [0, 1.7, 2, 4]) {
      const ss = at("moving-temporal-wells", t);
      const bary = find(ss, "points", "Fixed barycenter");
      const outer = find(ss, "points", "Fixed outer clock");
      expect(-xyz(bary)[2]).toBe(lag(t, 0, 0));
      expect(-xyz(bary)[2]).toBeCloseTo(1357.24, 1);
      expect(bary.label).toBe("Fixed barycenter 1,357 ns/h");
      expect(xyz(outer)[0]).toBe(9e7);
      expect(-xyz(outer)[2]).toBe(lag(t, 9e7, 0));
      const surf = find(ss, "surface", "Clock rates");
      // grid node (i, j) = (30, 12): x = -1.2e8 + 30 * 5e6, y = -1.2e8 + 12 * 5e6
      expect(surf.z[12 * 49 + 30]).toBe(Math.fround(Math.max(-CLIP, -lag(t, 3e7, -6e7))));
      expect(surf.z[24 * 49 + 24]).toBeCloseTo(-1357.24, 1);
      expect(Math.min(...surf.z)).toBe(-CLIP);
      const bodies = find(ss, "points", "Orbiting lattices");
      expect(xyz(bodies, 1)).toEqual(L.snapshot(c5, (2 * t) / 8).bodies[1].p);
    }
    // bodies in line with the probe (t = 0, half an orbit at t = 4), then broadside (t = 2)
    expect(find(at("moving-temporal-wells", 0), "points", "Fixed outer clock").label).toContain("509 ns/h");
    expect(-xyz(find(at("moving-temporal-wells", 0), "points", "Fixed outer clock"))[2]).toBeCloseTo(
      508.96,
      2,
    );
    expect(-xyz(find(at("moving-temporal-wells", 2), "points", "Fixed outer clock"))[2]).toBeCloseTo(
      429.2,
      2,
    );
    expect(find(at("moving-temporal-wells", 2), "points", "Fixed outer clock").label).toContain("429 ns/h");
    // the page's falling-clock figure, about 346 ns/h at 125,000 km
    expect(
      -xyz(find(at("moving-temporal-wells", 0, { x: 1.25e8 }), "points", "Fixed outer clock"))[2],
    ).toBeCloseTo(345.65, 2);
  });

  it("well-passes-clock trace and map are the same gravity sweep", () => {
    const c5 = binary(get);
    const tr = find(at("well-passes-clock-trace"), "line", "Lag over one orbit");
    Array.from(tr.x).forEach((f, i) => {
      expect(tr.y[i]).toBe(3600e9 * L.gravity(c5, L.snapshot(c5, 2 * f), 9e7, 0, 0));
    });
    expect(tr.y[0]).toBeCloseTo(508.96, 2);
    expect(tr.y[50]).toBeCloseTo(429.2, 2);
    expect(tr.y[100]).toBeCloseTo(508.96, 2);
    expect(tr.y[150]).toBeCloseTo(429.2, 2);
    expect(tr.label).toContain("429.2 to 509.0 ns/h (swing 79.8)");
    const mark = find(at("well-passes-clock-trace", 2), "points", "Marked clock now");
    expect(mark.x[0]).toBe(0.25);
    expect(mark.y[0]).toBe(3600e9 * L.gravity(c5, L.snapshot(c5, 0.5), 9e7, 0, 0));
    const t = 1.7;
    const map = find(at("well-passes-clock-map", t), "heatmap", "Clock lag");
    const sc = L.snapshot(c5, (2 * t) / 8);
    // node (i, j) = (45, 30): x = -1.2e8 + 45 * 4e6 = 6e7, y = 0
    expect(map.v[30 * 61 + 45]).toBe(Math.fround(Math.min(CLIP, 3600e9 * L.gravity(c5, sc, 6e7, 0, 0))));
    expect(map.v[30 * 61 + 30]).toBeCloseTo(1357.24, 1);
  });

  it("binary-potential-wells and binary-wave-strain use his native Level 5 binary", () => {
    const cfg = L.configuration(5, 0);
    const t = 1.7;
    const surf = find(at("binary-potential-wells", t), "surface", "Binary gravitational potential");
    const sc = L.snapshot(cfg, (2 * t) / 8);
    // node (i, j) = (20, 20) is the barycenter; (30, 8): x = 3.5e7, y = -4.2e7
    expect(surf.z[20 * 41 + 20]).toBe(Math.fround(-3600e9 * L.gravity(cfg, sc, 0, 0, 0)));
    expect(surf.z[20 * 41 + 20]).toBeCloseTo(-1026.57, 1);
    expect(surf.z[8 * 41 + 30]).toBeCloseTo(-3600e9 * L.gravity(cfg, sc, 3.5e7, -4.2e7, 0), 3);
    const h = find(at("binary-wave-strain"), "line", "Strain amplitude");
    Array.from(h.x).forEach((d, i) => {
      expect(h.y[i]).toBe(L.radiativeBinary(cfg, d));
    });
    const ly = find(at("binary-wave-strain"), "points", "At 1 light-year");
    expect(ly.y[0]).toBe(L.radiativeBinary(cfg, 9.461e15));
    expect((ly.y[0] as number) / 6.446e-29).toBeCloseTo(1, 3);
  });

  it("binary-orbit-balance draws snapshot bodies; black-hole-clock-orbit draws kerr", () => {
    const cfg = L.configuration(5, 0);
    const t = 1.7;
    const ss = at("binary-orbit-balance", t);
    const bodies = find(ss, "points", "Two spherical-average lattices");
    expect([bodies.x[0], bodies.y[0]]).toEqual(L.snapshot(cfg, (2 * t) / 8).bodies[0].p.slice(0, 2));
    expect(bodies.label).toContain("1,790 m/s");
    const pull = find(ss, "vectors", "Inward pull");
    const [dx, dy, ox, oy] = [pull.dirs[0], pull.dirs[1], pull.origins[0], pull.origins[1]] as number[] as [
      number,
      number,
      number,
      number,
    ];
    expect(dx * ox + dy * oy).toBeLessThan(0);

    const O = g("orbitLab");
    const k = O.kerr(8, 0, 0, 1.98847e40);
    const bh = at("black-hole-clock-orbit", t);
    const clock = find(bh, "points", "Clock ticks");
    const p = k.position((t / 6) * k.cycle);
    expect(clock.x[0]).toBe(4 * p[0]);
    expect(clock.y[0]).toBe(4 * p[1]);
    expect(clock.label).toContain(`${(1 - k.meanLoss).toFixed(4)} s per far second (stable orbit)`);
    expect(find(bh, "line", "Stability boundary").label).toBe("Stability boundary at 3.00");
    expect(find(bh, "line", "Clock orbit").label).toBe("Clock orbit at 4.00");
    // the page's 0.707 s per far second at 3 horizon radii
    expect(find(at("black-hole-clock-orbit", 0, { radius: 6 }), "points", "Clock ticks").label).toContain(
      "0.7071 s",
    );
  });

  it("two-clocks-same-trip is kerr(8, 0, 0).meanLoss and prints 10 s against 7.91 s", () => {
    const loss = g("orbitLab").kerr(8, 0, 0, 1.98847e40).meanLoss;
    const end = at("two-clocks-same-trip", 9);
    const far = find(end, "line", "Distant reference clock");
    const trav = find(end, "line", "Clock carried by the traveler");
    expect(far.label).toBe("Distant reference clock 10.00 s");
    expect(trav.label).toBe("Clock carried by the traveler 7.91 s");
    expect(trav.y[1]).toBe(10 * (1 - loss));
    // the GIF's frame pairs
    for (const [d, tr] of [
      [2.58, "2.04"],
      [5.17, "4.09"],
      [7.75, "6.13"],
    ] as const)
      expect((d * (1 - loss)).toFixed(2)).toBe(tr);
    const mid = find(at("two-clocks-same-trip", 4), "line", "Clock carried by the traveler");
    expect(mid.y[1]).toBe(5 * (1 - loss));
    const spun = find(at("two-clocks-same-trip", 9, { radius: 10, spin: 0.5 }), "line", "Clock carried");
    expect(spun.y[1]).toBe(10 * (1 - g("orbitLab").kerr(10, 0.5, 0, 1.98847e40).meanLoss));
  });

  it("ring-nudge cards read ringExperiment's frames and print the GIF's spacing errors", () => {
    const runOf = (key: string) => E.smallerCases.find((c: { key: string }) => c.key === key);
    expect(E.smallerNudgeKm).toBe(30);
    for (const [id, key, name] of [
      ["ring-nudge-gravity-alone", "gravity", "Gravity alone"],
      ["ring-nudge-magnetic-feedback", "ideal", "Magnetic feedback"],
    ] as const) {
      const run = runOf(key);
      // t = 5 s is orbit 9: exactly his stored frame 432
      const ss = at(id, 5);
      const fr = run.frames[432];
      expect(fr.orbit).toBe(9);
      const planets = find(ss, "points", name);
      for (let i = 0; i < 7; i++) expect([planets.x[i], planets.y[i]]).toEqual(fr.positions[i]);
      expect(planets.label).toContain(`spacing error ${fr.errorPct.toFixed(2)}% at orbit 9.00`);
      const center = find(ss, "points", "Central body (136 planets)");
      expect([center.x[0], center.y[0]]).toEqual(fr.positions[7]);
      const slots = find(ss, "points", "Assigned slots");
      expect([slots.x[3], slots.y[3]]).toEqual(E.nominal[3]);
      expect(find(at(id, 0), "points", name).label).toContain("spacing error 0.01% at orbit 0.00");
    }
    const g0 = runOf("gravity");
    // the GIF's readouts, from blended frames
    expect(frameAt(g0, 4.63).errorPct).toBeCloseTo(0.78, 1);
    expect(frameAt(g0, 9.26).errorPct).toBeCloseTo(4.52, 1);
    expect(frameAt(runOf("ideal"), 9.26).errorPct).toBeCloseTo(1.04, 1);
    expect(frameAt(runOf("ideal"), 13.89).errorPct).toBeCloseTo(1.72, 1);
    // gravity card freezes at contact, 14.17 orbits
    expect(g0.summary.endOrbits).toBeCloseTo(14.17, 2);
    expect(find(at("ring-nudge-gravity-alone", 9.9), "points", "Gravity alone").label).toContain(
      "at orbit 14.17 (contact)",
    );
    const err = at("ring-nudge-spacing-error", 5);
    const line = find(err, "line", "Gravity alone");
    expect(line.y[100]).toBe(g0.frames[100].errorPct);
    expect(line.x[100]).toBe(g0.frames[100].orbit);
    expect(find(err, "line", "Magnetic feedback").label).toBe("Magnetic feedback, ends at 18.00 orbits");
    expect(find(err, "points", "Gravity alone now").y[0]).toBe(g0.frames[432].errorPct);
  });

  it("time-ring-clock-spots prints 14.4, 24.0 and 68.3 µs/h from fieldLab.gravity and deficit", () => {
    const { c, k, omega } = ring200(get);
    expect(k).toBeCloseTo(200, 9);
    expect(c.m).toBe(E.latticeMassKg);
    expect(L.configuration(6, 0).m).not.toBe(c.m);
    expect(((2 * Math.PI) / omega / 3600).toFixed(1)).toBe("28.3"); // the page's 28.3 h
    const s0 = L.snapshot(c, 0);
    const R = c.r + c.bodyRadius * (1 + 1e-7);
    const direct = {
      held: 3600e6 * L.gravity(c, s0, c.r + c.bodyRadius + 1e7, 0, 0),
      rider: 3600e6 * (L.gravity(c, s0, R, 0, 0) + L.deficit((omega * R) / L.C)),
      core: (() => {
        const q = c.primaryRadius * (1 + 1e-7);
        return 3600e6 * L.gravity(c, s0, q * Math.cos(Math.PI / 7), q * Math.sin(Math.PI / 7), 0);
      })(),
    };
    expect(direct.held).toBeCloseTo(14.418, 2);
    expect(direct.rider).toBeCloseTo(23.954, 2);
    expect(direct.core).toBeCloseTo(68.342, 2);
    for (const t of [0, 1.7]) {
      const ss = at("time-ring-clock-spots", t);
      expect(find(ss, "points", "Held outside a planet").label).toBe("Held outside a planet 14.4 µs/h");
      expect(find(ss, "points", "Standing on a planet").label).toBe("Standing on a planet 24.0 µs/h");
      expect(find(ss, "points", "On the central mass").label).toBe("On the central mass 68.3 µs/h");
      const sc = L.snapshot(c, (7 * t) / 10);
      const planets = find(ss, "points", "7 planet-sized lattices");
      expect(xyz(planets, 0)).toEqual(sc.bodies.filter((b: { type: string }) => b.type === "planet")[0].p);
      // the held clock rides 10,000 km above planet 1
      const held = find(ss, "points", "Held outside a planet");
      expect(Math.hypot(...xyz(held)) - Math.hypot(...xyz(planets, 0))).toBeCloseTo(c.bodyRadius + 1e7, 3);
    }
    const held0 = find(at("time-ring-clock-spots", 0), "points", "Held outside a planet");
    expect(xyz(held0)).toEqual([c.r + c.bodyRadius + 1e7, 0, 0]);
    expect(find(at("time-ring-clock-spots"), "line", "Shared orbit").label).toContain("18.5 km/s");
    expect(find(at("time-ring-clock-spots"), "points", "Center").label).toBe("Center: 200 planets");
  });

  it("held-clock plots are fieldLab.gravity on his feedback run and print 4.870 µs and 2.1 ns/h", () => {
    const run = E.smallerCases.find((c: { key: string }) => c.key === "ideal");
    const lagOf = (fr: { positions: number[][]; orbit: number }, pos = 2) =>
      L.gravity({ kind: "ring" }, outsideScene(get, fr), pos * 3e8, 0, 0);
    expect(3600e9 * lagOf(run.frames[0])).toBeCloseTo(4870.4025, 3);
    const first = find(at("held-clock-outside-ring", 0), "points", "Held clock, 600,000 km out");
    expect(first.label).toContain("4.870 µs per distant hour · orbit 0.0 of 18");
    expect(first.x[0]).toBe(6e8);
    // t = 6 s is orbit 9: his stored frame 432
    const fr = run.frames[432];
    const ss = at("held-clock-outside-ring", 6);
    const a = fr.orbit * run.rotation * L.TAU;
    const planets = find(ss, "points", "Seven planet-sized lattices");
    const [x, y] = fr.positions[2];
    expect(planets.x[2]).toBe((x * Math.cos(a) - y * Math.sin(a)) * 3e8);
    expect(planets.y[2]).toBe((x * Math.sin(a) + y * Math.cos(a)) * 3e8);
    expect(find(ss, "points", "Central mass, 136 lattices").x.length).toBe(1);

    const all = run.frames.map((f: { positions: number[][]; orbit: number }) => lagOf(f));
    const mean = all.reduce((p: number, q: number) => p + q, 0) / all.length;
    const wob = at("held-clock-wobble", 6);
    const line = find(wob, "line", "Wobble over the last orbit");
    expect(line.label).toContain("peak to peak 2.1 ns/h");
    expect(3600e9 * (Math.max(...all) - Math.min(...all))).toBeCloseTo(2.088, 2);
    expect(line.x.length).toBe(49); // 48 stored frames of the last orbit + now
    expect(line.x[0]).toBe(-1);
    expect(line.y[0]).toBe(3600e9 * (all[384] - mean));
    expect(line.y[48]).toBe(3600e9 * (all[432] - mean));
    expect(find(wob, "points", "Now").label).toBe(
      `Now ${(3600e6 * all[432]).toFixed(3)} µs per distant hour · orbit 9.0 of 18`,
    );
    // another probe position is the same call at that position
    const w3 = find(at("held-clock-wobble", 6, { position: 3 }), "points", "Now");
    const all3 = run.frames.map((f: { positions: number[][]; orbit: number }) => lagOf(f, 3));
    expect(w3.y[0]).toBe(
      3600e9 * (all3[432] - all3.reduce((p: number, q: number) => p + q, 0) / all3.length),
    );
  });
});
