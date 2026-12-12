// Group g3: Temporal Lasers, the Temporal Crystal, the Mantle, the reflectors and the calm room.
// Every plotted number is returned by one of Austin's functions; this file only picks sample points,
// maps the play clock to his time/phase, and forms the ratios his GIFs print.
import type { Series } from "@/plot/contract";
import { type Any, grid, type LabGetter, lin, line, memo, type PlotDef } from "../plot-def";
import type { Visual } from "./types";

const CORE = [24, 0, 0]; // emitted-pulse.js:5 focus, stasis-wave.js:6 CRYSTAL_CENTER
const F0 = 50e6;
const TAU = 2 * Math.PI;

const lab = (get: LabGetter) => get<Any>("fieldLab");

/** One cached value per name: a slider re-solve replaces the last one instead of piling up. */
function slot<T>(get: LabGetter, name: string, key: string, make: () => T): T {
  const s = memo(get, `g3-slot-${name}`, () => ({ key: "", has: false, value: undefined as T | undefined }));
  if (!s.has || s.key !== key) {
    s.value = make();
    s.key = key;
    s.has = true;
  }
  return s.value as T;
}

const pts = (label: string, ps: Any[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "points",
    label,
    x: ps.map((p) => p[0]),
    y: ps.map((p) => p[1]),
    z: ps.map((p) => p[2]),
    ...extra,
  }) as Series;
const pts2 = (label: string, ps: Any[], extra: Partial<Series> = {}): Series =>
  ({ kind: "points", label, x: ps.map((p) => p[0]), y: ps.map((p) => p[1]), ...extra }) as Series;
const path = (label: string, ps: Any[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "line",
    label,
    x: ps.map((p) => p[0]),
    y: ps.map((p) => p[1]),
    z: ps.map((p) => p[2]),
    ...extra,
  }) as Series;
const dist = (a: Any, b: Any) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const span = (c: number, half: number): [number, number] => [c - half, c + half];
/** A sampled circle of radius r about c, in the plane spanned by axes i and j. */
const circle = (c: number[], r: number, i: number, j: number, n = 97) =>
  lin(0, TAU, n).map((a) => {
    const p = [...c];
    p[i] = (c[i] ?? 0) + r * Math.cos(a);
    p[j] = (c[j] ?? 0) + r * Math.sin(a);
    return p;
  });
/** Play clock to a 0..1 loop that reads 1 (the finished picture) at t = 0. */
const loop = (t: number, seconds: number) => (t <= 0 ? 1 : (t % seconds) / seconds);

// ---- his models, built once per reader -----------------------------------------------------------

const dishModel = (get: LabGetter, frequency = F0) =>
  slot(get, "dish", String(frequency), () =>
    get<Any>("emittedPulse").model(
      { geometry: "dish", timing: "focus", frequency, coupling: "linear" },
      lab(get).C,
    ),
  );

const crystalA = () => ({
  pattern: "sc",
  unit: "point",
  spacing: 2.818,
  radius: 11,
  cavity: 0.5,
  strength: "5",
  frequency: F0,
  geometry: "disk",
  cancel: "off",
  coupling: "energy",
  design: "none",
  lasers: "standard",
  stasis: { set: "cube8", phasing: "bright", outer: "none", arms: "off", outerDistance: 21 },
});

const MOVED = 0.375; // "Mantle moved out 37.5 cm" (temporal-mantle.gif)

/** A private Level 14 engine (viewer.js:1455). Its design table is its own copy, so the moved Mantle
 * registered here never touches the table his pages read. */
function stasis(get: LabGetter) {
  return memo(get, "g3-sw", () => {
    const sw = get<Any>("createStasisWave")(lab(get), get("emittedPulse"), get("temporalCrystal"));
    sw.designs["shell-out"] = {
      label: `Mantle +${MOVED} m`,
      lasers: "standard",
      // His Mantle cubes, each moved MOVED metres straight out from the core (positions only).
      reps: sw.designs.shell.reps.map((r: number[]) => {
        const n = Math.hypot(...r);
        return r.map((v) => (v * (n + MOVED)) / n);
      }),
    };
    return sw;
  });
}

const MANTLE_CASES = [
  { key: "a", design: "none", name: "Crystal A alone" },
  { key: "shell", design: "shell", name: "Crystal A + Temporal Mantle" },
  { key: "out", design: "shell-out", name: "Mantle moved out 37.5 cm" },
] as const;
const mantleCfg = (design: string) => ({ ...crystalA(), design });
const mantleRun = (get: LabGetter, design: string) =>
  memo(get, `g3-run-${design}`, () => stasis(get).solve(mantleCfg(design)));
const mantleAnalysis = (get: LabGetter, design: string) =>
  memo(get, `g3-analyze-${design}`, () => stasis(get).analyze(mantleCfg(design)));

const reflectorCfg = () => ({ ...crystalA(), design: "reflector", lasers: "mirror" });
const reflectorRun = (get: LabGetter) => memo(get, "g3-run-R", () => stasis(get).solve(reflectorCfg()));
// The same mirror lasers with no cubes at all: a hollow wider than the crystal leaves zero sites.
const bareMirrorRun = (get: LabGetter) =>
  memo(get, "g3-run-bare", () => stasis(get).solve({ ...crystalA(), lasers: "mirror", cavity: 12 }));

const designed = (get: LabGetter) => memo(get, "g3-ds", () => get<Any>("createDesignedStructures")());
const sitesA = (get: LabGetter): Any[] =>
  memo(get, "g3-sitesA", () =>
    get<Any>("temporalCrystal").build({
      pattern: "sc",
      spacing: 2.818,
      radius: 11,
      cavity: 0.5,
      unit: "point",
      center: CORE,
    }),
  );

// Level 13, one beam: the calls of crystalSolve (lab/viewer.js:1268-1277) with the toolkit defaults
// (time_machine.html:167-179).
const ONE = {
  pattern: "sc",
  unit: "point",
  spacing: 3.16,
  radius: 11,
  cavity: 1.24,
  strength: "5",
  geometry: "disk",
  cancel: "off",
  coupling: "square",
};
function oneBeam(get: LabGetter, frequency: number) {
  const L = lab(get);
  const TC = get<Any>("temporalCrystal");
  const beam = get<Any>("emittedPulse").model(
    { geometry: ONE.geometry, timing: "focus", frequency, coupling: ONE.coupling, cancel: ONE.cancel },
    L.C,
  );
  const k = (L.TAU * frequency) / L.C;
  const sites: Any[] = TC.build({
    pattern: ONE.pattern,
    spacing: ONE.spacing,
    radius: ONE.radius,
    cavity: ONE.cavity,
    unit: ONE.unit,
    center: CORE,
  });
  const solution = TC.solve(sites, k, stasis(get).scatteringStrength(ONE, k), beam.steadyWave);
  return { beam, sites, solution, k };
}
/** |ψ|² of a complex amplitude one of his functions returned. */
const intensity = (v: number[]) => (v[0] ?? 0) ** 2 + (v[1] ?? 0) ** 2;
/** The GIF's "× bare beam at the core": his solved amplitude over his bare-beam amplitude, both at the core. */
const coreGain = (r: Any) => intensity(r.solution.field(CORE)) / intensity(r.beam.steadyWave(CORE));

