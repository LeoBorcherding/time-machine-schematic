// Group g1: the first 13 GIFs of the explainer (index.html order), redrawn live. Every plotted number
// is a call of his fieldLab / orbitLab functions or a read of his ringExperiment / inspectionData files.
import type { Series } from "@/plot/contract";
import { type Any, grid, type LabGetter, lin, memo, type PageEval, type PlotDef } from "../plot-def";
import type { Visual } from "./types";

const MODEL = "lab/model.js";
const RING_DATA = "research-archive/temporal-field-tests/magnetic-lattice/simulation-data.js";
const INSPECTION = "assets/sim/inspection-data.js";
const OL_PAGE = "research-archive/temporal-field-tests/orbital-levels/time_machine.html";
const TAU = 2 * Math.PI;
const NS_H = 3600e9; // fraction -> nanoseconds per distant hour
const US_H = 3600e6; // fraction -> microseconds per distant hour
/** Surfaces and maps stop at this lag so the planets' interiors (about 4,800 ns/h) do not flatten the rest. */
export const CLIP = 2500;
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
/** His Level 6 ring (200 planets at the center) with his benchmark planet mass. */
export const ring200 = (get: LabGetter) =>
  memo(get, "g1-ring200", () => {
    const native = lab(get).configuration(6, 0);
    const M = benchMass(get);
    const k = native.primaryMass / native.m;
    return { c: { ...native, m: M, primaryMass: k * M }, k };
  });

const SUPERSCRIPT = "⁻⁰¹²³⁴⁵⁶⁷⁸⁹";
/** The number in his readout "1 − m×10ᵉ" (clock-compare.js scientific()). */
const ratioValue = (text: string): number => {
  const m = /([0-9.]+)×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(text);
  if (!m) return Number.NaN;
  const exponent = [...(m[2] ?? "")].map((ch) => "-0123456789"[SUPERSCRIPT.indexOf(ch)]).join("");
  return Number(`${m[1]}e${exponent}`);
};
/**
 * His own Level 6 probe-clock readouts: each #clockProbe option is chosen on his page, he draws, and
 * his #clockRatio / #clockRate text is copied out (clockModel is private to orbital-levels.js).
 * usPerHour = 3600e6 × the four-digit fraction he prints. The page is put back as it was.
 */
export const level6Readouts = (get: LabGetter) =>
  memo(get, "g1-ol6", () => {
    const P = get<PageEval>(`page:${OL_PAGE}`);
    const raw: { id: string; ratio: string; rate: string }[] = JSON.parse(
      P<string>(`JSON.stringify((()=>{const el=id=>document.getElementById(id),lv=el('level'),sel=el('clockProbe'),prev=lv.value;
        lv.value='6';orbitalLevels.switchLevel(6);orbitalLevels.draw(6);
        const keep=sel.value,ids=[...sel.options].map(o=>o.value);
        const out=ids.map(id=>{sel.value=id;orbitalLevels.draw(6);return {id,ratio:el('clockRatio').textContent,rate:el('clockRate').textContent};});
        sel.value=keep;orbitalLevels.draw(6);lv.value=prev;lv.onchange();return out;})())`),
    );
    return Object.fromEntries(
      raw.map((q) => [q.id, { ...q, usPerHour: US_H * ratioValue(q.ratio) }]),
    ) as Record<string, { ratio: string; rate: string; usPerHour: number }>;
  });

