// Group g2: the explainer GIFs from "Let the lattice go" to "One Temporal Emitter", redrawn from his
// functions and data files. Every number comes from `get(...)`; display choices are labelled.
import type { Series } from "@/plot/contract";
import { type Any, grid, type LabGetter, lin, line, memo, type PlotDef } from "../plot-def";
import type { Visual } from "./types";

const LATTICE = "assets/sim/lattice-data.js";
const INSPECTION = [LATTICE, "assets/sim/inspection-data.js", "assets/sim/inspection.js"];
const RING_DATA = "research-archive/temporal-field-tests/magnetic-lattice/simulation-data.js";

type P3 = number[];
const col = (P: P3[], k: number) => P.map((p) => p[k] ?? 0);
const pts = (label: string, P: P3[], size?: number, extra: Partial<Series> = {}): Series =>
  ({
    kind: "points",
    label,
    x: col(P, 0),
    y: col(P, 1),
    z: col(P, 2),
    ...(size ? { size } : {}),
    ...extra,
  }) as Series;
const path = (label: string, P: P3[], extra: Partial<Series> = {}): Series =>
  ({ kind: "line", label, x: col(P, 0), y: col(P, 1), z: col(P, 2), ...extra }) as Series;

/** One polyline that covers every segment by walking out and back along real segments only. */
function wire(segs: P3[][]): P3[] {
  const key = (p: P3) => p.map((v) => v.toFixed(6)).join(",");
  const at = new Map<string, P3>();
  const next = new Map<string, { to: string; id: number }[]>();
  segs.forEach(([a, b], id) => {
    if (!a || !b) return;
    const ka = key(a);
    const kb = key(b);
    at.set(ka, a).set(kb, b);
    next.set(ka, [...(next.get(ka) ?? []), { to: kb, id }]);
    next.set(kb, [...(next.get(kb) ?? []), { to: ka, id }]);
  });
  const used = new Set<number>();
  const seen = new Set<string>();
  const out: P3[] = [];
  const walk = (k: string) => {
    seen.add(k);
    for (const e of next.get(k) ?? []) {
      if (used.has(e.id)) continue;
      used.add(e.id);
      out.push(at.get(e.to) as P3);
      if (!seen.has(e.to)) walk(e.to);
      out.push(at.get(k) as P3);
    }
  };
  const start = [...at.keys()][0];
  if (start) {
    out.push(at.get(start) as P3);
    walk(start);
  }
  return out;
}

const box = (label: string, unit: string, half: number) => ({
  x: { label: `x (${label})`, unit, range: [-half, half] as [number, number] },
  y: { label: `y (${label})`, unit, range: [-half, half] as [number, number] },
  z: { label: `z (${label})`, unit, range: [-half, half] as [number, number] },
});

// --- Level 7 through his public fieldLab functions -------------------------------------------------
// The explainer's Level 7 numbers use planet mass ringExperiment.latticeMassKg (7.615e24 kg), while
// fieldLab.configuration() uses its own 5.76e24 kg. The clones below keep his layout and mass ratios
// (200 : 1 ring core, 207 planets per ring, 1,000 rings in the central mass) and swap in his other mass.
function level7(get: LabGetter) {
  return memo(get, "g2-level7", () => {
    const F = get<Any>("fieldLab");
    const E = get<Any>("levelEight");
    const M: number = get<Any>("ringExperiment").latticeMassKg;
    const n6 = F.configuration(6, 0);
    const n7 = F.configuration(7, 0);
    const k = M / n6.m;
    const c6 = { ...n6, m: M, primaryMass: n6.primaryMass * k };
    const c7 = { ...n7, m: n7.m * k, primaryMass: n7.primaryMass * k };
    // his ring() has omega ∝ √mass at fixed mass ratios, so his native periods rescale by 1/√k
    const period7 = (n7.period * n7.count) / Math.sqrt(k);
    const period6 = (n6.period * n6.count) / Math.sqrt(k);
    const still = F.snapshot(c7, 0);
    const a = Math.PI / c7.count;
    const rCore = c7.primaryRadius * (1 + 1e-7);
    return {
      F,
      E,
      M,
      c6,
      c7,
      period7,
      period6,
      /** Clock resting on the central mass, between two rings' bearings (orbital-levels.js:171). */
      core: F.gravity(c7, still, rCore * Math.cos(a), rCore * Math.sin(a), 0) as number,
      /** Clock held still 500,000 km outside Ring 1's envelope (orbital-levels.js:170). */
      exterior: F.gravity(c7, still, c7.near, 0, 0) as number,
      horizon: E.setup({ mass: c7.primaryMass / E.SUN, spin: 0 }).horizon as number,
    };
  });
}

const PATTERNS = ["fixed", "sync", "alternating", "traveling"] as const;
const patternOf = (p: Any) => PATTERNS[Math.round(p.pattern)] ?? "sync";
const patternParam = {
  id: "pattern",
  label: "pattern (0 fixed, 1 sync, 2 alternating, 3 traveling)",
  min: 0,
  max: 3,
  step: 1,
  value: 1,
};

// --- Hyper Time Cube -------------------------------------------------------------------------------
function cubeFrame(get: LabGetter, radiusM: number, time: number, more: Any) {
  const S = get<Any>("clockRateSweepData");
  return get<Any>("chamberBeam").frame(
    get("fieldLab"),
    S,
    {
      lengthScale: 1,
      mass: S.massKg,
      control: true,
      channel: "extraLagPerHour",
      selected: S.readings.find((r: Any) => r.frequencyHz === 0.2),
      pattern: "sync",
      radiusM,
      ...more,
    },
    time,
  );
}

function nearest(C: P3[]) {
  let best = Number.POSITIVE_INFINITY;
  const d = (a: P3, b: P3) => Math.hypot(...a.map((v, i) => v - (b[i] ?? 0)));
  for (let i = 0; i < C.length; i++)
    for (let j = i + 1; j < C.length; j++) best = Math.min(best, d(C[i] as P3, C[j] as P3));
  const segs: P3[][] = [];
  for (let i = 0; i < C.length; i++)
    for (let j = i + 1; j < C.length; j++)
      if (d(C[i] as P3, C[j] as P3) < 1.05 * best) segs.push([C[i] as P3, C[j] as P3]);
  return { distance: best, segs };
}

