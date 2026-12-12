// Group g2: the explainer GIFs from "Let the lattice go" to "One Temporal Emitter", redrawn from his
// functions and data files. Every number comes from `get(...)`; display choices are labelled.
import type { Series } from "@/plot/contract";
import { type Any, grid, type LabGetter, lin, line, memo, type PageEval, type PlotDef } from "../plot-def";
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

// --- Level 7 ---------------------------------------------------------------------------------------
// The explainer's Level 7 numbers come from assets/sim/orbital-levels.js, whose model is private to its
// closure. His archive page below loads a byte-identical copy, so the periods, spacing, mass ratio and
// clock lags are read from that page as he prints them. Body positions come from fieldLab's Level 6/7
// layouts, which have the same counts and orbit radii.
const OL = "research-archive/temporal-field-tests/orbital-levels/time_machine.html";
type Fact = [name: string, value: string];
type Probe = { id: string; label: string; rate: string; ratio: string };

/** His "1 − 3.345×10⁻⁶" readout as the lag fraction 3.345e-6 (seconds behind per distant second). */
const lagFraction = (text: string) => {
  const m = /([0-9.]+)×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(text);
  const exponent = [...(m?.[2] ?? "")].map((c) => "-0123456789"["⁻⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)]).join("");
  return m ? Number(`${m[1]}e${exponent}`) : Number.NaN;
};

/**
 * His page at Level 6 and 7, read as pg.ts reads it: the #orbitHierarchyFacts rows, and for each
 * #clockProbe option at Level 7 his #clockRate and #clockRatio text after he draws. Nothing of his is
 * changed; the level he had is restored.
 */
function olLevel7(get: LabGetter) {
  return memo(get, "g2-ol-level7", () => {
    const P = get<PageEval>(`page:${OL}`);
    return JSON.parse(
      P<string>(`JSON.stringify((()=>{
        const lv=$('level'),sel=$('clockProbe'),box=$('orbitHierarchyFacts'),prev=lv.value;
        const facts=L=>{lv.value=String(L);orbitalLevels.switchLevel(L);orbitalLevels.draw(L);
          return [...box.children].map(c=>[c.querySelector('small').textContent,c.querySelector('strong').textContent]);};
        const facts6=facts(6),facts7=facts(7),ids=[...sel.options].map(o=>o.value),probes=[];
        for(const id of ids){
          sel.value=id;orbitalLevels.draw(7);
          probes.push({id,label:sel.selectedOptions[0].text,rate:$('clockRate').textContent,ratio:$('clockRatio').textContent});
        }
        sel.value=ids[0];orbitalLevels.draw(7);lv.value=prev;lv.onchange();
        return {facts6,facts7,probes};
      })())`),
    ) as { facts6: Fact[]; facts7: Fact[]; probes: Probe[] };
  });
}

function level7(get: LabGetter) {
  return memo(get, "g2-level7", () => {
    const F = get<Any>("fieldLab");
    const E = get<Any>("levelEight");
    const n6 = F.configuration(6, 0);
    const n7 = F.configuration(7, 0);
    const page = olLevel7(get);
    const fact = (facts: Fact[], name: string) => facts.find(([k]) => k === name)?.[1] ?? "";
    /** Planet masses in the Level 7 central mass: a ratio inside his fieldLab layout (1,000 rings × 207). */
    const planets: number = n7.primaryMass / n6.m;
    return {
      F,
      E,
      n6,
      n7,
      probes: page.probes,
      /** "28.3 hours", "3.01 years", "1 AU", "1000×": his page's own text. */
      period6: fact(page.facts6, "Orbital period"),
      period7: fact(page.facts7, "Orbital period"),
      spacing7: fact(page.facts7, "Neighbor spacing"),
      rings: fact(page.facts7, "Central mass / ring mass"),
      planets,
      /** kg, with the planet mass his page uses (ringExperiment.latticeMassKg). */
      primaryMass: planets * (get<Any>("ringExperiment").latticeMassKg as number),
    };
  });
}

const pad = (v: number) => String(v).padStart(2, "0");
/** A clock that read 12:00:00 when it left, `behind` seconds late: the GIF's clock readout. */
const noonMinus = (behind: number) => {
  const s = 43200 - behind;
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
};
const SUPERSCRIPT = "⁻⁰¹²³⁴⁵⁶⁷⁸⁹";
/** 1.45×10²², the way his GIFs print powers of ten. */
const sci = (v: number, digits: number) => {
  const [mantissa, exponent] = v.toExponential(digits).split("e");
  const up = [...String(Number(exponent))].map((c) => SUPERSCRIPT["-0123456789".indexOf(c)]).join("");
  return `${mantissa}×10${up}`;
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
export function lagPerWatt(get: LabGetter, i: number) {
  const d = DESIGNS[i] ?? DESIGNS[0];
  return memo(get, `g2-lag-per-watt-${i}`, () =>
    stasis(get).analyze(crystalA(d.design, d.lasers), { radial: 28, radius: 46 }),
  );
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
          `Holding the shape would take ${sci(T.holdingForceN, 2)} N on every ring. Magnets supply ${sci(T.magneticSupportRatio, 1)} of it.`,
          wire(T.edges.map(([a, b]: number[]) => [P[a ?? 0] as P3, P[b ?? 0] as P3])),
        ),
        pts(
          `Twelve Time Rings · Spacing between rings ${f.spacingAU.toFixed(3)} AU · Since release ${f.years.toFixed(2)} years`,
          P,
          6,
        ),
        pts(
          `Clock at the empty center ${f.centerNsHour.toFixed(0)} ns/h · Compactness (1 = black hole) ${f.compactness.toExponential(1)}`,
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
    title: "The whole formation: a bit wider than Mars's orbit",
    topics: ["ring-array"],
    source: { file: "assets/sim/orbital-levels.js", lines: [47, 61] },
    calls:
      "his page's #orbitHierarchyFacts at #level 6 and 7 after orbitalLevels.draw(level) (Orbital period, Neighbor spacing, Central mass / ring mass); positions fieldLab.snapshot(fieldLab.configuration(7,0), phase).bodies; Suns = fieldLab.configuration(7,0).primaryMass / configuration(6,0).m × ringExperiment.latticeMassKg / levelEight.SUN",
    extraScripts: [RING_DATA],
    pages: [OL],
    dims: 3,
    animate: true,
    axes: box("AU", "AU", 2.2),
    note: "The periods, the spacing and the 1,000 are the text his Level 6 and Level 7 pages print (the model in orbital-levels.js is private). Positions are fieldLab's Level 7 layout, which has the same twelve rings on the same orbit. One trip around the centre is played in 12 s, his own compression. Positions are to scale; dot sizes are not.",
    series: (get, _p, t) => {
      const m = level7(get);
      const AU: number = m.E.AU;
      const au = (b: Any): P3 => b.p.map((v: number) => v / AU);
      const guide = memo(get, "g2-l7-orbit", () =>
        lin(0, m.n7.count, 97).map((ph) => au(m.F.snapshot(m.n7, ph).bodies[1])),
      );
      const bodies: Any[] = m.F.snapshot(m.n7, ((t / 12) % 1) * m.n7.count).bodies;
      const rings = bodies.filter((b) => b.type === "ring").map(au);
      // his two printed periods, as a ratio in the same unit
      const trips = (Number.parseFloat(m.period7) * m.E.YEAR) / 3600 / Number.parseFloat(m.period6);
      return [
        path(`Ring around the center ${m.period7}`, guide, { dashed: true }),
        pts(
          `Central mass: ${Number.parseFloat(m.rings).toLocaleString("en-US")} rings, about ${(m.primaryMass / m.E.SUN).toFixed(2)} Suns`,
          [au(bodies[0])],
          9,
        ),
        pts(`Twelve rings, ${m.spacing7} apart`, rings.slice(1), 5),
        pts(`Ring 1 · ≈${trips.toFixed(0)} inner orbits per trip around the center`, rings.slice(0, 1), 7),
      ];
    },
  },
  // level-7-formation.gif, inset
  {
    id: "level-7-ring-one",
    title: "Inside Ring 1",
    topics: ["ring-array", "time-ring"],
    source: { file: "assets/sim/orbital-levels.js", lines: [47, 61] },
    calls:
      "his page's #orbitHierarchyFacts at #level 6 after orbitalLevels.draw(6) (Orbital period); positions fieldLab.snapshot(fieldLab.configuration(6,0), phase).bodies",
    pages: [OL],
    dims: 3,
    animate: true,
    axes: box("10³ km", "10³ km", 330),
    note: "The period is the text his Level 6 page prints. Positions are fieldLab's seven-planet ring, the same 300,000 km orbit. One orbit is played in 4 s: slowed far below its true pace beside the formation plot, as in the GIF. Positions are to scale; dot sizes are not.",
    series: (get, _p, t) => {
      const m = level7(get);
      const km = (b: Any): P3 => b.p.map((v: number) => v / 1e6);
      const guide = memo(get, "g2-l6-orbit", () =>
        lin(0, m.n6.count, 97).map((ph) => km(m.F.snapshot(m.n6, ph).bodies[1])),
      );
      const bodies: Any[] = m.F.snapshot(m.n6, ((t / 4) % 1) * m.n6.count).bodies;
      return [
        path(`Planets around their ring ${m.period6}`, guide, { dashed: true }),
        pts("Ring 1's central mass", [km(bodies[0])], 8),
        pts("Seven planets", bodies.filter((b) => b.type === "planet").map(km), 5),
      ];
    },
  },
  // level-7-clocks.gif
  {
    id: "level-7-clocks",
    title: "A year on the Time Ring Array",
    topics: ["ring-array"],
    source: { file: "assets/sim/orbital-levels.js", lines: [162, 222] },
    calls:
      "his page's #clockRatio and #clockRate text for each #clockProbe option at #level 7 after orbitalLevels.draw(7) (clockCompare.update({lagPerHour: 3600 × chosen.lag})); behind = that ratio × days × fieldLab.DAY",
    pages: [OL],
    animate: true,
    axes: {
      x: { label: "distant days", sym: "t", unit: "days" },
      y: { label: "seconds behind the distant observer", sym: "Lam", unit: "s", scale: "log" },
    },
    note: "Each line is one clock of his Level 7 probe menu, at the constant rate his page prints for it to four digits (his clockModel(): weak field, potential plus v²/2c², computed inside his script). The GIF shows the clock on the central mass; the other three are the clocks listed beside it on the page. A year is levelEight.YEAR, 365.25 days.",
    series: (get, _p, t) => {
      const m = level7(get);
      const DAY: number = m.F.DAY;
      const year = m.E.YEAR / DAY;
      const days = lin(1, year, 120);
      const rate = (id: string) => lagFraction(m.probes.find((q) => q.id === id)?.ratio ?? "");
      const core = rate("core7");
      const d = 1 + ((t / 8) % 1) * (year - 1);
      const behind = core * d * DAY;
      const others = m.probes.filter((q) => q.id !== "core7");
      return [
        line(
          `Clock on the central mass (${m.planets.toLocaleString("en-US", { maximumFractionDigits: 0 })} planets' worth of mass below it): it loses ${(core * 3600e3).toFixed(1)} milliseconds per distant hour, or ${((core * m.E.YEAR) / 60).toFixed(2)} minutes per distant year; ten years, about ${((core * 10 * m.E.YEAR) / 60).toFixed(1)} minutes`,
          days,
          (x) => core * x * DAY,
          { sym: "Lam" },
        ),
        ...others.map((q) =>
          line(`${q.label}: ${q.rate}`, days, (x) => rate(q.id) * x * DAY, { dashed: true }),
        ),
        {
          kind: "points",
          label: `day ${d.toFixed(0)} on the distant clock, 12:00:00 · central-mass clock ${noonMinus(behind)}, ${behind.toFixed(1)} s behind`,
          x: [d],
          y: [behind],
          size: 6,
        },
      ];
    },
  },
  // black-hole-check.gif
  {
    id: "black-hole-check",
    title: "Check the central mass for a horizon",
    topics: ["ring-array"],
    source: { file: "lab/level8-model.js", lines: [23, 30] },
    calls:
      "levelEight.setup({mass: M / levelEight.SUN, spin: 0}).horizon vs fieldLab.configuration(7,0).primaryRadius, M = configuration(7,0).primaryMass / configuration(6,0).m × ringExperiment.latticeMassKg",
    extraScripts: [RING_DATA],
    axes: {
      x: { label: "radius", sym: "r", unit: "km", scale: "log", range: [1, 1e6] },
      y: { label: "", range: [-1, 1] },
    },
    note: "The Schwarzschild radius is his own horizon formula (levelEight.setup) for a non-spinning body of the central mass: 207,000 planets of his benchmark planet mass (ringExperiment.latticeMassKg, the mass the explainer's Level 7 uses). The model radius is his Level 7 primaryRadius. Same mass in both markers.",
    series: (get) => {
      const m = level7(get);
      const suns = m.primaryMass / m.E.SUN;
      const rs = m.E.setup({ mass: suns, spin: 0 }).horizon / 1000;
      const R = m.n7.primaryRadius / 1000;
      return [
        {
          kind: "line",
          label: `The modeled radius is about ${Number((R / rs).toPrecision(2)).toLocaleString("en-US")} times larger. Same mass in both comparisons: about ${suns.toFixed(2)} Suns`,
          x: [rs, R],
          y: [0, 0],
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
    title: "The formation: twelve rings around one central mass",
    topics: ["ring-array"],
    source: { file: LATTICE },
    calls: "latticeTest.natural.sites × latticeTest.natural.radiusAU, latticeTest.natural.edges",
    extraScripts: [LATTICE],
    dims: 3,
    axes: box("AU", "AU", 2.2),
    note: "His natural-orbit layout of the twelve rings; the dashed line joins neighbouring rings along the orbit. Positions to scale; dot sizes are not.",
    series: (get) => {
      const N = get<Any>("latticeTest").natural;
      const P: P3[] = N.sites.map((s: P3) => s.map((v) => v * N.radiusAU));
      return [
        path("orbit", wire(N.edges.map(([a, b]: number[]) => [P[a ?? 0] as P3, P[b ?? 0] as P3])), {
          dashed: true,
        }),
        pts("One central mass", [[0, 0, 0]], 9),
        pts("Twelve rings", P, 5),
      ];
    },
  },
  // nested-zoom.gif, step 2
  {
    id: "nested-zoom-ring",
    title: "One ring: seven planets around their own center",
    topics: ["ring-array", "time-ring"],
    source: { file: "assets/sim/inspection.js", lines: [33, 47] },
    calls: "latticeInspection.scene(['0']).{bodies, guides}",
    extraScripts: INSPECTION,
    dims: 3,
    axes: box("ring radii", "", 1.22),
    note: "His inspection scene in its own units (ring radius = 1); dot sizes are not to scale.",
    series: (get) => {
      const S = get<Any>("latticeInspection").scene(["0"]);
      const of = (kind: string): P3[] => S.bodies.filter((b: Any) => b.kind === kind).map((b: Any) => b.p);
      return [
        path("orbit", S.guides[0].path, { dashed: true }),
        pts("Their own center", of("core"), 9),
        pts("Seven planets", of("planet"), 5),
      ];
    },
  },
  // nested-zoom.gif, step 3
  {
    id: "nested-zoom-planet",
    title: "One planet: 390 sampled sites in two layers",
    topics: ["ring-array", "time-planet"],
    source: { file: "assets/sim/inspection.js", lines: [52, 58] },
    calls: "latticeInspection.scene(['0','0']).bodies",
    extraScripts: INSPECTION,
    dims: 3,
    axes: box("planet radii", "", 1.15),
    note: "His inspection scene in its own units (planet radius = 1): the sampled sites of inspectionData, one series per layer.",
    series: (get) => {
      const S = get<Any>("latticeInspection").scene(["0", "0"]);
      const of = (kind: string): P3[] => S.bodies.filter((b: Any) => b.kind === kind).map((b: Any) => b.p);
      return [
        pts(`${S.bodies.length} sampled sites in two layers · inner layer`, of("inner"), 2.5),
        pts("outer layer", of("outerBand"), 2.5),
      ];
    },
  },
  // nested-zoom.gif, step 4
  {
    id: "nested-zoom-chamber",
    title: "One chamber: six heavy spheres and four magnets",
    topics: ["ring-array", "time-chamber"],
    source: { file: "lab/model.js", lines: [43, 67] },
    calls: "fieldLab.chamberLocal(t, 5, 'traveling')",
    dims: 3,
    animate: true,
    axes: box("m", "m", 2.4),
    note: "The simulator's own chamber motion (one 5 s display cycle, the s = 5 chamber). Dot sizes are not to scale.",
    series: (get, _p, t) => {
      const parts: Any[] = get<Any>("fieldLab").chamberLocal(t % 5, 5, "traveling");
      const of = (type: string): P3[] => parts.filter((q) => q.type === type).map((q) => q.p);
      return [
        pts("Six heavy spheres", of("body"), 9),
        pts("Core Magnet", of("core"), 5),
        pts("Three outer magnets", of("magnet"), 4),
      ];
    },
  },
  // swing-cancels.gif
  {
    id: "swing-cancels",
    title: "How a swing can change the average",
    topics: ["rule-2"],
    source: { file: "lab/emitted-pulse.js", lines: [112, 122] },
    calls:
      "emittedPulse.model({geometry:'single', timing:'flat', frequency:50e6, coupling:'square'}, fieldLab.C): 1 − lag(A·cos θ), 1 − steadyLag(A)",
    animate: true,
    axes: {
      x: { label: "time (cycles)", sym: "t" },
      y: { label: "clock rate", sym: "nu", unit: "s/s", range: [0, 1.5] },
    },
    note: "The curve uses his toy square-root clock formula; the swing size A of its input grows from 0 to 0.5 over 8 s and holds for 1 s (his steadyLag stops at 0.5). This plot describes one clock formula. It says nothing about a collapse threshold.",
    series: (get, _p, t) => {
      const m = single(get, 50e6);
      const A = 0.25 * (1 - Math.cos(Math.PI * Math.min(1, (t % 9) / 8)));
      const mean = m.steadyLag(A) as number;
      return [
        line(`Swing size ±${A.toFixed(2)}`, lin(0, 4, 321), (x) => 1 - m.lag(A * Math.cos(2 * Math.PI * x)), {
          sym: "nu",
        }),
        {
          kind: "hline",
          label: `average · Average clock rate ${(1 - mean).toFixed(4)} s/s · Lost per hour: ${(3600 * mean).toFixed(0)} s`,
          y: 1 - mean,
        },
        { kind: "hline", label: "1 s/s", y: 1 },
      ];
    },
  },
  // exchange-rates.gif
  {
    id: "exchange-rates",
    title: "Rate 1: three compact wave models at the same input power",
    topics: ["rule-3", "temporal-reflector", "mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      "createStasisWave(fieldLab, emittedPulse, temporalCrystal).analyze({...crystalA, design, lasers}, {radial: 28, radius: 46}).lagPerW for design 'none', 'shell' and 'reflector' (mirror lasers), each ÷ the 'none' value",
    heavy: true,
    slowSeconds: 50,
    axes: {
      x: {
        label: "model (0 Bare Temporal Crystal, 1 Temporal Mantle, 2 Temporal Reflectors)",
        range: [-0.5, 2.5],
      },
      y: { label: "rate 1: clock lag per watt, × Bare Temporal Crystal", scale: "log", range: [0.5, 5e4] },
    },
    note: "Crystal A (simple cubic, spacing 2.818 m, radius 11 m, strength 5, 50 MHz; 250 sites) bare, with his 712-site shell design and with his 4,738-site reflector design (mirror lasers), at the toolkit's analysis radius 46 m. The three are always solved, in this order: about 6 s, 9 s and 35 s. The multipliers compare ideal compact wave models at the same input power.",
    series: (get) => {
      const all = DESIGNS.map((_, i) => lagPerWatt(get, i));
      const bare: number = all[0].lagPerW;
      return DESIGNS.map((d, i): Series => {
        const ratio = all[i].lagPerW / bare;
        return {
          kind: "points",
          label: `×${ratio.toLocaleString("en-US", { maximumFractionDigits: ratio < 100 ? 1 : 0 })} ${d.name}`,
          x: [i],
          y: [ratio],
          size: 9,
        };
      });
    },
  },
  // new-base-time-chamber.gif, one def per panel
  ...(
    [
      [
        "base-chamber-staggered",
        "traveling",
        "Staggered by a third of a cycle: first symmetric harmonic cancels",
      ],
      ["base-chamber-in-step", "sync", "All three pairs breathe in step: first symmetric harmonic adds"],
    ] as const
  ).map(
    ([id, pattern, title]): PlotDef => ({
      id,
      title,
      topics: ["breathing-chamber", "time-chamber"],
      source: { file: "lab/model.js", lines: [37, 67] },
      calls: `fieldLab.chamberLocal(t, 5, '${pattern}')`,
      dims: 3,
      animate: true,
      axes: box("m", "m", 2.4),
      note: "His chamber at s = 5, one breath per 5 s display cycle (really 50 MHz). The stroke in the label is the largest and smallest sphere distance his function gives over one cycle. His function also turns the whole chamber, which the GIF's flat sketch leaves out. Dot sizes are not to scale.",
      series: (get, _p, t) => {
        const F = get<Any>("fieldLab");
        const parts: Any[] = F.chamberLocal(t % 5, 5, pattern);
        const of = (type: string): P3[] => parts.filter((q) => q.type === type).map((q) => q.p);
        const reach = memo(get, `g2-chamber-reach-${pattern}`, () => {
          const r = lin(0, 5, 201).map((time) =>
            Math.hypot(...(F.chamberLocal(time, 5, pattern).find((q: Any) => q.type === "body").p as P3)),
          );
          return [Math.min(...r), Math.max(...r)] as const;
        });
        return [
          path(
            "spokes",
            of("body").flatMap((q) => [[0, 0, 0], q]),
            { dashed: true },
          ),
          pts(
            `Six spheres, ±${((reach[1] - reach[0]) / 2).toFixed(2)} m at ${((reach[1] + reach[0]) / 2).toFixed(2)} m`,
            of("body"),
            9,
          ),
          pts("core magnet", of("core"), 5),
          pts("three outer magnets", of("magnet"), 4),
        ];
      },
    }),
  ),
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
        pts(`${f.radius.toFixed(2)} m to each chamber center · About ${across.toFixed(1)} m across`, C, 3),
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
    note: "A cut through z = 0, 0 to 180 ns after firing over 8 s, as in the GIF. The colour is ψ × r: his wave value multiplied by the distance from the emitter so the 1/r falloff does not hide the outer ripples (display scaling; ψ itself is relative, his source amplitude is an arbitrary 0.45). Within 0.35 m of the emitter his at() gives no value.",
    series: (get, p, t) => {
      const m = single(get, p.frequency);
      const T = ((t / 8) % 1) * 180e-9;
      const e: P3 = m.emitters[0].p;
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: `ψ·r · ${(T * 1e9).toFixed(1)} ns after firing`,
          nx: 81,
          ny: 81,
          x: [-55, 55],
          y: [-55, 55],
          v: grid(
            [-55, 55],
            [-55, 55],
            81,
            81,
            (x, y) => (m.at([x, y, 0])?.sample(T) ?? 0) * Math.hypot(x, y),
          ),
          colormap: "coolwarm",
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
      x: { label: "time after firing", sym: "t", unit: "ns", range: [0, 180] },
      y: { label: "wave ψ, 0.5 m from the emitter", sym: "psi", range: [-1, 1] },
    },
    note: "His wave sampled 0.5 m from the point source, with the 0.5 m travel time taken off so the trace starts at firing. It is drawn up to the current time, on the same 0 to 180 ns clock as the cut.",
    series: (get, p, t) => {
      const m = single(get, p.frequency);
      const C: number = get<Any>("fieldLab").C;
      const a = m.at([0.5, 0, 0]);
      const f = (ns: number) => a.sample(ns * 1e-9 + 0.5 / C) as number;
      const now = ((t / 8) % 1) * 180;
      const x = [...lin(0, 180, 721).filter((ns) => ns <= now), now];
      return [{ kind: "line", label: `${now.toFixed(1)} ns after firing`, x, y: x.map(f), sym: "psi" }];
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
      "Twelve ring symbols joined by 24 lines (a cuboctahedron) shrink toward a centre dot from 1.000 AU to 0.041 AU over 3.71 years, then hold. Side panel readouts: Spacing between rings (AU), Since release (years), Clock at the empty center (ns/h), Compactness (1 = black hole) with an empty bar and 'Too small to show on the bar'. Footer: holding force 1.45×10²² N on every ring, magnets supply 6.4×10⁻¹⁷ of it. No axes, no controls.",
    live: "3D scene in AU: his 12 sites scaled by each frame's spacing, his 24 edges, the centre point; his 193 frames played over 8 s. The same four readouts and the footer sentence are the series labels, from the same frame.",
    differences: [
      "Each ring symbol (a small seven-planet ring with its central mass) is drawn as one dot.",
      "The compactness bar is not drawn; its number is printed.",
      "Axes in AU with ticks are added (the GIF has none).",
      "The run plays in 8 s and restarts without the GIF's hold on the last frame.",
      "The second plot, lattice-release, is a 2D curve of the same frames (spacing and clock lag against years) that the GIF does not draw.",
    ],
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
    title: "Spin the Planetary Time Lattice",
    where: gif(368),
    shows:
      "Two panels of the same 12-ring wireframe. 'Held still': a pink arrow on every ring pointing at the middle, text 'Released, it shrinks from 1 AU to 0.041 AU in 3.71 years'. 'Spinning, spun just fast enough for the middle layer': no arrow on the four middle rings, arrows on the eight top and bottom rings pointing toward the middle plane. Footer: arrows show the pull left over on each ring, from the gravity of the other eleven. No numbers on the arrows, no axes, no controls.",
    live: "3D scene in AU of the held-still panel: his 12 sites at 1 AU spacing, his 24 edges, and an arrow on every ring equal to −shapeCoefficient × its site vector, with the 'Released, it shrinks…' sentence from his last frame.",
    differences: [
      "The 'Spinning' panel is missing: its leftover pull is computed nowhere in his code or data.",
      "The arrow label prints his shapeCoefficient (4.112 G·M/AU²); the GIF prints no number for the pull.",
      "Arrow length is our scale (0.1 AU per G·M/AU²); the GIF's arrow length has no stated scale.",
      "Each ring symbol is drawn as one dot.",
      "Axes in AU are added.",
    ],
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
    title: "The Time Ring Array",
    where: gif(377),
    shows:
      "Left, 'The whole formation · A bit wider than Mars's orbit': twelve ring symbols on one dashed orbit around an orange central mass, Ring 1 circled and labelled as it goes around. Right inset, 'Inside Ring 1': seven planets on a dashed orbit around their central mass. Readouts: 'Central mass: 1,000 rings, about 0.79 Suns', 'Twelve rings, 1 AU apart', 'Ring around the center 3.01 years', 'Planets around their ring 28.3 hours', '≈932 inner orbits per trip around the center'. Footer: inner orbits slowed down, rings and planets drawn far larger than scale. No axes, no controls.",
    live: "Two 3D scenes. Formation (AU): central mass, twelve rings on a dashed orbit, Ring 1 as a larger dot, one trip per 12 s. Ring 1 (10³ km): central mass and seven planets on a dashed orbit, one orbit per 4 s. The same five readouts are the series labels: 3.01 years, 28.3 hours, 1 AU and 1,000 are his page's own text, ≈932 is the ratio of those two periods, 0.79 Suns is his layout's 207,000 planets times his benchmark planet mass.",
    differences: [
      "Positions come from fieldLab's Level 6/7 layout (same counts and orbit radii), not from the private ring() the page uses.",
      "Ring symbols are drawn as dots; Ring 1 is a larger dot instead of a circled, labelled symbol.",
      "The inset is a separate plot with its own axes; in the formation plot the rings do not show their inner planets turning.",
      "Axes (AU, 10³ km) are added.",
      "≈932 is computed from the two printed periods (3.01 years, 28.3 hours) rather than from full-precision periods; it reads the same.",
      "The subtitle 'A bit wider than Mars's orbit' is only in the plot title; Mars's orbit is not drawn (nor is it in the GIF).",
    ],
    sources: [
      "research-archive/temporal-field-tests/orbital-levels/time_machine.html:242 #orbitHierarchyFacts, filled by assets/sim/orbital-levels.js:372 (byte-identical copy beside the page)",
      "assets/sim/orbital-levels.js:47 ring(), :435 the two models (private to its closure)",
      "lab/model.js:174 fieldLab.configuration(6|7, 0), lab/model.js:239 fieldLab.snapshot (positions)",
      "research-archive/temporal-field-tests/magnetic-lattice/simulation-data.js:1 ringExperiment.latticeMassKg (the planet mass the page uses)",
    ],
    plots: ["level-7-formation", "level-7-ring-one"],
    status: "live",
    reason:
      "The page's ring() is private, so positions are drawn from fieldLab's layout of the same formation. Drawn sizes are not from his model.",
  },
  {
    id: "level-7-clocks.gif",
    kind: "gif",
    title: "A year on the Time Ring Array",
    where: gif(392),
    shows:
      "Two analogue clock faces compared at distant noon each day for a year. 'Distant observer · At rest, far outside the formation' stays at 12:00:00 with 'day N on this clock'. 'Clock on the central mass · 207,000 planets' worth of mass below it' falls behind: 12:00:00.00 / 0.0 s behind at day 0, 11:59:20.12 / 39.9 s at day 138, 11:58:40.52 / 79.5 s at day 275, 11:58:14.51 / '1 min 45.5 s behind' after one distant year. Footer: 'It loses 12.0 milliseconds per distant hour, or 1.76 minutes per distant year', then 'Ten years there would leave you about 17.6 minutes younger than everyone far away.' No axes, no controls.",
    live: "2D plot, distant days (1 to 365.25) against seconds behind the distant observer (log). Solid line: the clock on the central mass, with the 207,000 planets, 12.0 ms per hour, 1.76 minutes per year and 17.6 minutes per ten years in its label. A marker runs through the year and prints the day, the central-mass clock's reading (12:00:00 minus its lag) and the seconds behind. Dashed lines: the three other clocks of his Level 7 probe menu with his own rate text (19.91, 46.01 and 90.4 µs per distant hour).",
    differences: [
      "The two clock faces are drawn as one lag-against-day curve; no hands, no dials.",
      "The distant observer's clock (always 12:00:00, zero lag) has no line; its reading is only in the marker label.",
      "Added: three dashed lines for the exterior stationary clock, the planet clock in Ring 1 and Ring 1's central-mass clock. The GIF shows only the central-mass clock; these are the clocks listed beside it on the page (index.html:385-390).",
      "The day axis starts at day 1 (log axis), so the GIF's first frame, day 0 with 0.0 s behind, is not drawn.",
      "Axes are added (days, seconds on a log scale).",
      "Precision: each rate is his page's four-digit readout (central mass 1 − 3.345×10⁻⁶), not the full-precision number inside his script. After one year (365.25 days) the live readout is 105.6 s behind and 11:58:14.44; the GIF prints 1 min 45.5 s and 11:58:14.51.",
      "'1 min 45.5 s behind' is printed as seconds.",
      "The 'After one distant year' badge and the shaded wedge on the dial are not drawn.",
    ],
    sources: [
      "research-archive/temporal-field-tests/orbital-levels/time_machine.html:131 #clockProbe, :135 #clockRate, :138 #clockRatio, driven by assets/sim/orbital-levels.js:209 reportClock()",
      "assets/sim/orbital-levels.js:162 clockModel(), :178 clockChoices() (private; run unmodified on the page)",
      "research-archive/temporal-field-tests/orbital-levels/clock-compare.js:124 clockCompare.update({lagPerHour})",
      "lab/model.js:174 fieldLab.configuration(7,0).primaryMass / configuration(6,0).m = 207,000",
    ],
    plots: ["level-7-clocks"],
    status: "live",
    reason:
      "The clock faces are not drawn. Each lag rate is the four-digit ratio his page prints; nothing of clockModel() is retyped.",
  },
  {
    id: "nested-zoom.gif",
    kind: "gif",
    title: "From twelve rings back to one magnet",
    where: gif(401),
    shows:
      "A five-step zoom with the breadcrumb Formation › Ring › Planet › Chamber › Magnet. 'The formation · Twelve rings around one central mass': twelve ring symbols on a dashed orbit around a central mass. 'One ring · Seven planets around their own center': seven planets on a dashed orbit around a central mass. 'One planet · 390 sampled sites in two layers': dots in two colours. 'One chamber · Six heavy spheres and four magnets': six spheres, a core magnet, three small magnets on thin guide circles, moving. 'One magnet · Still spinning, exactly like the first step': one cylinder with its axis. Footer: sizes not to scale between steps; the chamber parts use the simulator's own motion. No numbers besides 390, no axes, no controls.",
    live: "Four 3D scenes, one per step: the twelve rings of his natural-orbit layout with the central mass (AU); his inspection scene of one ring, seven planets and the center on a dashed orbit (ring radii); his 390 sampled sites as two series, inner and outer layer (planet radii); his chamber motion, six spheres, core magnet and three outer magnets (m, 5 s cycle).",
    differences: [
      "One plot per step instead of a camera zoom with a breadcrumb.",
      "The fifth step (one magnet) has no plot.",
      "Formation step: positions are latticeTest.natural (his 136:1 natural-orbit run of the same twelve-ring layout), not the page's private Level 7 model; ring symbols are dots; the dashed orbit is the twelve straight neighbour links, not a circle.",
      "Chamber step: the thin guide circles of the three outer magnets are not drawn.",
      "Planets, spheres and magnets are dots, not shaded spheres or cylinders.",
      "Axes are added, each in that step's own unit.",
      "The ring and planet steps are still; the GIF's camera moves through them.",
    ],
    sources: [
      "assets/sim/lattice-data.js:1 latticeTest.natural.{sites, edges, radiusAU}",
      "assets/sim/inspection.js:33 latticeInspection.scene(path)",
      "assets/sim/inspection-data.js:1 inspectionData (390 sampled sites)",
      "lab/model.js:43 fieldLab.chamberLocal (the simulator's own chamber motion)",
    ],
    plots: ["nested-zoom-formation", "nested-zoom-ring", "nested-zoom-planet", "nested-zoom-chamber"],
    status: "live",
    reason: "One plot per zoom step instead of a camera zoom. The last step (one magnet) has no plot.",
  },
  {
    id: "black-hole-check.gif",
    kind: "gif",
    title: "Check the central mass for a horizon",
    where: gif(410),
    shows:
      "A log ruler from 1 km to 10^6 km with two markers that take turns being highlighted: 'Schwarzschild radius 2.33 km' and 'Radius in the model 350,000 km', a line between them and 'The modeled radius is about 150,000 times larger.' Subtitle 'Same mass in both comparisons: about 0.79 Suns'. Footer: a radius comparison in the spherical model. No controls.",
    live: "2D plot with the same log radius axis, 1 km to 10^6 km: a point at his horizon radius for the same mass, a point at his Level 7 primaryRadius, a line between them, and the same three readouts as labels.",
    differences: [
      "The Schwarzschild radius reads 2.34 km; the GIF prints 2.33 km (it appears to use the rounded 0.79 Suns).",
      "It is computed with his levelEight.setup horizon formula, not the page's private compactness().",
      "The markers do not take turns being highlighted (the plot is still).",
      "A dummy vertical axis (−1 to 1) is added; the ruler's stems are drawn as points on the line.",
      "The footer sentence is not printed.",
    ],
    sources: [
      "lab/level8-model.js:23 levelEight.setup({mass, spin: 0}).horizon",
      "lab/model.js:174 fieldLab.configuration(7,0).primaryRadius, primaryMass / configuration(6,0).m, with ringExperiment.latticeMassKg",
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
    title: "How a swing can change the average",
    where: gif(433),
    shows:
      "Four cycles of a clock-rate curve around a '1 s/s' line while its swing size grows once from ±0.00 to ±0.50; a horizontal 'average' line sinks. Readouts: Swing size, Average clock rate (1.0000 → 0.9957 at ±0.13 → 0.9036 at the last frame), Lost per hour (0 → 15 → 347 s). Notes: 'The curve uses a toy square-root clock formula. The dial varies its input.' and 'This plot describes one clock formula. It says nothing about a collapse threshold.' The curve also drifts sideways as it grows. No numbered axes, no controls.",
    live: "2D plot, time in cycles (0 to 4) against clock rate (0 to 1.5 s/s): his 1 − lag(A cos θ) curve, his 1 − steadyLag(A) as the average line, the 1 s/s line; A grows from 0 to 0.5 over 8 s with the same ease and holds 1 s. Swing size, average clock rate and lost per hour are the labels.",
    differences: [
      "The curve keeps a fixed phase; the GIF's curve also drifts sideways.",
      "At full swing the live plot reaches exactly ±0.50 and reads 0.9003 s/s, 359 s lost per hour; the GIF's last frame stops just short (about ±0.497 shown as ±0.50) and prints 0.9036 s/s, 347 s.",
      "Numbered axes are added (cycles, s/s).",
      "The run takes 8 s plus a 1 s hold instead of the GIF's 6.3 s.",
      "The red note about the toy formula is in the plot's note, not on the plot.",
    ],
    sources: ["lab/emitted-pulse.js:114 steadyLag(A)", "lab/emitted-pulse.js:121 lag(psi)"],
    plots: ["swing-cancels"],
    status: "live",
  },
  {
    id: "exchange-rates.gif",
    kind: "gif",
    title: "From drive power to clock rate",
    where: gif(443),
    shows:
      "A schematic pipeline: 'Power in' box, a 'rate 1' pipe, a 'Stored wave energy' tank, a 'rate 2 gravity' pipe with a padlock, and 'The clock · schematic rate'. The rate-1 pipe widens through three stages, ×1 Bare Temporal Crystal, ×38 Temporal Mantle, ×12,500 Temporal Reflectors, while the tank fills and the clock hands turn. Footer: 'The multipliers compare ideal compact wave models at the same input power.' No axes, no controls.",
    live: "2D plot, one point per model (0 Bare Temporal Crystal, 1 Temporal Mantle, 2 Temporal Reflectors) against clock lag per watt as a multiple of the bare crystal (log): ×1, ×38.5 and ×12,564 from three solves of his analyze(), always all three.",
    differences: [
      "Only the three rate-1 multipliers are drawn; the power box, pipes, tank level, padlock, 'rate 2 gravity' and the clock are schematic with no source and are missing.",
      "The multipliers are unrounded: ×38.5 and ×12,564 where the GIF prints ×38 and ×12,500.",
      "The three stages are shown together as points on a log axis instead of one after another as a widening pipe.",
      "Axes are added.",
      "The plot is drawn on click after about 50 s of solving, and does not animate.",
    ],
    sources: [
      "lab/stasis-wave.js:309 analyze(crystal, {radial, radius}).lagPerW",
      "lab/designed-structures.js:14 shell and reflector designs",
      "lab/viewer.js:1458 STASIS_ANALYSIS_RADIUS = 46",
    ],
    plots: ["exchange-rates"],
    status: "live",
    reason:
      "Only the three multipliers are his numbers. The pipes, the tank level, the clock and 'rate 2 gravity' are schematic with no source and were left out.",
  },
  {
    id: "held-vs-moving.gif",
    kind: "gif",
    title: "What goes into the lapse equation",
    where: gif(453),
    shows:
      "Two groups of unit bars growing from zero, for a hypothetical scalar field. 'Static radial gradient': energy +, outward +, sideways −, sideways −, sum = 0. 'Uniform oscillation': energy +, push +, push +, push +, sum four bars tall. No numbers, no axes, no controls.",
    sources: ["temporal-mechanics.html:151 Rule 5 identities (closed form in the paper)"],
    plots: [],
    status: "illustration-only",
    reason:
      "The bars are the paper's closed-form identities in units of the energy density; no function or data file of his returns those components, so there is nothing to compute and the GIF stays the visual.",
  },
  {
    id: "new-base-time-chamber.gif",
    kind: "gif",
    title: "A Time Chamber with two ways to breathe",
    where: gif(465),
    shows:
      "Two flat sketches of one Time Chamber (core, six spheres on spring-like spokes, three small magnets). Left, 'Staggered by a third of a cycle': the three pairs move out of step, 'First symmetric harmonic cancels'. Right, 'All three pairs breathe in step': all six move together and concentric rings pulse outward, 'First symmetric harmonic adds'. Footer: '50 MHz, ±0.25 m at 1.75 m, peak 0.26c. Rings illustrate the assumed outgoing mode.' No axes, no controls.",
    live: "Two 3D scenes in metres, one per panel, from his chamberLocal at s = 5: 'traveling' (staggered) and 'sync' (in step). Each draws the six spheres on dashed spokes, the core magnet and the three outer magnets, one breath per 5 s, with '±0.25 m at 1.75 m' in the sphere label taken from the motion itself.",
    differences: [
      "The chamber is drawn in 3D and also turns as a whole, as his function moves it; the GIF's sketch is flat and does not turn.",
      "The outgoing rings of the in-step panel are not drawn (the GIF says they illustrate an assumed mode).",
      "'50 MHz' and 'peak 0.26c' are not printed: they are text in his toolkit, not outputs of chamberLocal.",
      "'First symmetric harmonic cancels / adds' is in each plot's title as his caption; it is not computed.",
      "Spokes are straight dashed lines, not springs; spheres and magnets are dots.",
      "The two panels are two plots, each with added axes in metres.",
    ],
    sources: ["lab/model.js:37 radialPhases", "lab/model.js:43 fieldLab.chamberLocal(t, s, pattern)"],
    plots: ["base-chamber-staggered", "base-chamber-in-step"],
    status: "live",
    reason:
      "The outgoing rings are drawn in the GIF, not computed, and were left out. The footer's '50 MHz, peak 0.26c' is text in his toolkit, not an output of chamberLocal, so it is not printed.",
  },
  {
    id: "hyper-time-cube.gif",
    kind: "gif",
    title: "The Hyper Time Cube",
    where: gif(485),
    shows:
      "The camera turns around an icosahedron wireframe (30 edges) with a small chamber glyph, a core and six dots, on each of the 12 corners. Readouts: 'Assembled geometry', '7.00 m to each chamber center', '7.36 m between neighboring centers', 'About 18.6 m across'. Footer: the camera turns; the chambers and their internal parts stay fixed. No axes, no controls.",
    live: "3D scene in metres from his chamberBeam.frame with stationary: true at 7 m: the 12 chamber centers, the 30 edges between nearest centers, and in each chamber the six spheres, core magnet and three outer magnets. The three readouts are labels.",
    differences: [
      "Added control: radiusM (4.826 to 10 m, an argument of his frame; the default 7 m reproduces the GIF).",
      "Each chamber also shows its three outer magnets; the GIF's glyph shows the core and six dots.",
      "The camera does not turn on its own (the plot is still; the viewer can turn it).",
      "Axes in metres are added.",
      "The edges are dashed; the GIF's are solid.",
    ],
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
    title: "One Temporal Emitter: two radial motions",
    where: gif(502),
    shows:
      "The icosahedron of 12 chamber glyphs: all twelve slide out and in along short radial guide lines while the six dots in each breathe; a ghost circle marks each resting position. An inset shows one chamber sliding past its ghost outline. Text: 'Two radial motions', 'All 12 chambers slide in sync.', 'The six spheres also breathe.', 'All 12 sliding outward / inward', 'Ghost outline marks the resting position.' Footer: the strokes are enlarged; one schematic cycle for both motions. No numbers, no axes, no controls.",
    live: "3D scene in metres from his chamberBeam.frame at 7 m with cornerStroke 0.25 m and the 0.2 Hz reading, so slide and breath share one 5 s cycle: the 12 moving centers, the edges between them, ghost points at the resting positions, and each chamber's spheres and magnets. The label says 'All 12 sliding outward / inward' with the current stroke.",
    differences: [
      "Strokes are drawn at his true 0.25 m; the GIF enlarges them.",
      "The inset of one chamber is not drawn.",
      "The radial guide lines are not drawn.",
      "Ghosts are points, not outlines.",
      "The label also prints the stroke in metres; the GIF prints no number.",
      "His frame also pitches the whole cube slowly (±0.16 rad, 10 s); the GIF's cube only turns with the camera.",
      "Added control: cornerStroke (0 to 0.25 m, an argument of his frame; the default 0.25 m is his Level 15 value).",
      "Each chamber also shows its three outer magnets.",
      "Axes in metres are added.",
    ],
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
    title: "One Temporal Emitter fires",
    where: gif(507),
    shows:
      "Left: a cut through one emitter's pulse, blue and gold rings (positive and negative parts) spreading as a four-cycle band from a white dot, 'Emitter at center'. Right, 'What the source does · Four cycles, then silence.': a trace drawn as time passes, then flat, with the readout 'N ns after firing' running from 0.0 to 180.0 ns. No axes, no scale, no controls.",
    live: "Two 2D plots on the same 0 to 180 ns clock (8 s loop). Cut: heatmap of his wave ψ times r on z = 0 over ±55 m with the emitter point, labelled with the ns after firing. Trace: his wave 0.5 m from the source against time after firing (0 to 180 ns), drawn up to the current time, labelled with the ns after firing.",
    differences: [
      "The cut's colour is ψ × r (labelled); the GIF's ring brightness has no stated scale.",
      "Axes are added: x and y in metres on the cut; ns and ψ on the trace. The GIF has none, so its trace's time span is not known and may differ from 0 to 180 ns.",
      "The trace is his wave 0.5 m from the emitter with the travel time taken off; the GIF does not say where its trace is taken.",
      "Added control on both plots: frequency (25, 50, 75, 100 MHz, an argument of his model; the default 50 MHz reproduces the GIF).",
      "The 'N ns after firing' readout is printed on both plots; the GIF prints it once.",
      "The loop takes 8 s instead of the GIF's 5.3 s.",
    ],
    sources: ["lab/emitted-pulse.js:43 emittedPulse.model", "lab/emitted-pulse.js:67 at(p).sample(t)"],
    plots: ["one-emitter-pulse-cut", "one-emitter-source-trace"],
    status: "live",
  },
];
