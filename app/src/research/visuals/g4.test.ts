// g4 (Time Stasis Chamber GIFs): every def builds finite series against his unmodified lab scripts,
// and its plotted values equal direct calls of his functions (plus the numbers his GIFs print).
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import type { PlotDef } from "../plot-def";
import { defaultParams, makeSpec } from "../plots";
import envelope from "./data/g4-stasis-envelope.json";
import { defs, visuals } from "./g4";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);
const inv = g("calmChamber").inventory;
const all = g("calmChamber").create("calm-all");
const C: number = g("fieldLab").C;

const def = (id: string) => {
  const d = defs.find((x) => x.id === id);
  if (!d) throw new Error(id);
  return d;
};
const at = (id: string, t = 0, params: Record<string, number> = {}) => {
  const d = def(id);
  return d.series(get, { ...defaultParams(d), ...params }, t);
};
function xy(s: Series | undefined) {
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error("not a line/points series");
  return { x: Array.from(s.x), y: Array.from(s.y), label: s.label };
}

function check(d: PlotDef, series: Series[]) {
  expect(series.length).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, `${d.id} ${s.label}`).toBeGreaterThan(0);
      expect(s.x.length).toBe(s.y.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])])
        expect(Number.isFinite(v), `${d.id} ${s.label}`).toBe(true);
    } else if (s.kind === "heatmap" || s.kind === "surface") {
      const v = s.kind === "heatmap" ? s.v : s.z;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter((n) => Number.isFinite(n)).length).toBeGreaterThanOrEqual(0.9 * v.length);
    } else if (s.kind === "mesh") {
      for (const v of s.positions) expect(Number.isFinite(v)).toBe(true);
    } else if (s.kind === "hline") expect(Number.isFinite(s.y)).toBe(true);
  }
}

describe("g4 defs build finite series from his code", () => {
  for (const d of defs)
    it(d.id, { timeout: 60_000 }, () => {
      const spec = makeSpec(d, get);
      expect(spec.provenance).toBe("computed-from-austins-model");
      check(d, spec.series);
      if (d.animate) {
        const t0 = performance.now();
        const frame = d.series(get, defaultParams(d), 1.7);
        console.log(`${d.id}: ${(performance.now() - t0).toFixed(2)} ms/frame`);
        check(d, frame);
      }
      for (const p of d.params ?? [])
        expect(d.calls, `${d.id}.${p.id}`).toContain(
          ({ L: "focus" } as Record<string, string>)[p.id] ?? p.id,
        );
    });

  it("ids are unique and every visual points at real defs", async () => {
    const { plotDefById } = await import("../plots");
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    expect(visuals.length).toBe(13);
    for (const v of visuals) {
      for (const id of v.plots) expect(plotDefById.has(id), `${v.id} -> ${id}`).toBe(true);
      expect(v.plots.length > 0).toBe(v.status === "live");
      if (v.status !== "live") expect(v.reason).toBeTruthy();
    }
  });
});

