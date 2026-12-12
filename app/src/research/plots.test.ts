// Proves the plots carry Austin's numbers: each factory runs against his unmodified lab scripts in a
// node vm, and the plotted values equal direct calls of his functions at the same inputs.
import { describe, expect, it } from "vitest";
import { nodeLab } from "./lab-node";
import { makePlotFactories, plotDefs } from "./plots";

const extra = [...new Set(plotDefs.flatMap((d) => d.extraScripts ?? []))];
const get = nodeLab(extra);
const plots = makePlotFactories(get);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);

function ys(id: string, params?: Record<string, number>, series = 0) {
  const s = plots[id]?.(params).series[series];
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error(`${id}: no line series`);
  return { x: Array.from(s.x), y: Array.from(s.y) };
}

describe("plot factories call Austin's functions", () => {
  for (const d of plotDefs.filter((d) => !d.slowSeconds || process.env.TM_SLOW))
    it(`${d.id} returns finite numbers`, { timeout: 60_000 }, () => {
      const spec = plots[d.id]?.();
      expect(spec?.provenance).toBe("computed-from-austins-model");
      expect(spec?.series.length).toBeGreaterThan(0);
      let points = 0;
      for (const s of spec?.series ?? []) {
        if (s.kind === "surface" || s.kind === "heatmap") points += s.nx * s.ny;
        if (s.kind === "mesh" || s.kind === "vectors") points += 2;
        if (s.kind !== "line" && s.kind !== "points") continue;
        expect(s.x.length).toBe(s.y.length);
        for (const v of [...s.y, ...s.x]) expect(Number.isFinite(v)).toBe(true);
        points += s.y.length;
      }
      expect(points).toBeGreaterThan(1);
    });

  it("speed-deficit equals fieldLab.deficit", () => {
    const { x, y } = ys("speed-deficit");
    x.forEach((b, i) => {
      expect(y[i]).toBe(g("fieldLab").deficit(b));
    });
  });

  it("magnet-field-lag equals fieldLab.dipoleLag at the slider value", () => {
    const { x, y } = ys("magnet-field-lag", { tesla: 3.7 });
    const d = { p: [0, 0, 0], r: 0.05, axis: [0, 0, 1] };
    x.forEach((r, i) => {
      expect(y[i]).toBe(g("fieldLab").dipoleLag(d, 0, 0, r, 3.7));
    });
    expect(y[10]).toBeGreaterThan(0);
  });

  it("planet-lapse equals fieldLab.gravity on his Level 4 planet", () => {
    const { x, y } = ys("planet-lapse", { beta: 0.3 });
    const L = g("fieldLab");
    const c = L.configuration(4, 0.3);
    const sc = L.snapshot(c, 0);
    x.forEach((r, i) => {
      expect(y[i]).toBe(L.gravity(c, sc, r, 0, 0));
    });
    // his notes: 9.59e-10 at the center for β = 0
    expect(ys("planet-lapse").y[0]).toBeCloseTo(9.591e-10, 12);
  });

  it("black-hole-orbit-clock equals orbitLab.kerr(…).meanLoss", () => {
    const { x, y } = ys("black-hole-orbit-clock", { spin: 0.3, inclination: 0.5 });
    x.forEach((r, i) => {
      expect(y[i]).toBe(g("orbitLab").kerr(r, 0.3, 0.5, 1.98847e40).meanLoss);
    });
  });

  it("steady-wave-lag equals emittedPulse steadyLag", () => {
    const { x, y } = ys("steady-wave-lag");
    const m = g("emittedPulse").model(
      { geometry: "single", timing: "focus", frequency: 50e6, coupling: "square", cancel: "off" },
      g("fieldLab").C,
    );
    x.forEach((a, i) => {
      expect(y[i]).toBe(m.steadyLag(a));
    });
    expect(m.steadyLag(0.1)).toBeCloseTo(0.0025238570610425226, 15);
  });

  it("calm-room-rate equals calmChamber rateAt, and the room reads 0.00859 full", () => {
    const { x, y } = ys("calm-room-rate", { fill: 0.4 });
    const all = g("calmChamber").create("calm-all");
    x.forEach((r, i) => {
      expect(y[i]).toBe(all.rateAt(r, 0.4));
    });
    expect(all.rateAt(0, 1)).toBeCloseTo(0.0085899, 6);
  });

  it("focus-profile equals stasisFocus.create(...).samples", () => {
    const { x, y } = ys("focus-profile", { L: 4, zone: 2 });
    const L = g("fieldLab");
    const s = g("stasisFocus").create({ focus: 10 ** 4, zone: 2, storage: 5.15e-3 }, L.C, L.G).samples;
    expect(x).toEqual(s.map((v: { r: number }) => v.r));
    expect(y).toEqual(s.map((v: { rate: number }) => v.rate));
  });

  it("ring-wave equals distantRing(...).delta", () => {
    const { x, y } = ys("ring-wave", { r: 7e8 });
    const d = g("fieldLab").distantRing(g("fieldLab").configuration(6, 0), 7e8);
    x.forEach((a, i) => {
      expect(y[i]).toBe(d.delta(a));
    });
  });

  it("crystal-resonance gives his core gain 456.18 at 50 MHz and peaks within 0.1%", {
    timeout: 60_000,
  }, () => {
    const { x, y } = ys("crystal-resonance");
    expect(y[x.indexOf(50e6)]).toBeCloseTo(456.175335165939, 6);
    const i = y.indexOf(Math.max(...y));
    expect(Math.abs((x[i] ?? 0) - 50e6)).toBeLessThanOrEqual(0.05e6 + 1);
  });

  it("sliders only exist where his function takes that input", () => {
    for (const d of plotDefs)
      for (const p of d.params ?? [])
        expect(d.calls, `${d.id}.${p.id}`).toContain(
          ({ L: "focus", beta: "β" } as Record<string, string>)[p.id] ?? p.id,
        );
  });
});
