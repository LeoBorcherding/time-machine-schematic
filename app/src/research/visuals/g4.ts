// Group g4: the Time Stasis Chamber section of the explainer (index.html 640-776), 13 GIFs.
// Every plotted number is a call into stasisFocus / calmChamber (lab/*.js) or, for the load-bearing
// crystal comparison, the verbatim output of his studies/stasis_envelope2.py:
//   cd research-archive/temporal-field-tests/temporal-field-lab/studies && python3 -B -c "
//   import json,stasis_envelope2 as s
//   runs=[[1.0,0,0,0.088,0.0086],[0.8,-0.9,0.9,0.088,0.0086]]
//   print(json.dumps([dict(args=a,result=s.run(*a)) for a in runs],indent=1))" > g4-stasis-envelope.json
import type { Series } from "@/plot/contract";
import { type Any, grid, type LabGetter, lin, line, memo, type PlotDef } from "../plot-def";
import envelope from "./data/g4-stasis-envelope.json";
import type { Visual } from "./types";

/** GM_sun/c² in metres, his constant (studies/radiation_ball.py:5, hollow_core.py:7). Unit conversion only. */
const MSUN = 1476.6;

const lab = (get: LabGetter) => get<Any>("fieldLab");
const chamber = (get: LabGetter) =>
  memo(get, "g4-chamber", () => {
    const K = get<Any>("calmChamber");
    return { K, inv: K.inventory as Any, all: K.create("calm-all") as Any };
  });

const int = (n: number) => Math.round(n).toLocaleString("en-US");
const circle = (R: number, n = 181) => {
  const a = lin(0, 2 * Math.PI, n);
  return { x: a.map((v) => R * Math.cos(v)), y: a.map((v) => R * Math.sin(v)) };
};
const upright = (label: string, x: number, lo: number, hi: number): Series => ({
  kind: "line",
  label,
  x: [x, x],
  y: [lo, hi],
  dashed: true,
});

/** His radial grid between the two walls, with the wall ends taken the way his probes do (calm-chamber.js:30,33). */
const storeRadii = (get: LabGetter) =>
  memo(get, "g4-store-radii", () => {
    const { inv } = chamber(get);
    const D = get<Any>("calmChamberData");
    const lo = inv.waves_start * 1.0001;
    const hi = inv.outer_radius * 0.9999;
    return [lo, ...(D.radii as number[]).filter((r) => r > lo && r < hi), hi];
  });

/** Local frequency in MHz: the far-away frequency over the local clock rate (final_chamber2.py:5). */
const localMHz = (get: LabGetter, r: number) => {
  const { inv, all } = chamber(get);
  return inv.far_MHz / all.rateAt(r, 1);
};

/** The sweeping marker of the two wall GIFs: log-spaced from the outer wall in to the room wall face. */
const SWEEP = 8;
const sweepRadius = (get: LabGetter, t: number) => {
  const { inv } = chamber(get);
  const lo = inv.waves_start * 1.0001;
  const hi = inv.outer_radius * 0.9999;
  return hi * (lo / hi) ** ((t % SWEEP) / SWEEP);
};

/** Play seconds to his far-away seconds: 1.5× so one of his periods (2 × fill_seconds) loops in ~10 s. */
const farTime = (all: Any, t: number) => (1.5 * t) % all.period;

/** Display map of the cutaway only: drawn radius = log10(1 + r / 1 m). */
const drawn = (r: number) => Math.log10(1 + r);

const run = (i: number) => {
  const r = envelope[i]?.result;
  if (!r) throw new Error("g4-stasis-envelope.json: missing run");
  return r;
};