// The toolkit's one-reflector scene (lab/toolkit.js:232-256): same sites, wave number, tuning and
// incident plane wave, handed to his solver.
const SHEET_N = 13;
const SHEET_D = 3;
function planeWave(get: LabGetter) {
  const L = lab(get);
  const k = (L.TAU * F0) / L.C;
  return { k, inc: (p: number[]) => [Math.cos(k * (p[0] ?? 0)), -Math.sin(k * (p[0] ?? 0))] };
}
function sheet(get: LabGetter, layers: number, tuning: number) {
  const { k, inc } = planeWave(get);
  const sites: number[][] = [];
  const h = (SHEET_N - 1) / 2;
  for (let l = 0; l < layers; l++)
    for (let i = 0; i < SHEET_N; i++)
      for (let j = 0; j < SHEET_N; j++) sites.push([l * SHEET_D, (i - h) * SHEET_D, (j - h) * SHEET_D]);
  return { sites, sol: get<Any>("temporalCrystal").solve(sites, k, tuning, inc) };
}

/** Re and Im of a complex field on a grid, sampled once; frames only turn the phase. */
function complexGrid(
  x: [number, number],
  y: [number, number],
  nx: number,
  ny: number,
  f: (x: number, y: number) => number[] | null,
) {
  const re = new Float32Array(nx * ny);
  const im = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const v = f(x[0] + ((x[1] - x[0]) * i) / (nx - 1), y[0] + ((y[1] - y[0]) * j) / (ny - 1));
      re[j * nx + i] = v ? (v[0] ?? Number.NaN) : Number.NaN;
      im[j * nx + i] = v ? (v[1] ?? Number.NaN) : Number.NaN;
    }
  return { re, im, nx, ny, x, y };
}
/** Re[ψ e^{iωt}] (his convention, temporal-crystal.js:7) at display phase w. */
function atPhase(g: ReturnType<typeof complexGrid>, w: number) {
  const out = new Float32Array(g.re.length);
  const c = Math.cos(w);
  const s = Math.sin(w);
  for (let i = 0; i < out.length; i++) out[i] = (g.re[i] ?? 0) * c - (g.im[i] ?? 0) * s;
  return out;
}
const PHASE_SECONDS = 4;

// The diagonal slice of the Mantle and reflector figures: the plane x − 24 = y through the core,
// which holds four of the eight beam lines. (h, v) are metres along the diagonal and along z.
const slicePoint = (h: number, v: number) => [24 + h / Math.SQRT2, h / Math.SQRT2, v];
const inSlice = (p: Any) => Math.abs(p[0] - 24 - p[1]) < 1e-6;
const toSlice = (p: Any) => [(p[0] - 24) * Math.SQRT2, p[2]];

