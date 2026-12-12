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

  it("no def has a slider: a GIF has no controls", () => {
    for (const d of defs) expect(d.params ?? [], d.id).toEqual([]);
  });

  it("ids are unique and every visual points at real defs", async () => {
    const { plotDefById } = await import("../plots");
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    expect(visuals.length).toBe(13);
    for (const v of visuals) {
      for (const id of v.plots) expect(plotDefById.has(id), `${v.id} -> ${id}`).toBe(true);
      expect(v.plots.length > 0).toBe(v.status === "live");
      for (const id of v.plots)
        expect(
          defs.some((d) => d.id === id),
          `${v.id} -> ${id} is a g4 def`,
        ).toBe(true);
      if (v.status !== "live") expect(v.reason).toBeTruthy();
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      if (v.plots.length) {
        expect(v.live, v.id).toBeTruthy();
        expect(v.differences?.length, v.id).toBeGreaterThan(0);
      }
    }
  });
});

describe("g4 plotted values are his numbers", () => {
  const G: number = g("fieldLab").G;
  // the def's own step grid: play second → core density of the profile shown
  const BALL_LG = [-4, ...Array.from({ length: 24 }, (_, i) => -1.5 + ((6.23 + 1.5) * i) / 23)];
  const ballT = (k: number) => ((k + 0.5) * 8) / BALL_LG.length;

  it("radiation-ball-balance equals stasisFocus.create samples at each step's focus", {
    timeout: 60_000,
  }, () => {
    const F = g("stasisFocus");
    for (const k of [0, 7, 15, 24]) {
      const p = F.profile(10 ** (BALL_LG[k] ?? 0));
      const m = F.create({ focus: p.rc / p.edge }, C, G);
      const series = at("radiation-ball-balance", ballT(k));
      expect(series.length).toBe(1);
      const rate = xy(series[0]);
      expect(rate.x.length).toBe(161);
      m.samples.forEach((s: { r: number; rate: number }, i: number) => {
        expect(rate.x[i]).toBe(s.r / m.radius);
        expect(rate.y[i]).toBe(s.rate / m.edgeRate);
      });
      expect(rate.label).toContain(`Room clock vs. edge clock ÷ ${(m.edgeRate / m.mean).toFixed(1)}`);
      // "one over the fourth root of the focus. Exact."
      expect(m.edgeRate / m.mean).toBeCloseTo(m.focusRatio ** 0.25, 3);
    }
    expect(at("radiation-ball-balance", 0)[0]?.label).toContain(
      "Focus: room wall ÷ edge ×1 · Room clock vs. edge clock ÷ 1.0",
    );
    expect(at("radiation-ball-balance", ballT(24))[0]?.label).toContain("Focus: room wall ÷ edge ×10^8.0");
    // the GIF's printed frames, straight from his function
    const div = (focus: number) => {
      const m = F.create({ focus }, C, G);
      return m.edgeRate / m.mean;
    };
    expect(div(1e4)).toBeCloseTo(10.0, 2); // "At focus ×10,000 … one tenth of the edge rate"
    expect(div(25890).toFixed(1)).toBe("12.7"); // "×25,890 → ÷ 12.7"
    expect(div(31).toFixed(1)).toBe("2.4"); // "×31 → ÷ 2.4"
  });

  it("radiation-ball-wave-energy equals profile().rhos / edge", { timeout: 60_000 }, () => {
    const F = g("stasisFocus");
    for (const k of [0, 7, 15, 24]) {
      const p = F.profile(10 ** (BALL_LG[k] ?? 0));
      const e = xy(at("radiation-ball-wave-energy", ballT(k))[0]);
      expect(e.x[0]).toBe(p.rs[0]);
      expect(e.y[0]).toBe(p.rhos[0] / p.edge);
      expect(e.y[0]).toBeCloseTo(p.rc / p.edge, 6); // the focus: core ÷ edge
      for (const j of [1, 5, 50, 200]) {
        expect(e.x[j]).toBe(p.rs[40 * j]);
        expect(e.y[j]).toBe(p.rhos[40 * j] / p.edge);
      }
      expect(e.x.at(-1)).toBe(1);
      expect(e.y.at(-1)).toBe(1);
    }
    expect(at("radiation-ball-wave-energy", ballT(24))[0]?.label).toContain("×10^8.0");
  });

  it("three-sevenths-compactness equals 2·profile().mass and settles at 3/7", { timeout: 60_000 }, () => {
    const F = g("stasisFocus");
    const s = at("three-sevenths-compactness");
    expect(s.length).toBe(4);
    const curve = xy(s[0]);
    const lgs = [-4, ...Array.from({ length: 205 }, (_, i) => -2 + (10.2 * i) / 204)];
    expect(curve.x.length).toBe(lgs.length);
    for (const i of [0, 1, 40, 101, 160, 205]) {
      const p = F.profile(10 ** (lgs[i] ?? 0), 8e-3);
      expect(curve.x[i]).toBe(p.rc / p.edge);
      expect(curve.y[i]).toBe(2 * p.mass);
    }
    expect(curve.x[0]).toBeCloseTo(1, 2); // GIF starts at "×10^0.0 → 0.000"
    expect(curve.y[0]).toBeCloseTo(0, 2);
    expect(Math.max(...curve.y)).toBeCloseTo(0.493, 3); // page: "peaks at about 0.493"
    expect(Math.max(...curve.y)).toBeCloseTo(F.stableLimit().compactness, 3);
    expect(curve.y.at(-1)).toBeCloseTo(3 / 7, 3);
    const near = (lg: number) =>
      curve.y[
        curve.x.reduce(
          (b, v, k) => (Math.abs(Math.log10(v) - lg) < Math.abs(Math.log10(curve.x[b] ?? 1) - lg) ? k : b),
          0,
        )
      ];
    expect(near(5.3)).toBeCloseTo(0.43, 3); // GIF "×10^5.3 → 0.430"
    expect(near(8.7)).toBeCloseTo(0.429, 3); // GIF "×10^8.7 → 0.429"
    expect(s[1]).toMatchObject({ kind: "hline", label: "3/7", y: 3 / 7 });
    expect(s[2]).toMatchObject({ kind: "hline", label: "1 = black hole", y: 1 });
    // the dot rides the curve
    for (const t of [0, 2.9, 5.5, 8.4]) {
      const dot = xy(at("three-sevenths-compactness", t)[3]);
      const i = curve.x.indexOf(dot.x[0] ?? -1);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(dot.y[0]).toBe(curve.y[i]);
      expect(dot.label).toBe(
        `Focus ×10^${Math.log10(curve.x[i] ?? 1).toFixed(1)} · Compactness ${(curve.y[i] ?? 0).toFixed(3)}`,
      );
    }
    expect(xy(at("three-sevenths-compactness", 0)[3]).label).toBe("Focus ×10^0.0 · Compactness 0.001");
  });

  it("load-bearing-crystal-to-scale carries his stasis_envelope2.run output", () => {
    const s = at("load-bearing-crystal-to-scale").map((v) => xy(v));
    expect(s.length).toBe(2);
    const [w, b] = envelope.map((e) => e.result);
    expect(envelope.map((e) => e.args)).toEqual([
      [1.0, 0, 0, 0.088, 0.0086],
      [0.8, -0.9, 0.9, 0.088, 0.0086],
    ]);
    const R = [((w?.Ro ?? 0) * inv.room_radius) / 1e3, ((b?.Ro ?? 0) * inv.room_radius) / 1e3];
    for (const [k, r] of R.entries()) {
      expect(s[k]?.x[0]).toBe(r); // angle 0
      expect(s[k]?.y[45]).toBeCloseTo(r, 12); // a quarter turn
      for (const i of [0, 17, 90, 133])
        expect(Math.hypot(s[k]?.x[i] ?? 0, s[k]?.y[i] ?? 0)).toBeCloseTo(r, 12);
    }
    // ground-truth.md:263-269: 15.3 km / 2.52 Suns, 0.80 km / 0.168 Suns
    expect(R[0]).toBeCloseTo(15.27, 2);
    expect(R[1]).toBeCloseTo(0.8, 2);
    // the GIF's own readouts
    expect(s[0]?.label).toBe("Waves alone: 31 km across · 2.5 Suns");
    expect(s[1]?.label).toBe(
      "80% waves + 20% load-bearing crystal: 1.6 km across · 0.17 Suns, about 19× smaller, 15× lighter · Crystal stress: 90% of relativity’s limit · Price: with the waves off, the room still runs 0.55 s/s",
    );
    expect(inv.off_clock).toBeCloseTo(0.55, 2);
  });

  it("stasis-core-flat-clock equals rateAt and is one value across the room", () => {
    const [full, room, waves] = at("stasis-core-flat-clock").map(xy);
    expect(full?.x.length).toBe(201);
    full?.x.forEach((r, i) => {
      expect(full.y[i]).toBe(all.rateAt(r, 1));
    });
    expect(full?.y[0]).toBeCloseTo(0.0086, 4); // GIF "Clock, chamber full 0.0086 s/s"
    expect(full?.label).toBe("Clock, chamber full 0.0086 s/s");
    // flat to the last bit up to his last grid point inside the wall (7.19 m); beyond it rateAt interpolates
    for (const [i, r] of (full?.x ?? []).entries())
      if (r <= 7.19) expect(Math.abs((full?.y[i] ?? 0) / (full?.y[0] ?? 1) - 1)).toBeLessThan(1e-14);
    expect(room?.x).toEqual([inv.room_radius, inv.room_radius]);
    expect(room?.label).toBe("the room wall · Radius 5 m"); // GIF "Radius 5 m"
    expect(waves?.x).toEqual([inv.waves_start, inv.waves_start]);
    expect(room?.y).toEqual([all.rateAt(0, 1), all.rateAt(10, 1)]);
  });

  it("room-wall-shielding-budget draws the inventory's two ends and ~50 layers", () => {
    const [target, layers, face, floor] = at("room-wall-shielding-budget").map(xy);
    expect(target?.x).toEqual([inv.wall_inner, inv.waves_start]);
    expect(target?.y[1]).toBe(inv.face_swing);
    expect(target?.y[0]).toBe(inv.face_swing * Math.exp(-inv.block_efolds));
    expect((target?.y[0] ?? 0) / 1e-16).toBeCloseTo(1, 9); // "target ≈ 10⁻¹⁶"
    expect(target?.label).toBe("wave swing, log scale: 25 e-folds · A 2.3 m reflector");
    expect(face?.x[0]).toBe(inv.waves_start);
    expect(face?.y[0]).toBe(inv.face_swing);
    expect(face?.label).toBe("stored waves, 3.28 GHz here · swing 9.4 × 10⁻⁶");
    expect(floor?.x[0]).toBe(inv.wall_inner);
    expect(floor?.y[0]).toBe(target?.y[0]);
    expect(floor?.label).toBe("target ≈ 10⁻¹⁶");
    expect(layers?.x.length).toBe(50); // "~50 layers"
    const cell = C / (inv.face_GHz * 1e9) / 2;
    for (const k of [0, 1, 20, 49]) expect(layers?.x[k]).toBe(inv.waves_start - k * cell);
    expect(cell * 100).toBeCloseTo(4.57, 2); // "Inner cells span 4.57 cm"
    expect(Math.min(...(layers?.x ?? []))).toBeGreaterThanOrEqual(inv.wall_inner);
    expect(layers?.label).toBe(
      "room wall · ~50 layers · 320,000 chambers face the waves · Modeled wall mass: 522 Earths",
    );
  });

  it("local-wave-frequency equals far_MHz / rateAt: 50 MHz at the outer wall, 3.28 GHz at the face", () => {
    const s = at("local-wave-frequency");
    const curve = xy(s[0]);
    expect(curve.x[0]).toBe(inv.waves_start);
    expect(curve.x.at(-1)).toBe(inv.outer_radius);
    curve.x.forEach((r, i) => {
      expect(curve.y[i]).toBe(inv.far_MHz / all.rateAt(r, 1));
    });
    expect(curve.y.at(-1)).toBeCloseTo(50.0, 0);
    // at the face his grid interpolation reads 3.25 GHz; the wall's own 3.28 GHz is inventory.face_GHz
    expect(curve.y[0]).toBeCloseTo(3245.9, 0);
    expect(inv.far_MHz / inv.room_clock / 1e3).toBeCloseTo(inv.face_GHz, 6);
    // the GIF's readouts "50 MHz", "98 MHz", "427 MHz", "1.60 GHz" are this marker at four radii
    const tFor = (r: number) =>
      (8 * Math.log(r / inv.outer_radius)) / Math.log(inv.waves_start / inv.outer_radius);
    expect(xy(s[1]).label).toBe("50 MHz"); // t = 0: at the outer wall
    for (const t of [0, 1.3, 3.1, 5.2, 7.9]) {
      const dot = xy(at("local-wave-frequency", t)[1]);
      expect(dot.x[0]).toBeCloseTo(inv.outer_radius * (inv.waves_start / inv.outer_radius) ** (t / 8), 9);
      expect(dot.y[0]).toBe(inv.far_MHz / all.rateAt(dot.x[0], 1));
    }
    const rFor = (mhz: number) => curve.x.find((r) => inv.far_MHz / all.rateAt(r, 1) <= mhz) ?? 0;
    expect(xy(at("local-wave-frequency", tFor(rFor(427)))[1]).label).toMatch(/^4[12]\d MHz$/);
    const [room, outer] = [xy(s[2]), xy(s[3])];
    expect(room.x).toEqual([inv.waves_start, inv.waves_start]);
    expect(outer.x).toEqual([inv.outer_radius, inv.outer_radius]);
    expect(room.y).toEqual([inv.outer_MHz, inv.face_GHz * 1e3]);
    expect(room.label).toBe(
      "room wall · 3.28 GHz · 320,000 units on the inner face · 2.3 m thick, inner cells span 4.57 cm",
    );
    expect(outer.label).toBe("outer wall · 50 MHz · 1.5 million units, 3 m across");
  });

  it("graded-crystal-cell-size reproduces the GIF's curve and readouts", () => {
    const tFor = (r: number) =>
      (8 * Math.log(r / inv.outer_radius)) / Math.log(inv.waves_start / inv.outer_radius);
    const mhz = (r: number) => inv.far_MHz / all.rateAt(r, 1);
    const curve = xy(at("graded-crystal-cell-size")[0]);
    curve.x.forEach((r, i) => {
      expect(curve.y[i]).toBe(mhz(r));
    });
    // GIF frame 1
    expect(xy(at("graded-crystal-cell-size", 0)[2]).label).toBe(
      "1042.58 m from center · 49.9 MHz locally · 300.10 cm per cell · 28.17 MHz far away",
    );
    // GIF: "275.81 m · 149.6 MHz · 100.21 cm", "72.96 m · 448.5 MHz · 33.42 cm"
    for (const [r, f, cell] of [
      [275.81, 149.6, 100.21],
      [72.96, 448.5, 33.42],
    ] as const) {
      const s = at("graded-crystal-cell-size", tFor(r));
      const dot = xy(s[2]);
      expect(dot.x[0]).toBeCloseTo(r, 6);
      expect(dot.y[0]).toBe(mhz(dot.x[0] ?? 0));
      expect(dot.y[0]).toBeCloseTo(f, 1);
      expect((C / ((dot.y[0] ?? 0) * 1e6) / 2) * 100).toBeCloseTo(cell, 2);
      expect(dot.label).toBe(
        `${r.toFixed(2)} m from center · ${f.toFixed(1)} MHz locally · ${cell.toFixed(2)} cm per cell · 28.17 MHz far away`,
      );
      const stem = xy(s[1]);
      expect(stem.x).toEqual([dot.x[0], dot.x[0]]);
      expect(stem.y).toEqual([mhz(inv.outer_radius), dot.y[0]]);
    }
  });

  it("outer-wall-units are half a 50 MHz wavelength apart", () => {
    const [units] = at("outer-wall-units").map(xy);
    const gap = C / (inv.outer_MHz * 1e6) / 2;
    expect(units?.x).toEqual([0, 0, 0, 0, 0, 0, 0]);
    for (const k of [0, 1, 3, 6]) expect(units?.y[k]).toBe((k - 3) * gap);
    expect(gap).toBeCloseTo(2.998, 3); // "Wall units 3 m apart"
    expect(units?.label).toBe(
      "Wall units 3 m apart · 1.5 million Time Chambers on the outer boundary, at 50 MHz",
    );
    expect(inv.outer_chambers).toBeCloseTo(1519803, 0);
  });

  it("stored-waves-clock-profile equals rateAt at the animated fill", () => {
    const rs = (g("calmChamberData").radii as number[]).filter((r) => r >= 0.5 && r <= 3000);
    // GIF frames: "0 Earths · 0.5517", "9,416 Earths · 0.3711", "29,765 Earths · 0.1191", full
    for (const fill of [0, 9416 / inv.wave_earths, 0.53, 1]) {
      const s = at("stored-waves-clock-profile", fill * 8);
      const now = xy(s[0]);
      const off = xy(s[1]);
      expect(now.x).toEqual(rs);
      rs.forEach((r, i) => {
        expect(now.y[i]).toBeCloseTo(all.rateAt(r, fill), 12);
        expect(off.y[i]).toBe(all.rateAt(r, 0));
      });
      expect(xy(s[2]).x[0]).toBe(inv.room_radius);
      expect(xy(s[3]).x[0]).toBe(inv.waves_start);
      expect(xy(s[4]).x[0]).toBe(inv.outer_radius);
    }
    expect(at("stored-waves-clock-profile", (9416 / inv.wave_earths) * 8)[0]?.label).toBe(
      "Waves stored 9,416 Earths · Room clock 0.3711 s/s",
    );
    expect(at("stored-waves-clock-profile", 0.53 * 8)[0]?.label).toContain("Room clock 0.1191 s/s");
    expect(at("stored-waves-clock-profile", 0)[0]?.label).toBe(
      "Waves stored 0 Earths · Room clock 0.5517 s/s",
    );
    expect(at("stored-waves-clock-profile", 8)[0]?.label).toBe(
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
    expect(xy(s[1]).label).toBe(
      "0.0 s at 4 × 10⁴⁵ W (no loss) · Passenger’s clock 0.5517 s/s · 1 hour outside = 1986 s inside",
    );
    expect(xy(s[2]).x).toEqual([inv.fill_seconds, inv.fill_seconds]);
    // GIF frames at fill 4/15, 8/15, 0.8: 0.2841 / 0.1175 / 0.0336 s/s, 1023 / 423 / 121 s inside
    for (const [fill, rate, inside] of [
      [4 / 15, 0.2841, 1023],
      [8 / 15, 0.1175, 423],
      [0.8, 0.0336, 121],
    ] as const) {
      const far = fill * inv.fill_seconds;
      const dot = xy(at("fill-the-chamber-clock", far / 1.5)[1]);
      expect(dot.x[0]).toBeCloseTo(far, 9);
      expect(dot.y[0]).toBeCloseTo(all.rateAt(0, fill), 9);
      expect(dot.y[0]).toBeCloseTo(rate, 4);
      expect(Math.round(3600 * (dot.y[0] ?? 0))).toBe(inside);
    }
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
      for (const [i, j] of [
        [70, 40],
        [12, 33],
        [55, 61],
      ] as const)
        expect(h.v[j * 81 + i]).toBe(
          f32(all.rateAt(10 ** Math.hypot(-3.4 + i * step, -3.4 + j * step) - 1, fill)),
        );
      expect(h.label).toContain(`Passenger’s clock ${all.rateAt(0, fill).toFixed(4)} s/s`);
      const rings = s.slice(1).map(xy);
      expect(rings.map((r) => 10 ** Math.hypot(r.x[0] ?? 0, r.y[0] ?? 0) - 1)).toEqual([
        expect.closeTo(inv.room_radius, 9),
        expect.closeTo(inv.waves_start, 9),
        expect.closeTo(inv.outer_radius, 6),
      ]);
    }
    // the assembled-chamber GIF's legend
    const s0 = at("chamber-cutaway-clock-rate", 0);
    expect(s0[0]?.label).toBe("Passenger’s clock 0.5517 s/s · Stored waves: 56,000 Earths of them");
    expect(s0[1]?.label).toBe("The Stasis Core: the room, 5 m radius");
    expect(s0[2]?.label).toBe(
      "The room wall: 2.3 m, 320,000 tiny chambers · Temporal Crystal: to 1.04 km, 870 million chambers",
    );
    expect(s0[3]?.label).toBe(
      "Outer wall: 1.5 million chambers, 50 MHz · Static solution: 0.241 Suns, 2.09 km across, peak compactness 0.740",
    );
  });

  it("calm-room-hour reproduces the GIF's three clocks", () => {
    const off = all.rateAt(0, 0);
    const full = all.rateAt(0, 1);
    const s = at("calm-room-hour", 0).map(xy);
    expect(s[0]?.x[0]).toBe(0);
    expect(s[0]?.x.at(-1)).toBe(3600);
    s[0]?.x.forEach((T, i) => {
      expect(s[0]?.y[i]).toBe(T);
      expect(s[1]?.y[i]).toBe(T * off);
      expect(s[2]?.y[i]).toBe(T * full);
    });
    expect(s.map((v) => v.label).slice(0, 3)).toEqual([
      "Distant clock 0.00 h",
      "Waves off 0.00 min",
      "Full static profile 0.00 s · The full static model gives 30.92 seconds per distant hour",
    ]);
    expect(s[2]?.y.at(-1)).toBeCloseTo(30.92, 2);
    expect((s[1]?.y.at(-1) ?? 0) / 60).toBeCloseTo(33.1, 1);
    // GIF frames "0.27 h / 8.83 min / 8.25 s", "0.53 h / 17.66 min / 16.49 s", "0.80 h / 26.48 min / 24.74 s"
    for (const [h, min, sec] of [
      [0.8 / 3, "8.83", "8.25"],
      [1.6 / 3, "17.66", "16.49"],
      [0.8, "26.48", "24.74"],
    ] as const) {
      const f = at("calm-room-hour", 8 * h).map(xy);
      expect(f[0]?.label).toBe(`Distant clock ${h.toFixed(2)} h`);
      expect(f[1]?.label).toBe(`Waves off ${min} min`);
      expect(f[2]?.label).toContain(`Full static profile ${sec} s`);
      expect(f[3]?.x[0]).toBeCloseTo(h * 3600, 9);
      expect(f[3]?.y[1]).toBeCloseTo(h * 3600 * off, 9);
      expect(f[3]?.y[2]).toBeCloseTo(h * 3600 * full, 9);
    }
  });
});