function cubeParts(f: Any, which: "off" | "on"): Series[] {
  const all: Any[] = f.chambers.flatMap((c: Any) => c.sources);
  const of = (type: string) => all.filter((s) => s.type === type).map((s) => s[which] as P3);
  return [
    pts("six spheres per chamber", of("body"), 5),
    pts("core magnets", of("core"), 3),
    pts("outer magnets", of("magnet"), 2.5),
  ];
}

// --- stasis-wave engine (one per reader) -----------------------------------------------------------
const stasis = (get: LabGetter) =>
  memo(get, "g2-stasis", () =>
    get<Any>("createStasisWave")(get("fieldLab"), get("emittedPulse"), get("temporalCrystal")),
  );
const crystalA = (design: string, lasers: string) => ({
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
const DESIGNS = [
  { design: "none", lasers: "standard", name: "Bare Temporal Crystal" },
  { design: "shell", lasers: "standard", name: "Temporal Mantle" },
  { design: "reflector", lasers: "mirror", name: "Temporal Reflectors" },
] as const;
/** His analyze() at the toolkit's analysis radius (lab/viewer.js:1458) and its own default quadrature. */
const analyses = new WeakMap<LabGetter, Map<number, Any>>();
const solved = (get: LabGetter, i: number) => analyses.get(get)?.has(i) ?? false;
export function lagPerWatt(get: LabGetter, i: number) {
  let m = analyses.get(get);
  if (!m) {
    m = new Map();
    analyses.set(get, m);
  }
  if (!m.has(i)) {
    const d = DESIGNS[i] ?? DESIGNS[0];
    m.set(i, stasis(get).analyze(crystalA(d.design, d.lasers), { radial: 28, radius: 46 }));
  }
  return m.get(i);
}

const single = (get: LabGetter, frequency: number) =>
  memo(get, `g2-single-${frequency}`, () =>
    get<Any>("emittedPulse").model(
      { geometry: "single", timing: "flat", frequency, coupling: "square" },
      get<Any>("fieldLab").C,
    ),
  );
const frequencyParam = {
  id: "frequency",
  sym: "f",
  label: "frequency (Hz)",
  min: 25e6,
  max: 100e6,
  step: 25e6,
  value: 50e6,
};

export const defs: PlotDef[] = [
  // lattice-release.gif
  {
    id: "lattice-release-scene",
    title: "Let the Planetary Time Lattice go",
    topics: ["planetary-lattice"],
    source: { file: LATTICE },
    calls:
      "latticeTest.sites × latticeTest.frames[i].spacingAU, latticeTest.edges, frames[i].{years, centerNsHour, compactness}, holdingForceN, magneticSupportRatio",
    extraScripts: [LATTICE],
    dims: 3,
    animate: true,
    axes: box("AU", "AU", 1.05),
    note: "His precomputed release run (193 frames, generator research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/calculate.py), played over 8 s. Each point is one seven-planet ring with its central mass.",
    series: (get, _p, t) => {
      const T = get<Any>("latticeTest");
      const i = Math.floor(((t / 8) % 1) * T.frames.length) % T.frames.length;
      const f = T.frames[i];
      const P: P3[] = T.sites.map((s: P3) => s.map((v) => v * f.spacingAU));
      return [
        path(
          `Holding the shape would take ${T.holdingForceN.toExponential(2)} N on every ring; magnets supply ${T.magneticSupportRatio.toExponential(1)} of it`,
          wire(T.edges.map(([a, b]: number[]) => [P[a ?? 0] as P3, P[b ?? 0] as P3])),
        ),
        pts(
          `12 rings · spacing ${f.spacingAU.toFixed(3)} AU · ${f.years.toFixed(2)} years since release`,
          P,
          6,
        ),
        pts(
          `Centre clock lag ${f.centerNsHour.toFixed(0)} ns/h · compactness ${f.compactness.toExponential(1)} (1 = black hole)`,
          [[0, 0, 0]],
          3,
          { sym: "Lam" },
        ),
      ];
    },
  },
  // spin-wont-help.gif (the held-still half)
  {
    id: "lattice-pull-held-still",
    title: "Held still: the pull left over on each ring",
    topics: ["planetary-lattice"],
    source: { file: LATTICE },
    calls: "−latticeTest.shapeCoefficient × latticeTest.sites[i], latticeTest.edges, latticeTest.frames[192]",
    extraScripts: [LATTICE],
    dims: 3,
    axes: box("AU", "AU", 1.05),
    note: "His generator (interplanetary-3d/calculate.py:149-157) checks that the gravity of the other eleven rings on each ring is −shapeCoefficient × its site vector, in units of G·M/AU². Arrows are drawn at 0.1× that length. The spinning panel of the GIF is not computed anywhere in his code or data and is not drawn.",
    series: (get) => {
      const T = get<Any>("latticeTest");
      const P: P3[] = T.sites;
      const last = T.frames[T.frames.length - 1];
      return [
        path(
          `Released, it shrinks from ${T.frames[0].spacingAU.toFixed(0)} AU to ${last.spacingAU.toFixed(3)} AU in ${last.years.toFixed(2)} years`,
          wire(T.edges.map(([a, b]: number[]) => [P[a ?? 0] as P3, P[b ?? 0] as P3])),
        ),
        pts("12 rings, held still", P, 6),
        {
          kind: "vectors",
          label: `pull from the other eleven: ${T.shapeCoefficient.toFixed(3)} G·M/AU² toward the centre (drawn ×0.1)`,
          origins: Float32Array.from(P.flat()),
          dirs: Float32Array.from(P.flat(), (v) => -0.1 * T.shapeCoefficient * v),
        },
      ];
    },
  },
  // level-7-formation.gif, left panel
  {
    id: "level-7-formation",
    title: "The whole formation: twelve rings around one central mass",
    topics: ["ring-array"],
    source: { file: "lab/model.js", lines: [167, 247] },
    calls:
      "fieldLab.snapshot({...fieldLab.configuration(7,0), m, primaryMass scaled by ringExperiment.latticeMassKg / configuration(6,0).m}, phase).bodies",
    extraScripts: [RING_DATA],
    dims: 3,
    animate: true,
    axes: box("AU", "AU", 2.2),
    note: "His Level 7 layout with his benchmark planet mass (ringExperiment.latticeMassKg, the mass assets/sim/orbital-levels.js uses) in place of fieldLab's own; the periods are his configuration periods rescaled by 1/√(mass ratio). One trip around the centre is played in 12 s, his own compression. Positions are to scale; dot sizes are not.",
    series: (get, _p, t) => {
      const m = level7(get);
      const AU: number = m.E.AU;
      const au = (b: Any): P3 => b.p.map((v: number) => v / AU);
      const guide = memo(get, "g2-l7-orbit", () =>
        lin(0, m.c7.count, 97).map((ph) => au(m.F.snapshot(m.c7, ph).bodies[1])),
      );
      const bodies: Any[] = m.F.snapshot(m.c7, ((t / 12) % 1) * m.c7.count).bodies;
      const rings = bodies.filter((b) => b.type === "ring").map(au);
      const spacing = Math.hypot(...(rings[0] as P3).map((v, i) => v - ((rings[1] as P3)[i] ?? 0)));
      const years = m.period7 / m.E.YEAR;
      return [
        path(`Ring around the center ${years.toFixed(2)} years`, guide, { dashed: true }),
        pts(
          `Central mass: ${(m.c7.primaryMass / m.c7.m).toFixed(0)} rings, about ${(m.c7.primaryMass / m.E.SUN).toFixed(2)} Suns`,
          [au(bodies[0])],
          9,
        ),
        pts(`Twelve rings, ${spacing.toFixed(2)} AU apart`, rings.slice(1), 5),
        pts(
          `Ring 1 · ≈${(m.period7 / m.period6).toFixed(0)} inner orbits per trip around the center`,
          rings.slice(0, 1),
          7,
        ),
      ];
    },
  },
  // level-7-formation.gif, inset
  {
    id: "level-7-ring-one",
    title: "Inside Ring 1: seven planets around their own center",
    topics: ["ring-array", "time-ring"],
    source: { file: "lab/model.js", lines: [167, 247] },
    calls:
      "fieldLab.snapshot({...fieldLab.configuration(6,0), m: ringExperiment.latticeMassKg, primaryMass scaled alike}, phase).bodies",
    extraScripts: [RING_DATA],
    dims: 3,
    animate: true,
    axes: box("10³ km", "10³ km", 330),
    note: "His seven-planet ring with his benchmark planet mass (ringExperiment.latticeMassKg). One orbit is played in 4 s: slowed far below its true pace beside the formation plot. Positions are to scale; dot sizes are not.",
    series: (get, _p, t) => {
      const m = level7(get);
      const km = (b: Any): P3 => b.p.map((v: number) => v / 1e6);
      const guide = memo(get, "g2-l6-orbit", () =>
        lin(0, m.c6.count, 97).map((ph) => km(m.F.snapshot(m.c6, ph).bodies[1])),
      );
      const bodies: Any[] = m.F.snapshot(m.c6, ((t / 4) % 1) * m.c6.count).bodies;
      return [
        path(`Planets around their ring ${(m.period6 / 3600).toFixed(1)} hours`, guide, { dashed: true }),
        pts(`Ring central mass: ${(m.c6.primaryMass / m.c6.m).toFixed(0)} planets`, [km(bodies[0])], 8),
        pts("Seven planets", bodies.filter((b) => b.type === "planet").map(km), 5),
      ];
    },
  },
  // level-7-clocks.gif
  {
    id: "level-7-clocks",
    title: "A year on the Level 7 central mass",
    topics: ["ring-array"],
    source: { file: "lab/model.js", lines: [291, 315] },
    calls:
      "fieldLab.gravity(c7, fieldLab.snapshot(c7, 0), x, y, 0) × days × fieldLab.DAY, c7 = fieldLab.configuration(7,0) with ringExperiment.latticeMassKg planets",
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "distant days", sym: "t", unit: "days" },
      y: { label: "seconds behind the distant clock", sym: "Lam", unit: "s", scale: "log" },
    },
    note: "Weak-field gravity lag from his fieldLab.gravity on his Level 7 layout with his benchmark planet mass (ringExperiment.latticeMassKg), at the two resting clocks of assets/sim/orbital-levels.js:170-171: on the central mass's surface between two rings, and 500,000 km outside Ring 1's envelope. A year is levelEight.YEAR.",
    series: (get, _p, t) => {
      const m = level7(get);
      const DAY: number = m.F.DAY;
      const year = m.E.YEAR / DAY;
      const days = lin(1, year, 120);
      const d = 1 + ((t / 8) % 1) * (year - 1);
      const s = m.core * d * DAY;
      return [
        line(
          `Clock on the central mass (${(m.c7.primaryMass / m.M).toLocaleString("en-US", { maximumFractionDigits: 0 })} planets' worth of mass below it): loses ${(m.core * 3600e3).toFixed(1)} ms per distant hour, ${((m.core * m.E.YEAR) / 60).toFixed(2)} minutes per distant year`,
          days,
          (x) => m.core * x * DAY,
          { sym: "Lam" },
        ),
        line(
          `Exterior stationary clock: ${(m.exterior * 3600e6).toFixed(1)} µs per distant hour`,
          days,
          (x) => m.exterior * x * DAY,
          { dashed: true },
        ),
        { kind: "points", label: `day ${d.toFixed(0)}: ${s.toFixed(1)} s behind`, x: [d], y: [s], size: 6 },
      ];
    },
  },
  // black-hole-check.gif
  {
    id: "black-hole-check",
    title: "Is the central mass a black hole?",
    topics: ["ring-array"],
    source: { file: "lab/level8-model.js", lines: [23, 30] },
    calls:
      "levelEight.setup({mass: c7.primaryMass / levelEight.SUN, spin: 0}).horizon vs c7.primaryRadius, c7 = fieldLab.configuration(7,0) with ringExperiment.latticeMassKg planets",
    extraScripts: [RING_DATA],
    axes: {
      x: { label: "radius", sym: "r", unit: "km", scale: "log", range: [1, 1e6] },
      y: { label: "", range: [-1, 1] },
    },
    note: "The Schwarzschild radius is his own horizon formula (levelEight.setup) for a non-spinning body of the same mass; the model radius is his Level 7 primaryRadius. Same mass in both markers.",
    series: (get) => {
      const m = level7(get);
      const rs = m.horizon / 1000;
      const R = m.c7.primaryRadius / 1000;
      return [
        {
          kind: "line",
          label: `The modeled radius is about ${(R / rs).toLocaleString("en-US", { maximumFractionDigits: 0 })} times larger (same mass: about ${(m.c7.primaryMass / m.E.SUN).toFixed(2)} Suns)`,
          x: [rs, R],
          y: [0, 0],
          dashed: true,
        },
        {
          kind: "points",
          label: `Schwarzschild radius ${rs.toFixed(2)} km`,
          x: [rs],
          y: [0],
          size: 7,
          sym: "rg",
        },
        {
          kind: "points",
          label: `Radius in the model ${R.toLocaleString("en-US")} km`,
          x: [R],
          y: [0],
          size: 7,
          sym: "r",
        },
      ];
    },
  },
  // nested-zoom.gif, step 1
  {
    id: "nested-zoom-formation",
    title: "Zoom 1 · Formation: twelve rings around one central mass",
    topics: ["ring-array"],
    source: { file: LATTICE },
    calls: "latticeTest.natural.sites × latticeTest.natural.radiusAU, latticeTest.natural.edges",
    extraScripts: [LATTICE],
    dims: 3,
    axes: box("AU", "AU", 2.2),
    note: "Positions to scale; dot sizes are not.",
    series: (get) => {
      const N = get<Any>("latticeTest").natural;
      const P: P3[] = N.sites.map((s: P3) => s.map((v) => v * N.radiusAU));
      return [
        path(
          `neighbours ${N.spacingAU} AU apart`,
          wire(N.edges.map(([a, b]: number[]) => [P[a ?? 0] as P3, P[b ?? 0] as P3])),
          { dashed: true },
        ),
        pts("Central mass", [[0, 0, 0]], 9),
        pts(`${P.length} rings, ${N.radiusAU.toFixed(2)} AU from the center`, P, 5),
      ];
    },
  },
  // nested-zoom.gif, step 2
  {
    id: "nested-zoom-ring",
    title: "Zoom 2 · Ring: seven planets around their own center",
    topics: ["ring-array", "time-ring"],
    source: { file: "assets/sim/inspection.js", lines: [33, 47] },
    calls: "latticeInspection.scene(['0']).{bodies, guides}",
    extraScripts: INSPECTION,
    dims: 3,
    axes: box("ring radii", "", 1.22),
    note: "His inspection scene in its own units (ring radius = 1); body sizes are his drawing sizes, not to scale.",
    series: (get) => {
      const S = get<Any>("latticeInspection").scene(["0"]);
      const of = (kind: string): P3[] => S.bodies.filter((b: Any) => b.kind === kind).map((b: Any) => b.p);
      return [
        path(S.title, S.guides[0].path, { dashed: true }),
        pts("Central mass", of("core"), 9),
        pts(`${of("planet").length} planet-sized lattices`, of("planet"), 5),
      ];
    },
  },
  // nested-zoom.gif, step 3
  {
    id: "nested-zoom-planet",
    title: "Zoom 3 · Planet: sampled lattice sites in two layers",
    topics: ["ring-array", "time-planet"],
    source: { file: "assets/sim/inspection.js", lines: [52, 58] },
    calls: "latticeInspection.scene(['0','0']).{bodies, edges, guides}",
    extraScripts: INSPECTION,
    dims: 3,
    axes: box("planet radii", "", 1.15),
    note: "His inspection scene in its own units (planet radius = 1): the sampled FCC sites of inspectionData, their bonds, and the outer surface drawn as three great circles.",
    series: (get) => {
      const S = get<Any>("latticeInspection").scene(["0", "0"]);
      const of = (kind: string): P3[] => S.bodies.filter((b: Any) => b.kind === kind).map((b: Any) => b.p);
      const [xy, xz, yz] = S.guides.slice(0, 3).map((g: Any) => g.path as P3[]);
      return [
        path("planet surface", [...xy, ...xz, ...xy.slice(0, 13), ...yz], { dashed: true }),
        path(`${S.edges.length} bonds between neighbouring sites`, wire(S.edges)),
        pts(`inner layer: ${of("inner").length} sites`, of("inner"), 2.5),
        pts(`outer band: ${of("outerBand").length} sites · ${S.info}`, of("outerBand"), 2.5),
      ];
    },
  },
  // nested-zoom.gif, steps 4-5
  {
    id: "nested-zoom-chamber",
    title: "Zoom 4 · Chamber: six heavy spheres and four magnets",
    topics: ["ring-array", "time-chamber"],
    source: { file: "lab/model.js", lines: [43, 67] },
    calls:
      "fieldLab.chamberLocal(t, 5, 'traveling'); magnet size from latticeInspection.scene(['0','0','17','6']).info",
    extraScripts: INSPECTION,
    dims: 3,
    animate: true,
    axes: box("m", "m", 2.4),
    note: "The simulator's own chamber motion (one 5 s display cycle, the s = 5 chamber). Dot sizes are not to scale.",
    series: (get, _p, t) => {
      const parts: Any[] = get<Any>("fieldLab").chamberLocal(t % 5, 5, "traveling");
      const of = (type: string): P3[] => parts.filter((q) => q.type === type).map((q) => q.p);
      const magnet = get<Any>("latticeInspection").scene(["0", "0", "17", "6"]);
      const body = parts.find((q) => q.type === "body");
      return [
        path(
          "spokes",
          of("body").flatMap((q) => [[0, 0, 0], q]),
          { dashed: true },
        ),
        pts(`Six heavy spheres, radius ${body.r.toFixed(3)} m`, of("body"), 9),
        pts(`${magnet.title}: ${magnet.info}`, of("core"), 5),
        pts("Three outer magnets", of("magnet"), 4),
      ];
    },
  },
  // swing-cancels.gif
  {
    id: "swing-cancels",
    title: "A bigger swing lowers the average",
    topics: ["rule-2"],
    source: { file: "lab/emitted-pulse.js", lines: [112, 122] },
    calls:
      "emittedPulse.model({geometry:'single', timing:'flat', frequency:50e6, coupling:'square'}, fieldLab.C): 1 − lag(A·cos θ), 1 − steadyLag(A)",
    animate: true,
    axes: {
      x: { label: "time (cycles)", sym: "t" },
      y: { label: "clock rate", sym: "nu", unit: "s/s", range: [0, 1.5] },
    },
    note: "His toy square-root clock formula; the swing A of its input sweeps 0 → 0.5 → 0 over 8 s (his steadyLag clamps A at 0.5). This plot describes one clock formula. It says nothing about a collapse threshold.",
    series: (get, _p, t) => {
      const m = single(get, 50e6);
      const A = 0.25 * (1 - Math.cos((2 * Math.PI * t) / 8));
      const mean = m.steadyLag(A) as number;
      return [
        line(
          `clock rate, input swing ±${A.toFixed(2)}`,
          lin(0, 4, 321),
          (x) => 1 - m.lag(A * Math.cos(2 * Math.PI * x)),
          { sym: "nu" },
        ),
        {
          kind: "hline",
          label: `average ${(1 - mean).toFixed(4)} s/s · lost per hour ${(3600 * mean).toFixed(0)} s`,
          y: 1 - mean,
        },
        { kind: "hline", label: "1 s/s", y: 1 },
      ];
    },
  },
  // exchange-rates.gif
  {
    id: "exchange-rates",
    title: "Rate 1: clock lag per watt, three compact wave models",
    topics: ["rule-3", "temporal-reflector", "mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      "createStasisWave(fieldLab, emittedPulse, temporalCrystal).analyze({...crystalA, design, lasers}, {radial: 28, radius: 46}).lagPerW ÷ the same for design 'none'",
    heavy: true,
    params: [
      {
        id: "design",
        label: "design (1 shell = Temporal Mantle, 2 reflector = Temporal Reflectors)",
        min: 1,
        max: 2,
        step: 1,
        value: 1,
      },
    ],
    axes: {
      x: {
        label: "model (0 bare Temporal Crystal, 1 Temporal Mantle, 2 Temporal Reflectors)",
        range: [-0.5, 2.5],
      },
      y: { label: "clock lag per watt, × bare crystal", scale: "log", range: [0.5, 5e4] },
    },
    note: "Crystal A (simple cubic, spacing 2.818 m, radius 11 m, strength 5, 50 MHz) bare, with his 712-cube shell design and with his 4,738-cube reflector design (mirror lasers), at the toolkit's analysis radius 46 m. Each bar is one full solve of his (about 6 s, 9 s and 35 s), so only the bare crystal and the chosen design are solved; bars already solved stay. The pipes, tank and clock of the GIF are schematic and have no source.",
    series: (get, p) => {
      const pick = Math.round(p.design) === 2 ? 2 : 1;
      const bare = lagPerWatt(get, 0);
      lagPerWatt(get, pick);
      const out: Series[] = [];
      DESIGNS.forEach((d, i) => {
        if (!solved(get, i)) return;
        const a = lagPerWatt(get, i);
        const ratio = a.lagPerW / bare.lagPerW;
        out.push({
          kind: "points",
          label: `×${ratio.toLocaleString("en-US", { maximumFractionDigits: ratio < 100 ? 1 : 0 })} ${d.name} (${a.sites.toLocaleString("en-US")} sites)`,
          x: [i],
          y: [ratio],
          size: 9,
        });
      });
      return out;
    },
  },
  // held-vs-moving.gif: the closest computed quantity (the GIF's unit bars have no source)
  {
    id: "rule5-energy-vs-active-source",
    title: "Held or moving: wave energy and what enters the lapse equation",
    topics: ["rule-5"],
    source: { file: "lab/stasis-wave.js", lines: [256, 271] },
    calls:
      "run = createStasisWave(fieldLab, emittedPulse, temporalCrystal).solve(crystalA, 50e6); run.energy([24+x, .37, .21]) / run.u0, run.activeDensity(...) / run.u0",
    axes: {
      x: { label: "distance from the core x", sym: "r", unit: "m" },
      y: { label: "density ÷ bare-beam energy density u₀", sym: "uE", scale: "log" },
    },
    note: "His solved field in Crystal A. energy is the full cycle-averaged density (oscillation plus gradients); activeDensity is, in his words, half the active source T00 + ΣTii, in which the spatial-gradient terms cancel. Where the field is mostly a held gradient the second falls below the first. The 0.37/0.21 m offsets avoid his site exclusion.",
    series: (get) => {
      const run = memo(get, "g2-crystalA-run", () => stasis(get).solve(crystalA("none", "standard"), 50e6));
      const xs = lin(0, 20, 161);
      const at = (x: number) => [24 + x, 0.37, 0.21];
      return [
        line("wave energy density u/u₀", xs, (x) => (run.energy(at(x)) ?? Number.NaN) / run.u0, {
          sym: "uE",
        }),
        line(
          "active source (half of T00 + ΣTii) /u₀",
          xs,
          (x) => (run.activeDensity(at(x)) ?? Number.NaN) / run.u0,
          { dashed: true },
        ),
      ];
    },
  },
  // new-base-time-chamber.gif
  {
    id: "base-chamber-patterns",
    title: "The new base Time Chamber: how the three pairs move",
    topics: ["breathing-chamber", "time-chamber"],
    source: { file: "lab/model.js", lines: [37, 67] },
    calls: "fieldLab.chamberLocal(t, 5, pattern)",
    params: [patternParam],
    dims: 3,
    animate: true,
    axes: box("m", "m", 2.4),
    note: "His chamber at s = 5, one breath per 5 s display cycle (really 50 MHz). His function also turns the whole chamber, which the GIF's flat sketch leaves out. Dot sizes are not to scale; the outgoing rings of the GIF are drawn, not computed, and are left out.",
    series: (get, p, t) => {
      const parts: Any[] = get<Any>("fieldLab").chamberLocal(t % 5, 5, patternOf(p));
      const of = (type: string): P3[] => parts.filter((q) => q.type === type).map((q) => q.p);
      const radii = [0, 1, 2].map((i) =>
        Math.hypot(...(parts.find((q) => q.pair === i && q.sign === 1).p as P3)),
      );
      return [
        path(
          `${patternOf(p)}: pair radii ${radii.map((r) => r.toFixed(3)).join(", ")} m`,
          of("body").flatMap((q) => [[0, 0, 0], q]),
          { dashed: true },
        ),
        pts("six spheres", of("body"), 9),
        pts("core magnet", of("core"), 5),
        pts("three outer magnets", of("magnet"), 4),
      ];
    },
  },
  {
    id: "base-chamber-pair-radii",
    title: "Staggered or in step: the three pair radii over one cycle",
    topics: ["breathing-chamber"],
    source: { file: "lab/model.js", lines: [37, 67] },
    calls: "|fieldLab.chamberLocal(t, 5, pattern)[pair].p| for the three pairs, and their mean",
    params: [patternParam],
    animate: true,
    axes: {
      x: { label: "time in the 5 s display cycle", sym: "t", unit: "s" },
      y: { label: "sphere distance from the chamber center", sym: "r", unit: "m", range: [1.4, 2.1] },
    },
    note: "Distances of his sphere positions from the chamber center. The mean of the three is the part all pairs share (the first symmetric harmonic): flat when the pairs are a third of a cycle apart (traveling), full swing when they breathe in step (sync). One display cycle stands for one 50 MHz breath.",
    series: (get, p, t) => {
      const F = get<Any>("fieldLab");
      const pattern = patternOf(p);
      const radii = (time: number) => {
        const parts: Any[] = F.chamberLocal(time, 5, pattern);
        return [0, 1, 2].map((i) => Math.hypot(...(parts.find((q) => q.pair === i && q.sign === 1).p as P3)));
      };
      const ts = lin(0, 5, 101);
      const R = memo(get, `g2-pair-radii-${pattern}`, () => ts.map(radii));
      const now = t % 5;
      const r = radii(now);
      const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
      return [
        ...[0, 1, 2].map(
          (i): Series => ({
            kind: "line",
            label: `pair ${i + 1}`,
            x: ts,
            y: R.map((v) => v[i] ?? 0),
            sym: "r",
          }),
        ),
        { kind: "line", label: `mean of the three (${pattern})`, x: ts, y: R.map(mean), dashed: true },
        {
          kind: "points",
          label: `now: ${r.map((v) => v.toFixed(3)).join(", ")} m · mean ${mean(r).toFixed(3)} m`,
          x: [now, now, now],
          y: r,
          size: 5,
        },
      ];
    },
  },
  // hyper-time-cube.gif
  {
    id: "hyper-time-cube-geometry",
    title: "Meet the Hyper Time Cube: assembled geometry",
    topics: ["hyper-time-cube"],
    source: { file: "lab/chamber-beam.js", lines: [5, 62] },
    calls:
      "chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale: 1, pattern: 'sync', radiusM, stationary: true, …}, 0).chambers",
    params: [
      {
        id: "radiusM",
        sym: "r",
        label: "radiusM: center to chamber (m)",
        min: 4.826,
        max: 10,
        step: 0.002,
        value: 7,
      },
    ],
    dims: 3,
    axes: box("m", "m", 9.5),
    note: "Twelve Time Chambers on his icosahedron directions, frozen at time 0 (stationary: true), so the spheres sit at the outer end of their stroke. The slider's low end is his study radius clockRateSweepData.radiusM. Dot sizes are not to scale.",
    series: (get, p) => {
      const F = get<Any>("fieldLab");
      const f = cubeFrame(get, p.radiusM, 0, { stationary: true });
      const C: P3[] = f.chambers.map((c: Any) => c.center);
      const n = nearest(C);
      const across = 2 * (f.radius + F.configuration(1, 0).envelope);
      return [
        path(`${n.distance.toFixed(2)} m between neighboring centers`, wire(n.segs), { dashed: true }),
        pts(`${f.radius.toFixed(2)} m to each chamber center · about ${across.toFixed(1)} m across`, C, 3),
        ...cubeParts(f, "off"),
      ];
    },
  },
  // hyper-time-cube-emitter.gif
  {
    id: "hyper-time-cube-emitter",
    title: "One Temporal Emitter: two radial motions",
    topics: ["hyper-time-cube"],
    source: { file: "lab/chamber-beam.js", lines: [24, 62] },
    calls:
      "chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale: 1, control: true, pattern: 'sync', radiusM: 7, cornerStroke, selected: the 0.2 Hz reading}, t).chambers",
    params: [
      {
        id: "cornerStroke",
        label: "cornerStroke: slide of each chamber (m)",
        min: 0,
        max: 0.25,
        step: 0.01,
        value: 0.25,
      },
    ],
    dims: 3,
    animate: true,
    axes: box("m", "m", 9.5),
    note: "All twelve chambers slide along their radial lines by cornerStroke (true size here, the GIF enlarges it) while the six spheres in each breathe, both on a 5 s display cycle standing in for 50 MHz (the 0.2 Hz reading matches his sphere cycle). His frame also pitches the whole cube slowly (±0.16 rad at 0.1 Hz). Ghost points are the same directions at the resting radius. The combined radiation of the two motions is not solved in his material.",
    series: (get, p, t) => {
      const time = t % 10;
      const f = cubeFrame(get, 7, time, { cornerStroke: p.cornerStroke });
      const ahead = cubeFrame(get, 7, time + 1e-3, { cornerStroke: p.cornerStroke });
      const C: P3[] = f.chambers.map((c: Any) => c.center);
      const rest: P3[] = f.chambers.map((c: Any) => c.direction.map((v: number) => v * f.radius));
      const stroke: number = f.chambers[0].stroke;
      const way = ahead.chambers[0].stroke >= stroke ? "outward" : "inward";
      return [
        path("icosahedron edges between the moving centers", wire(nearest(C).segs), { dashed: true }),
        pts("resting positions (ghost)", rest, 2),
        pts(
          `All 12 sliding ${way}: stroke ${stroke >= 0 ? "+" : "−"}${Math.abs(stroke).toFixed(3)} m`,
          C,
          3.5,
        ),
        ...cubeParts(f, "on"),
      ];
    },
  },
  // one-temporal-emitter.gif, left panel
  {
    id: "one-emitter-pulse-cut",
    title: "A four-cycle pulse spreads from the model's point source",
    topics: ["hyper-time-cube"],
    source: { file: "lab/emitted-pulse.js", lines: [43, 92] },
    calls:
      "emittedPulse.model({geometry:'single', timing:'flat', frequency, coupling:'square'}, fieldLab.C).at([x, y, 0]).sample(T)",
    params: [frequencyParam],
    animate: true,
    axes: { x: { label: "x", unit: "m" }, y: { label: "y", unit: "m" } },
    note: "A cut through z = 0, 0 to 150 ns after firing over 8 s. The colour is ψ × r: his wave value multiplied by the distance from the emitter so the 1/r falloff does not hide the outer ripples (display scaling; ψ itself is relative, his source amplitude is an arbitrary 0.45). Within 0.35 m of the emitter his at() gives no value.",
    series: (get, p, t) => {
      const m = single(get, p.frequency);
      const T = ((t / 8) % 1) * 150e-9;
      const C: number = get<Any>("fieldLab").C;
      const e: P3 = m.emitters[0].p;
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: `ψ·r · ${(T * 1e9).toFixed(1)} ns after firing · front at ${(T * C).toFixed(1)} m · pulse lasts ${(m.pulseWidth * 1e9).toFixed(0)} ns`,
          nx: 81,
          ny: 81,
          x: [-45, 45],
          y: [-45, 45],
          v: grid(
            [-45, 45],
            [-45, 45],
            81,
            81,
            (x, y) => (m.at([x, y, 0])?.sample(T) ?? 0) * Math.hypot(x, y),
          ),
          colormap: "coolwarm",
        },
        {
          kind: "line",
          label: "pulse front, fieldLab.C × time",
          x: lin(0, 2 * Math.PI, 73).map((a) => (e[0] ?? 0) + T * C * Math.cos(a)),
          y: lin(0, 2 * Math.PI, 73).map((a) => (e[1] ?? 0) + T * C * Math.sin(a)),
          dashed: true,
        },
        { kind: "points", label: "Emitter at center", x: [e[0] ?? 0], y: [e[1] ?? 0], size: 4 },
      ];
    },
  },
  // one-temporal-emitter.gif, right panel
  {
    id: "one-emitter-source-trace",
    title: "What the source does: four cycles, then silence",
    topics: ["hyper-time-cube"],
    source: { file: "lab/emitted-pulse.js", lines: [43, 92] },
    calls:
      "emittedPulse.model({geometry:'single', timing:'flat', frequency, coupling:'square'}, fieldLab.C).at([0.5, 0, 0]).sample(t + 0.5 / fieldLab.C)",
    params: [frequencyParam],
    animate: true,
    axes: {
      x: { label: "time after firing", sym: "t", unit: "ns" },
      y: { label: "wave ψ, 0.5 m from the emitter", sym: "psi" },
    },
    note: "His wave sampled 0.5 m from the point source, with the 0.5 m travel time taken off so the trace starts at firing. The marker follows the same 0 to 150 ns clock as the cut.",
    series: (get, p, t) => {
      const m = single(get, p.frequency);
      const C: number = get<Any>("fieldLab").C;
      const a = m.at([0.5, 0, 0]);
      const f = (ns: number) => a.sample(ns * 1e-9 + 0.5 / C) as number;
      const now = ((t / 8) % 1) * 150;
      return [
        line(`source burst, ${(m.pulseWidth * 1e9).toFixed(0)} ns long`, lin(0, 150, 601), f, { sym: "psi" }),
        { kind: "points", label: `${now.toFixed(1)} ns after firing`, x: [now], y: [f(now)], size: 6 },
      ];
    },
  },
];

