// Group g1: the first 13 GIFs of the explainer (index.html order), redrawn live. Every plotted number
// is a call of his fieldLab / orbitLab functions or a read of his ringExperiment / inspectionData files.
import type { Series } from "@/plot/contract";
import { type Any, grid, type LabGetter, lin, log, memo, type PlotDef } from "../plot-def";
import type { Visual } from "./types";

const MODEL = "lab/model.js";
const RING_DATA = "research-archive/temporal-field-tests/magnetic-lattice/simulation-data.js";
const INSPECTION = "assets/sim/inspection-data.js";
const TAU = 2 * Math.PI;
const NS_H = 3600e9; // fraction -> nanoseconds per distant hour
const US_H = 3600e6; // fraction -> microseconds per distant hour
/** Surfaces and maps stop at this lag so the planets' interiors (about 4,800 ns/h) do not flatten the rest. */
export const CLIP = 2500;
const PATTERNS = ["fixed", "sync", "alternating", "traveling"];
/** Chamber scenes play at a tenth of his clock: his 2 Hz precession takes 5 s on screen. */
export const SLOW = 0.1;

// his vectors are plain arrays; Any keeps indexed reads unchecked
type V = Any;
const lab = (get: LabGetter) => get<Any>("fieldLab");
const pts = (label: string, ps: V[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "points",
    label,
    x: ps.map((p) => p[0]),
    y: ps.map((p) => p[1]),
    z: ps.map((p) => p[2] ?? 0),
    ...extra,
  }) as Series;
const pts2 = (label: string, ps: V[], extra: Partial<Series> = {}): Series =>
  ({ kind: "points", label, x: ps.map((p) => p[0]), y: ps.map((p) => p[1]), ...extra }) as Series;
const path = (label: string, ps: V[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "line",
    label,
    x: ps.map((p) => p[0]),
    y: ps.map((p) => p[1]),
    z: ps.map((p) => p[2] ?? 0),
    ...extra,
  }) as Series;
const path2 = (label: string, ps: V[], extra: Partial<Series> = {}): Series =>
  ({ kind: "line", label, x: ps.map((p) => p[0]), y: ps.map((p) => p[1]), ...extra }) as Series;
const circle = (r: number, z = 0, n = 121): V[] =>
  lin(0, TAU, n).map((a) => [r * Math.cos(a), r * Math.sin(a), z]);
const times = (v: V, k: number): V => v.map((c: number) => c * k);
const cube = (lim: number) => ({ range: [-lim, lim] as [number, number] });
const fmt = (v: number, d = 0) =>
  v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

// --- his configs ------------------------------------------------------------------------------

/** The benchmark planet mass his orbit GIFs use (7.615178607309e24 kg), read from his data file. */
const benchMass = (get: LabGetter): number => get<Any>("ringExperiment").latticeMassKg;
/** His Level 5 binary with his benchmark planet mass (a clone: configuration() returns a cached object). */
export const binary = (get: LabGetter) =>
  memo(get, "g1-c5", () => ({ ...lab(get).configuration(5, 0), m: benchMass(get) }));
/** His Level 6 ring (200 planets at the center) with his benchmark planet mass, and its orbit rate. */
export const ring200 = (get: LabGetter) =>
  memo(get, "g1-ring200", () => {
    const native = lab(get).configuration(6, 0);
    const M = benchMass(get);
    const k = native.primaryMass / native.m;
    return { c: { ...native, m: M, primaryMass: k * M }, k, omega: native.omega * Math.sqrt(M / native.m) };
  });

const chamber = (get: LabGetter, t: number, pattern = 3, precessionHz: number | null = null): Any[] =>
  lab(get).chamberLocal(t * SLOW, lab(get).research.s, PATTERNS[pattern] ?? "traveling", precessionHz);
const trail = (get: LabGetter, t: number, i: number, pattern = 3, hz: number | null = null, n = 49): V[] =>
  lin(-0.5 / SLOW, 0, n).map((dt) => chamber(get, t + dt, pattern, hz)[i].p);

// The 12 edges of a cube as one stroke; corner index = 4·x + 2·y + z (his cubePlacements order).
const EDGE_PATH = [0, 4, 6, 2, 0, 1, 5, 4, 5, 7, 6, 7, 3, 2, 3, 1];

// --- binary wells -----------------------------------------------------------------------------

const lagAt = (get: LabGetter, c: Any, phase: number, x: number, y: number): number =>
  NS_H * lab(get).gravity(c, lab(get).snapshot(c, phase), x, y, 0);
/** Lag of a clock fixed at (x, 0) over one orbit of the binary (phase 0..2), 201 samples. */
const orbitTrace = (get: LabGetter, x: number) =>
  memo(get, `g1-trace-${x}`, () => {
    const f = lin(0, 1, 201);
    const y = f.map((v) => lagAt(get, binary(get), 2 * v, x, 0));
    return { f, y, min: Math.min(...y), max: Math.max(...y) };
  });
const probeParam = {
  id: "x",
  sym: "r" as const,
  label: "fixed clock distance x (m)",
  min: 4.5e7,
  max: 1.5e8,
  step: 5e6,
  value: 9e7,
};

// --- ring data --------------------------------------------------------------------------------

const ringRun = (get: LabGetter, key: string): Any =>
  get<Any>("ringExperiment").smallerCases.find((c: Any) => c.key === key);
/** The run's state at orbit o, blended between the two frames around it (as his animation.js does). */
export function frameAt(run: Any, o: number) {
  const fr: Any[] = run.frames;
  const last = fr[fr.length - 1];
  if (o >= last.orbit)
    return {
      positions: last.positions as V[],
      errorPct: last.errorPct as number,
      orbit: last.orbit as number,
    };
  let lo = 0;
  let hi = fr.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (fr[mid].orbit <= o) lo = mid;
    else hi = mid;
  }
  const a = fr[lo];
  const b = fr[hi];
  const w = (o - a.orbit) / (b.orbit - a.orbit);
  const mix = (u: number, v: number) => u + (v - u) * w;
  return {
    positions: (a.positions as V[]).map((p, i) => [
      mix(p[0], b.positions[i][0]),
      mix(p[1], b.positions[i][1]),
    ]),
    errorPct: mix(a.errorPct, b.errorPct),
    orbit: o,
  };
}
const NUDGE_LOOP = 10;
const nudgeOrbit = (t: number) => ((t % NUDGE_LOOP) / NUDGE_LOOP) * 18;
function nudgeCard(get: LabGetter, key: string, name: string, t: number): Series[] {
  const E = get<Any>("ringExperiment");
  const run = ringRun(get, key);
  const f = frameAt(run, nudgeOrbit(t));
  const planets = f.positions.slice(0, E.bodyCount);
  const ended = f.orbit >= run.summary.endOrbits && run.contact;
  return [
    path2(
      `Ring radius (${fmt(E.radiusKm)} km)`,
      memo(get, "g1-unit", () => circle(1)),
      { dashed: true },
    ),
    pts2("Assigned slots", E.nominal, { size: 7 }),
    path2("Spacing between neighbors", [...planets, planets[0]]),
    pts2(
      `${name}: spacing error ${f.errorPct.toFixed(2)}% at orbit ${f.orbit.toFixed(2)}${ended ? " (contact)" : ""}`,
      planets,
      { size: 5 },
    ),
    pts2(`Central body (${E.centralMassRatio} planets)`, [f.positions[E.bodyCount]], { size: 9 }),
  ];
}