describe("g4 plotted values are his numbers", () => {
  it("radiation-ball-balance equals stasisFocus.create samples; focus ×10,000 gives one tenth", () => {
    const m = g("stasisFocus").create({ focus: 1e4 }, C, g("fieldLab").G);
    const series = at("radiation-ball-balance", 0, { L: 4 });
    expect(series.length).toBe(1);
    const rate = xy(series[0]);
    m.samples.forEach((s: { r: number; rate: number }, i: number) => {
      expect(rate?.x[i]).toBe(s.r / m.radius);
      expect(rate?.y[i]).toBe(s.rate / m.edgeRate);
    });
    expect(m.edgeRate / m.mean).toBeCloseTo(10.0, 2);
    expect(rate?.label).toContain("÷ 10.0");
    // the GIF's "×25,890 → ÷ 12.7" and "×31 → ÷ 2.4"
    expect(at("radiation-ball-balance", 0, { L: Math.log10(25890) })[0]?.label).toContain("÷ 12.7");
    expect(at("radiation-ball-balance", 0, { L: Math.log10(31) })[0]?.label).toContain("÷ 2.4");
    expect(rate.label).toContain(`focus ×${m.focusRatio.toPrecision(3)}`);
    expect(m.focusRatio).toBeCloseTo(1e4, -1);
  });

  it("three-sevenths-compactness equals 2·profile().mass and settles at 3/7", { timeout: 60_000 }, () => {
    const F = g("stasisFocus");
    const s = at("three-sevenths-compactness");
    const curve = xy(s[0]);
    const p = F.profile(10 ** -2, 8e-3);
    expect(curve.x[0]).toBe(Math.log10(p.rc / p.edge));
    expect(curve.y[0]).toBe(2 * p.mass);
    const q = F.profile(10 ** 3, 8e-3);
    const i = curve.x.indexOf(Math.log10(q.rc / q.edge));
    expect(curve.y[i]).toBe(2 * q.mass);
    expect(Math.max(...curve.y)).toBeCloseTo(0.493, 3); // page: "peaks at about 0.493"
    expect(curve.y.at(-1)).toBeCloseTo(3 / 7, 3);
    const near = (x: number) =>
      curve.y[curve.x.reduce((b, v, k) => (Math.abs(v - x) < Math.abs((curve.x[b] ?? 0) - x) ? k : b), 0)];
    expect(near(5.3)).toBeCloseTo(0.43, 3); // GIF "×10^5.3 → 0.430"
    expect(near(8.7)).toBeCloseTo(0.429, 3); // GIF "×10^8.7 → 0.429"
    const peak = xy(s[3]);
    expect(peak.y[0]).toBe(F.stableLimit().compactness);
    expect(peak.y[0]).toBe(0.4926);
    expect(s[1]).toMatchObject({ kind: "hline", y: 3 / 7 });
  });

  it("load-bearing-crystal-to-scale carries his stasis_envelope2.run output", () => {
    const s = at("load-bearing-crystal-to-scale").map((v) => xy(v));
    const [w, b] = envelope.map((e) => e.result);
    expect(envelope.map((e) => e.args)).toEqual([
      [1.0, 0, 0, 0.088, 0.0086],
      [0.8, -0.9, 0.9, 0.088, 0.0086],
    ]);
    expect(s[0]?.x[0]).toBe(((w?.Ro ?? 0) * inv.room_radius) / 1e3);
    expect(s[1]?.x[0]).toBe(((b?.Ro ?? 0) * inv.room_radius) / 1e3);
    expect(s[2]?.x[0]).toBe(inv.outer_radius / 1e3);
    // ground-truth.md:263-269 and the GIF: 15.3 km / 2.52 Suns, 0.80 km / 0.168 Suns, 19× smaller, 15× lighter
    expect(s[0]?.x[0]).toBeCloseTo(15.27, 2);
    expect(s[1]?.x[0]).toBeCloseTo(0.8, 2);
    expect(s[0]?.label).toContain("30.5 km across · 2.52 Suns");
    expect(s[1]?.label).toContain("1.60 km across · 0.168 Suns, 19.1× smaller, 15.0× lighter");
    expect(s[2]?.label).toContain("2.09 km across · 0.241 Suns · waves off 0.55 s/s");
  });

  it("stasis-core-flat-clock equals rateAt and is one value across the room", () => {
    const [full, off] = at("stasis-core-flat-clock").map(xy);
    full?.x.forEach((r, i) => {
      expect(full.y[i]).toBe(all.rateAt(r, 1));
      expect(off?.y[i]).toBe(all.rateAt(r, 0));
    });
    expect(full?.y[0]).toBeCloseTo(0.0086, 4); // GIF "0.0086 s/s"
    // flat to the last bit up to his last grid point inside the wall (7.19 m); beyond it rateAt interpolates
    for (const [i, r] of (full?.x ?? []).entries())
      if (r <= 7.19) expect(Math.abs((full?.y[i] ?? 0) / (full?.y[0] ?? 1) - 1)).toBeLessThan(1e-14);
    expect(off?.y[0]).toBeCloseTo(0.5517, 4);
    const half = xy(at("stasis-core-flat-clock", 0, { fill: 0.5 })[0]);
    expect(half.y[40]).toBe(all.rateAt(half.x[40], 0.5));
  });

  it("room-wall-shielding-budget draws the inventory's two ends and ~50 layers", () => {
    const [target, layers, face] = at("room-wall-shielding-budget").map(xy);
    expect(target?.x).toEqual([inv.wall_inner, inv.waves_start]);
    expect(target?.y[1]).toBe(inv.face_swing);
    expect(target?.y[0]).toBe(inv.face_swing * Math.exp(-inv.block_efolds));
    expect((target?.y[0] ?? 0) / 1e-16).toBeCloseTo(1, 9); // "target ≈ 10⁻¹⁶"
    expect(face?.y[0]).toBeCloseTo(9.4e-6, 7); // "swing 9.4 × 10⁻⁶"
    expect(layers?.x.length).toBe(50); // "~50 layers"
    const cell = C / (inv.face_GHz * 1e9) / 2;
    expect((layers?.x[0] ?? 0) - (layers?.x[1] ?? 0)).toBeCloseTo(cell, 12);
    expect(cell * 100).toBeCloseTo(4.57, 2); // "Inner cells span 4.57 cm"
    expect(Math.min(...(layers?.x ?? []))).toBeGreaterThanOrEqual(inv.wall_inner);
    expect(layers?.label).toContain("522 Earths");
  });

  it("local-wave-frequency equals far_MHz / rateAt: 50 MHz at the outer wall, 3.28 GHz at the face", () => {
    const s = at("local-wave-frequency");
    const curve = xy(s[0]);
    curve.x.forEach((r, i) => {
      expect(curve.y[i]).toBe(inv.far_MHz / all.rateAt(r, 1));
    });
    expect(curve.y.at(-1)).toBeCloseTo(50.0, 1);
    // his probe radius waves_start × 1.0001 interpolates to 3.25 GHz; the wall's own 3.28 GHz is inventory.face_GHz
    expect(curve.y[0]).toBeCloseTo(3245.6, 0);
    expect(inv.far_MHz / inv.room_clock / 1e3).toBeCloseTo(inv.face_GHz, 6);
    const dot = xy(s[1]);
    expect(dot.y[0]).toBe(inv.far_MHz / all.rateAt(dot.x[0], 1));
    expect(dot.label).toContain("50 MHz"); // t = 0: at the outer wall
    expect(s[2]).toMatchObject({ kind: "hline", y: inv.face_GHz * 1e3 });
    expect(s[3]).toMatchObject({ kind: "hline", y: inv.outer_MHz });
    const mid = xy(at("local-wave-frequency", 3.1)[1]);
    expect(mid.y[0]).toBe(inv.far_MHz / all.rateAt(mid.x[0], 1));
  });

  it("graded-crystal-cell-size reproduces the GIF's readouts", () => {
    const lo = inv.waves_start * 1.0001;
    const hi = inv.outer_radius * 0.9999;
    const tFor = (r: number) => (8 * Math.log(r / hi)) / Math.log(lo / hi);
    const cm = (r: number) => (C / ((inv.far_MHz / all.rateAt(r, 1)) * 1e6) / 2) * 100;
    const curve = xy(at("graded-crystal-cell-size")[0]);
    curve.x.forEach((r, i) => {
      expect(curve.y[i]).toBe(cm(r));
    });
    // GIF: "275.81 m · 149.6 MHz · 100.21 cm", "72.96 m · 448.5 MHz · 33.42 cm"
    for (const [r, mhz, cell] of [
      [275.81, 149.6, 100.21],
      [72.96, 448.5, 33.42],
    ] as const) {
      const dot = xy(at("graded-crystal-cell-size", tFor(r))[1]);
      expect(dot.x[0]).toBeCloseTo(r, 6);
      expect(dot.y[0]).toBe(cm(dot.x[0] ?? 0));
      expect(dot.y[0]).toBeCloseTo(cell, 2);
      expect(dot.label).toContain(
        `${r.toFixed(2)} m from center · ${mhz.toFixed(1)} MHz locally · ${cell.toFixed(2)} cm per cell`,
      );
    }
    expect(cm(1042.58)).toBeCloseTo(300.1, 1); // "1042.58 m · 300.10 cm"
    expect(curve.label).toContain("28.17 MHz far away");
  });

  it("outer-wall-clock-profile equals rateAt of the whole chamber and of the wall alone", () => {
    const outer = g("calmChamber").create("calm-outer");
    const [whole, alone, wall] = at("outer-wall-clock-profile").map(xy);
    whole?.x.forEach((r, i) => {
      expect(whole.y[i]).toBe(all.rateAt(r, 1));
      expect(alone?.y[i]).toBe(outer.rateAt(r));
    });
    expect(alone?.y[0]).toBeCloseTo(0.9587, 4);
    expect(wall?.x[0]).toBe(inv.outer_radius);
    expect(wall?.label).toContain("1,519,803 chambers at 50 MHz, 3.00 m apart, 9,498 Earths");
  });

  it("stored-waves-clock-profile equals rateAt at the animated fill", () => {
    const rs: number[] = g("calmChamberData").radii;
    const fill = 9416 / inv.wave_earths; // GIF frame "9,416 Earths · 0.3711 s/s"
    const s = at("stored-waves-clock-profile", fill * 8);
    const now = xy(s[0]);
    const off = xy(s[1]);
    expect(now.x).toEqual(rs);
    rs.forEach((r, i) => {
      expect(now.y[i]).toBeCloseTo(all.rateAt(r, fill), 12);
      expect(off.y[i]).toBe(all.rateAt(r, 0));
    });
    expect(now.y[0]).toBeCloseTo(0.3711, 4);
    expect(now.label).toContain("Waves stored 9,416 Earths · Room clock 0.3711 s/s");
    expect(at("stored-waves-clock-profile", 0)[0]?.label).toContain(
      "Waves stored 0 Earths · Room clock 0.5517 s/s",
    );
    expect(at("stored-waves-clock-profile", 8)[0]?.label).toContain(
      "Waves stored 56,164 Earths · Room clock 0.0086 s/s",
    );
  });

  it("fill-the-chamber-clock equals rateAt(0, fillAt(t))", () => {
    const s = at("fill-the-chamber-clock", 0);
    const curve = xy(s[0]);
    curve.x.forEach((t, i) => {
      expect(curve.y[i]).toBe(all.rateAt(0, all.fillAt(t)));
    });
    expect(curve.y[0]).toBeCloseTo(0.5517, 4);
    expect(xy(s[1]).label).toContain(
      "0.0 s at 4e+45 W (no loss) · Passenger's clock 0.5517 s/s · 1 hour outside = 1986 s inside",
    );
    // GIF: fill 0.8 → 0.0336 s/s, 121 s inside (his fillAt reaches 0.8 at 0.8 × fill_seconds)
    const far = 0.8 * inv.fill_seconds;
    const dot = xy(at("fill-the-chamber-clock", far / 1.5)[1]);
    expect(dot.x[0]).toBeCloseTo(far, 9);
    expect(dot.y[0]).toBeCloseTo(all.rateAt(0, 0.8), 9);
    expect(dot.y[0]).toBeCloseTo(0.0336, 4);
    expect(3600 * (dot.y[0] ?? 0)).toBeCloseTo(121, 0);
  });

  it("chamber-cutaway-clock-rate colours each cell with rateAt at its radius", () => {
    for (const t of [0, 2.3, 6]) {
      const fill = all.fillAt((1.5 * t) % all.period);
      const s = at("chamber-cutaway-clock-rate", t);
      const h = s[0];
      if (h?.kind !== "heatmap") throw new Error("no heatmap");
      const f32 = (v: number) => new Float32Array([v])[0];
      expect(h.v[40 * 81 + 40]).toBe(f32(all.rateAt(0, fill))); // the passenger
      const step = 6.8 / 80;
      expect(h.v[40 * 81 + 70]).toBe(
        f32(all.rateAt(10 ** Math.hypot(-3.4 + 70 * step, -3.4 + 40 * step) - 1, fill)),
      );
      const rings = s.slice(1).map(xy);
      expect(rings.map((r) => 10 ** Math.hypot(r.x[0] ?? 0, r.y[0] ?? 0) - 1)).toEqual([
        expect.closeTo(inv.room_radius, 9),
        expect.closeTo(inv.waves_start, 9),
        expect.closeTo(inv.outer_radius, 6),
      ]);
    }
    const s0 = at("chamber-cutaway-clock-rate", 0);
    expect(s0[0]?.label).toContain("Passenger's clock 0.5517 s/s");
    expect(s0[1]?.label).toContain("5 m radius");
    expect(s0[2]?.label).toContain("2.3 m, 318,792 chambers");
    expect(s0[2]?.label).toContain("869,641,072 chambers");
    expect(s0[3]?.label).toContain("0.241 Suns, 2.09 km across, peak compactness 0.740");
  });

  it("calm-room-hour reproduces the GIF's three clocks", () => {
    const off = all.rateAt(0, 0);
    const full = all.rateAt(0, 1);
    const s = at("calm-room-hour", 0).map(xy);
    s[0]?.x.forEach((T, i) => {
      expect(s[0]?.y[i]).toBe(T);
      expect(s[1]?.y[i]).toBe(T * off);
      expect(s[2]?.y[i]).toBe(T * full);
    });
    expect(s[2]?.label).toContain("30.92 seconds per distant hour");
    expect(s[2]?.y.at(-1)).toBeCloseTo(30.92, 2);
    expect((s[1]?.y.at(-1) ?? 0) / 60).toBeCloseTo(33.1, 1);
    // GIF frame "0.27 h / 8.83 min / 8.25 s" (T = 0.2667 h) and "0.80 h / 26.48 min / 24.74 s"
    for (const [h, min, sec] of [
      [0.8 / 3, "8.83", "8.25"],
      [0.8, "26.48", "24.74"],
    ] as const) {
      const f = at("calm-room-hour", (8 * (h * 3600 - 36)) / 3564).map(xy);
      expect(f[0]?.label).toBe(`Distant clock ${h.toFixed(2)} h`);
      expect(f[1]?.label).toBe(`Waves off ${min} min`);
      expect(f[2]?.label).toContain(`Full static profile ${sec} s`);
      expect(f[3]?.y[2]).toBeCloseTo(h * 3600 * full, 9);
    }
  });
});