const gif = (line: number) => `index.html:${line}`;

export const visuals: Visual[] = [
  {
    id: "lattice-release.gif",
    kind: "gif",
    title: "Let the Planetary Time Lattice go",
    where: gif(359),
    shows:
      "Twelve ring symbols on a cuboctahedron frame fall toward the centre; a panel counts spacing, years since release, the centre clock lag and compactness.",
    sources: [
      "assets/sim/lattice-data.js:1 latticeTest.{sites, edges, frames, holdingForceN, magneticSupportRatio}",
      "research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/calculate.py:129 generator of that table",
    ],
    plots: ["lattice-release-scene", "lattice-release"],
    status: "live",
  },
  {
    id: "spin-wont-help.gif",
    kind: "gif",
    title: "Why spinning won't save it",
    where: gif(368),
    shows:
      "The same lattice twice: held still, every ring is pulled toward the centre; spinning just fast enough for the middle layer, the top and bottom rings are still pulled toward the middle plane.",
    sources: [
      "assets/sim/lattice-data.js:1 latticeTest.{sites, edges, shapeCoefficient, frames[192]}",
      "research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/calculate.py:149 pull on each site = −shapeCoefficient × site",
    ],
    plots: ["lattice-pull-held-still"],
    status: "live",
    reason:
      "Only the held-still panel is drawn. The spinning panel's leftover pull is stated in his prose but computed nowhere in his code or data, so it was left out.",
  },
  {
    id: "level-7-formation.gif",
    kind: "gif",
    title: "The whole formation",
    where: gif(377),
    shows:
      "Twelve seven-planet rings circle one central mass on a single orbit; an inset shows Ring 1's seven planets going around their own center.",
    sources: [
      "lab/model.js:167 ring(), lab/model.js:174 fieldLab.configuration(6|7, 0), lab/model.js:239 fieldLab.snapshot",
      "research-archive/temporal-field-tests/magnetic-lattice/simulation-data.js:1 ringExperiment.latticeMassKg (the planet mass the page uses)",
      "assets/sim/orbital-levels.js:47 the page's own ring() (private to its closure; not loaded)",
    ],
    plots: ["level-7-formation", "level-7-ring-one"],
    status: "live",
    reason:
      "The page's ring() in assets/sim/orbital-levels.js is private, so positions come from fieldLab.snapshot on his Level 6/7 configurations carrying his benchmark planet mass; the two periods are his configuration periods rescaled by 1/√(mass ratio) (3.01 years, 28.3 hours, ≈932 reproduce). Drawn sizes are not from his model.",
  },
  {
    id: "level-7-clocks.gif",
    kind: "gif",
    title: "Level 7 clocks",
    where: gif(392),
    shows:
      "A distant clock and a clock on the central mass compared at noon each day for a year; the second ends 1 min 45.5 s behind.",
    sources: [
      "lab/model.js:291 fieldLab.gravity on fieldLab.snapshot(configuration(7,0) with ringExperiment.latticeMassKg)",
      "assets/sim/orbital-levels.js:162 clockModel() (private; its core7 and exterior7 points are reproduced, 12.04 ms/h and 19.9 µs/h)",
    ],
    plots: ["level-7-clocks"],
    status: "live",
    reason:
      "The two resting clocks are drawn. The page's two moving clocks (planet in Ring 1, Ring 1's central mass: about 46 and 90.4 µs/h) add a v²/2c² term that exists only inside the private closure of orbital-levels.js, so they were left out. The clock faces are not drawn.",
  },
  {
    id: "nested-zoom.gif",
    kind: "gif",
    title: "Formation › Ring › Planet › Chamber › Magnet",
    where: gif(401),
    shows:
      "A five-step zoom from the twelve-ring formation into one ring, one planet's lattice sites, one chamber and one magnet.",
    sources: [
      "assets/sim/lattice-data.js:1 latticeTest.natural.{sites, edges, radiusAU}",
      "assets/sim/inspection.js:33 latticeInspection.scene(path)",
      "assets/sim/inspection-data.js:1 inspectionData (390 sampled sites, 816 bonds)",
      "lab/model.js:43 fieldLab.chamberLocal (the simulator's own chamber motion)",
    ],
    plots: ["nested-zoom-formation", "nested-zoom-ring", "nested-zoom-planet", "nested-zoom-chamber"],
    status: "live",
    reason:
      "One plot per zoom step instead of a camera zoom. The last step (one magnet) has no plot of its own: its size text from latticeInspection.scene is the core magnet's label in the chamber plot.",
  },
  {
    id: "black-hole-check.gif",
    kind: "gif",
    title: "Black-hole check",
    where: gif(410),
    shows:
      "A log ruler comparing the Level 7 central mass's modeled radius (350,000 km) with its Schwarzschild radius.",
    sources: [
      "lab/level8-model.js:23 levelEight.setup({mass, spin: 0}).horizon",
      "lab/model.js:174 fieldLab.configuration(7,0).primaryRadius, primaryMass (with ringExperiment.latticeMassKg)",
      "assets/sim/orbital-levels.js:55 compactness() (private; same quantity)",
    ],
    plots: ["black-hole-check"],
    status: "live",
    reason:
      "His code gives 2.34 km where the GIF prints 2.33 km (the GIF appears to use the rounded 0.79 Suns); the live value is shown.",
  },
  {
    id: "swing-cancels.gif",
    kind: "gif",
    title: "A swing does not cancel",
    where: gif(433),
    shows:
      "A toy square-root clock rate swings about 1 s/s; as the swing grows to ±0.5 the average sinks to about 0.9003 s/s.",
    sources: ["lab/emitted-pulse.js:114 steadyLag(A)", "lab/emitted-pulse.js:121 lag(psi)"],
    plots: ["swing-cancels"],
    status: "live",
  },
  {
    id: "exchange-rates.gif",
    kind: "gif",
    title: "Exchange rates",
    where: gif(443),
    shows:
      "A pipe feeds a tank of stored wave energy; three compact wave models store ×1, ×38 and ×12,500 for the same drive; a second pipe stands for gravity.",
    sources: [
      "lab/stasis-wave.js:309 analyze(crystal, {radial, radius}).lagPerW",
      "lab/designed-structures.js:14 shell and reflector designs",
      "lab/viewer.js:1458 STASIS_ANALYSIS_RADIUS = 46",
    ],
    plots: ["exchange-rates"],
    status: "live",
    reason:
      "Only the three multipliers are his numbers (×38.5 and ×12,564 from analyze). The pipes, the tank level, the clock and 'rate 2 gravity' are schematic with no source and were left out.",
  },
  {
    id: "held-vs-moving.gif",
    kind: "gif",
    title: "What goes into the lapse equation",
    where: gif(453),
    shows:
      "Unit bars of energy and principal stresses: they sum to zero for a static radial gradient and to four times the energy for a uniform oscillation.",
    sources: [
      "temporal-mechanics.html:151 Rule 5 identities (closed form in the paper)",
      "lab/stasis-wave.js:256 run.energy and run.activeDensity (closest computed quantity)",
    ],
    plots: [],
    status: "illustration-only",
    reason:
      "The bars are the paper's closed-form identities in units of the energy density; no function or data file of his returns those components. The nearest computed quantity, his solved field's energy against its active source, is the separate plot rule5-energy-vs-active-source on the same topic.",
  },
  {
    id: "new-base-time-chamber.gif",
    kind: "gif",
    title: "The new base Time Chamber",
    where: gif(465),
    shows:
      "One chamber twice: three sphere pairs a third of a cycle apart (first symmetric harmonic cancels) and all in step (it adds).",
    sources: ["lab/model.js:37 radialPhases", "lab/model.js:43 fieldLab.chamberLocal(t, s, pattern)"],
    plots: ["base-chamber-patterns", "base-chamber-pair-radii"],
    status: "live",
    reason:
      "The outgoing rings are drawn in the GIF, not computed, and were left out. The footer's '50 MHz, peak 0.26c' is text in his toolkit, not an output of chamberLocal, so it is not printed.",
  },
  {
    id: "hyper-time-cube.gif",
    kind: "gif",
    title: "Meet the Hyper Time Cube",
    where: gif(485),
    shows:
      "The camera turns around twelve stationary Time Chambers on an icosahedron, each 7 m from the center.",
    sources: [
      "lab/chamber-beam.js:5 chamberBeam.directions",
      "lab/chamber-beam.js:24 chamberBeam.frame(lab, study, selection, time)",
      "lab/model.js:36 envelope (through fieldLab.configuration(1,0).envelope)",
    ],
    plots: ["hyper-time-cube-geometry"],
    status: "live",
  },
  {
    id: "hyper-time-cube-emitter.gif",
    kind: "gif",
    title: "Two radial motions",
    where: gif(502),
    shows:
      "All twelve chambers slide in and out along their radial lines together while the six spheres in each also breathe.",
    sources: [
      "lab/chamber-beam.js:34 cornerStroke slide in chamberBeam.frame",
      "lab/clock-rate-experiments.js:206 the Level 15 selection {pattern:'sync', radiusM: 7, cornerStroke: .25}",
    ],
    plots: ["hyper-time-cube-emitter"],
    status: "live",
    reason:
      "Strokes are drawn at his true 0.25 m (the GIF enlarges them). The inset of one chamber is not drawn separately.",
  },
  {
    id: "one-temporal-emitter.gif",
    kind: "gif",
    title: "One Temporal Emitter",
    where: gif(507),
    shows:
      "A cut through one emitter's four-cycle pulse spreading as rings, beside a trace of when the source is on.",
    sources: ["lab/emitted-pulse.js:43 emittedPulse.model", "lab/emitted-pulse.js:67 at(p).sample(t)"],
    plots: ["one-emitter-pulse-cut", "one-emitter-source-trace"],
    status: "live",
  },
];