/** The feedback run turned back into the fixed (inertial) frame, as outside-field.js does, in meters. */
export function outsideScene(get: LabGetter, frame: { positions: V[]; orbit: number }) {
  const E = get<Any>("ringExperiment");
  const Rm = E.radiusKm * 1000;
  const a = frame.orbit * ringRun(get, "ideal").rotation * lab(get).TAU;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return {
    bodies: frame.positions.map(([x, y], i) => ({
      p: [(x * c - y * s) * Rm, (x * s + y * c) * Rm, 0],
      m: (i < E.bodyCount ? 1 : E.centralMassRatio) * E.latticeMassKg,
      r: (i < E.bodyCount ? E.latticeRadiusFraction : E.centralRadiusFraction) * Rm,
    })),
  };
}
const heldLag = (get: LabGetter, frame: { positions: V[]; orbit: number }, position: number): number =>
  lab(get).gravity(
    { kind: "ring" },
    outsideScene(get, frame),
    position * get<Any>("ringExperiment").radiusKm * 1000,
    0,
    0,
  );
/** Lag (fraction) of the held clock at every stored frame of the feedback run. */
const heldTrace = (get: LabGetter, position: number) =>
  memo(get, `g1-held-${position}`, () => {
    const frames: Any[] = ringRun(get, "ideal").frames;
    const lag = frames.map((f) => heldLag(get, f, position));
    return {
      orbit: frames.map((f) => f.orbit as number),
      lag,
      mean: lag.reduce((a, b) => a + b, 0) / lag.length,
      min: Math.min(...lag),
      max: Math.max(...lag),
    };
  });
const HELD_LOOP = 12;
const heldOrbit = (t: number) => ((t % HELD_LOOP) / HELD_LOOP) * 18;
const positionParam = {
  id: "position",
  sym: "r" as const,
  label: "held clock position (ring radii; his page offers 1.25, 1.5, 2, 3)",
  min: 1.25,
  max: 3,
  step: 0.25,
  value: 2,
};

const MBH = 1.98847e40; // sets kerr's time unit only
const kerrParams = (max: number) => [
  {
    id: "radius",
    sym: "r" as const,
    label: "orbit radius (GM/c²; 8 = 4 horizon radii)",
    min: 6,
    max,
    step: 0.1,
    value: 8,
  },
];