// One Hyper Time Cube from chamberBeam.frame (the selection clock-rate-experiments.js:209 builds), at rest.
function cube(get: LabGetter, lengthScale: number) {
  const CB = get<Any>("chamberBeam");
  const study = get<Any>("clockRateSweepData");
  const chambers: Any[] = CB.frame(
    lab(get),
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
  // Icosahedron edges: neighbouring corner directions (the test viewer.js:1066 uses), walked along
  // edges only so one polyline draws the whole frame.
  const dirs: number[][] = CB.directions;
  const seen = new Set<string>();
  const walk: number[] = [0];
  const visit = (u: number) => {
    for (let v = 0; v < dirs.length; v++) {
      const key = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (v === u || seen.has(key) || dist(dirs[u], dirs[v]) >= 1.1) continue;
      seen.add(key);
      walk.push(v);
      visit(v);
      walk.push(u);
    }
  };
  visit(0);
  return { chambers, walk, edges: seen.size };
}
function cubeSeries(get: LabGetter, lengthScale: number, at: number[]): Series[] {
  const { chambers, walk, edges } = cube(get, lengthScale);
  const move = (p: number[]) => p.map((v, m) => v + (at[m] ?? 0));
  const of = (type: string) =>
    chambers.flatMap((c) => c.sources.filter((s: Any) => s.type === type).map((s: Any) => move(s.off)));
  return [
    path(
      `Hyper Time Cube frame (${edges} edges)`,
      walk.map((i) => move(chambers[i].center)),
    ),
    pts(`${chambers.length} Time Chambers · ${of("body").length} spheres`, of("body"), { size: 4 }),
    pts(`${of("core").length} chamber cores`, of("core"), { size: 2.5 }),
    pts(`${of("magnet").length} magnets`, of("magnet"), { size: 2 }),
  ];
}
const CUBE_SCALE = 0.151; // "Each cube is built at 0.151 scale" (lab/toolkit.js:62)
const CUBE_SITE = [24 + 2.818, 0, 2.818];

const metres = (label: string, range: [number, number]) => ({ label, unit: "m", range });

// ---- plots --------------------------------------------------------------------------------------

const mantleMaps: PlotDef[] = MANTLE_CASES.map(({ key, design, name }) => ({
  id: `mantle-energy-${key}`,
  title: `Wrap the crystal in a Temporal Mantle: ${name}`,
  topics: ["mantle-and-store"],
  source: { file: "lab/stasis-wave.js", lines: [202, 275] },
  calls: `createStasisWave(fieldLab, emittedPulse, temporalCrystal).solve({...crystalA, design: "${design}"}).energy([24+h/√2, h/√2, v]) / solve(crystalA).u0;  .core / solve(crystalA).core`,
  formulas: ["code-energy-density"],
  heavy: true,
  axes: {
    x: metres("along the cube diagonal h", [-20, 20]),
    y: metres("height z", [-20, 20]),
  },
  note: `Slice through the core that holds four of the eight beam lines. Colour is log₁₀ of his energy density over the bare-beam core value (a display scale chosen here); the three maps share that normalisation but each is coloured over its own range.${
    design === "shell-out"
      ? " This case is not a preset of his: the Mantle cubes of designed-structures.js are each moved 0.375 m straight out from the core here (positions only) and handed to his solver; his own script for it is not in the repo. It reproduces the GIF's ×0.42."
      : ""
  }`,
  series: (get) => {
    const run = mantleRun(get, design);
    const a = mantleRun(get, "none");
    const n = 29;
    const map = memo(get, `g3-map-${design}`, () =>
      grid([-20, 20], [-20, 20], n, n, (h, v) => {
        const e = run.energy(slicePoint(h, v));
        return e == null || !(e > 0) ? null : Math.log10(e / a.u0);
      }),
    );
    const flat: Any[] = run.sites.filter(inSlice).map(toSlice);
    const isA = (p: Any) => Math.hypot(p[0], p[1]) <= 11 + 1e-6;
    return [
      {
        kind: "heatmap",
        sym: "uE",
        label: `log₁₀ energy / bare core · core wave intensity ×${(run.core / a.core).toPrecision(3)} of Crystal A`,
        nx: n,
        ny: n,
        x: [-20, 20],
        y: [-20, 20],
        v: map,
        colormap: "magma",
      },
      pts2(`Crystal A sites in the slice (${flat.filter(isA).length})`, flat.filter(isA), { size: 3 }),
      ...(design === "none"
        ? []
        : [
            pts2(
              `Mantle sites in the slice (${flat.filter((p) => !isA(p)).length})`,
              flat.filter((p) => !isA(p)),
              { size: 4 },
            ),
          ]),
      pts2("core", [[0, 0]], { size: 5 }),
    ];
  },
}));

export const defs: PlotDef[] = [
  {
    id: "laser-dish-assembly",
    title: "Build a Temporal Laser around the target",
    topics: ["temporal-laser"],
    source: { file: "lab/emitted-pulse.js", lines: [9, 21] },
    calls:
      'emittedPulse.model({geometry: "dish", timing: "focus", frequency: 50e6, coupling: "linear"}, fieldLab.C).emitters[i].p, .focus, .at(focus).earliest',
    dims: 3,
    axes: {
      x: metres("x (beam axis)", [-50, 50]),
      y: metres("y", [-50, 50]),
      z: metres("z", [-50, 50]),
    },
    note: "The GIF's turntable is a camera move: drag the plot to turn it. The rim is a circle through his rim emitters.",
    series: (get) => {
      const dish = dishModel(get);
      const em: Any[] = dish.emitters.map((e: Any) => e.p);
      const far = Math.max(...em.map((p) => dist(p, dish.focus)));
      const ns = dish.at(dish.focus).earliest * 1e9;
      return [
        pts(`${em.length} emitter centers`, em, { size: 5 }),
        pts(`focus · ${far.toFixed(1)} m from each · ${ns.toFixed(1)} ns travel time`, [dish.focus], {
          size: 7,
        }),
        path("dish rim", circle(dish.focus, far, 1, 2), { dashed: true }),
      ];
    },
  },
  {
    id: "laser-timing-fronts",
    title: "Let the dish do the timing",
    topics: ["temporal-laser"],
    source: { file: "lab/emitted-pulse.js", lines: [43, 49] },
    calls:
      'emittedPulse.model({geometry: "dish", timing: "focus", …}, fieldLab.C).emitters[i].{p, delay}, .at(focus).earliest; front = p + (t − delay)·fieldLab.C toward the focus',
    dims: 3,
    animate: true,
    axes: {
      x: metres("x (beam axis)", [-50, 50]),
      y: metres("y", [-50, 50]),
      z: metres("z", [-50, 50]),
    },
    note: "Each gold dot is the front of one emitter's wave, launched at his delay and moving at c along its path. One loop runs from launch to arrival.",
    series: (get, _p, t) => {
      const dish = dishModel(get);
      const c = lab(get).C;
      const F: number[] = dish.focus;
      const arrive: number = dish.at(F).earliest;
      const now = loop(t, 8) * arrive;
      const zig: Any[] = dish.emitters.flatMap((e: Any) => [e.p, F]);
      const fronts = dish.emitters.map((e: Any) => {
        const s = Math.min(1, Math.max(0, ((now - e.delay) * c) / dist(e.p, F)));
        return e.p.map((v: number, m: number) => v + s * ((F[m] ?? 0) - v));
      });
      const delays: number[] = dish.emitters.map((e: Any) => e.delay);
      return [
        path(`${dish.emitters.length} equal paths to the focus`, zig),
        pts(
          `emitters · launch delays 0 to ${(Math.max(...delays) * 1e12).toFixed(1)} ps (they fire together)`,
          dish.emitters.map((e: Any) => e.p),
          { size: 4 },
        ),
        pts(
          `wave fronts · ${(now * 1e9).toFixed(0)} ns since launch (arrive at ${(arrive * 1e9).toFixed(1)} ns)`,
          fronts,
          { size: 5, sym: "psi" },
        ),
        pts("focus", [F], { size: 7 }),
      ];
    },
  },
  {
    id: "beam-pulse-slice",
    title: "Fire a Temporal Beam",
    topics: ["temporal-laser"],
    source: { file: "lab/emitted-pulse.js", lines: [52, 92] },
    calls:
      'emittedPulse.model({geometry: "dish", timing: "focus", frequency, coupling: "linear"}, fieldLab.C).at([x, y, 0]).sample(t, true), shown up to .compareScale',
    animate: true,
    params: [
      { id: "frequency", sym: "f", label: "frequency (Hz)", min: 10e6, max: 150e6, step: 1e6, value: F0 },
    ],
    axes: { x: metres("x (beam axis)", [-36, 72]), y: metres("y", [-51, 51]) },
    note: "Slice through the dish centre. Brightness is his pulse envelope, capped at his display scale (compareScale = the envelope at the focus at mid-pulse). Emitters are folded into the slice at their distance from the axis. One loop is his own period.",
    series: (get, p, t) => {
      const dish = dishModel(get, p.frequency);
      const nx = 73;
      const ny = 69;
      const at = slot(get, "beam-grid", String(p.frequency), () => {
        const out: Any[] = [];
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++)
            out.push(dish.at([-36 + (108 * i) / (nx - 1), -51 + (102 * j) / (ny - 1), 0]));
        return { out, focus: dish.at(dish.focus) };
      });
      const now = (t <= 0 ? 0.68 : (t % 9) / 9) * dish.period;
      const v = new Float32Array(nx * ny);
      for (let i = 0; i < v.length; i++) {
        const a = at.out[i];
        v[i] = a ? Math.min(a.sample(now, true), dish.compareScale) : Number.NaN;
      }
      const folded = dish.emitters.flatMap((e: Any) => {
        const r = Math.hypot(e.p[1], e.p[2]);
        return [
          [e.p[0], r],
          [e.p[0], -r],
        ];
      });
      const focusNow = at.focus.sample(now, true) / dish.compareScale;
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: `pulse envelope · ${(now * 1e9).toFixed(0)} ns · ${(p.frequency / 1e6).toFixed(0)} MHz, four cycles (${(dish.pulseWidth * 1e9).toFixed(0)} ns) per emitter`,
          nx,
          ny,
          x: [-36, 72],
          y: [-51, 51],
          v,
          colormap: "inferno",
        },
        pts2(`${dish.emitters.length} emitters, folded into the slice`, folded, { size: 3 }),
        pts2(`focus · envelope ${(100 * focusNow).toFixed(0)}% of the display scale`, [dish.focus], {
          size: 6,
        }),
      ];
    },
  },
  {
    id: "crystal-a-layers",
    title: "Build a Temporal Crystal out of Hyper Time Cubes",
    topics: ["temporal-crystal"],
    source: { file: "lab/temporal-crystal.js", lines: [56, 63] },
    calls:
      'temporalCrystal.build({pattern: "sc", spacing, radius, cavity, unit: "point", center: [0, 0, 0]})',
    dims: 3,
    animate: true,
    params: [
      { id: "spacing", label: "site spacing (m)", min: 1.5, max: 12, step: 0.001, value: 2.818 },
      { id: "radius", sym: "r", label: "model radius (m)", min: 3, max: 16, step: 0.1, value: 11 },
      { id: "cavity", label: "hollow core (m)", min: 0, max: 8, step: 0.01, value: 0.5 },
    ],
    axes: { x: metres("x", [-16, 16]), y: metres("y", [-16, 16]), z: metres("z", [-16, 16]) },
    note: "Crystal A by default (250 sites). Layers are his sites grouped by their x position, added one at a time; the outline is a sphere of the model radius.",
    series: (get, p, t) => {
      const built = slot(get, "layers", `${p.spacing}/${p.radius}/${p.cavity}`, () => {
        const sites: number[][] = get<Any>("temporalCrystal").build({
          pattern: "sc",
          spacing: p.spacing,
          radius: p.radius,
          cavity: p.cavity,
          unit: "point",
          center: [0, 0, 0],
        });
        const layer = (s: number[]) => Math.round((s[0] ?? 0) / p.spacing);
        const ids = [...new Set(sites.map(layer))].sort((a, b) => a - b);
        return { sites, layer, ids };
      });
      const K = built.ids.length;
      const shownLayers = Math.max(1, Math.min(K, Math.ceil((loop(t, 9) / 0.75) * K)));
      const last = built.ids[shownLayers - 1] ?? 0;
      const shown = built.sites.filter((s) => built.layer(s) <= last);
      return [
        pts(
          `${shown.length} of ${built.sites.length} sites shown · ${shownLayers} of ${K} grid layers · ${p.spacing} m site spacing`,
          shown,
          { size: 4 },
        ),
        path(
          `${p.radius} m model radius`,
          [...circle([0, 0, 0], p.radius, 0, 1), ...circle([0, 0, 0], p.radius, 0, 2)],
          {
            dashed: true,
          },
        ),
        pts("hollow core: the center lattice site is empty", [[0, 0, 0]], { size: 6 }),
      ];
    },
  },
  {
    id: "hyper-time-cube-site",
    title: "One Hyper Time Cube per lattice site",
    topics: ["temporal-crystal"],
    source: { file: "lab/chamber-beam.js", lines: [24, 61] },
    calls:
      'temporalCrystal.build(crystalA);  chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale: 0.151, mass: 1, stationary: true, pattern: "sync", radiusM: 7, …}, 0).chambers',
    dims: 3,
    axes: { x: metres("x", span(24, 12)), y: metres("y", [-12, 12]), z: metres("z", [-12, 12]) },
    note: "The 250 sites of Crystal A, with his Hyper Time Cube drawn in one of them at the 0.151 scale his toolkit states (lab/toolkit.js:62), so it just fills its 2.818 m cell. Zoom into the highlighted site; the full-size cube is the next plot.",
    series: (get) => [
      pts(`${sitesA(get).length} lattice sites`, sitesA(get), { size: 2.5 }),
      pts("one site, shown as its cube", [CUBE_SITE], { size: 7 }),
      ...cubeSeries(get, CUBE_SCALE, CUBE_SITE),
    ],
  },
  {
    id: "hyper-time-cube-chambers",
    title: "Twelve Time Chambers, one on each corner",
    topics: ["temporal-crystal"],
    source: { file: "lab/chamber-beam.js", lines: [24, 61] },
    calls:
      'chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale: 1, mass: 1, stationary: true, pattern: "sync", radiusM: 7, channel: "extraLagPerHour", selected: clockRateSweepData.readings[0]}, 0).chambers',
    dims: 3,
    axes: { x: metres("x", [-9, 9]), y: metres("y", [-9, 9]), z: metres("z", [-9, 9]) },
    note: "The full-size Hyper Time Cube at rest: each chamber's six spheres, its core and its three magnets, at the positions his frame returns. Dot sizes are not to scale.",
    series: (get) => cubeSeries(get, 1, [0, 0, 0]),
  },
  {
    id: "one-beam-crystal-wave",
    title: "Send the beam into the crystal",
    topics: ["temporal-crystal"],
    source: { file: "lab/viewer.js", lines: [1268, 1277] },
    calls:
      'temporalCrystal.solve(temporalCrystal.build({pattern: "sc", spacing: 3.16, radius: 11, cavity: 1.24, unit: "point", center: [24, 0, 0]}), 2π·frequency/c, scatteringStrength, emittedPulse.model({geometry: "disk", frequency, …}).steadyWave).field([x, y, 0])',
    dims: 3,
    animate: true,
    params: [
      { id: "frequency", sym: "f", label: "frequency (Hz)", min: 49e6, max: 51e6, step: 0.05e6, value: F0 },
    ],
    axes: {
      x: metres("x (beam axis)", [8, 40]),
      y: metres("y", [-16, 16]),
      z: { label: "wave ψ", sym: "psi", range: [-0.5, 0.5] },
    },
    note: "The same calls as crystalSolve in his viewer (Level 13, toolkit defaults). The surface is Re[ψ e^{iωt}] of the complex field his solver returns; only the phase turns per frame, at a display speed. The core ratio is |ψ|² of his solved amplitude over |ψ|² of his bare beam, the ratio viewer.js:1274-1276 forms inline.",
    series: (get, p, t) => {
      const r = slot(get, "one-beam", String(p.frequency), () => {
        const run = oneBeam(get, p.frequency);
        return {
          run,
          gain: coreGain(run),
          field: complexGrid([8, 40], [-16, 16], 49, 37, (x, y) => run.solution.field([x, y, 0])),
          inPlane: run.sites.filter((s) => Math.abs(s[2]) < 1e-6).map((s) => [s[0], s[1], 0]),
        };
      });
      return [
        {
          kind: "surface",
          sym: "psi",
          label: `steady wave · ${r.run.sites.length} cubes · core intensity ${r.gain.toFixed(1)}× bare beam`,
          nx: r.field.nx,
          ny: r.field.ny,
          x: r.field.x,
          y: r.field.y,
          z: atPhase(r.field, (TAU * t) / PHASE_SECONDS),
          colormap: "coolwarm",
        },
        pts(`scatterers in the slice (${r.inPlane.length})`, r.inPlane, { size: 3 }),
        path(`crystal outline, ${ONE.radius} m`, circle(CORE, ONE.radius, 0, 1), { dashed: true }),
        pts("hollow core", [CORE], { size: 6 }),
      ];
    },
  },
  {
    id: "one-beam-crystal-tune",
    title: "Give the frequency dial a turn",
    topics: ["temporal-crystal"],
    source: { file: "lab/viewer.js", lines: [1268, 1277] },
    calls:
      "|temporalCrystal.solve(sites, 2πf/c, scatteringStrength, beam.steadyWave).field(core)|² / |beam.steadyWave(core)|², f = 49.00 … 51.00 MHz in 0.05 MHz steps",
    heavy: true,
    axes: {
      x: { label: "frequency", sym: "f", unit: "MHz" },
      y: { label: "core intensity (× bare beam)", sym: "psi" },
    },
    note: "41 exact solves of the one-beam crystal (spacing 3.16 m, 178 cubes), the same calls as crystalSolve in his viewer. The ratio of the two |ψ|² is the one viewer.js:1274-1276 forms inline; it is intensity, not the energy-based core gain of the eight-laser model.",
    series: (get) => {
      const fs = Array.from({ length: 41 }, (_, i) => (4900 + 5 * i) / 100);
      const gains = memo(get, "g3-tune", () => fs.map((f) => coreGain(oneBeam(get, f * 1e6))));
      const peak = gains.indexOf(Math.max(...gains));
      const frames = [49, 49.55, 50.1, 50.65].map((f) => fs.indexOf(f));
      return [
        { kind: "line", sym: "psi", label: "core intensity vs bare beam", x: fs, y: gains },
        {
          kind: "points",
          label: `peak ${(gains[peak] ?? 0).toFixed(1)}× at ${(fs[peak] ?? 0).toFixed(2)} MHz`,
          x: [fs[peak] ?? 0],
          y: [gains[peak] ?? 0],
          size: 6,
        },
        {
          kind: "points",
          label: `the GIF's frames: ${frames.map((i) => `${(fs[i] ?? 0).toFixed(2)} MHz ${(gains[i] ?? 0).toFixed(1)}×`).join(", ")}`,
          x: frames.map((i) => fs[i] ?? 0),
          y: frames.map((i) => gains[i] ?? 0),
          size: 4.5,
        },
        { kind: "hline", label: "bare beam (1×)", y: 1 },
      ];
    },
  },
  {
    id: "eight-lasers-layout",
    title: "Aim eight Temporal Lasers at the crystal",
    topics: ["eight-lasers"],
    source: { file: "lab/stasis-wave.js", lines: [202, 230] },
    calls:
      "createStasisWave(fieldLab, emittedPulse, temporalCrystal).solve(crystalA).{sites, frames[i].toWorld([0, 0, 0]), frames[i].toWorld(beam.emitters[j].p)}",
    dims: 3,
    axes: { x: metres("x", span(24, 22)), y: metres("y", [-22, 22]), z: metres("z", [-22, 22]) },
    note: "What his eight-laser model actually solves: eight compact disk lasers on the diagonals of a cube around Crystal A. The full-size eight-dish build (about 96 m of room) is described on the page but not modelled, so it is not drawn.",
    series: (get) => {
      const run = mantleRun(get, "none");
      const centres: Any[] = run.frames.map((f: Any) => f.toWorld([0, 0, 0]));
      const emitters: Any[] = run.frames.flatMap((f: Any) =>
        run.beam.emitters.map((e: Any) => f.toWorld(e.p)),
      );
      const far = Math.max(...centres.map((p) => dist(p, CORE)));
      return [
        pts(`Crystal A · ${run.sites.length} sites`, run.sites, { size: 2.5 }),
        pts(
          `${centres.length} aiming directions · model sources ${far.toFixed(1)} m from the focus`,
          centres,
          { size: 7 },
        ),
        pts(`compact model emitters (${centres.length} × ${run.beam.emitters.length})`, emitters, {
          size: 1.8,
        }),
        path(
          "beam lines to one focus inside the crystal",
          centres.flatMap((p) => [p, CORE]),
        ),
      ];
    },
  },
  {
    id: "one-chamber-wave",
    title: "Make a mirror out of chambers: one chamber",
    topics: ["temporal-reflector"],
    source: { file: "lab/temporal-crystal.js", lines: [66, 122] },
    calls: "temporalCrystal.solve([[0, 0, 0]], 2π·50e6/c, tuning, planeWave).field([x, 1.5, z])",
    dims: 3,
    animate: true,
    params: [{ id: "tuning", label: "chamber tuning", min: -3, max: 3, step: 0.02, value: -1.2 }],
    axes: {
      x: metres("x (wave travels →)", [-21, 21]),
      y: metres("z", [-21, 21]),
      z: { label: "wave ψ", sym: "psi", range: [-2.4, 2.4] },
    },
    note: "The GIF's left panel, computed with his solver instead of drawn: one chamber in the plane wave of his one-reflector scene (toolkit.js:244), on the same slice 1.5 m off the chamber. Same height scale as the sheet plot.",
    series: (get, p, t) => {
      const g = slot(get, "one-chamber", String(p.tuning), () => {
        const { k, inc } = planeWave(get);
        const sol = get<Any>("temporalCrystal").solve([[0, 0, 0]], k, p.tuning, inc);
        return complexGrid([-21, 21], [-21, 21], 43, 43, (x, z) => sol.field([x, SHEET_D / 2, z]));
      });
      return [
        {
          kind: "surface",
          sym: "psi",
          label: "incoming wave + what one chamber throws back",
          nx: g.nx,
          ny: g.ny,
          x: g.x,
          y: g.y,
          z: atPhase(g, (TAU * t) / PHASE_SECONDS),
          colormap: "coolwarm",
        },
        pts("one chamber", [[0, 0, 0]], { size: 6 }),
      ];
    },
  },
  {
    id: "reflector-sheet-wave",
    title: "Make a mirror out of chambers: a sheet, half a wavelength apart",
    topics: ["temporal-reflector"],
    source: { file: "lab/toolkit.js", lines: [232, 256] },
    calls:
      "temporalCrystal.solve(13 × 13 chambers per layer at 3 m, layers at x = 0, 3, 6 m, 2π·50e6/c, tuning, planeWave).field([x, 1.5, z])",
    dims: 3,
    animate: true,
    params: [
      { id: "layers", label: "layers", min: 1, max: 3, step: 1, value: 1 },
      { id: "tuning", label: "chamber tuning", min: -3, max: 3, step: 0.02, value: -1.2 },
    ],
    axes: {
      x: metres("x (wave travels →)", [-21, 21]),
      y: metres("z", [-21, 21]),
      z: { label: "wave ψ", sym: "psi", range: [-2.4, 2.4] },
    },
    note: "His toolkit's exact one-reflector solve (sites, wave number, tuning, incident wave and slice as in toolkit.js:243-250), in place of the GIF's drawn pattern. In front of the sheet the wave stands; behind it almost nothing passes. His readouts (passing through, thrown back) are averages his toolkit forms inline, so they are not shown.",
    series: (get, p, t) => {
      const layers = Math.round(p.layers);
      const r = slot(get, "sheet", `${layers}/${p.tuning}`, () => {
        const s = sheet(get, layers, p.tuning);
        return {
          row: s.sites.filter((q) => q[1] === 0).map((q) => [q[0], q[2], 0]),
          count: s.sites.length,
          field: complexGrid([-21, 21], [-21, 21], 57, 57, (x, z) => s.sol.field([x, SHEET_D / 2, z])),
        };
      });
      return [
        {
          kind: "surface",
          sym: "psi",
          label: `wave around ${layers} layer${layers > 1 ? "s" : ""} of ${SHEET_N} × ${SHEET_N} chambers (${r.count})`,
          nx: r.field.nx,
          ny: r.field.ny,
          x: r.field.x,
          y: r.field.y,
          z: atPhase(r.field, (TAU * t) / PHASE_SECONDS),
          colormap: "coolwarm",
        },
        pts("chambers (the row beside the slice)", r.row, { size: 3.5 }),
      ];
    },
  },
  ...(
    [
      { key: "mantle", design: "shell", name: "Temporal Mantle", half: 20 },
      { key: "reflector", design: "reflector", name: "reflectors", half: 41 },
    ] as const
  ).map(
    ({ key, design, name, half }): PlotDef => ({
      id: `sculpt-${key}-sites`,
      title: `Find places for the echoes to come back: the ${name}`,
      topics: ["mantle-and-store"],
      source: { file: "lab/designed-structures.js", lines: [12, 34] },
      calls: `createDesignedStructures().sites("${design}", [24, 0, 0], temporalCrystal.build(crystalA)).{sites, crystalCount}`,
      dims: 3,
      animate: true,
      axes: {
        x: metres("x", span(24, half)),
        y: metres("y", [-half, half]),
        z: metres("z", [-half, half]),
      },
      note: "Crystal A first, then his added cubes in the order his function returns them (nearest the core first), revealed by radius.",
      series: (get, _p, t) => {
        const s = memo(get, `g3-sculpt-${design}`, () => designed(get).sites(design, CORE, sitesA(get)));
        const added: Any[] = s.sites.slice(s.crystalCount);
        const n = Math.max(1, Math.min(added.length, Math.round((loop(t, 9) / 0.8) * added.length)));
        const near = dist(added[0], CORE);
        const reach = dist(added[n - 1], CORE);
        return [
          pts(`Crystal A · ${s.crystalCount}-site core`, s.sites.slice(0, s.crystalCount), { size: 2.5 }),
          pts(
            `${n.toLocaleString("en-US")} of ${added.length.toLocaleString("en-US")} added sites · ${near.toFixed(1)} to ${reach.toFixed(1)} m from center`,
            added.slice(0, n),
            { size: key === "mantle" ? 3.5 : 2 },
          ),
        ];
      },
    }),
  ),
  ...mantleMaps,
  {
    id: "mantle-per-watt",
    title: "Wrap the crystal in a Temporal Mantle: clock drag per watt",
    topics: ["mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      "createStasisWave(…).analyze({...crystalA, design}).lagPerW / analyze(crystalA).lagPerW;  solve({...crystalA, design}).core / solve(crystalA).core",
    heavy: true,
    slowSeconds: 25,
    axes: {
      x: { label: "0 Crystal A · 1 with the Mantle · 2 Mantle moved out 37.5 cm", range: [-0.5, 2.5] },
      y: { label: "× Crystal A alone", scale: "log" },
    },
    note: "Three of his full analyses with his default options (about 20 s). Case 2 is not a preset of his: his Mantle cubes are each moved 0.375 m straight out from the core here and handed to his solver (his own script for it is not in the repo).",
    series: (get) => {
      const a = mantleAnalysis(get, "none");
      const runA = mantleRun(get, "none");
      const perW = MANTLE_CASES.map((c) => mantleAnalysis(get, c.design).lagPerW / a.lagPerW);
      const core = MANTLE_CASES.map((c) => mantleRun(get, c.design).core / runA.core);
      const list = (v: number[]) => v.map((x) => `${x.toPrecision(3)}×`).join(" / ");
      return [
        {
          kind: "points",
          sym: "Lam",
          label: `clock drag per watt ${list(perW)}`,
          x: [0, 1, 2],
          y: perW,
          size: 7,
        },
        {
          kind: "points",
          sym: "uE",
          label: `core wave intensity ${list(core)}`,
          x: [0, 1, 2],
          y: core,
          size: 5,
        },
        { kind: "hline", label: "Crystal A alone (1×)", y: 1 },
      ];
    },
  },
  {
    id: "reflector-slice-sites",
    title: "Make a larger store around the sources",
    topics: ["mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [202, 275] },
    calls:
      'createStasisWave(…).solve({...crystalA, design: "reflector", lasers: "mirror"}).{sites, emitters, core, extent}',
    axes: {
      x: metres("along the cube diagonal h", [-42, 42]),
      y: metres("height z", [-42, 42]),
    },
    note: "A slice through his 40 m point-source storage model: the plane through the core that holds four of the eight beam lines. The blue and gold ripples of the GIF are a drawing and are not reproduced; the stored-energy map costs about 9 ms per point with 4,738 cubes and is left out.",
    series: (get) => {
      const run = reflectorRun(get);
      const flat = (ps: Any[]) => ps.filter(inSlice).map(toSlice);
      const r = (p: Any) => dist(p, CORE);
      const added: Any[] = run.sites.slice(run.centralCount);
      return [
        pts2(`Crystal A sites in the slice`, flat(run.sites.slice(0, run.centralCount)), { size: 3 }),
        pts2("close-in layer (added cubes inside 19 m)", flat(added.filter((p) => r(p) < 19)), { size: 3.5 }),
        pts2(
          `reflectors out to ${run.extent.toFixed(0)} m · ${run.sites.length.toLocaleString("en-US")} cubes in all`,
          flat(added.filter((p) => r(p) >= 19)),
          { size: 3 },
        ),
        pts2(
          `compact model emitters (${run.emitters.length.toLocaleString("en-US")} in all)`,
          flat(run.emitters.map((e: Any) => e.p)),
          { size: 2 },
        ),
        pts2(`core · energy gain ${run.core.toFixed(0)}×`, [[0, 0]], { size: 6 }),
      ];
    },
  },
  {
    id: "reflector-return-fraction",
    title: "Make a larger store around the sources: what the lasers must top up",
    topics: ["mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [279, 288] },
    calls:
      'createStasisWave(…).truePower(solve({...crystalA, design: "reflector", lasers: "mirror"})) and truePower(solve({...crystalA, lasers: "mirror", cavity: 12}))',
    heavy: true,
    axes: {
      x: { label: "0 mirror lasers alone · 1 with the reflectors", range: [-0.5, 1.5] },
      y: { label: "net power leaving", unit: "W", scale: "log" },
    },
    note: 'Two of his truePower results: the net wave power leaving a big sphere, for the same mirror lasers with no cubes (a hollow wider than the crystal) and with the 4,738-cube reflector layout. The percentage is the ratio of those two outputs: ratio inferred from his wording, not a function of his. The GIF\'s "1 mm of placement error keeps 82%" has no script or result file in the repo and is not plotted.',
    series: (get) => {
      const sw = stasis(get);
      const [bare, kept] = memo(get, "g3-return", () => [
        sw.truePower(bareMirrorRun(get)) as number,
        sw.truePower(reflectorRun(get)) as number,
      ]);
      const left = kept / bare;
      return [
        {
          kind: "points",
          label: `net power leaving · with reflectors / alone = ${(100 * left).toFixed(2)}% topped up by lasers, ${(100 * (1 - left)).toFixed(2)}% sent back (ratio inferred from his wording, not a function of his)`,
          x: [0, 1],
          y: [bare, kept],
          size: 7,
        },
      ];
    },
  },
  {
    id: "reflector-per-watt",
    title: "Make a larger store around the sources: clock drag per watt",
    topics: ["mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      'createStasisWave(…).analyze({...crystalA, design: "reflector", lasers: "mirror"}, {radial: 28, radius: 46}).lagPerW and analyze(crystalA, {radial: 28, radius: 46}).lagPerW',
    heavy: true,
    slowSeconds: 35,
    axes: {
      x: { label: "0 Crystal A · 1 reflector layout", range: [-0.5, 1.5] },
      y: { label: "clock lag per watt", sym: "Lam", unit: "1/W", scale: "log" },
    },
    note: 'Two of his full analyses, integrated out to 46 m so the whole 40 m layout is inside (about 35 s of computing). The page\'s "about 12,500×" is the ratio of the two.',
    series: (get) => {
      const sw = stasis(get);
      const opt = { radial: 28, radius: 46 };
      const [a, r] = memo(get, "g3-per-watt-R", () => [
        sw.analyze(crystalA(), opt).lagPerW as number,
        sw.analyze(reflectorCfg(), opt).lagPerW as number,
      ]);
      return [
        {
          kind: "points",
          sym: "Lam",
          label: `clock lag per watt · reflectors / Crystal A = ${Math.round(r / a).toLocaleString("en-US")}×`,
          x: [0, 1],
          y: [a, r],
          size: 7,
        },
      ];
    },
  },
  {
    id: "calm-room-rule",
    title: "A slow room can still be a calm room",
    topics: ["rule-6"],
    source: { file: "lab/calm-chamber.js", lines: [42, 63] },
    calls: 'calmChamber.create("calm-all").rateAt(r, fillAt(t)) over calmChamberData.radii',
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate", sym: "nu", unit: "s/s", scale: "log" },
    },
    note: "The fill follows his own fillAt over his period (the waves build, then hold), played at a display speed. The flat stretch inside 5 m is the calm room: the same rate everywhere means no force and no tide in his spherical model.",
    series: (get, _p, t) => {
      const ch = memo(get, "g3-calm", () => get<Any>("calmChamber").create("calm-all"));
      const radii: number[] = get<Any>("calmChamberData").radii;
      const fill: number = ch.fillAt(loop(t, 10) * ch.period);
      const clocks = [0.5, 2.5, 4.9];
      return [
        line(
          `clock rate across the chamber · energy around the room ${(100 * fill).toFixed(0)}%`,
          radii,
          (r) => ch.rateAt(r, fill),
          { sym: "nu" },
        ),
        {
          kind: "points",
          sym: "nu",
          label: `every clock in the room runs at ${ch.rateAt(0, fill).toFixed(4)} s/s`,
          x: clocks,
          y: clocks.map((r) => ch.rateAt(r, fill)),
          size: 6,
        },
      ];
    },
  },
];

// ---- the map from his GIFs to those plots ---------------------------------------------------------

const gif = (
  id: string,
  line: number,
  title: string,
  shows: string,
  sources: string[],
  plots: string[],
  reason?: string,
): Visual => ({
  id,
  kind: "gif",
  title,
  where: `index.html:${line}`,
  shows,
  sources,
  plots,
  status: "live",
  ...(reason ? { reason } : {}),
});

export const visuals: Visual[] = [
  gif(
    "temporal-laser-assembly.gif",
    517,
    "Build a Temporal Laser around the target",
    "A turntable of the 48 emitter centres on a 48.1 m hemisphere around the focus.",
    [
      "lab/emitted-pulse.js:9 DISH_RADIUS and the 48 DISH_UNITS",
      "lab/emitted-pulse.js:21 positions('dish'), read as model(...).emitters[i].p",
      "lab/emitted-pulse.js:52 at(focus).earliest, the travel time",
    ],
    ["laser-dish-assembly"],
    "The rotation is a camera move, left to the viewer. The computed travel time is 160.4 ns; the GIF prints ≈161 ns.",
  ),
  gif(
    "temporal-laser-timing.gif",
    527,
    "Let the dish do the timing",
    "Wave fronts leave all 48 emitters together and meet at the focus; an inset shows one cube pulsing.",
    [
      "lab/emitted-pulse.js:43 model(): each emitter's delay with timing 'focus'",
      "lab/emitted-pulse.js:52 at(focus).earliest, the arrival time",
    ],
    ["laser-timing-fronts"],
    "The inset's pulsing cube is labelled an illustrative motion cycle in the GIF and is left out; the cube at rest is in hyper-time-cube-chambers.",
  ),
  gif(
    "temporal-beam.gif",
    537,
    "Fire a Temporal Beam",
    "A slice through the dish: the four-cycle 50 MHz pulse converges on the focus, crosses it and moves on.",
    [
      "lab/emitted-pulse.js:52 model().at(p).sample(t, true), the pulse envelope",
      "lab/emitted-pulse.js:124 compareScale, his display scale",
      "lab/emitted-pulse.js:51 period, his loop length",
    ],
    ["beam-pulse-slice"],
    "The plot engine colours each frame over its own range, so faint frames are stretched; his fixed scale is applied only as a cap.",
  ),
  gif(
    "temporal-crystal-assembly.gif",
    548,
    "Build a Temporal Crystal out of Hyper Time Cubes",
    "Crystal A assembled layer by layer inside its 11 m sphere, with the empty centre site.",
    ["lab/temporal-crystal.js:56 build()", "lab/temporal-crystal.js:16 cubic(), the simple-cubic sites"],
    ["crystal-a-layers"],
    "The fade of the front layers is a rendering effect and is left out.",
  ),
  gif(
    "crystal-of-hyper-time-cubes.gif",
    552,
    "One Hyper Time Cube per lattice site",
    "A zoom from the 250 sites into one site, which is a Hyper Time Cube with twelve Time Chambers; then a schematic wave.",
    [
      "lab/temporal-crystal.js:56 build(), the 250 sites",
      "lab/chamber-beam.js:24 frame(...).chambers, the twelve chambers and their spheres",
      "lab/toolkit.js:62 the 0.151 scale of a cube in its site",
    ],
    ["hyper-time-cube-site", "hyper-time-cube-chambers"],
    "The arriving and scattered wave is a drawing (the GIF says so) and nothing computes that picture; the real single-scatterer wave is in one-chamber-wave. The zoom is left to the viewer.",
  ),
  gif(
    "temporal-crystal.gif",
    562,
    "Send the beam into the crystal",
    "A slice of the one-beam crystal: the steady wave oscillating around the hollow core.",
    [
      "lab/viewer.js:1268 crystalSolve, the sequence of calls reproduced",
      "lab/temporal-crystal.js:66 solve() and its field()",
      "lab/emitted-pulse.js:95 steadyWave, the incident beam",
    ],
    ["one-beam-crystal-wave"],
  ),
  gif(
    "tune-temporal-crystal.gif",
    572,
    "Give the frequency dial a turn",
    "Core intensity against frequency from 49 to 51 MHz, as a multiple of the bare beam.",
    [
      "lab/viewer.js:1268 crystalSolve, the sequence of calls reproduced",
      "lab/viewer.js:1274 the |ψ|² ratio at the core",
      "lab/temporal-crystal.js:66 solve()",
    ],
    ["one-beam-crystal-tune"],
    "The sweeping marker is replaced by the GIF's four frame values marked on the curve.",
  ),
  gif(
    "eight-temporal-lasers.gif",
    582,
    "Aim eight Temporal Lasers at the crystal",
    "Eight lasers on the diagonals of a cube, aimed at one focus inside Crystal A (drawn schematically).",
    [
      "lab/stasis-wave.js:19 STASIS_SETS.cube8, read through solve(...).frames",
      "lab/stasis-wave.js:191 stasisFrame().toWorld",
      "lab/stasis-wave.js:202 solve(), the sites and the compact beam",
    ],
    ["eight-lasers-layout"],
    '"About 96 m of room" for full-size dishes is prose only (temporal-mechanics.html:231); his model places compact sources 24 m out, and that is what is drawn.',
  ),
  gif(
    "temporal-reflector-one.gif",
    593,
    "Make a mirror out of chambers",
    "Two wave panels: one chamber scattering a plane wave, and a sheet of chambers half a wavelength apart throwing it back.",
    [
      "lab/toolkit.js:232 reflectorScene.solve, the sequence of calls reproduced",
      "lab/temporal-crystal.js:66 solve() and its field()",
    ],
    ["one-chamber-wave", "reflector-sheet-wave"],
    "The GIF is an illustrative pattern; the plots are his exact solve, so they differ from it in detail. His toolkit readouts (passing through, thrown back) are averages formed inline in toolkit.js:252-254, not by a function of his, and are left out.",
  ),
  gif(
    "temporal-sculptor.gif",
    603,
    "Find places for the echoes to come back",
    "Crystal A with the 462 Mantle sites added (left) and the 4,488 reflector sites added (right), revealed by radius.",
    [
      "lab/designed-structures.js:14 designs.shell.reps and designs.reflector.reps",
      "lab/designed-structures.js:12 images(), the 48 mirror images",
      "lab/designed-structures.js:24 sites(), crystal first then added cubes nearest first",
    ],
    ["sculpt-mantle-sites", "sculpt-reflector-sites"],
  ),
  gif(
    "temporal-mantle.gif",
    614,
    "Wrap the crystal in a Temporal Mantle",
    "Three intensity maps: Crystal A alone, with the Mantle (core ×18, ≈40× per watt), and the Mantle moved out 37.5 cm (×0.42, 0.25×).",
    [
      "lab/stasis-wave.js:202 solve(): energy, u0, core",
      "lab/stasis-wave.js:309 analyze().lagPerW",
      "lab/designed-structures.js:14 designs.shell.reps",
    ],
    ["mantle-energy-a", "mantle-energy-shell", "mantle-energy-out", "mantle-per-watt"],
    "The moved-out case is not a preset of his: his Mantle cubes are moved 0.375 m radially here and solved by his solver (his own script is not in the repo). The engine colours each map over its own range, so the GIF's shared display scale is not reproduced.",
  ),
  gif(
    "temporal-reflector.gif",
    626,
    "Make a larger store around the sources",
    "A slice of the 4,738-cube reflector layout with the compact emitters, ripples leaving and returning, and the share sent back.",
    [
      "lab/stasis-wave.js:202 solve() with design 'reflector' and mirror lasers",
      "lab/stasis-wave.js:279 truePower()",
      "lab/stasis-wave.js:309 analyze().lagPerW",
      "lab/designed-structures.js:15 designs.reflector.reps",
    ],
    ["reflector-slice-sites", "reflector-return-fraction", "reflector-per-watt"],
    'The ripples are a drawing and are left out. 99.96% / 0.04% is shown only as the ratio of two truePower outputs (ratio inferred from his wording, not a function of his). "1 mm keeps 82% of the gain" has no script or result file and is not plotted. The stored-energy map (about 9 ms per point) is left out.',
  ),
  gif(
    "calm-room-rule.gif",
    644,
    "A slow room can still be a calm room",
    "Three clocks in a spherical room read the same rate as the energy around the room builds up.",
    [
      "lab/calm-chamber.js:42 create('calm-all'): rateAt(r, fill), fillAt(t), period",
      "lab/calm-chamber-data.js calmChamberData.radii, fills, fillRates",
    ],
    ["calm-room-rule"],
    '"Force zero, tide zero, no waves in the middle" are statements of his spherical model (the flat stretch of the curve), not separately computed values.',
  ),
];