export const defs: PlotDef[] = [
  {
    id: "radiation-ball-balance",
    title: "What trapped radiation does in a round box",
    topics: ["temporal-balance"],
    source: { file: "lab/stasis-focus.js", lines: [48, 73] },
    calls: "stasisFocus.create({focus: 10^L}, C, G): samples[].rate / edgeRate, edgeRate / mean, focusRatio",
    formulas: ["code-focus", "paper-eq22"],
    params: [{ id: "L", sym: "L", label: "log₁₀ focus", min: 0, max: 8, step: 0.01, value: 4 }],
    axes: {
      x: { label: "radius ÷ outer edge", sym: "r", scale: "log" },
      y: { label: "clock rate ÷ edge clock rate", sym: "nu", scale: "log" },
    },
    note: "Clock rate only: create() returns no energy densities, so the GIF's wave-energy curve is not drawn. His model has no room wall: the inner end is the uniform core. The GIF's curve shape is a drawing; this is the solved profile.",
    series: (get, p) => {
      const L = lab(get);
      const m = get<Any>("stasisFocus").create({ focus: 10 ** p.L }, L.C, L.G);
      const s: Any[] = m.samples;
      const x = s.map((v) => v.r / m.radius);
      return [
        {
          kind: "line",
          sym: "nu",
          label: `clock rate ÷ edge · focus ×${m.focusRatio.toPrecision(3)} · room clock vs. edge clock ÷ ${(m.edgeRate / m.mean).toFixed(1)}`,
          x,
          y: s.map((v) => v.rate / m.edgeRate),
        },
      ];
    },
  },
  {
    id: "three-sevenths-compactness",
    title: "The three-sevenths benchmark",
    topics: ["temporal-balance"],
    source: { file: "lab/stasis-focus.js", lines: [14, 47] },
    calls:
      "stasisFocus.profile(rc, 8e-3): focus = rc / edge, compactness = 2·mass; stasisFocus.stableLimit()",
    formulas: ["code-focus", "paper-eq23"],
    animate: true,
    axes: {
      x: { label: "log₁₀ focus", sym: "L", range: [0, 10] },
      y: { label: "compactness 2GM/(c²R)", range: [0, 1.05] },
    },
    note: "The curve is traced the way his stableLimit() does it: one profile per core density, no bisection. 3/7 is the analytic limit in his comment (stasis-focus.js:10), drawn as the constant.",
    series: (get, _p, t) => {
      const F = get<Any>("stasisFocus");
      const c = memo(get, "g4-three-sevenths", () => {
        const x: number[] = [];
        const y: number[] = [];
        for (const lg of lin(-2, 8, 81)) {
          const p = F.profile(10 ** lg, 8e-3);
          const f = Math.log10(p.rc / p.edge);
          if (f > 10) break;
          x.push(f);
          y.push(2 * p.mass);
        }
        return { x, y, peak: F.stableLimit() };
      });
      const i = Math.min(c.x.length - 1, Math.floor(((t % 9) / 8) * c.x.length));
      const fx = c.x[i] ?? 0;
      const fy = c.y[i] ?? 0;
      return [
        { kind: "line", label: "compactness", x: c.x, y: c.y },
        { kind: "hline", label: "3/7 ≈ 0.43", y: 3 / 7 },
        { kind: "hline", label: "1 = black hole", y: 1, bad: true },
        {
          kind: "points",
          label: `most massive (end of the self-stable range): focus ×${c.peak.focus}, ${c.peak.compactness}`,
          x: [Math.log10(c.peak.focus)],
          y: [c.peak.compactness],
          size: 5,
        },
        {
          kind: "points",
          label: `Focus ×10^${fx.toFixed(1)} · Compactness ${fy.toFixed(3)}`,
          x: [fx],
          y: [fy],
          size: 6,
        },
      ];
    },
  },
  {
    id: "load-bearing-crystal-to-scale",
    title: "Give the crystal a second job",
    topics: ["load-bearing-crystal"],
    source: {
      file: "research-archive/temporal-field-tests/temporal-field-lab/studies/stasis_envelope2.py",
      lines: [6, 28],
    },
    calls:
      "stasis_envelope2.run(1.0, 0, 0, 0.088, 0.0086), run(0.8, -0.9, 0.9, 0.088, 0.0086): Ro, M × calmChamber.inventory.room_radius; calmChamber.inventory.{outer_radius, total_mass_suns}",
    axes: {
      x: { label: "km", range: [-16.5, 16.5] },
      y: { label: "km", range: [-16.5, 16.5] },
    },
    note: "Drawn to scale. Ro and M are the unmodified output of his Python run() (data/g4-stasis-envelope.json), in units of the room radius; km and Suns are unit conversions with his 5 m room and his GM☉/c² = 1476.6 m. These are his minimum-wall comparison runs; the dashed circle is the full priced chamber of calm-chamber-data.js. With the waves off his two runs return 0.692 and 0.626 s/s; the GIF's 0.55 s/s is the priced chamber's off_clock.",
    series: (get) => {
      const { inv } = chamber(get);
      const L: number = inv.room_radius;
      const w = run(0);
      const b = run(1);
      const km = (r: { Ro: number }) => (r.Ro * L) / 1e3;
      const suns = (r: { M: number }) => (r.M * L) / MSUN;
      return [
        {
          kind: "line",
          label: `Waves alone: ${(2 * km(w)).toFixed(1)} km across · ${suns(w).toFixed(2)} Suns`,
          ...circle(km(w)),
        },
        {
          kind: "line",
          label: `80% waves + 20% load-bearing crystal: ${(2 * km(b)).toFixed(2)} km across · ${suns(b).toFixed(3)} Suns, ${(w.Ro / b.Ro).toFixed(1)}× smaller, ${(w.M / b.M).toFixed(1)}× lighter`,
          ...circle(km(b)),
        },
        {
          kind: "line",
          dashed: true,
          label: `priced chamber (walls included): ${((2 * inv.outer_radius) / 1e3).toFixed(2)} km across · ${inv.total_mass_suns.toFixed(3)} Suns · waves off ${inv.off_clock.toFixed(2)} s/s`,
          ...circle(inv.outer_radius / 1e3),
        },
        {
          kind: "points",
          label: `${L} m room at ${w.room.toFixed(4)} s/s`,
          x: [0],
          y: [0],
          size: 3,
        },
      ];
    },
  },
  {
    id: "stasis-core-flat-clock",
    title: "Start with a room for the passenger",
    topics: ["stasis-core"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls: "calmChamber.create('calm-all').rateAt(r, fill); calmChamber.inventory.{room_radius, waves_start}",
    params: [{ id: "fill", sym: "fill", label: "fill", min: 0, max: 1, step: 0.01, value: 1 }],
    axes: {
      x: { label: "radius r", sym: "r", unit: "m" },
      y: { label: "clock rate (s/s)", sym: "nu", scale: "log" },
    },
    note: "One rate for every point of the room is the zero-force, zero-tide statement in data form: the export holds the rate constant inside the cavity (calm_export.py:49), it is not a separate force computation.",
    series: (get, p) => {
      const { inv, all } = chamber(get);
      const rs = lin(0, 10, 201);
      const room = all.rateAt(0, p.fill);
      return [
        line(
          `clock at fill ${p.fill}: ${room.toFixed(4)} s/s in the room (${(3600 * room).toFixed(1)} s per distant hour)`,
          rs,
          (r) => all.rateAt(r, p.fill),
          { sym: "nu" },
        ),
        line(`waves off: ${all.rateAt(0, 0).toFixed(4)} s/s`, rs, (r) => all.rateAt(r, 0), { dashed: true }),
        upright(`room radius ${inv.room_radius} m`, inv.room_radius, all.rateAt(0, 1), 1),
        upright(`waves start ${inv.waves_start.toFixed(2)} m`, inv.waves_start, all.rateAt(0, 1), 1),
      ];
    },
  },
  {
    id: "room-wall-shielding-budget",
    title: "Put a wall between the room and the waves",
    topics: ["room-wall"],
    source: { file: "lab/calm-chamber-data.js", lines: [2, 2] },
    calls:
      "calmChamber.inventory.{wall_inner, waves_start, wall_thickness, face_swing, block_efolds, face_GHz, face_chambers, wall_earths}; fieldLab.C",
    axes: {
      x: { label: "radius r", sym: "r", unit: "m" },
      y: { label: "wave swing", sym: "A", scale: "log" },
    },
    note: "A budget, not a solve: his data holds only the two ends (the swing at the face and block_efolds e-folds below it, his 10⁻¹⁶ target), joined here by a straight line on the log axis. Layer marks sit half a local wavelength apart (C / face frequency / 2); their height carries no value. The oscillating stored wave of the GIF is not drawn: its amplitude away from the face is not in his data.",
    series: (get) => {
      const { inv } = chamber(get);
      const cell = lab(get).C / (inv.face_GHz * 1e9) / 2;
      const floor = inv.face_swing * Math.exp(-inv.block_efolds);
      const n = Math.ceil(inv.wall_thickness / cell);
      const xs = Array.from({ length: n }, (_, k) => inv.waves_start - k * cell);
      return [
        {
          kind: "line",
          label: `shielding target: ${inv.block_efolds.toFixed(0)} e-folds across the ${inv.wall_thickness.toFixed(1)} m reflector`,
          x: [inv.wall_inner, inv.waves_start],
          y: [floor, inv.face_swing],
        },
        {
          kind: "points",
          label: `room wall · ${n} layers, ${(cell * 100).toFixed(2)} cm apart · ${int(inv.face_chambers)} chambers face the waves · ${inv.wall_earths.toFixed(0)} Earths`,
          x: xs,
          y: xs.map(() => inv.face_swing),
          size: 2.5,
        },
        {
          kind: "points",
          label: `stored waves, ${inv.face_GHz.toFixed(2)} GHz here: swing ${inv.face_swing.toExponential(1)}`,
          x: [inv.waves_start],
          y: [inv.face_swing],
          size: 6,
        },
        {
          kind: "points",
          label: `target at the room side ≈ ${floor.toExponential(0)}`,
          x: [inv.wall_inner],
          y: [floor],
          size: 6,
        },
      ];
    },
  },
  {
    id: "local-wave-frequency",
    title: "Tune each wall for the wave it sees",
    topics: ["room-wall"],
    source: { file: "lab/calm-chamber.js", lines: [34, 48] },
    calls:
      "calmChamber.inventory.far_MHz / calmChamber.create('calm-all').rateAt(r, 1); calmChamber.inventory.{face_GHz, outer_MHz, face_chambers, outer_chambers}",
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "local wave frequency", sym: "f", unit: "MHz", scale: "log" },
    },
    note: "Local frequency = far-away frequency ÷ local clock rate (final_chamber2.py:5). The marker sweeps inward on its own; its speed is a display choice. The curve ends at his face probe radius (waves_start × 1.0001), where his grid interpolation reads 3.25 GHz; the wall line is his inventory value, far_MHz ÷ room clock = 3.28 GHz.",
    series: (get, _p, t) => {
      const { inv } = chamber(get);
      const rs = storeRadii(get);
      const r0 = sweepRadius(get, t);
      const f0 = localMHz(get, r0);
      return [
        line("local frequency", rs, (r) => localMHz(get, r), { sym: "f" }),
        {
          kind: "points",
          label: `${f0 >= 1000 ? `${(f0 / 1000).toFixed(2)} GHz` : `${f0.toFixed(0)} MHz`} at ${r0.toFixed(1)} m`,
          x: [r0],
          y: [f0],
          size: 6,
        },
        {
          kind: "hline",
          label: `room wall · ${inv.face_GHz.toFixed(2)} GHz, ${int(inv.face_chambers)} units on the inner face`,
          y: inv.face_GHz * 1e3,
        },
        {
          kind: "hline",
          label: `outer wall · ${inv.outer_MHz.toFixed(0)} MHz, ${int(inv.outer_chambers)} units`,
          y: inv.outer_MHz,
        },
      ];
    },
  },
  {
    id: "graded-crystal-cell-size",
    title: "The graded Temporal Crystal: cells sized to the local wave",
    topics: ["room-wall"],
    source: { file: "lab/calm-chamber.js", lines: [34, 48] },
    calls:
      "cell = fieldLab.C / (calmChamber.inventory.far_MHz / calmChamber.create('calm-all').rateAt(r, 1)) / 2; calmChamber.inventory.{far_MHz, crystal_chambers}",
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "cell size (half the local wavelength)", unit: "cm", scale: "log" },
    },
    note: "The GIF runs its radius axis from the outer wall (left) to the room face (right); here radius grows to the right.",
    series: (get, _p, t) => {
      const { inv } = chamber(get);
      const C: number = lab(get).C;
      const cm = (r: number) => (C / (localMHz(get, r) * 1e6) / 2) * 100;
      const r0 = sweepRadius(get, t);
      return [
        line(
          `cm per cell · ${inv.far_MHz.toFixed(2)} MHz far away · ${int(inv.crystal_chambers)} chambers`,
          storeRadii(get),
          cm,
        ),
        {
          kind: "points",
          label: `${r0.toFixed(2)} m from center · ${localMHz(get, r0).toFixed(1)} MHz locally · ${cm(r0).toFixed(2)} cm per cell`,
          x: [r0],
          y: [cm(r0)],
          size: 6,
        },
      ];
    },
  },
  {
    id: "outer-wall-clock-profile",
    title: "Close the wave store with the outer wall",
    topics: ["outer-wall"],
    source: { file: "lab/calm-chamber.js", lines: [21, 48] },
    calls:
      "calmChamber.create('calm-all').rateAt(r, 1); calmChamber.create('calm-outer').rateAt(r); calmChamber.inventory.{outer_radius, outer_chambers, outer_MHz, outer_earths}; fieldLab.C",
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate (s/s)", sym: "nu", range: [0, 1] },
    },
    note: "What his data holds for the outer wall: where it is, what it weighs, and what it does to clocks. The GIF's two wave-field panels (one chamber against a sheet of chambers) are drawn, not computed, and are not reproduced.",
    series: (get) => {
      const { K, inv, all } = chamber(get);
      const outer = K.create("calm-outer");
      const rs = [...lin(1, 100, 34), ...lin(103, 3000, 300)];
      const gap = lab(get).C / (inv.outer_MHz * 1e6) / 2;
      return [
        line("whole chamber, full", rs, (r) => all.rateAt(r, 1), { sym: "nu" }),
        line(`outer wall alone: room at ${outer.rateAt(0).toFixed(4)} s/s`, rs, (r) => outer.rateAt(r), {
          dashed: true,
        }),
        upright(
          `outer wall at ${inv.outer_radius.toFixed(1)} m: ${int(inv.outer_chambers)} chambers at ${inv.outer_MHz.toFixed(0)} MHz, ${gap.toFixed(2)} m apart, ${int(inv.outer_earths)} Earths`,
          inv.outer_radius,
          0,
          1,
        ),
      ];
    },
  },
  {
    id: "stored-waves-clock-profile",
    title: "Keep the wave energy between the walls",
    topics: ["stored-waves"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls:
      "calmChamber.create('calm-all').rateAt(r, fill) over calmChamberData.radii; fill × calmChamber.inventory.wave_earths",
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate (s/s)", sym: "nu", range: [0, 1] },
    },
    note: "A sequence of static models, not a time evolution: fill steps 0 → 1 on its own. Between his 21 exported fills, rateAt blends the two nearest solves linearly.",
    series: (get, _p, t) => {
      const { inv, all } = chamber(get);
      const rs: number[] = get<Any>("calmChamberData").radii;
      const fill = Math.min(1, (t % 10) / 8);
      const off = memo(get, "g4-waves-off", () =>
        line("waves off (crystal and walls only)", rs, (r) => all.rateAt(r, 0), { dashed: true }),
      );
      return [
        line(
          `Waves stored ${int(fill * inv.wave_earths)} Earths · Room clock ${all.rateAt(0, fill).toFixed(4)} s/s`,
          rs,
          (r) => all.rateAt(r, fill),
          { sym: "nu" },
        ),
        off,
        upright(`room ${inv.room_radius} m`, inv.room_radius, 0, 1),
        upright(`crystal + waves from ${inv.waves_start.toFixed(2)} m`, inv.waves_start, 0, 1),
        upright(`outer wall ${inv.outer_radius.toFixed(1)} m`, inv.outer_radius, 0, 1),
      ];
    },
  },
  {
    id: "fill-the-chamber-clock",
    title: "Feed the chamber with eight Temporal Lasers",
    topics: ["fill"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls:
      "calmChamber.create('calm-all').rateAt(0, fillAt(t)); calmChamber.inventory.{power_W, fill_seconds}",
    animate: true,
    axes: {
      x: { label: "far-away time t", sym: "t", unit: "s" },
      y: { label: "passenger's clock (s/s)", sym: "nu", scale: "log" },
    },
    note: "An energy budget stepping through static profiles, not a solved transient. Plays at 1.5× his seconds. His fill takes fill_seconds = 7.54 s; the GIF's readouts match a rounded 7.5 s, so they differ from these by about half a percent at the same t.",
    series: (get, _p, t) => {
      const { inv, all } = chamber(get);
      const curve = memo(get, "g4-fill-curve", () =>
        line("passenger's clock", lin(0, all.period, 201), (s) => all.rateAt(0, all.fillAt(s)), {
          sym: "nu",
        }),
      );
      const s = farTime(all, t);
      const rate = all.rateAt(0, all.fillAt(s));
      return [
        curve,
        {
          kind: "points",
          label: `${s.toFixed(1)} s at ${inv.power_W.toExponential(0)} W (no loss) · Passenger's clock ${rate.toFixed(4)} s/s · 1 hour outside = ${(3600 * rate).toFixed(0)} s inside`,
          x: [s],
          y: [rate],
          size: 6,
        },
        upright(
          `full after ${inv.fill_seconds.toFixed(2)} s`,
          inv.fill_seconds,
          all.rateAt(0, 1),
          all.rateAt(0, 0),
        ),
      ];
    },
  },
  {
    id: "chamber-cutaway-clock-rate",
    title: "The Time Stasis Chamber, assembled",
    topics: ["time-stasis-chamber", "fill"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls:
      "calmChamber.create('calm-all').rateAt(r, fillAt(t)); calmChamber.inventory.{room_radius, waves_start, wall_thickness, outer_radius, face_chambers, crystal_chambers, outer_chambers, outer_MHz, wave_earths, total_mass_suns, max_compactness}",
    animate: true,
    axes: {
      x: { label: "log radius: drawn at log₁₀(1 + r / 1 m)", range: [-3.4, 3.4] },
      y: { label: "log radius: drawn at log₁₀(1 + r / 1 m)", range: [-3.4, 3.4] },
    },
    note: "A cut through the centre. Colour is his clock rate at each radius; the three circles are his room, room-wall face and outer wall. The log radius map is this plot's own display scale. His model is spherically symmetric and holds no chamber positions or laser directions, so the dots and the eight laser beams of the GIF are not drawn. Plays at 1.5× his seconds.",
    series: (get, _p, t) => {
      const { inv, all } = chamber(get);
      const fill = all.fillAt(farTime(all, t));
      const E = 3.4;
      const N = 81;
      const rings = memo(get, "g4-rings", (): Series[] => [
        {
          kind: "line",
          label: `The Stasis Core: the room, ${inv.room_radius} m radius`,
          ...circle(drawn(inv.room_radius)),
        },
        {
          kind: "line",
          label: `The room wall: ${inv.wall_thickness.toFixed(1)} m, ${int(inv.face_chambers)} chambers on its face · Temporal Crystal beyond: ${int(inv.crystal_chambers)} chambers`,
          ...circle(drawn(inv.waves_start)),
        },
        {
          kind: "line",
          label: `Outer wall at ${(inv.outer_radius / 1e3).toFixed(2)} km: ${int(inv.outer_chambers)} chambers, ${inv.outer_MHz.toFixed(0)} MHz · ${inv.total_mass_suns.toFixed(3)} Suns, ${((2 * inv.outer_radius) / 1e3).toFixed(2)} km across, peak compactness ${inv.max_compactness.toFixed(3)}`,
          ...circle(drawn(inv.outer_radius)),
        },
      ]);
      return [
        {
          kind: "heatmap",
          sym: "nu",
          label: `clock rate · Passenger's clock ${all.rateAt(0, fill).toFixed(4)} s/s · Stored waves ${int(fill * inv.wave_earths)} Earths`,
          nx: N,
          ny: N,
          x: [-E, E],
          y: [-E, E],
          v: grid([-E, E], [-E, E], N, N, (x, y) => all.rateAt(10 ** Math.hypot(x, y) - 1, fill)),
        },
        ...rings,
      ];
    },
  },
  {
    id: "calm-room-hour",
    title: "An hour outside. About half a minute inside.",
    topics: ["clock-result"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls: "T × calmChamber.create('calm-all').rateAt(0, 0), T × calmChamber.create('calm-all').rateAt(0, 1)",
    animate: true,
    axes: {
      x: { label: "distant time T", sym: "t", unit: "s", range: [0, 3600] },
      y: { label: "time on each clock", sym: "tau", unit: "s", scale: "log" },
    },
    note: "Two held static states compared over one distant hour (not the fill ramp).",
    series: (get, _p, t) => {
      const { all } = chamber(get);
      const off: number = all.rateAt(0, 0);
      const full: number = all.rateAt(0, 1);
      const Ts = lin(36, 3600, 100);
      const T = 36 + 3564 * Math.min(1, (t % 10) / 8);
      return [
        { kind: "line", label: `Distant clock ${(T / 3600).toFixed(2)} h`, x: Ts, y: Ts },
        {
          kind: "line",
          label: `Waves off ${((T * off) / 60).toFixed(2)} min`,
          x: Ts,
          y: Ts.map((v) => v * off),
          dashed: true,
        },
        {
          kind: "line",
          sym: "tau",
          label: `Full static profile ${(T * full).toFixed(2)} s · ${(3600 * full).toFixed(2)} seconds per distant hour`,
          x: Ts,
          y: Ts.map((v) => v * full),
        },
        { kind: "points", label: "now", x: [T, T, T], y: [T, T * off, T * full], size: 6 },
      ];
    },
  },
];

const CC = "lab/calm-chamber.js";
const CD = "lab/calm-chamber-data.js:2 calmChamberData.inventory (written by studies/calm_export.py:63-68)";

export const visuals: Visual[] = [
  {
    id: "temporal-balance.gif",
    kind: "gif",
    title: "Temporal Balance",
    where: "index.html:654",
    shows:
      "A radiation-only ball as the focus dial sweeps ×1 to ×10⁸: wave energy and clock rate from the centre to the outer edge, with room clock vs. edge clock = focus^(1/4).",
    sources: [
      "lab/stasis-focus.js:48 stasisFocus.create({focus}, c, G): samples, edgeRate, mean, focusRatio",
    ],
    plots: ["radiation-ball-balance"],
    status: "live",
    reason:
      "The wave-energy curve is left out: stasisFocus.create() returns clock rates and the focus ratio but no energy densities, so only the clock-rate profile and the two printed readouts are drawn.",
  },
  {
    id: "three-sevenths.gif",
    kind: "gif",
    title: "Three-Sevenths Ceiling",
    where: "index.html:665",
    shows:
      "Compactness of the radiation ball against focus: it overshoots to 0.493, dips, and settles on 3/7, below the black-hole line at 1.",
    sources: [
      "lab/stasis-focus.js:14 stasisFocus.profile(rc, h): rc, edge, mass",
      "lab/stasis-focus.js:40 stasisFocus.stableLimit(): focus 22.23, compactness 0.4926",
    ],
    plots: ["three-sevenths-compactness"],
    status: "live",
  },
  {
    id: "load-bearing-crystal.gif",
    kind: "gif",
    title: "Load-bearing crystal",
    where: "index.html:677",
    shows:
      "Drawn to scale: the waves-alone chamber (31 km across, 2.5 Suns) against the 80% waves + 20% load-bearing crystal chamber (1.6 km, 0.17 Suns).",
    sources: [
      "research-archive/temporal-field-tests/temporal-field-lab/studies/stasis_envelope2.py:6 run(f, kappa, lam, s, target): Ro, M (run unmodified; output in app/src/research/visuals/data/g4-stasis-envelope.json)",
      "research-archive/temporal-field-tests/temporal-field-lab/studies/ground-truth.md:263 the comparison table",
      CD,
    ],
    plots: ["load-bearing-crystal-to-scale"],
    status: "live",
    reason:
      "The shrinking motion between the two sizes is not drawn: only the two solved chambers exist, with nothing computed in between.",
  },
  {
    id: "stasis-core.gif",
    kind: "gif",
    title: "Stasis Core",
    where: "index.html:686",
    shows:
      "The 5 m room with a floating passenger and a clock at 0.0086 s/s: one clock rate everywhere inside, no force, no tide.",
    sources: [`${CC}:43 calmChamber.create('calm-all').rateAt(r, fill)`, CD],
    plots: ["stasis-core-flat-clock"],
    status: "live",
    reason:
      "The room drawing, figure and ticking clock are a cartoon and are left out; the plot shows the flat clock-rate profile that the zero-force statement rests on.",
  },
  {
    id: "room-wall.gif",
    kind: "gif",
    title: "Room wall",
    where: "index.html:697",
    shows:
      "Cross-section of the 2.3 m room wall: about 50 layers, the 3.28 GHz stored wave outside, and the swing falling from 9.4e-6 to the 1e-16 target (25 e-folds).",
    sources: [CD, "lab/model.js fieldLab.C"],
    plots: ["room-wall-shielding-budget"],
    status: "live",
    reason:
      "The oscillating stored wave and its decaying envelope inside the wall are not computed anywhere (his data holds the face swing and the e-fold budget only), so they are left out; the decay is drawn as the two-endpoint target.",
  },
  {
    id: "real-walls.gif",
    kind: "gif",
    title: "Walls",
    where: "index.html:708",
    shows:
      "A wave packet falling from the outer wall (50 MHz) to the room wall (3.28 GHz): its wavelength shrinks as the local frequency climbs.",
    sources: [
      `${CC}:43 calmChamber.create('calm-all').rateAt(r, 1)`,
      "lab/calm-chamber-data.js:2 inventory.far_MHz, face_GHz, outer_MHz, face_chambers, outer_chambers",
      "research-archive/temporal-field-tests/temporal-field-lab/studies/final_chamber2.py:5 local frequency = far frequency ÷ clock rate",
    ],
    plots: ["local-wave-frequency"],
    status: "live",
    reason:
      "The travelling packet (its shape, envelope, amplitude and speed) is not computed by his code and is left out; only the local frequency curve is plotted, with a marker sweeping along it.",
  },
  {
    id: "graded-temporal-crystal.gif",
    kind: "gif",
    title: "Graded crystal",
    where: "index.html:712",
    shows:
      "A marker sweeps from the outer wall to the room face; readouts give radius, local MHz and cm per cell (half the local wavelength), with 28.17 MHz far away.",
    sources: [
      `${CC}:43 calmChamber.create('calm-all').rateAt(r, 1)`,
      "lab/calm-chamber-data.js:2 inventory.far_MHz, crystal_chambers",
    ],
    plots: ["graded-crystal-cell-size", "local-wave-frequency"],
    status: "live",
    reason: "The row of seven shrinking squares (an enlarged drawing of the cells) is left out.",
  },
  {
    id: "outer-wall.gif",
    kind: "gif",
    title: "Outer wall",
    where: "index.html:723",
    shows:
      "Two wave-field panels: a plane wave passing one scaled Time Chamber, and the same wave meeting a sheet of wall units 3 m apart, with weaker transmission behind.",
    sources: [
      "lab/calm-chamber-data.js:2 inventory.outer_radius, outer_chambers, outer_MHz, outer_earths",
      `${CC}:43 calmChamber.create('calm-outer').rateAt(r), create('calm-all').rateAt(r, 1)`,
    ],
    plots: ["outer-wall-clock-profile"],
    status: "live",
    reason:
      "Both wave-field panels (single-chamber scattering and the sheet's reflection) are a drawing: no function of his computes the field of a 3 m, 50 MHz sheet of scaled chambers, so they are left out. Drawn instead: the wall's radius, chamber count, spacing and mass from the inventory, and the clock-rate profile through it.",
  },
  {
    id: "stored-waves.gif",
    kind: "gif",
    title: "Stored waves",
    where: "index.html:733",
    shows:
      "Clock rate against log radius as the stored waves rise from 0 to 56,163 Earths: the room clock sinks from 0.5517 to 0.0086 s/s.",
    sources: [`${CC}:43 calmChamber.create('calm-all').rateAt(r, fill)`, `${CC}:61 energyAt(r)`, CD],
    plots: ["stored-waves-clock-profile", "calm-wave-energy"],
    status: "live",
  },
  {
    id: "fill-the-chamber.gif",
    kind: "gif",
    title: "Filling",
    where: "index.html:742",
    shows:
      "A log-radius cutaway with four of the eight laser beams while the chamber fills at 4e45 W; the passenger's clock drops from 0.5517 s/s.",
    sources: [
      `${CC}:42 fillAt(t)`,
      `${CC}:43 rateAt(0, fill)`,
      "lab/calm-chamber-data.js:2 inventory.fill_seconds, power_W",
    ],
    plots: ["fill-the-chamber-clock", "chamber-cutaway-clock-rate"],
    status: "live",
    reason:
      "The laser beams, their directions and the chamber dots are not in his model data (they exist only as the toolkit viewer's drawing) and are left out; the cutaway shows the computed clock-rate field and the three radii.",
  },
  {
    id: "self-stable-or-steered.gif",
    kind: "gif",
    title: "Holding steady",
    where: "index.html:752",
    shows:
      "Two cartoons: a ball settling back in a valley (a restoring balance) and a ball held on a hill by a controller, with 3.5 µs = flat-space radius ÷ c.",
    sources: ["lab/calm-chamber-data.js:2 inventory.outer_radius (÷ c = 3.478 µs, the only number shown)"],
    plots: [],
    status: "illustration-only",
    reason:
      "Nothing in his code or data computes the stability of the Time Stasis Chamber: the page says it needs a coupled calculation, and the valley, hill and ball motion are a schematic. The one number shown, 3.5 µs, is calmChamber.inventory.outer_radius ÷ c, a single value with nothing to plot. stasisFocus.create().stable and stasisShells.create().curvature are stability results for the radiation-ball and shell toy models, not this chamber, so they are not drawn in its place.",
  },
  {
    id: "time-stasis-chamber.gif",
    kind: "gif",
    title: "Time Stasis Chamber",
    where: "index.html:762",
    shows:
      "The log-radius cutaway built part by part (Stasis Core, room wall, Temporal Crystal, outer wall, eight lasers, stored waves) with the passenger's clock dropping as the waves go in.",
    sources: [`${CC}:12 calmChamber.parts`, `${CC}:39 calmChamber.create(part).rateAt(r, fill)`, CD],
    plots: ["chamber-cutaway-clock-rate", "calm-room-rate"],
    status: "live",
    reason:
      "The part-by-part build, the chamber dots and the eight laser beams are the toolkit viewer's drawing (no chamber positions or laser directions exist in the model data) and are left out. Drawn: the three radii, the inventory numbers, the clock-rate field as it fills, and each part's own clock profile (calm-room-rate).",
  },
  {
    id: "calm-room-hour.gif",
    kind: "gif",
    title: "Calm-room hour",
    where: "index.html:772",
    shows:
      "Three clocks over one distant hour: the distant clock (1 h), waves off (33.1 min) and the full static profile (30.92 s).",
    sources: [`${CC}:43 calmChamber.create('calm-all').rateAt(0, 0) and rateAt(0, 1)`, CD],
    plots: ["calm-room-hour"],
    status: "live",
  },
];