/** His chamber at his research size (5) with his default pattern and precession. */
const chamber = (get: LabGetter, t: number): Any[] => lab(get).chamberLocal(t * SLOW, lab(get).research.s);
const trail = (get: LabGetter, t: number, i: number, n = 49): V[] =>
  lin(-0.5 / SLOW, 0, n).map((dt) => chamber(get, t + dt)[i].p);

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
/** His fixed outer clock: 90,000 km from the barycenter, in the orbit plane (reproduces 509 and 429 ns/h). */
export const PROBE_X = 9e7;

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
const pct = (v: number) => (v >= 10 ? v.toFixed(0) : v.toFixed(2));
function nudgeCard(get: LabGetter, key: string, name: string, t: number): Series[] {
  const E = get<Any>("ringExperiment");
  const run = ringRun(get, key);
  const f = frameAt(run, nudgeOrbit(t));
  const planets = f.positions.slice(0, E.bodyCount);
  const ended = f.orbit >= run.summary.endOrbits && run.contact;
  const orbits = ended ? `Two planets touch at ${f.orbit.toFixed(2)} orbits` : `Orbits ${f.orbit.toFixed(2)}`;
  return [
    path2(
      "Ring",
      memo(get, "g1-unit", () => circle(1)),
      { dashed: true },
    ),
    pts2("Each planet's assigned slot", E.nominal, { size: 7 }),
    path2("Links between neighbors", [...planets, planets[0]]),
    pts2(`${name} · Spacing error ${pct(f.errorPct)}% · ${orbits}`, planets, { size: 5 }),
    pts2("Central body", [f.positions[E.bodyCount]], { size: 9 }),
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
/** His held clock: twice the ring radius (600,000 km). */
export const HELD_AT = 2;

const MBH = 1.98847e40; // sets kerr's time unit only
/** The GIF's example orbit: 4 horizon radii = 8 GM/c² (his kerr's radius unit). */
const BH_ORBIT = 8;
/** Horizon radius of a nonspinning hole in GM/c² (his kerr returns null at or inside it). */
const HORIZON = 2;
const DIAL_X = 1.2;
export const defs: PlotDef[] = [
  // central-magnet.gif
  {
    id: "core-magnet-axes",
    title: "Start with the Core Magnet",
    topics: ["time-chamber"],
    source: { file: MODEL, lines: [43, 58] },
    calls: "fieldLab.chamberLocal(t, 5)[6] (.n, .p)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(0.5) },
      y: { label: "y", unit: "m", ...cube(0.5) },
      z: { label: "z (chamber axis)", unit: "m", ...cube(0.5) },
    },
    note: "n is the Core Magnet's long axis in his chamber frame. The axis is drawn 0.4 m long each way so it can be seen. The sweep is the axis tip over his last half second, one turn at his 2 Hz. Played at a tenth of his clock.",
    series: (get, _p, t) => {
      const core = chamber(get, t)[6];
      const L = 0.4;
      const tip = lin(-0.5 / SLOW, 0, 61).map((dt) => times(chamber(get, t + dt)[6].n, L));
      return [
        path("Chamber axis", [
          [0, 0, -L],
          [0, 0, L],
        ]),
        path("Spin axis of the magnet", [times(core.n, -L), times(core.n, L)]),
        path("Sweep of the tilted spin axis", tip),
        pts("Core Magnet", [core.p], { size: 8 }),
      ];
    },
  },
  // outer-electromagnets.gif
  {
    id: "orbit-magnets-paths",
    title: "Give it three Orbit Magnets",
    topics: ["time-chamber"],
    source: { file: MODEL, lines: [43, 66] },
    calls: "fieldLab.chamberLocal(t, 5)[6..9] (.p, .n, .plane)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(1) },
      y: { label: "y", unit: "m", ...cube(1) },
      z: { label: "z", unit: "m", ...cube(1) },
    },
    note: "Each path is the magnet's true trail over his last half second (the trail does not close: the planes keep turning). Each magnet's long axis is drawn as a stub 0.15 m long each way, the Core Magnet's 0.3 m. Played at a tenth of his clock.",
    series: (get, _p, t) => {
      const parts = chamber(get, t);
      const names = ["XY", "YZ", "ZX"];
      const out: Series[] = [];
      for (const i of [7, 8, 9]) {
        const m = parts[i];
        const name = names[m.plane];
        out.push(path(`${name} orbit`, trail(get, t, i)));
        out.push(pts(`${name} electromagnet`, [m.p], { size: 6 }));
        out.push(
          path(`${name} magnet body`, [
            m.p.map((c: number, k: number) => c - 0.15 * m.n[k]),
            m.p.map((c: number, k: number) => c + 0.15 * m.n[k]),
          ]),
        );
      }
      out.push(path("Core Magnet", [times(parts[6].n, -0.3), times(parts[6].n, 0.3)]));
      return out;
    },
  },
  // 01-chamber.gif
  {
    id: "time-chamber-ten-parts",
    title: "Inside one Time Chamber",
    topics: ["time-chamber"],
    source: { file: MODEL, lines: [43, 66] },
    calls: "fieldLab.chamberLocal(t, 5)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(2.4) },
      y: { label: "y", unit: "m", ...cube(2.4) },
      z: { label: "z", unit: "m", ...cube(2.4) },
    },
    note: "Ten moving parts. Paths are each part's true trail over his last half second; played at a tenth of his clock. Dot sizes are not to scale.",
    series: (get, _p, t) => {
      const parts = chamber(get, t);
      const of = (type: string) => parts.filter((q) => q.type === type);
      const out: Series[] = [];
      parts.forEach((q, i) => {
        if (q.type === "body") out.push(path(`Heavy mass pair ${q.pair + 1} orbit`, trail(get, t, i, 25)));
        if (q.type === "magnet") out.push(path(`Electromagnet ${q.plane + 1} orbit`, trail(get, t, i, 25)));
      });
      out.push(
        pts(
          `${of("core").length} central magnet`,
          of("core").map((q) => q.p),
          { size: 6 },
        ),
        pts(
          `${of("magnet").length} outer electromagnets`,
          of("magnet").map((q) => q.p),
          { size: 5 },
        ),
        pts(
          `${of("body").length} heavy masses`,
          of("body").map((q) => q.p),
          { size: 9 },
        ),
      );
      return out;
    },
  },
  // chamber-network.gif, left panel
  {
    id: "time-cube-corners",
    title: "Build a Time Cube · one cube",
    topics: ["time-cube"],
    source: { file: MODEL, lines: [131, 137] },
    calls: "fieldLab.cubePlacements(t).map(p => p.c)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(5) },
      y: { label: "y", unit: "m", ...cube(5) },
      z: { label: "z", unit: "m", ...cube(5) },
    },
    note: "His cube breathes (fieldLab.breathing inside cubePlacements), so it is not the rigid equal-edge cube the GIF turns. Played at half his clock.",
    series: (get, _p, t) => {
      const c: V[] = lab(get)
        .cubePlacements(t * 0.5)
        .map((q: Any) => q.c);
      return [
        path(
          "One cube",
          EDGE_PATH.map((k) => c[k]),
        ),
        pts("A chamber at each corner", c, { size: 8 }),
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
    note: "This is his 'research' layout (6 cubes); his current default Level 3 is the 56-cube diamond network. Lines from the center run to each cube's center, the mean of its 8 chamber centers. Played at half his clock.",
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
      out.push(path("One cube on each side of the center", arms));
      out.push(
        pts(
          "A chamber at each corner",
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
    calls: "inspectionData.sites, inspectionData.inner, inspectionData.boundary",
    extraScripts: [INSPECTION],
    dims: 3,
    axes: {
      x: { label: "x", unit: "m", ...cube(6.6e6) },
      y: { label: "y", unit: "m", ...cube(6.6e6) },
      z: { label: "z", unit: "m", ...cube(6.6e6) },
    },
    note: "inspectionData.sites is his 390-site display sample of the lattice, not the full site count. The two circles are his cavity radius and his band boundary.",
    series: (get) => {
      const I = get<Any>("inspectionData");
      const inner: V[] = I.sites.filter((s: Any) => s.inner).map((s: Any) => s.p);
      const outer: V[] = I.sites.filter((s: Any) => !s.inner).map((s: Any) => s.p);
      return [
        pts("Inner band", inner, { size: 4 }),
        pts("Outer band", outer, { size: 4 }),
        path("Cavity", circle(I.inner)),
        path("Band boundary", circle(I.boundary)),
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
      "3600e9 · fieldLab.gravity(c5, fieldLab.snapshot(c5, phase), x, y, 0), c5 = {...fieldLab.configuration(5, 0), m: ringExperiment.latticeMassKg}; fixed clocks at (0, 0) and (9e7, 0)",
    extraScripts: [RING_DATA],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(1.2e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(1.2e8) },
      z: { label: "−clock lag (nanoseconds per distant hour)", sym: "Lam", range: [-CLIP, 0] },
    },
    note: "Deeper on the surface means more time lost per hour. c5 is his Level 5 binary (two planets, 30,000 km from the barycenter each) with the planet mass his orbit benchmarks use, ringExperiment.latticeMassKg = 7.615e24 kg; that reproduces the GIF's 1,357 and 509 to 429 ns/h (his native lattice mass gives 1,027 and 385 to 325). The outer clock sits 90,000 km out, the place that reproduces 509 and 429. ns/h is his fractional lag × 3600e9. The surface is drawn down to 2,500 ns/h; inside a planet his value goes on to about 4,800. One orbit plays in 8 s. Each clock is drawn at zero lag with a stem down to its value on the surface.",
    series: (get, _p, t) => {
      const L = lab(get);
      const c5 = binary(get);
      const phase = (2 * t) / 8;
      const scene = L.snapshot(c5, phase);
      const xl: [number, number] = [-1.2e8, 1.2e8];
      const yl: [number, number] = [-0.8e8, 0.8e8];
      const lag = (x: number, y: number) => NS_H * L.gravity(c5, scene, x, y, 0);
      const center = lag(0, 0);
      const outer = lag(PROBE_X, 0);
      const stem = (label: string, x: number, v: number) =>
        path(label, [
          [x, 0, 0],
          [x, 0, -v],
        ]);
      const clock = (label: string, x: number, v: number) =>
        pts(
          label,
          [
            [x, 0, 0],
            [x, 0, -v],
          ],
          { size: 7 },
        );
      return [
        {
          kind: "surface",
          sym: "Lam",
          label: "Clock rates in a fixed view",
          nx: 49,
          ny: 33,
          x: xl,
          y: yl,
          z: grid(xl, yl, 49, 33, (x, y) => Math.max(-CLIP, -lag(x, y))),
        },
        path(
          "Orbit",
          memo(get, "g1-orbit5", () => circle(c5.r)),
        ),
        pts(
          "Orbiting lattices",
          scene.bodies.map((b: Any) => b.p),
          { size: 9 },
        ),
        stem("Barycenter stem", 0, center),
        clock(`Fixed barycenter ${fmt(center)} ns/h`, 0, center),
        stem("Outer clock stem", PROBE_X, outer),
        clock(`Fixed outer clock ${fmt(outer)} ns/h`, PROBE_X, outer),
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
      "3600e9 · fieldLab.gravity(c5, fieldLab.snapshot(c5, 2·fraction), 9e7, 0, 0), c5 = {...fieldLab.configuration(5, 0), m: ringExperiment.latticeMassKg}",
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "Fraction of a binary orbit", range: [0, 1] },
      y: { label: "Nanoseconds of lag per distant hour", sym: "Lam", range: [420, 520] },
    },
    note: "The marked clock lags most when either Time Planet passes close by. Same c5 and the same fixed clock, 90,000 km out, as Moving temporal wells. One orbit plays in 8 s.",
    series: (get, _p, t) => {
      const tr = orbitTrace(get, PROBE_X);
      const f = (t / 8) % 1;
      const now = lagAt(get, binary(get), 2 * f, PROBE_X, 0);
      const n = tr.f.findIndex((v) => v > f);
      const k = n < 0 ? tr.f.length : n;
      return [
        { kind: "line", label: "Lag over one orbit", x: tr.f, y: tr.y, dashed: true },
        {
          kind: "line",
          sym: "Lam",
          label: "Lag so far this orbit",
          x: [...tr.f.slice(0, k), f],
          y: [...tr.y.slice(0, k), now],
        },
        { kind: "line", label: "Marker", x: [f, f], y: [420, now] },
        { kind: "points", label: `Fixed clock ${fmt(now)} ns/h`, x: [f], y: [now], size: 7 },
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
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(1.2e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(1.2e8) },
    },
    note: "Top view. The GIF draws contour lines of this map; the engine has no contour kind, so the map itself is shown, colored up to 2,500 ns/h. The fixed clock is 90,000 km out.",
    series: (get, _p, t) => {
      const L = lab(get);
      const c5 = binary(get);
      const scene = L.snapshot(c5, (2 * t) / 8);
      const lim: [number, number] = [-1.2e8, 1.2e8];
      return [
        {
          kind: "heatmap",
          sym: "Lam",
          label: "Clock lag (ns per distant hour)",
          nx: 61,
          ny: 61,
          x: lim,
          y: lim,
          v: grid(lim, lim, 61, 61, (x, y) => Math.min(CLIP, NS_H * L.gravity(c5, scene, x, y, 0))),
        },
        pts2(
          "Orbiting lattices",
          scene.bodies.map((b: Any) => b.p),
          { size: 8 },
        ),
        pts2("Barycenter", [[0, 0]], { size: 4 }),
        pts2("Fixed clock", [[PROBE_X, 0]], { size: 7 }),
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
    note: "Lower on the mesh means deeper potential. This is his Level 5 binary exactly as fieldLab builds it (lattice mass 5.76e24 kg); the GIF prints no numbers for this panel. Drawn down to 2,500 ns/h. One orbit plays in 8 s.",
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
          label: "Binary gravitational potential",
          nx: 41,
          ny: 41,
          x: lim,
          y: lim,
          z: grid(lim, lim, 41, 41, (x, y) => Math.max(-CLIP, -lag(x, y))),
        },
        pts("The two bodies", bodies, { size: 9 }),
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
  // 03-orbital-balance.gif, left panel
  {
    id: "binary-orbit-balance",
    title: "Two different orbits · Time Planet binary",
    topics: ["black-hole-clocks", "time-pair"],
    source: { file: MODEL, lines: [239, 247] },
    calls: "fieldLab.snapshot(cfg, phase).bodies, cfg.r, cfg = fieldLab.configuration(5, 0)",
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(4.5e7) },
      y: { label: "y", sym: "r", unit: "m", ...cube(4.5e7) },
    },
    note: "Sideways motion keeps the fall in orbit. Arrows point from each lattice toward the barycenter and are drawn 10,000 km long (a direction, not a size). One orbit plays in 8 s.",
    series: (get, _p, t) => {
      const L = lab(get);
      const cfg = L.configuration(5, 0);
      const bodies: V[] = L.snapshot(cfg, (2 * t) / 8).bodies.map((b: Any) => b.p);
      const origins = new Float32Array(bodies.flatMap((b) => [b[0], b[1]]));
      const dirs = new Float32Array(bodies.flatMap((b) => [(-b[0] / cfg.r) * 1e7, (-b[1] / cfg.r) * 1e7]));
      return [
        path2(
          "Shared orbit",
          memo(get, "g1-orbit5n", () => circle(cfg.r)),
        ),
        pts2("Two spherical-average lattices", bodies, { size: 9 }),
        pts2("Shared barycenter", [[0, 0]], { size: 5 }),
        { kind: "vectors", label: "Inward pull", origins, dirs },
      ];
    },
  },
  // 03-orbital-balance.gif, right panel
  {
    id: "black-hole-clock-orbit",
    title: "Two different orbits · ideal black-hole comparison",
    topics: ["black-hole-clocks"],
    source: { file: "lab/orbit-model.js", lines: [26, 80] },
    calls:
      "orbitLab.kerr(8, 0, 0, 1.98847e40).position(time), .cycle; orbitLab.kerr(r, 0, 0, 1.98847e40).stable",
    animate: true,
    axes: {
      x: { label: "x (horizon radii)", sym: "r", ...cube(4.6) },
      y: { label: "y (horizon radii)", sym: "r", ...cube(4.6) },
    },
    note: "One small clock, nonspinning hole. Lengths are in horizon radii: his kerr takes GM/c² and returns null at or inside 2 GM/c² for spin 0 (orbit-model.js:28), so 8 GM/c² is the GIF's orbit at 4. The stability boundary is found by scanning his kerr(r, 0, 0).stable. One orbit plays in 6 s.",
    series: (get, _p, t) => {
      const O = get<Any>("orbitLab");
      const k = O.kerr(BH_ORBIT, 0, 0, MBH);
      const edge = memo(
        get,
        "g1-isco",
        () => lin(5, 8, 301).find((r) => O.kerr(r, 0, 0, MBH)?.stable) ?? Number.NaN,
      );
      const at: V = k.position(((t % 6) / 6) * k.cycle);
      const R = BH_ORBIT / HORIZON;
      return [
        path2(
          "Event horizon at 1 horizon radius",
          memo(get, "g1-hor", () => circle(1)),
        ),
        path2(`Stability boundary at ${+(edge / HORIZON).toFixed(2)}`, circle(edge / HORIZON)),
        path2(`Example clock orbit at ${+R.toFixed(2)}`, circle(R)),
        pts2("Clock", [[R * at[0], R * at[1]]], { size: 7 }),
      ];
    },
  },
  // 05-clock-perspectives.gif
  {
    id: "two-clocks-same-trip",
    title: "Two clocks after the same trip",
    topics: ["black-hole-clocks"],
    source: { file: "lab/orbit-model.js", lines: [26, 80] },
    calls: "distant seconds × (1 − orbitLab.kerr(8, 0, 0, 1.98847e40).meanLoss)",
    animate: true,
    axes: { x: { label: "", ...cube(2.4) }, y: { label: "", ...cube(2.4) } },
    note: "Each clock ticks normally in its own frame. Left dial: the distant reference clock, far from the black hole. Right dial: the clock carried by the traveler on a circular orbit at 4 horizon radii (8 GM/c²); its elapsed time is the distant time × (1 − meanLoss): 10 s against 7.91 s. One turn of a hand is 10 s, as in the GIF. Ten seconds play in 8 s, then hold.",
    series: (get, _p, t) => {
      const k = get<Any>("orbitLab").kerr(BH_ORBIT, 0, 0, MBH);
      const far = Math.min(10, ((t % 10) / 8) * 10);
      const carried = far * (1 - k.meanLoss);
      const dial = (cx: number, face: string, name: string, tau: number): Series[] => {
        const a = (TAU * tau) / 10;
        return [
          path2(
            face,
            circle(1).map((q) => [q[0] + cx, q[1]]),
          ),
          path2(`${name} ${tau.toFixed(2)} s elapsed on this clock`, [
            [cx, 0],
            [cx + 0.8 * Math.sin(a), 0.8 * Math.cos(a)],
          ]),
        ];
      };
      const ticks = [-DIAL_X, DIAL_X].flatMap((cx) =>
        lin(0, TAU, 13)
          .slice(0, 12)
          .map((a) => [cx + 0.9 * Math.sin(a), 0.9 * Math.cos(a)]),
      );
      return [
        ...dial(-DIAL_X, "Far from the black hole", "Distant reference clock", far),
        ...dial(DIAL_X, "Circular orbit at 4 horizon radii", "Clock carried by the traveler", carried),
        pts2("Dial marks", ticks, { size: 2 }),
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
    note: "His stored run (simulate.py) of the 136:1 ring after a 30 km nudge, in the frame turning with the ring; frames between his 48 per orbit are blended linearly, as his animation.js does. The run ends when two planets touch, at 14.17 orbits. Hollow circles in the GIF are each planet's assigned slot. Planet sizes are enlarged so you can see them. 18 orbits play in 10 s.",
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
    series: (get, _p, t) => nudgeCard(get, "ideal", "Idealized magnetic feedback", t),
  },
  // Not part of magnetic-feedback.gif (the GIF prints only the live number): the spacing error of the same
  // two stored runs over the whole run, used by the archive page's drift chart (pg group).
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
      "held, central: 3600e6 · fieldLab.gravity(c, fieldLab.snapshot(c, 0), x, y, 0), c = {...fieldLab.configuration(6, 0), m: M, primaryMass: 200·M}, M = ringExperiment.latticeMassKg; standing on a planet: his page's readout #clockRatio for #clockProbe = rider6 at #level 6 (orbital-levels.js clockModel)",
    extraScripts: [RING_DATA],
    pages: [OL_PAGE],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(3.7e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(3.7e8) },
      z: { label: "z", unit: "m", ...cube(3.7e8) },
    },
    note: "Temporal drag in microseconds per distant hour. c is his Level 6 ring with his benchmark planet mass M = 7.615e24 kg at his 200:1 center ratio, the model of his orbital-levels page; his three clock spots are defined there for the ring at rest in its starting layout, so the three numbers do not change as the ring turns. Held outside a planet: 10,000 km above planet 1's surface (his fractional lag × 3600e6). On the central mass: on its surface, midway between two planets. Standing on a planet adds the planet's orbital motion, which only his page computes, so that number is read from his page: 3600e6 × the four-digit fraction it prints. Dot sizes are not to scale. One orbit plays in 10 s.",
    series: (get, _p, t) => {
      const L = lab(get);
      const { c, k } = ring200(get);
      const s = L.snapshot(c, (c.count * t) / 10);
      const s0 = memo(get, "g1-ring200-s0", () => L.snapshot(c, 0));
      const polar = (r: number, a: number): V => [r * Math.cos(a), r * Math.sin(a), 0];
      const drag = (q: V) => US_H * L.gravity(c, s0, q[0], q[1], 0);
      const eps = 1 + 1e-7;
      const heldR = c.r + c.bodyRadius + 1e7;
      const coreAt = polar(c.primaryRadius * eps, Math.PI / c.count);
      const rider = level6Readouts(get).rider6?.usPerHour ?? Number.NaN;
      return [
        path(
          "Shared orbit",
          memo(get, "g1-orbit6", () => circle(c.r)),
          { dashed: true },
        ),
        pts(
          "Planet-sized lattices",
          s.bodies.filter((b: Any) => b.type === "planet").map((b: Any) => b.p),
          { size: 7 },
        ),
        pts(
          `Center: ${fmt(k)} planets`,
          s.bodies.filter((b: Any) => b.type !== "planet").map((b: Any) => b.p),
          { size: 16 },
        ),
        pts(`Held outside a planet ${drag(polar(heldR, 0)).toFixed(1)} µs/h`, [polar(heldR, s.angle)], {
          size: 5,
        }),
        pts(`Standing on a planet ${rider.toFixed(1)} µs/h`, [polar(c.r + c.bodyRadius * eps, s.angle)], {
          size: 5,
        }),
        pts(`On the central mass ${drag(coreAt).toFixed(1)} µs/h`, [coreAt], { size: 5 }),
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
      "scene(frame): ringExperiment.smallerCases['ideal'].frames turned by frame.orbit · rotation · 2π, × ringExperiment.radiusKm · 1000; held clock at 2 · ringExperiment.radiusKm · 1000",
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(7.5e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(7.5e8) },
    },
    note: "The ring turns. The clock stays put. The bodies are his stored 18-orbit feedback run of the 136:1 ring turned back into the fixed frame (angle = orbit × rotation × 2π), exactly as his outside-field.js builds it. Frames between his 48 per orbit are blended linearly. 18 orbits play in 12 s.",
    series: (get, _p, t) => {
      const E = get<Any>("ringExperiment");
      const Rm = E.radiusKm * 1000;
      const frame = frameAt(ringRun(get, "ideal"), heldOrbit(t));
      const sc = outsideScene(get, frame);
      const x = HELD_AT * Rm;
      return [
        path2(
          "Ring",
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
        pts2(`Held clock, ${fmt(HELD_AT * E.radiusKm)} km out`, [[x, 0]], { size: 7 }),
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
      "3600e9 · fieldLab.gravity({kind: 'ring'}, scene(frame), 2 · ringExperiment.radiusKm · 1000, 0, 0) − its mean over ringExperiment.smallerCases['ideal'].frames",
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "orbits before now", range: [-1, 0] },
      y: { label: "wobble (ns per distant hour)", sym: "Lam", range: [-1.3, 1.3] },
    },
    note: "Temporal drag of the clock held at twice the ring radius. scene(frame) is his stored feedback run in the fixed frame with masses and radii from ringExperiment; fieldLab.gravity on it gives the same number as lagAt in his outside-field.js. Each point is one stored frame (48 per orbit), so the seven wobbles per orbit are sampled about 7 times each. The wobble is the lag minus its mean over the run. Peak to peak is max − min over all 18 orbits.",
    series: (get, _p, t) => {
      const tr = heldTrace(get, HELD_AT);
      const o = heldOrbit(t);
      const now = heldLag(get, frameAt(ringRun(get, "ideal"), o), HELD_AT);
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
          label: `Temporal drag per distant hour ${(US_H * now).toFixed(3)} µs · Wobble over the last orbit · Peak to peak: about ${(NS_H * (tr.max - tr.min)).toFixed(1)} ns/h · Orbit ${o.toFixed(1)} of 18`,
          x,
          y,
        },
        { kind: "line", label: "Center line", x: [-1, 0], y: [0, 0] },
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
const SPEED = "The loop length differs from the GIF's.";

export const visuals: Visual[] = [
  {
    id: "central-magnet.gif",
    kind: "gif",
    title: "Start with the Core Magnet",
    where: where(210),
    shows:
      "One striped cylinder magnet (the white stripe shows it spinning about its long axis), a pink arrow along its spin axis, a blue arrow along the chamber axis, and the closed loop the tilted spin axis sweeps around the chamber axis. Legend 'Two axes': Spin axis of the magnet, Chamber axis. No numbers, no axes, no controls.",
    live: "A 3D plot in his chamber frame (x, y, z in meters): the chamber axis, the magnet's spin axis from chamberLocal's core part, the loop its tip swept over the last turn, and the magnet as a dot at its position. No readouts, no controls.",
    differences: [
      "The magnet is a dot, not a striped cylinder; the stripe (spin about its own axis) is not drawn.",
      "The two axes are plain lines without arrowheads.",
      "Metric x, y, z axes are shown; the GIF has none.",
      "The sweep is the model's true tip path over the last half second, which is a closed loop only approximately because his chamber frame also turns; the GIF draws one fixed closed loop.",
      "Axis and sweep lengths (0.4 m) are ours; the GIF's lengths are schematic.",
      SPEED,
    ],
    sources: [
      "lab/model.js:43 fieldLab.chamberLocal(t, s, pattern, precessionHz), the part with type 'core' (.n, .p)",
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
      "The Core Magnet at the center and three small cylinder magnets, each on its own orbit loop; the loops turn. Legend 'Starting planes': XY electromagnet, YZ electromagnet, ZX electromagnet. No numbers, no axes, no controls.",
    live: "A 3D plot in his chamber frame (meters): the three magnets from chamberLocal at their positions, each with its recent path and a stub along its long axis, and the Core Magnet as a stub along its axis. Same three names. No readouts, no controls.",
    differences: [
      "Each orbit is the magnet's true trail over the last half second, an open curve; the GIF draws each as a closed ellipse that re-orients.",
      "Magnets are dots with an axis stub, not striped cylinders; their spin is not drawn.",
      "Metric x, y, z axes are shown; the GIF has none.",
      "Sizes in the GIF are schematic; here positions are to his scale and dot sizes are not.",
      SPEED,
    ],
    sources: [
      "lab/model.js:43 fieldLab.chamberLocal(t, 5), parts 7 to 9 (type 'magnet': .p, .n, .plane) and part 6 (core)",
    ],
    plots: ["orbit-magnets-paths"],
    status: "live",
    reason:
      "The GIF's closed loops and the magnets' spin about their own axes are not model outputs; the model's true trail is what is drawn.",
  },
  {
    id: "01-chamber.gif",
    kind: "gif",
    title: "Inside one Time Chamber",
    where: where(229),
    shows:
      "'Ten moving parts': 1 central magnet (pink bar), 3 outer electromagnets (blue bars) and 6 heavy masses (orange balls), with the thin orbit loops of the magnets and the masses turning. Note 'Motion shown schematically.' No numbers beyond the counts, no axes, no controls.",
    live: "A 3D plot in his chamber frame (meters): the ten parts from chamberLocal as dots with the same three legend entries and counts, and each outer part's path over the last half second. No controls.",
    differences: [
      "Orbit loops are the model's true recent trails (open curves), not the GIF's closed schematic loops.",
      "Magnets are dots, not bars; their orientation and the spots that show the masses spinning are not drawn.",
      "Metric x, y, z axes are shown; the GIF has none.",
      "The paths carry legend names of ours (heavy mass pair 1 to 3, electromagnet 1 to 3); the GIF leaves them unnamed.",
      SPEED,
    ],
    sources: ["lab/model.js:43 fieldLab.chamberLocal(t, 5) (10 parts: .type, .p, .pair, .plane)"],
    plots: ["time-chamber-ten-parts"],
    status: "live",
    reason:
      "Body spin (the spots on the masses, the bars' turning) is not returned by chamberLocal and was left out.",
  },
  {
    id: "chamber-network.gif",
    kind: "gif",
    title: "Build a Time Cube",
    where: where(238),
    shows:
      "Left, 'One cube': a turning wireframe cube with a ringed chamber marker at each of its 8 corners, caption 'A chamber at each corner'. Right, 'Six-cube network': six wireframe cubes, one out along each of the six directions from the center, joined by lines through the center, one cube highlighted orange, caption 'One cube on each side of the center'. An arrow leads from left to right. No numbers, no axes, no controls.",
    live: "Two 3D plots in meters: the 8 chamber centers of cubePlacements joined by the cube's 12 edges; and the 48 chamber centers of his six-cube 'research' layout, each cube's edges, and lines from the center to each cube.",
    differences: [
      "His model cube breathes and is 8.4 × 8.4 × 6.3 m at t = 0; the GIF turns a rigid equal-edge cube.",
      "The view does not turn by itself as the GIF's does.",
      "No cube is highlighted in the network.",
      "The network's cubes sit where his placements put them; the GIF's arm lengths are schematic.",
      "Lines from the center end at each cube's center (the mean of its 8 chambers).",
      "Two separate plots; the arrow between the panels is not drawn.",
      "Metric x, y, z axes are shown; the GIF has none.",
      "Cubes carry legend names 'Cube 1' to 'Cube 6', which the GIF does not have.",
    ],
    sources: [
      "lab/model.js:131 fieldLab.cubePlacements(t) (8 corners; uses lab/model.js:127 fieldLab.breathing(t))",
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
      "Left, 'FCC unit cell': a turning cube with 8 white corner sites and 6 blue face-center sites, caption 'Sites at corners and face centers'. Right, 'Layered lattice cutaway': a turning cloud of dots, 'Inner band' and 'Outer band', a circle at the band boundary and a central circle labelled 'Cavity'. Footer: 'A site can hold one chamber or a network of 6 cubes × 8 chambers.' No axes, no controls.",
    live: "One 3D plot in meters for the right panel: his 390 sample sites split into 'Inner band' and 'Outer band', and circles at his cavity radius and his band boundary.",
    differences: [
      "The left panel (FCC unit cell) is not drawn.",
      "The view does not turn by itself.",
      "Metric x, y, z axes are shown; the GIF has none.",
      "'Cavity' is a legend entry, not a label inside the circle.",
      "The dots are his inspectionData sample; whether the GIF's dot cloud is the same sample is not known.",
      "The footer text is not shown.",
    ],
    sources: [`${INSPECTION}:1 inspectionData (.sites, .inner, .boundary)`],
    plots: ["layered-lattice-cutaway"],
    status: "live",
    reason:
      "The left panel's 14-point FCC unit cell has no function or data of its own in his material (no complete conventional cell lies inside his 390-site sample) and was left out; only the cutaway is drawn.",
  },
  {
    id: "temporal-well.gif",
    kind: "gif",
    title: "Moving temporal wells",
    where: where(268),
    shows:
      "'Clock rates in a fixed view': a 3D mesh surface ('Deeper on the surface means more time lost per hour') with two dips that orbit with the two 'Orbiting lattices' on their orbit circle, and two fixed clocks on stems: 'Fixed barycenter' at the center and 'Fixed outer clock' off to one side. Card 'CLOCK LAG, Nanoseconds per distant hour': Fixed barycenter 1,357 ns/h (constant), Fixed outer clock 509 ns/h (lattices in line) to 429 ns/h (broadside). No axes or scales, no controls.",
    live: "A 3D plot: the surface of −clock lag in ns per distant hour over x, y in meters from fieldLab.gravity on his binary, the orbit circle, the two orbiting lattices, and the two fixed clocks on stems with the same two live readouts in their labels (1,357; 509 to 429).",
    differences: [
      "x, y axes in meters and a lag axis in ns/h are shown; the GIF has no axes or scale.",
      "The surface is clipped at 2,500 ns/h, so each dip has a flat floor; the GIF's dips are smooth and shallower (its depth scale is not stated).",
      "The surface extent (±120,000 km by ±80,000 km) is estimated from the frame.",
      "The readouts are in the legend labels, not in a side card.",
      "The orbiting lattices sit at zero lag above their dips, not on the surface.",
      SPEED,
    ],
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
      "Left, 'Clock held in one place': top view with nested contour lines of the lag around the two 'Orbiting lattices' (a peanut shape that turns), a barycenter dot and the 'Fixed clock' to the right. Right, 'Delay relative to a distant clock, Nanoseconds of lag per distant hour': the clock's lag against 'Fraction of a binary orbit' (0, ¼, ½, ¾, 1), y from 420 to 520, two peaks (509) and two troughs (429), the part already traversed drawn brighter, a moving marker with a drop line, and the live value (509, 429, ...) in the corner. No controls.",
    live: "Two plots. Trace: the same lag curve against fraction of a binary orbit, y from 420 to 520 ns per distant hour, the traversed part redrawn solid, the marker with its drop line and the live value in its label. Map: top view in meters of the lag as a color map, with the orbiting lattices, the barycenter and the fixed clock.",
    differences: [
      "The contour lines are drawn as a color map of the same values, colored up to 2,500 ns/h.",
      "The map has x, y axes in meters; the GIF's top view has none. Its extent (±120,000 km) is estimated from the frame.",
      "The x axis of the trace has decimal ticks, not ¼, ½, ¾.",
      "The live value is in the marker's legend label, not in the corner of the panel.",
      "The not-yet-traversed part of the curve is dashed instead of dimmed.",
      SPEED,
    ],
    sources: [GRAVITY, SNAPSHOT, "lab/model.js:210 fieldLab.configuration(5, 0)", BENCH],
    plots: ["well-passes-clock-map", "well-passes-clock-trace"],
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
      "Left, 'Binary gravitational potential': an orange wire mesh with two deep wells that turn, a ball on a stem over each ('Lower on the mesh means deeper potential. Vertical depth represents a value.'). Right, 'Passing gravitational wave': a ring of 8 markers stretched along one axis and squeezed along the other in turn, over a reference circle ('Strain exaggerated for visibility.'). Footer: the height and the shape change are exaggerated. No numbers, no axes, no controls.",
    live: "One 3D plot for the left panel: the surface of −potential, as clock lag in ns per distant hour, over x, y in meters from fieldLab.gravity on his Level 5 binary, with the two bodies and their stems.",
    differences: [
      "The right panel (the stretched and squeezed marker ring) is not drawn.",
      "x, y axes in meters and a depth axis in ns/h are shown; the GIF has no axes and says its depth is exaggerated.",
      "The surface is clipped at 2,500 ns/h, so each well has a flat floor; the GIF's wells come to a point.",
      "The mesh extent (±70,000 km) is estimated from the frame.",
      "Which planet mass the GIF's sheet used cannot be told (it prints no numbers); his native Level 5 configuration is used.",
      SPEED,
    ],
    sources: [GRAVITY, SNAPSHOT, "lab/model.js:210 fieldLab.configuration(5, 0)"],
    plots: ["binary-potential-wells"],
    status: "live",
    reason:
      "The stretched and squeezed marker ring in the right panel is a cartoon that his code does not compute: no function returns marker positions, and drawing it would mean typing the wave pattern ourselves. It was left out. (His fieldLab.radiativeBinary gives only a strain amplitude at a distance, which the GIF does not show.)",
  },
  {
    id: "03-orbital-balance.gif",
    kind: "gif",
    title: "Two different orbits",
    where: where(295),
    shows:
      "Left, 'Time Planet binary, Two spherical-average lattices': two bodies on one orbit circle around a center dot, an arrow from each pointing inward; legend 'Shared barycenter and inward pull'; 'Sideways motion keeps the fall in orbit.' Right, 'Ideal black-hole comparison, One small clock, nonspinning hole': a black disc with an orange rim, a grey circle and a purple orbit with a moving clock; legend 'Event horizon at 1 horizon radius', 'Stability boundary at 3', 'Example clock orbit at 4'. No axes, no controls.",
    live: "Two top-view plots. Binary: the two lattices from fieldLab.snapshot on their shared orbit (meters), the barycenter and an inward arrow on each. Black hole: circles at 1, 3 and 4 horizon radii with the GIF's three legend lines, and the clock at orbitLab.kerr(8, 0, 0).position.",
    differences: [
      "Both plots are seen face-on; the GIF tilts the orbits into ellipses.",
      "Axes are shown (meters; horizon radii); the GIF has none.",
      "The hole is a circle outline, not a filled disc.",
      "'Shared barycenter' and 'Inward pull' are two legend entries, not one.",
      "The inward arrows have a fixed drawn length of 10,000 km.",
      SPEED,
    ],
    sources: [
      SNAPSHOT,
      "lab/model.js:210 fieldLab.configuration(5, 0) (.r)",
      "lab/orbit-model.js:26 orbitLab.kerr(radius, spin, inclination, mass) (.position, .cycle, .stable)",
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
      "Two clock dials with 12 marks and one hand each: 'Distant reference clock, Far from the black hole' and 'Clock carried by the traveler, Circular orbit at 4 horizon radii', each with 'x.xx s elapsed on this clock' (0.00 and 0.00, 2.58 and 2.04, 5.17 and 4.09, 7.75 and 6.13, ending at 10 s and 7.91 s). One turn of a hand is 10 s. 'Each clock ticks normally in its own frame.' No controls.",
    live: "One plot with the two dials side by side: face, 12 marks and a hand each, one turn per 10 s, and the same two 'x.xx s elapsed on this clock' readouts in the hands' labels; the traveler's time is the distant time × (1 − kerr(8, 0, 0).meanLoss).",
    differences: [
      "Both dials share one plot with blank x, y axes; the GIF has two cards and no axes.",
      "The readouts and the two subtitles are legend entries, not text under and over each dial.",
      "The dial marks are dots, not short strokes; the hands have no tail or hub.",
      "Ten seconds play in 8 s and then hold for 2 s; the GIF's timing differs.",
    ],
    sources: ["lab/orbit-model.js:26 orbitLab.kerr(8, 0, 0, mass).meanLoss (0.20943)"],
    plots: ["two-clocks-same-trip"],
    status: "live",
  },
  {
    id: "magnetic-feedback.gif",
    kind: "gif",
    title: "The seven-planet ring after a nudge",
    where: where(324),
    shows:
      "Two cards, each a ring of seven planets around a central body, joined by links, over a dashed ring circle and hollow circles at each planet's assigned slot: 'Gravity alone, Jupiter-scale magnets follow the same path' and 'Idealized magnetic feedback, Magnets ~3,000× Jupiter's at each link'. Under each: 'Spacing error' (0.01%, 0.78%, 4.52%, 52%, 95% for gravity; 0.01%, 0.68%, 1.04%, 1.72% for feedback) and 'Orbits' (0.00 up to about 18); the gravity card ends with 'Two planets touch at 14.17 orbits'. 'Both views start with the same 30 km offset. Planet sizes are enlarged.' No axes, no controls.",
    live: "Two plots in ring radii, in the frame turning with the ring: the seven planets and central body of his stored run, links between neighbors, the dashed ring and the assigned slots, with 'Spacing error x% · Orbits y' (and 'Two planets touch at 14.17 orbits' at the end of the gravity run) in the planets' label.",
    differences: [
      "x, y axes in ring radii are shown; the GIF has none.",
      "The readouts are in a legend label, not under the card.",
      "The cards' subtitles are in the plot notes, not on the plot.",
      "Between his stored frames (48 per orbit) the spacing error is blended linearly, so a printed value can differ from the GIF's in the last digit.",
      "18 orbits play in 10 s; the GIF's timing differs.",
    ],
    sources: [
      `${RING_DATA}:1 ringExperiment.smallerCases ('gravity', 'ideal': frames[].positions, .errorPct, .orbit; .summary.endOrbits, .contact), .nominal`,
      "research-archive/temporal-field-tests/magnetic-lattice/simulate.py:175 run() (wrote the data)",
    ],
    plots: ["ring-nudge-gravity-alone", "ring-nudge-magnetic-feedback"],
    status: "live",
  },
  {
    id: "level-6-ring.gif",
    kind: "gif",
    title: "One Time Ring, seven planets",
    where: where(335),
    shows:
      "Left, 'Seven-planet ring, Center: 200 planets, about 0.8 of Jupiter': a tilted dashed orbit with seven 'Planet-sized lattices' turning around an orange center, and three clock spots highlighted in turn: one held just outside a planet, one on that planet, one fixed on the central mass. Right, 'TEMPORAL DRAG, Microseconds per distant hour': Held outside a planet 14.4 µs/h, Standing on a planet 24.0 µs/h, On the central mass 68.3 µs/h (constant). Footer: 'After a 300 km nudge the spacing wobbled by 3.4% and never grew over 36 orbits.' No axes, no controls.",
    live: "A 3D plot in meters: the dashed shared orbit, the seven planet-sized lattices turning around the center ('Center: 200 planets'), and the three clock spots with the same three readouts in their labels (14.4, 24.0, 68.3 µs/h).",
    differences: [
      "x, y, z axes in meters are shown; the GIF has none.",
      "The three readouts are in legend labels, not a side card, and the spots are not highlighted in turn.",
      "'about 0.8 of Jupiter' is not shown (no Jupiter mass in the code this plot calls).",
      "The footer about the 300 km nudge is not shown.",
      "'Standing on a planet' is his page's four-digit readout (23.95) rather than a full-precision value; it prints as 24.0 either way.",
      SPEED,
    ],
    sources: [
      GRAVITY,
      SNAPSHOT,
      "lab/model.js:212 fieldLab.configuration(6, 0) (Level 6 ring)",
      `${OL_PAGE} #clockProbe / #clockRatio (his readout of rider6; assets/sim/orbital-levels.js:162 clockModel(), private)`,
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
      "Left, 'Seen from outside, The ring turns. The clock stays put.': top view of 'Seven planet-sized lattices' turning on a dashed ring around the 'Central mass, 136 lattices', and a dashed line out to the 'Held clock, 600,000 km out'. Right, 'TEMPORAL DRAG, Per distant hour': 4.870 µs (4.869 at times), a strip 'Wobble over the last orbit' between dotted '+1 ns' and '−1 ns' lines with 7 cycles per orbit, 'Peak to peak: about 2.1 ns/h', 'Orbit x of 18'. No axes, no controls.",
    live: "Two plots. Top view in meters: the seven lattices and the central mass of his stored feedback run in the fixed frame, the dashed ring, and the dashed line to the held clock 600,000 km out. Strip: the held clock's lag minus its mean over the last orbit, in ns per distant hour, between +1 ns and −1 ns lines, with the live temporal drag (4.870 µs), peak to peak (2.1 ns/h) and 'Orbit x of 18' in its label.",
    differences: [
      "Axes are shown on both plots (meters; orbits before now and ns/h); the GIF has none.",
      "The readouts are in the strip's legend label, not laid out as a card.",
      "The strip is his 48 stored frames per orbit joined by straight lines, so it is more angular than the GIF's smooth curve.",
      "The strip is centered on the mean lag of the whole run; how the GIF centers its strip is not stated.",
      "18 orbits play in 12 s; the GIF's timing differs.",
    ],
    sources: [
      GRAVITY,
      `${RING_DATA}:1 ringExperiment.smallerCases 'ideal' (18-orbit feedback run), .radiusKm, .latticeMassKg, .centralMassRatio`,
      "research-archive/temporal-field-tests/magnetic-lattice/outside-field.js:20 ringViews / :51 lagAt (his page's version of the same sum)",
    ],
    plots: ["held-clock-outside-ring", "held-clock-wobble"],
    status: "live",
  },
];