export const defs: PlotDef[] = [
  // central-magnet.gif
  {
    id: "core-magnet-axes",
    title: "Start with the Core Magnet",
    topics: ["time-chamber"],
    source: { file: MODEL, lines: [43, 58] },
    calls: "fieldLab.chamberLocal(t, 5, 'traveling', precessionHz)[6].n",
    params: [
      {
        id: "precessionHz",
        sym: "f",
        label: "precession rate (Hz; his default 2)",
        min: 0,
        max: 10,
        step: 0.1,
        value: 2,
      },
    ],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(0.5) },
      y: { label: "y", unit: "m", ...cube(0.5) },
      z: { label: "z (chamber axis)", unit: "m", ...cube(0.5) },
    },
    note: "n is the Core Magnet's long axis in his chamber frame, which itself turns (his Q). The axis is drawn 0.4 m long each way so it can be seen; his magnet radius is 0.05 m. Played at a tenth of his clock. The stripe that shows the magnet spinning about its own axis is not a model output and is not drawn.",
    series: (get, p, t) => {
      const core = chamber(get, t, 3, p.precessionHz)[6];
      const L = 0.4;
      const tilt = (Math.acos(core.n[2]) * 180) / Math.PI;
      const tip = lin(-0.5 / SLOW, 0, 61).map((dt) => times(chamber(get, t + dt, 3, p.precessionHz)[6].n, L));
      return [
        path("Chamber axis", [
          [0, 0, -L],
          [0, 0, L],
        ]),
        path(`Spin axis of the magnet, ${tilt.toFixed(1)}° from the chamber axis`, [
          times(core.n, -L),
          times(core.n, L),
        ]),
        path("Path of the axis tip over his last half second", tip, { dashed: true }),
        pts(`Core Magnet (radius ${core.r} m)`, [core.p], { size: 8 }),
      ];
    },
  },
  // outer-electromagnets.gif
  {
    id: "orbit-magnets-paths",
    title: "Give it three Orbit Magnets",
    topics: ["time-chamber"],
    source: { file: MODEL, lines: [43, 66] },
    calls: "fieldLab.chamberLocal(t, 5)[7..9] (.p, .n, .track, .plane)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(1) },
      y: { label: "y", unit: "m", ...cube(1) },
      z: { label: "z", unit: "m", ...cube(1) },
    },
    note: "Each path is the magnet's true trail over his last half second (the trail does not close: the planes keep turning). Body-axis stubs are drawn 0.15 m long each way. Played at a tenth of his clock.",
    series: (get, _p, t) => {
      const parts = chamber(get, t);
      const names = ["XY", "YZ", "ZX"];
      const out: Series[] = [];
      for (const i of [7, 8, 9]) {
        const m = parts[i];
        const name = names[m.plane];
        out.push(path(`${name} path`, trail(get, t, i)));
        out.push(pts(`${name} electromagnet (track ${m.track.toFixed(2)} m)`, [m.p], { size: 6 }));
        out.push(
          path(`${name} body axis`, [
            m.p.map((c: number, k: number) => c - 0.15 * m.n[k]),
            m.p.map((c: number, k: number) => c + 0.15 * m.n[k]),
          ]),
        );
      }
      out.push(path("Core Magnet axis", [times(parts[6].n, -0.3), times(parts[6].n, 0.3)]));
      return out;
    },
  },
  // 01-chamber.gif
  {
    id: "time-chamber-ten-parts",
    title: "Inside one Time Chamber",
    topics: ["time-chamber"],
    source: { file: MODEL, lines: [43, 66] },
    calls: "fieldLab.chamberLocal(t, 5, pattern); fieldLab.configuration(1, 0).mass, .extent",
    params: [
      {
        id: "pattern",
        label: "pattern (0 fixed, 1 sync, 2 alternating, 3 traveling)",
        min: 0,
        max: 3,
        step: 1,
        value: 3,
      },
    ],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(2.4) },
      y: { label: "y", unit: "m", ...cube(2.4) },
      z: { label: "z", unit: "m", ...cube(2.4) },
    },
    note: "Dot sizes are not to scale (his sphere radius is 0.306 m). Trails cover his last half second; played at a tenth of his clock.",
    series: (get, p, t) => {
      const parts = chamber(get, t, p.pattern);
      const c1 = lab(get).configuration(1, 0);
      const of = (type: string) => parts.filter((q) => q.type === type);
      const bodies = of("body");
      const out: Series[] = parts
        .map((q, i) => ({ q, i }))
        .filter(({ q }) => q.type === "body")
        .map(({ q, i }) => path(`Mass pair ${q.pair + 1} path`, trail(get, t, i, p.pattern, null, 25)));
      out.push(
        pts(
          `${bodies.length} Mass Spheres (${fmt((bodies[0].share * c1.mass) / 1000)} t each)`,
          bodies.map((q) => q.p),
          { size: 9 },
        ),
        pts(
          `${of("magnet").length} Orbit Magnets`,
          of("magnet").map((q) => q.p),
          { size: 5 },
        ),
        pts(
          `${of("core").length} Core Magnet · whole chamber ${fmt(c1.mass / 1000)} t, ${(2 * c1.extent).toFixed(1)} m across`,
          of("core").map((q) => q.p),
          { size: 6 },
        ),
      );
      return out;
    },
  },
  // chamber-network.gif, left panel
  {
    id: "time-cube-corners",
    title: "Build a Time Cube · one cube, a chamber at each corner",
    topics: ["time-cube"],
    source: { file: MODEL, lines: [131, 137] },
    calls: "fieldLab.cubePlacements(t).map(p => p.c); fieldLab.breathing(t)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(5) },
      y: { label: "y", unit: "m", ...cube(5) },
      z: { label: "z", unit: "m", ...cube(5) },
    },
    note: "His cube breathes (fieldLab.breathing), so it is not an equal-edge cube as the GIF draws it. Played at half his clock.",
    series: (get, _p, t) => {
      const c: V[] = lab(get)
        .cubePlacements(t * 0.5)
        .map((q: Any) => q.c);
      const b = lab(get).breathing(t * 0.5);
      return [
        path(
          `Cube edges, half-widths A = ${b.A.toFixed(2)} m, B = ${b.B.toFixed(2)} m`,
          EDGE_PATH.map((k) => c[k]),
        ),
        pts(`${c.length} Time Chambers`, c, { size: 8 }),
      ];
    },
  },
  // chamber-network.gif, right panel
  {
    id: "six-cube-network",
    title: "Build a Time Cube · six-cube network",
    topics: ["time-cube"],
    source: { file: MODEL, lines: [143, 160] },
    calls: "fieldLab.placements({level: 3, layout: 'research'}, t)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(17) },
      y: { label: "y", unit: "m", ...cube(17) },
      z: { label: "z", unit: "m", ...cube(17) },
    },
    note: "This is his 'research' layout (6 cubes); his current default Level 3 is the 56-cube diamond network. Arms run to each cube's center, the mean of its 8 chamber centers. Played at half his clock.",
    series: (get, _p, t) => {
      const all: Any[] = lab(get).placements({ level: 3, layout: "research" }, t * 0.5);
      const ids = [...new Set(all.map((q) => q.cube as number))];
      const out: Series[] = [];
      const arms: V[] = [[0, 0, 0]];
      for (const id of ids) {
        const c: V[] = all.filter((q) => q.cube === id).map((q) => q.c);
        out.push(
          path(
            `Cube ${id + 1}`,
            EDGE_PATH.map((k) => c[k]),
          ),
        );
        arms.push(
          [0, 1, 2].map((k) => c.reduce((s, v) => s + v[k], 0) / c.length),
          [0, 0, 0],
        );
      }
      out.push(path("Arms from the center", arms, { dashed: true }));
      out.push(
        pts(
          `${all.length} Time Chambers (${ids.length} cubes × ${all.length / ids.length})`,
          all.map((q) => q.c),
          { size: 5 },
        ),
      );
      return out;
    },
  },
  // 02-layered-lattice.gif, right panel
  {
    id: "layered-lattice-cutaway",
    title: "Build a Time Planet · layered lattice cutaway",
    topics: ["time-planet"],
    source: { file: INSPECTION, lines: [1, 1] },
    calls: "inspectionData.sites, inspectionData.inner, .boundary, .radius",
    extraScripts: [INSPECTION],
    dims: 3,
    axes: {
      x: { label: "x", unit: "m", ...cube(6.6e6) },
      y: { label: "y", unit: "m", ...cube(6.6e6) },
      z: { label: "z", unit: "m", ...cube(6.6e6) },
    },
    note: "inspectionData.sites is his 390-site display sample of the lattice (FCC grid), not the full site count (inspectionData.count chambers at 10 m pitch).",
    series: (get) => {
      const I = get<Any>("inspectionData");
      const inner: V[] = I.sites.filter((s: Any) => s.inner).map((s: Any) => s.p);
      const outer: V[] = I.sites.filter((s: Any) => !s.inner).map((s: Any) => s.p);
      const km = (m: number) => fmt(m / 1000);
      return [
        pts(`Inner band (${inner.length} sample sites)`, inner, { size: 4 }),
        pts(`Outer band (${outer.length} sample sites)`, outer, { size: 4 }),
        path(`Cavity, ${km(I.inner)} km`, circle(I.inner)),
        path(`Band boundary, ${km(I.boundary)} km`, circle(I.boundary)),
        path(`Planet radius, ${km(I.radius)} km`, circle(I.radius), { dashed: true }),
      ];
    },
  },
  // temporal-well.gif
  {
    id: "moving-temporal-wells",
    title: "Moving temporal wells",
    topics: ["wells-and-waves", "time-pair"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity(c5, fieldLab.snapshot(c5, phase), x, y, 0), c5 = {...fieldLab.configuration(5, 0), m: ringExperiment.latticeMassKg}",
    params: [probeParam],
    extraScripts: [RING_DATA],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(1.2e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(1.2e8) },
      z: { label: "−clock lag (ns per distant hour)", sym: "Lam", range: [-CLIP, 0] },
    },
    note: "Deeper on the surface means more time lost per hour. c5 is his Level 5 binary (two planets, 30,000 km from the barycenter each) with the planet mass his orbit benchmarks use, ringExperiment.latticeMassKg = 7.615e24 kg; that reproduces the GIF's 1,357 and 509 to 429 ns/h (his native lattice mass gives 1,027 and 385 to 325). ns/h is his fractional lag × 3600e9. The surface is drawn down to 2,500 ns/h; inside a planet his value goes on to about 4,800. One orbit plays in 8 s (his period is 29 h). Stems run from zero lag down to each clock's value.",
    series: (get, p, t) => {
      const L = lab(get);
      const c5 = binary(get);
      const phase = (2 * t) / 8;
      const scene = L.snapshot(c5, phase);
      const lim: [number, number] = [-1.2e8, 1.2e8];
      const lag = (x: number, y: number) => NS_H * L.gravity(c5, scene, x, y, 0);
      const center = lag(0, 0);
      const outer = lag(p.x, 0);
      const stem = (label: string, x: number, v: number) =>
        path(label, [
          [x, 0, 0],
          [x, 0, -v],
        ]);
      return [
        {
          kind: "surface",
          sym: "Lam",
          label: `Clock rates in a fixed view (drawn down to ${fmt(CLIP)} ns/h)`,
          nx: 49,
          ny: 49,
          x: lim,
          y: lim,
          z: grid(lim, lim, 49, 49, (x, y) => Math.max(-CLIP, -lag(x, y))),
        },
        path(
          `Orbit, ${fmt(c5.r / 1000)} km from the barycenter`,
          memo(get, "g1-orbit5", () => circle(c5.r)),
          {
            dashed: true,
          },
        ),
        pts(
          "Orbiting lattices",
          scene.bodies.map((b: Any) => b.p),
          { size: 9 },
        ),
        stem("Barycenter stem", 0, center),
        pts(`Fixed barycenter ${fmt(center)} ns/h`, [[0, 0, -center]], { size: 7 }),
        stem("Outer clock stem", p.x, outer),
        pts(`Fixed outer clock ${fmt(outer)} ns/h, ${fmt(p.x / 1000)} km out`, [[p.x, 0, -outer]], {
          size: 7,
        }),
      ];
    },
  },
  // temporal-rate-wave.gif, right panel
  {
    id: "well-passes-clock-trace",
    title: "A well moves past a clock · delay relative to a distant clock",
    topics: ["wells-and-waves", "time-pair"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity(c5, fieldLab.snapshot(c5, 2·fraction), x, 0, 0), c5 = {...fieldLab.configuration(5, 0), m: ringExperiment.latticeMassKg}",
    params: [probeParam],
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "fraction of a binary orbit", range: [0, 1] },
      y: { label: "nanoseconds of lag per distant hour", sym: "Lam" },
    },
    note: "The marked clock lags most when either Time Planet passes close by: two peaks per orbit. Same c5 as Moving temporal wells (his Level 5 binary with his benchmark planet mass).",
    series: (get, p, t) => {
      const tr = orbitTrace(get, p.x);
      const f = (t / 8) % 1;
      const now = lagAt(get, binary(get), 2 * f, p.x, 0);
      return [
        {
          kind: "line",
          sym: "Lam",
          label: `Lag over one orbit: ${tr.min.toFixed(1)} to ${tr.max.toFixed(1)} ns/h (swing ${(tr.max - tr.min).toFixed(1)})`,
          x: tr.f,
          y: tr.y,
        },
        { kind: "points", label: `Marked clock now ${fmt(now)} ns/h`, x: [f], y: [now], size: 7 },
      ];
    },
  },
  // temporal-rate-wave.gif, left panel
  {
    id: "well-passes-clock-map",
    title: "A well moves past a clock · clock held in one place",
    topics: ["wells-and-waves", "time-pair"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity(c5, fieldLab.snapshot(c5, 2·fraction), x, y, 0), c5 = {...fieldLab.configuration(5, 0), m: ringExperiment.latticeMassKg}",
    params: [probeParam],
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(1.2e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(1.2e8) },
    },
    note: "Top view. The GIF draws contour lines of this map; the engine has no contour kind, so the map itself is shown, colored up to 2,500 ns/h.",
    series: (get, p, t) => {
      const L = lab(get);
      const c5 = binary(get);
      const scene = L.snapshot(c5, (2 * t) / 8);
      const lim: [number, number] = [-1.2e8, 1.2e8];
      const now = NS_H * L.gravity(c5, scene, p.x, 0, 0);
      return [
        {
          kind: "heatmap",
          sym: "Lam",
          label: `Clock lag (ns/h, colored up to ${fmt(CLIP)})`,
          nx: 61,
          ny: 61,
          x: lim,
          y: lim,
          v: grid(lim, lim, 61, 61, (x, y) => Math.min(CLIP, NS_H * L.gravity(c5, scene, x, y, 0))),
        },
        path2(
          "Orbit",
          memo(get, "g1-orbit5", () => circle(c5.r)),
          { dashed: true },
        ),
        pts2(
          "Orbiting lattices",
          scene.bodies.map((b: Any) => b.p),
          { size: 8 },
        ),
        pts2("Barycenter", [[0, 0]], { size: 4 }),
        pts2(`Fixed clock ${fmt(now)} ns/h`, [[p.x, 0]], { size: 7 }),
      ];
    },
  },
  // 04-wells-and-waves.gif, left panel
  {
    id: "binary-potential-wells",
    title: "Two things a timing experiment can see · binary gravitational potential",
    topics: ["wells-and-waves"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity(cfg, fieldLab.snapshot(cfg, phase), x, y, 0), cfg = fieldLab.configuration(5, 0)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(7e7) },
      y: { label: "y", sym: "r", unit: "m", ...cube(7e7) },
      z: { label: "−potential, as clock lag (ns per distant hour)", sym: "Lam", range: [-CLIP, 0] },
    },
    note: "Lower on the mesh means deeper potential. This panel uses his Level 5 binary exactly as fieldLab builds it (lattice mass 5.76e24 kg), the same config the strain plot needs. Drawn down to 2,500 ns/h. One orbit plays in 8 s.",
    series: (get, _p, t) => {
      const L = lab(get);
      const cfg = L.configuration(5, 0);
      const scene = L.snapshot(cfg, (2 * t) / 8);
      const lim: [number, number] = [-7e7, 7e7];
      const lag = (x: number, y: number) => NS_H * L.gravity(cfg, scene, x, y, 0);
      const bodies: V[] = scene.bodies.map((b: Any) => b.p);
      const out: Series[] = [
        {
          kind: "surface",
          sym: "Lam",
          label: `Binary gravitational potential (drawn down to ${fmt(CLIP)} ns/h)`,
          nx: 41,
          ny: 41,
          x: lim,
          y: lim,
          z: grid(lim, lim, 41, 41, (x, y) => Math.max(-CLIP, -lag(x, y))),
        },
        pts("Two planets", bodies, { size: 9 }),
      ];
      bodies.forEach((b, i) => {
        out.push(
          path(`Stem ${i + 1}`, [
            [b[0], b[1], 0],
            [b[0], b[1], -Math.min(CLIP, lag(b[0], b[1]))],
          ]),
        );
      });
      return out;
    },
  },
  // 04-wells-and-waves.gif, right panel (the real quantity behind it)
  {
    id: "binary-wave-strain",
    title: "Two things a timing experiment can see · passing gravitational wave",
    topics: ["wells-and-waves"],
    source: { file: MODEL, lines: [397, 401] },
    calls: "fieldLab.radiativeBinary(fieldLab.configuration(5, 0), distance)",
    axes: {
      x: { label: "distance from the binary", sym: "r", unit: "m", scale: "log" },
      y: { label: "strain amplitude h", sym: "h", scale: "log" },
    },
    note: "The GIF's ring of markers stretching and squeezing is a cartoon with the strain exaggerated; his code computes only the amplitude, for a detector in the orbital plane, beyond the near zone (it returns null closer in). The marker ring is not drawn here.",
    series: (get) => {
      const L = lab(get);
      const cfg = L.configuration(5, 0);
      const d = log(2.6e13, 1e18, 120);
      const ly = 9.461e15;
      const h: number = L.radiativeBinary(cfg, ly);
      return [
        {
          kind: "line",
          sym: "h",
          label: `Strain amplitude h, wave at ${((2 * cfg.omega) / L.TAU).toExponential(3)} Hz (twice the orbit)`,
          x: d,
          y: d.map((v) => L.radiativeBinary(cfg, v) as number),
        },
        { kind: "points", label: `At 1 light-year: h = ${h.toExponential(3)}`, x: [ly], y: [h], size: 7 },
      ];
    },
  },
  // 03-orbital-balance.gif, left panel
  {
    id: "binary-orbit-balance",
    title: "Two different orbits · Time Planet binary",
    topics: ["black-hole-clocks", "time-pair"],
    source: { file: MODEL, lines: [239, 247] },
    calls: "fieldLab.snapshot(cfg, phase).bodies, cfg.omega, cfg.r, cfg = fieldLab.configuration(5, 0)",
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(4.5e7) },
      y: { label: "y", sym: "r", unit: "m", ...cube(4.5e7) },
    },
    note: "Sideways motion keeps the fall in orbit. Arrows point from each lattice toward the barycenter and are drawn 10,000 km long; the speed and pull in the labels are ω·r and ω²·r of his config. One orbit plays in 8 s.",
    series: (get, _p, t) => {
      const L = lab(get);
      const cfg = L.configuration(5, 0);
      const bodies: V[] = L.snapshot(cfg, (2 * t) / 8).bodies.map((b: Any) => b.p);
      const origins = new Float32Array(bodies.flatMap((b) => [b[0], b[1]]));
      const dirs = new Float32Array(bodies.flatMap((b) => [(-b[0] / cfg.r) * 1e7, (-b[1] / cfg.r) * 1e7]));
      return [
        path2(
          `Shared orbit, ${fmt(cfg.r / 1000)} km`,
          memo(get, "g1-orbit5", () => circle(cfg.r)),
          { dashed: true },
        ),
        pts2(`Two spherical-average lattices, ${fmt(cfg.omega * cfg.r)} m/s sideways`, bodies, { size: 9 }),
        pts2("Shared barycenter", [[0, 0]], { size: 5 }),
        {
          kind: "vectors",
          label: `Inward pull, ${(cfg.omega ** 2 * cfg.r).toFixed(3)} m/s²`,
          origins,
          dirs,
        },
      ];
    },
  },
  // 03-orbital-balance.gif, right panel
  {
    id: "black-hole-clock-orbit",
    title: "Two different orbits · ideal black-hole comparison",
    topics: ["black-hole-clocks"],
    source: { file: "lab/orbit-model.js", lines: [26, 80] },
    calls: "orbitLab.kerr(radius, 0, 0, 1.98847e40) (.position(time), .cycle, .meanLoss, .stable)",
    params: kerrParams(12),
    animate: true,
    axes: {
      x: { label: "x (horizon radii)", sym: "r", ...cube(6.5) },
      y: { label: "y (horizon radii)", sym: "r", ...cube(6.5) },
    },
    note: "One small clock, nonspinning hole. Lengths are in horizon radii: his kerr takes GM/c² and returns null at or inside 2 GM/c² for spin 0 (orbit-model.js:28). The stability boundary is found by scanning his kerr(r, 0, 0).stable. The clock's rate is 1 − meanLoss (0.707 at 3 horizon radii, the page's figure). One orbit plays in 6 s.",
    series: (get, p, t) => {
      const O = get<Any>("orbitLab");
      const k = O.kerr(p.radius, 0, 0, MBH);
      const edge = memo(
        get,
        "g1-isco",
        () => lin(5, 8, 301).find((r) => O.kerr(r, 0, 0, MBH)?.stable) ?? Number.NaN,
      );
      const at: V = k.position(((t % 6) / 6) * k.cycle);
      const R = p.radius / 2;
      return [
        path2(
          "Event horizon at 1 horizon radius",
          memo(get, "g1-hor", () => circle(1)),
        ),
        path2(`Stability boundary at ${(edge / 2).toFixed(2)}`, circle(edge / 2), { dashed: true }),
        path2(`Clock orbit at ${R.toFixed(2)}`, circle(R)),
        pts2(
          `Clock ticks ${(1 - k.meanLoss).toFixed(4)} s per far second (${k.stable ? "stable" : "unstable"} orbit)`,
          [[R * at[0], R * at[1]]],
          { size: 7 },
        ),
      ];
    },
  },
  // 05-clock-perspectives.gif
  {
    id: "two-clocks-same-trip",
    title: "Two clocks after the same trip",
    topics: ["black-hole-clocks"],
    source: { file: "lab/orbit-model.js", lines: [26, 80] },
    calls: "orbitLab.kerr(radius, spin, 0, 1.98847e40).meanLoss",
    params: [
      ...kerrParams(40),
      { id: "spin", sym: "spin", label: "spin a", min: 0, max: 0.99, step: 0.01, value: 0 },
    ],
    animate: true,
    axes: {
      x: { label: "seconds on the distant reference clock", sym: "t", range: [0, 10] },
      y: { label: "seconds elapsed on each clock", sym: "tau", range: [0, 10] },
    },
    note: "Each clock ticks normally in its own frame. The traveler's elapsed time is the distant time × (1 − meanLoss): 10 s against 7.91 s at 4 horizon radii. The GIF draws two dials; here the two readings are drawn against the distant clock. Ten seconds play in 8 s, then hold.",
    series: (get, p, t) => {
      const k = get<Any>("orbitLab").kerr(p.radius, p.spin, 0, MBH);
      const far = Math.min(10, ((t % 10) / 8) * 10);
      const rate = 1 - k.meanLoss;
      const xs = lin(0, far, 2);
      return [
        { kind: "line", label: `Distant reference clock ${far.toFixed(2)} s`, x: xs, y: xs },
        {
          kind: "line",
          sym: "tau",
          label: `Clock carried by the traveler ${(far * rate).toFixed(2)} s`,
          x: xs,
          y: xs.map((v) => v * rate),
        },
        { kind: "points", label: "Distant clock now", x: [far], y: [far], size: 6 },
        {
          kind: "points",
          label: `Traveler's clock now (rate ${rate.toFixed(4)})`,
          x: [far],
          y: [far * rate],
          size: 6,
        },
      ];
    },
  },
  // magnetic-feedback.gif, left card
  {
    id: "ring-nudge-gravity-alone",
    title: "The seven-planet ring after a nudge · gravity alone",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls:
      "ringExperiment.smallerCases['gravity'].frames[i] (.positions, .errorPct, .orbit), ringExperiment.nominal",
    extraScripts: [RING_DATA],
    animate: true,
    axes: { x: { label: "x (ring radii)", ...cube(1.45) }, y: { label: "y (ring radii)", ...cube(1.45) } },
    note: "His stored run (simulate.py) of the 136:1 ring after a 30 km nudge, in the frame turning with the ring; frames between his 48 per orbit are blended linearly, as his animation.js does. The run ends at contact, 14.17 orbits. Dots are enlarged (his planet radius is 0.021 ring radii). 18 orbits play in 10 s.",
    series: (get, _p, t) => nudgeCard(get, "gravity", "Gravity alone", t),
  },
  // magnetic-feedback.gif, right card
  {
    id: "ring-nudge-magnetic-feedback",
    title: "The seven-planet ring after a nudge · idealized magnetic feedback",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls:
      "ringExperiment.smallerCases['ideal'].frames[i] (.positions, .errorPct, .orbit), ringExperiment.nominal",
    extraScripts: [RING_DATA],
    animate: true,
    axes: { x: { label: "x (ring radii)", ...cube(1.45) }, y: { label: "y (ring radii)", ...cube(1.45) } },
    note: "The feedback run is a trial with prescribed forces (magnets about 3,000 × Jupiter's at each link: ringExperiment.idealMomentAm2 / jupiterMomentAm2). Same 30 km nudge, same frame and blending as the gravity card; it holds for all 18 orbits.",
    series: (get, _p, t) => nudgeCard(get, "ideal", "Magnetic feedback", t),
  },
  // magnetic-feedback.gif, the printed "Spacing error" over the run
  {
    id: "ring-nudge-spacing-error",
    title: "The seven-planet ring after a nudge · spacing error",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls: "ringExperiment.smallerCases[k].frames.map(f => [f.orbit, f.errorPct])",
    extraScripts: [RING_DATA],
    animate: true,
    axes: { x: { label: "orbits", range: [0, 18] }, y: { label: "spacing error (%)", scale: "log" } },
    series: (get, _p, t) => {
      const o = nudgeOrbit(t);
      const out: Series[] = [];
      for (const [key, name] of [
        ["gravity", "Gravity alone"],
        ["ideal", "Magnetic feedback"],
      ] as const) {
        const run = ringRun(get, key);
        const f = frameAt(run, o);
        out.push({
          kind: "line",
          label: `${name}, ends at ${run.summary.endOrbits.toFixed(2)} orbits`,
          x: run.frames.map((q: Any) => q.orbit),
          y: run.frames.map((q: Any) => q.errorPct),
        });
        out.push({
          kind: "points",
          label: `${name} now ${f.errorPct.toFixed(2)}% at orbit ${f.orbit.toFixed(2)}`,
          x: [f.orbit],
          y: [f.errorPct],
          size: 7,
        });
      }
      return out;
    },
  },
  // level-6-ring.gif
  {
    id: "time-ring-clock-spots",
    title: "One Time Ring, seven planets",
    topics: ["time-ring"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e6 · fieldLab.gravity(c, fieldLab.snapshot(c, phase), x, y, 0) [+ fieldLab.deficit(ω·R/C) for the rider], c = {...fieldLab.configuration(6, 0), m: M, primaryMass: 200·M}, M = ringExperiment.latticeMassKg",
    extraScripts: [RING_DATA],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(3.7e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(3.7e8) },
      z: { label: "z", unit: "m", ...cube(3.7e8) },
    },
    note: "Temporal drag in microseconds per distant hour (his fractional lag × 3600e6). c is his Level 6 ring with his benchmark planet mass M = 7.615e24 kg at his 200:1 center ratio, which reproduces the GIF's 14.4, 24.0 and 68.3 (his native lattice mass gives 10.9 and 51.7). Held outside: 10,000 km above planet 1's surface. Standing on a planet: the outer surface point of planet 1, with the motion term fieldLab.deficit(ω·R/C) added linearly to the potential term, as clockModel in his assets/sim/orbital-levels.js does; ω is his config's rate scaled by √(M/m). On the central mass: on its surface, midway between two planets. All three turn with the ring. Dot sizes are not to scale. One orbit plays in 10 s (his is 28.3 h).",
    series: (get, _p, t) => {
      const L = lab(get);
      const { c, k, omega } = ring200(get);
      const phase = (c.count * t) / 10;
      const s = L.snapshot(c, phase);
      const at = (r: number, a: number): V => [r * Math.cos(s.angle + a), r * Math.sin(s.angle + a), 0];
      const drag = (q: V) => L.gravity(c, s, q[0], q[1], 0);
      const eps = 1 + 1e-7;
      const R = c.r + c.bodyRadius * eps;
      const held = at(c.r + c.bodyRadius + 1e7, 0);
      const rider = at(R, 0);
      const core = at(c.primaryRadius * eps, Math.PI / c.count);
      return [
        path(
          `Shared orbit, ${fmt(c.r / 1000)} km, ${fmt((omega * c.r) / 1000, 1)} km/s`,
          memo(get, "g1-orbit6", () => circle(c.r)),
          {
            dashed: true,
          },
        ),
        pts(
          `${c.count} planet-sized lattices`,
          s.bodies.filter((b: Any) => b.type === "planet").map((b: Any) => b.p),
          { size: 7 },
        ),
        pts(
          `Center: ${fmt(k)} planets`,
          s.bodies.filter((b: Any) => b.type !== "planet").map((b: Any) => b.p),
          { size: 16 },
        ),
        pts(`Held outside a planet ${(US_H * drag(held)).toFixed(1)} µs/h`, [held], { size: 5 }),
        pts(
          `Standing on a planet ${(US_H * (drag(rider) + L.deficit((omega * R) / L.C))).toFixed(1)} µs/h`,
          [rider],
          {
            size: 5,
          },
        ),
        pts(`On the central mass ${(US_H * drag(core)).toFixed(1)} µs/h`, [core], { size: 5 }),
      ];
    },
  },
  // exterior-clocks.gif, left panel
  {
    id: "held-clock-outside-ring",
    title: "Hold a clock outside the Time Ring · seen from outside",
    topics: ["time-ring"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e6 · fieldLab.gravity({kind: 'ring'}, scene(frame), position · ringExperiment.radiusKm · 1000, 0, 0), frame from ringExperiment.smallerCases['ideal'].frames",
    params: [positionParam],
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(9.5e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(9.5e8) },
    },
    note: "The ring turns. The clock stays put. scene(frame) is his stored 18-orbit feedback run of the 136:1 ring turned back into the fixed frame (angle = orbit × rotation × 2π, masses and radii from ringExperiment), exactly as his outside-field.js builds it; fieldLab.gravity on it gives the same number as that file's lagAt. Frames between his 48 per orbit are blended linearly. 18 orbits play in 12 s.",
    series: (get, p, t) => {
      const E = get<Any>("ringExperiment");
      const Rm = E.radiusKm * 1000;
      const o = heldOrbit(t);
      const frame = frameAt(ringRun(get, "ideal"), o);
      const sc = outsideScene(get, frame);
      const x = p.position * Rm;
      const lag = heldLag(get, frame, p.position);
      return [
        path2(
          "Ring radius",
          memo(get, "g1-ringm", () => circle(Rm)),
          { dashed: true },
        ),
        path2(
          "Line to the held clock",
          [
            [0, 0],
            [x, 0],
          ],
          { dashed: true },
        ),
        pts2(
          "Seven planet-sized lattices",
          sc.bodies.slice(0, E.bodyCount).map((b) => b.p),
          { size: 7 },
        ),
        pts2(`Central mass, ${E.centralMassRatio} lattices`, [sc.bodies[E.bodyCount]?.p], { size: 13 }),
        pts2(
          `Held clock, ${fmt(p.position * E.radiusKm)} km out: ${(US_H * lag).toFixed(3)} µs per distant hour · orbit ${o.toFixed(1)} of 18`,
          [[x, 0]],
          { size: 7 },
        ),
      ];
    },
  },
  // exterior-clocks.gif, right panel
  {
    id: "held-clock-wobble",
    title: "Hold a clock outside the Time Ring · wobble over the last orbit",
    topics: ["time-ring"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity({kind: 'ring'}, scene(frame), position · ringExperiment.radiusKm · 1000, 0, 0) − its mean over ringExperiment.smallerCases['ideal'].frames",
    params: [positionParam],
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "orbits before now", range: [-1, 0] },
      y: { label: "lag minus its mean (ns per distant hour)", sym: "Lam" },
    },
    note: "Each point is one stored frame of his feedback run (48 per orbit), so the seven wobbles per orbit are sampled about 7 times each. Peak to peak is max − min over all 18 orbits.",
    series: (get, p, t) => {
      const tr = heldTrace(get, p.position);
      const o = heldOrbit(t);
      const now = heldLag(get, frameAt(ringRun(get, "ideal"), o), p.position);
      const x: number[] = [];
      const y: number[] = [];
      tr.orbit.forEach((v, i) => {
        if (v >= o - 1 && v < o) {
          x.push(v - o);
          y.push(NS_H * ((tr.lag[i] as number) - tr.mean));
        }
      });
      x.push(0);
      y.push(NS_H * (now - tr.mean));
      return [
        {
          kind: "line",
          sym: "Lam",
          label: `Wobble over the last orbit · peak to peak ${(NS_H * (tr.max - tr.min)).toFixed(1)} ns/h`,
          x,
          y,
        },
        {
          kind: "points",
          label: `Now ${(US_H * now).toFixed(3)} µs per distant hour · orbit ${o.toFixed(1)} of 18`,
          x: [0],
          y: [NS_H * (now - tr.mean)],
          size: 7,
        },
        { kind: "hline", label: "+1 ns", y: 1 },
        { kind: "hline", label: "−1 ns", y: -1 },
      ];
    },
  },
];

const where = (line: number) => `index.html:${line}`;
const GRAVITY = "lab/model.js:291 fieldLab.gravity(config, scene, x, y, z)";
const SNAPSHOT = "lab/model.js:239 fieldLab.snapshot(config, phase)";
const BENCH = `${RING_DATA}:1 ringExperiment.latticeMassKg (benchmark planet mass)`;

export const visuals: Visual[] = [
  {
    id: "central-magnet.gif",
    kind: "gif",
    title: "Start with the Core Magnet",
    where: where(210),
    shows: "One magnet whose tilted long axis turns about the chamber axis, with the circle the axis sweeps.",
    sources: [
      "lab/model.js:43 fieldLab.chamberLocal(t, s, pattern, precessionHz), the part with type 'core' (.n)",
    ],
    plots: ["core-magnet-axes"],
    status: "live",
    reason:
      "The stripe showing the magnet spinning about its own long axis, and the cylinder's drawn length, are not model outputs (chamberLocal gives only the axis direction and a radius) and were left out.",
  },
  {
    id: "outer-electromagnets.gif",
    kind: "gif",
    title: "Give it three Orbit Magnets",
    where: where(219),
    shows:
      "The Core Magnet plus three small magnets on three turning orbit loops (XY, YZ, ZX starting planes).",
    sources: [
      "lab/model.js:43 fieldLab.chamberLocal(t, 5), parts 7 to 9 (type 'magnet': .p, .n, .track, .plane)",
    ],
    plots: ["orbit-magnets-paths"],
    status: "live",
    reason:
      "The GIF draws each loop as a closed ellipse that slowly re-orients; his model's true trail is not closed, and the true trail is what is drawn.",
  },
  {
    id: "01-chamber.gif",
    kind: "gif",
    title: "Inside one Time Chamber",
    where: where(229),
    shows: "The ten moving parts of one chamber: 1 central magnet, 3 outer electromagnets, 6 heavy masses.",
    sources: [
      "lab/model.js:43 fieldLab.chamberLocal(t, 5, pattern) (10 parts)",
      "lab/model.js:186 fieldLab.configuration(1, 0) (.mass 5,050 t, .extent 2.306 m)",
    ],
    plots: ["time-chamber-ten-parts"],
    status: "live",
  },
  {
    id: "chamber-network.gif",
    kind: "gif",
    title: "Build a Time Cube",
    where: where(238),
    shows:
      "Left: one cube with a chamber at each of its 8 corners. Right: a network of six such cubes, one on each side of the center.",
    sources: [
      "lab/model.js:131 fieldLab.cubePlacements(t) (8 corners), lab/model.js:127 fieldLab.breathing(t)",
      "lab/model.js:143 fieldLab.placements({level: 3, layout: 'research'}, t) (48 chambers in 6 cubes)",
    ],
    plots: ["time-cube-corners", "six-cube-network"],
    status: "live",
  },
  {
    id: "02-layered-lattice.gif",
    kind: "gif",
    title: "Build a Time Planet",
    where: where(248),
    shows:
      "Left: an FCC unit cell (corners and face centers). Right: a cutaway of the layered lattice with an inner band, an outer band and a central cavity.",
    sources: [`${INSPECTION}:1 inspectionData (.sites, .inner, .boundary, .radius)`],
    plots: ["layered-lattice-cutaway"],
    status: "live",
    reason:
      "The left panel's 14-point FCC unit cell has no function or data of its own in his material (it is the conventional cell of the same grid) and was left out; only the cutaway is drawn.",
  },
  {
    id: "temporal-well.gif",
    kind: "gif",
    title: "Moving temporal wells",
    where: where(268),
    shows:
      "The clock-rate surface around two orbiting lattices, with two dips that turn with them, and two fixed probe clocks: one at the barycenter (constant 1,357 ns/h) and one 90,000 km out (509 to 429 ns/h).",
    sources: [GRAVITY, SNAPSHOT, "lab/model.js:210 fieldLab.configuration(5, 0) (Level 5 binary)", BENCH],
    plots: ["moving-temporal-wells"],
    status: "live",
  },
  {
    id: "temporal-rate-wave.gif",
    kind: "gif",
    title: "A well moves past a clock",
    where: where(277),
    shows:
      "Left: top view of the lag around the two orbiting lattices with a fixed clock. Right: that clock's lag over one orbit, two peaks (509 ns/h) and two troughs (429 ns/h).",
    sources: [GRAVITY, SNAPSHOT, "lab/model.js:210 fieldLab.configuration(5, 0)", BENCH],
    plots: ["well-passes-clock-trace", "well-passes-clock-map"],
    status: "live",
    reason:
      "The left panel's contour lines are drawn as a color map of the same values (the engine has no contour kind).",
  },
  {
    id: "04-wells-and-waves.gif",
    kind: "gif",
    title: "Two things a timing experiment can see",
    where: where(286),
    shows:
      "Left: the binary's potential sheet with two rotating wells. Right: a ring of markers stretched and squeezed by a passing gravitational wave, exaggerated.",
    sources: [
      GRAVITY,
      SNAPSHOT,
      "lab/model.js:397 fieldLab.radiativeBinary(config, distance) (strain amplitude)",
    ],
    plots: ["binary-potential-wells", "binary-wave-strain"],
    status: "live",
    reason:
      "The stretched and squeezed marker ring in the right panel is a cartoon that his code does not compute: no function returns marker positions. It was left out; the one real quantity behind it, the strain amplitude from fieldLab.radiativeBinary, is plotted against distance instead.",
  },
  {
    id: "03-orbital-balance.gif",
    kind: "gif",
    title: "Two different orbits",
    where: where(295),
    shows:
      "Left: two lattices circling their shared barycenter. Right: a test clock orbiting a nonspinning black hole at 4 horizon radii, outside the stability boundary at 3.",
    sources: [
      SNAPSHOT,
      "lab/model.js:210 fieldLab.configuration(5, 0) (.omega, .r)",
      "lab/orbit-model.js:26 orbitLab.kerr(radius, spin, inclination, mass) (.position, .cycle, .meanLoss, .stable)",
    ],
    plots: ["binary-orbit-balance", "black-hole-clock-orbit"],
    status: "live",
  },
  {
    id: "05-clock-perspectives.gif",
    kind: "gif",
    title: "Two clocks after the same trip",
    where: where(304),
    shows:
      "A distant clock and a clock orbiting at 4 horizon radii: 10 s on the first against 7.91 s on the second.",
    sources: ["lab/orbit-model.js:26 orbitLab.kerr(8, 0, 0, mass).meanLoss (0.20943)"],
    plots: ["two-clocks-same-trip"],
    status: "live",
    reason:
      "The two dial faces are not drawn; the same two elapsed times are plotted as lines with live readouts.",
  },
  {
    id: "magnetic-feedback.gif",
    kind: "gif",
    title: "The seven-planet ring after a nudge",
    where: where(324),
    shows:
      "Two runs of the seven-planet ring after a 30 km nudge: with gravity alone the spacing error grows until contact; with idealized magnetic feedback it stays under 2% for 18 orbits.",
    sources: [
      `${RING_DATA}:1 ringExperiment.smallerCases ('gravity', 'ideal': frames[].positions, .errorPct, .orbit), .nominal`,
      "research-archive/temporal-field-tests/magnetic-lattice/simulate.py:175 run() (wrote the data)",
    ],
    plots: ["ring-nudge-gravity-alone", "ring-nudge-magnetic-feedback", "ring-nudge-spacing-error"],
    status: "live",
  },
  {
    id: "level-6-ring.gif",
    kind: "gif",
    title: "One Time Ring, seven planets",
    where: where(335),
    shows:
      "Seven planets orbiting a central mass of 200 planets, and the temporal drag at three clock spots: held outside a planet (14.4 µs/h), standing on a planet (24.0), on the central mass (68.3).",
    sources: [
      GRAVITY,
      SNAPSHOT,
      "lab/model.js:21 fieldLab.deficit(beta) (motion term)",
      "lab/model.js:212 fieldLab.configuration(6, 0) (Level 6 ring)",
      "assets/sim/orbital-levels.js:162 clockModel() (his definition of the three spots; private, reproduced with the calls above)",
      BENCH,
    ],
    plots: ["time-ring-clock-spots"],
    status: "live",
    reason:
      "The footer's '300 km nudge, 3.4% over 36 orbits' has no callable source (clockDesigns.ringTrial has a fixed 30 km nudge) and was left out.",
  },
  {
    id: "exterior-clocks.gif",
    kind: "gif",
    title: "Hold a clock outside the Time Ring",
    where: where(344),
    shows:
      "A clock held still at twice the ring radius while the seven planets turn past: 4.870 µs per distant hour, wobbling by about 2.1 ns/h peak to peak, seven times per orbit.",
    sources: [
      GRAVITY,
      `${RING_DATA}:1 ringExperiment.smallerCases 'ideal' (18-orbit feedback run), .radiusKm, .latticeMassKg, .centralMassRatio`,
      "research-archive/temporal-field-tests/magnetic-lattice/outside-field.js:20 ringViews / :51 lagAt (his page's version of the same sum)",
    ],
    plots: ["held-clock-outside-ring", "held-clock-wobble"],
    status: "live",
  },
];
