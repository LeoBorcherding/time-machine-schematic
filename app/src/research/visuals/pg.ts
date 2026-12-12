// Group pg: the demos of his archive pages (orbital-levels test copy, interplanetary lattice, magnetic
// lattice, clocks outside the lattice, Temporal Field Lab, level-8 lab, orbit lab). Archive pages run
// unmodified and are read through `get("page:<path>")`; everything else is his lab globals and data.
import type { Series } from "@/plot/contract";
import { type Any, type LabGetter, lin, log, memo, type PageEval, type PlotDef } from "../plot-def";
import * as g1 from "./g1";
import * as g2 from "./g2";
import * as g3 from "./g3";
import * as g4 from "./g4";
import * as tka from "./tka";
import * as tkb from "./tkb";
import type { Visual } from "./types";

const TFT = "research-archive/temporal-field-tests";
const OL_DIR = `${TFT}/orbital-levels`;
export const OL = `${OL_DIR}/time_machine.html`;
const ML_DIR = `${TFT}/magnetic-lattice`;
export const ML = `${ML_DIR}/index.html`;
export const OF = `${ML_DIR}/outside-field.html`;
const I3D_DIR = `${ML_DIR}/interplanetary-3d`;
export const I3D = `${I3D_DIR}/index.html`;
const TFL_DIR = `${TFT}/temporal-field-lab`;
export const TFL = `${TFL_DIR}/index.html`;
export const L8 = `${TFL_DIR}/level-8.html`;
export const ORB = `${TFL_DIR}/orbits.html`;
// assets/sim/lattice-data.js is byte-identical to interplanetary-3d/lattice-data.js; the assets path is
// the one the other groups load, and a second copy would redeclare `const latticeTest`.
const LATTICE = "assets/sim/lattice-data.js";
const RING_DATA = `${ML_DIR}/simulation-data.js`;
const L8_CHECKS = `${TFL_DIR}/level8-checks.js`;

type P3 = number[];
const col = (P: P3[], k: number) => P.map((p) => p[k] ?? 0);
const pts = (label: string, P: P3[], size?: number, extra: Partial<Series> = {}): Series =>
  ({
    kind: "points",
    label,
    x: col(P, 0),
    y: col(P, 1),
    ...(P[0] && P[0].length > 2 ? { z: col(P, 2) } : {}),
    ...(size ? { size } : {}),
    ...extra,
  }) as Series;
const path = (label: string, P: P3[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "line",
    label,
    x: col(P, 0),
    y: col(P, 1),
    ...(P[0] && P[0].length > 2 ? { z: col(P, 2) } : {}),
    ...extra,
  }) as Series;
const xy = (label: string, x: number[], y: number[], extra: Partial<Series> = {}): Series =>
  ({ kind: "line", label, x, y, ...extra }) as Series;
const dots = (label: string, x: number[], y: number[], size = 6, extra: Partial<Series> = {}): Series =>
  ({ kind: "points", label, x, y, size, ...extra }) as Series;
const scaled = (P: P3[], k: number) => P.map((p) => p.map((v) => v * k));
const sig = (v: number, n = 4) => {
  if (!Number.isFinite(v)) return "n/a";
  const a = Math.abs(v);
  return a !== 0 && (a >= 1e7 || a < 1e-4) ? v.toExponential(n - 1) : Number(v.toPrecision(n)).toString();
};
const pick = <T>(list: readonly T[], i: number): T =>
  list[Math.max(0, Math.min(list.length - 1, Math.round(i)))] as T;
const loop = (t: number, seconds: number) => (t / seconds) % 1;

/** One polyline that covers every edge by walking out and back along real edges only. */
function wire(sites: P3[], edges: number[][]): P3[] {
  const next = new Map<number, { to: number; id: number }[]>();
  edges.forEach(([a, b], id) => {
    if (a === undefined || b === undefined) return;
    next.set(a, [...(next.get(a) ?? []), { to: b, id }]);
    next.set(b, [...(next.get(b) ?? []), { to: a, id }]);
  });
  const used = new Set<number>();
  const seen = new Set<number>();
  const out: P3[] = [];
  const walk = (k: number) => {
    seen.add(k);
    for (const e of next.get(k) ?? []) {
      if (used.has(e.id)) continue;
      used.add(e.id);
      out.push(sites[e.to] as P3);
      if (!seen.has(e.to)) walk(e.to);
      out.push(sites[k] as P3);
    }
  };
  const start = [...next.keys()][0];
  if (start !== undefined) {
    out.push(sites[start] as P3);
    walk(start);
  }
  return out;
}

/**
 * Runs `body` (a function body with the JSON argument `a`) in one of his pages and copies the result
 * out as JSON, so no object of his realm is kept. The body only calls his functions and reads his data.
 */
export function inPage<T>(get: LabGetter, page: string, body: string, arg: unknown = null): T {
  const P = get<PageEval>(`page:${page}`);
  return JSON.parse(P<string>(`JSON.stringify((a=>{${body}})(${JSON.stringify(arg)}))`)) as T;
}

// ---------------------------------------------------------------------------------------------------
// 1. orbital-levels/time_machine.html
// ---------------------------------------------------------------------------------------------------
const PATTERNS = ["fixed", "sync", "alternating", "traveling"] as const;
const patternParam = {
  id: "pattern",
  label: "pattern (0 fixed, 1 sync, 2 alternating, 3 traveling)",
  min: 0,
  max: 3,
  step: 1,
  value: 3,
};
const levelParam = {
  id: "level",
  label: "level (1 chamber, 2 cube, 3 network)",
  min: 1,
  max: 3,
  step: 1,
  value: 1,
};

/** Phases for his chamber functions: every motion key at `t` (all ticked) or at 0 (his opening state). */
const PHASES = "Object.fromEntries(Object.keys(motions).map(k=>[k,a.motion?a.t:0]))";

interface Network {
  g: P3[];
  o: P3[];
  c: P3[];
  central: number;
  text: string;
  n: number;
}
export const olNetwork = (get: LabGetter, level: number, pattern: string, motion: number, t: number) =>
  inPage<Network>(
    get,
    OL,
    `const ph=${PHASES};
     const ch=chamberInstances(a.level,ph);
     const s=ch.flatMap((c,i)=>worldSolids(c,i,a.pattern,ph));
     const calc=liveCalc(a.level,ph,orbitState(a.level,ph,0),s);
     const by=k=>s.filter(o=>o.type===k).map(o=>o.p);
     return {g:by('gravity'),o:by('outer'),c:by('central'),central:calc.central,text:delayFormat(calc.central),n:ch.length};`,
    { level, pattern, motion, t },
  );

interface OrbitDelay {
  x: number[];
  total: number[];
  grav: number[];
  motion: number[];
  speed: number;
  mean: number;
  text: string[];
}
/** His orbiting test clock, sampled over his 0..20 s time range; the two probe motions are ticked through his own updateMotionRate. */
export const olOrbitDelay = (get: LabGetter, p: Any) =>
  inPage<OrbitDelay>(
    get,
    OL,
    `const hz=$('orbitHz'),mass=$('chamberMass'),keys=['probeOrbit','probeWobble'];
     const keep=[hz.value,mass.value,...keys.map(k=>({...motions[k]})),...keys.map(k=>motions[k].input.checked)];
     hz.value=a.orbitHz;mass.value=a.chamberMass;
     try{
       for(const k of keys){motions[k].input.checked=!!a[k];updateMotionRate(k,motions[k]);}
       const ph=motionTimes(0),pattern=$('pattern').value;
       const s=chamberInstances(a.level,ph).flatMap((c,i)=>worldSolids(c,i,pattern,ph));
       const out={x:[],total:[],grav:[],motion:[]};let last;
       for(let k=0;k<=80;k++){const x=20*k/80;last=liveCalc(a.level,ph,orbitState(a.level,ph,x),s);
         out.x.push(x);out.total.push(last.total);out.grav.push(last.grav);out.motion.push(last.motion);}
       const first=liveCalc(a.level,ph,orbitState(a.level,ph,0),s);
       return {...out,speed:first.speed,mean:first.mean,text:[delayFormat(first.total),delayFormat(first.grav),delayFormat(first.motion)]};
     }finally{hz.value=keep[0];mass.value=keep[1];keys.forEach((k,i)=>{Object.assign(motions[k],keep[2+i]);motions[k].input.checked=keep[4+i];});}`,
    p,
  );

const LATTICE_SETTINGS =
  "{module:latticeModules.chamber,pitch:a.pitch,radius:1000*a.radius,cavity:a.cavity/100,unitMass:latticeModules.chamber.mass,layerRatio:a.layerRatio,altitude:1000*a.altitude,circular:true,setSpeed:8000}";
interface LatticeProfile {
  r: number[];
  lag: number[];
  centerDelay: number | null;
  count: number;
  mass: number;
  inner: number;
  boundary: number;
  radius: number;
  orbitRadius: number;
  orbit: { total: number; gravity: number; motion: number; speed: number } | null;
}
export const olLattice = (get: LabGetter, p: Any) =>
  inPage<LatticeProfile>(
    get,
    OL,
    `const s=latticeState(${LATTICE_SETTINGS});const r=[],lag=[];
     for(let i=0;i<=150;i++){const x=1.5*s.radius*i/150;r.push(x);lag.push(3600*latticePotential(s,x));}
     return {r,lag,centerDelay:s.centerDelay,count:s.count,mass:s.mass,inner:s.inner,boundary:s.boundary,radius:s.radius,
       orbitRadius:s.orbitRadius,orbit:s.orbit&&{total:s.orbit.total,gravity:s.orbit.gravity,motion:s.orbit.motion,speed:s.orbit.speed}};`,
    p,
  );

const GAP_CASES = ["baseline", "candidate", "wide"] as const;
interface GapSummary {
  gravity: number;
  motion: number;
  rate: number;
  rms: number;
  gap: number;
  nearest: number;
  path: P3[];
  satellitePath: P3[];
  label: string;
}
const olGap = (get: LabGetter, key: string) =>
  memo(get, `pg-ol-gap-${key}`, () =>
    inPage<GapSummary>(
      get,
      OL,
      `const r=gapComparison()[a];
       return {gravity:r.gravity,motion:r.motion,rate:r.rate,rms:r.rms,gap:r.gap,nearest:r.nearest,path:r.path,
         satellitePath:r.satellitePath,label:gapConfigurations[a].label};`,
      key,
    ),
  );
const olGapTrace = (get: LabGetter, key: string) =>
  memo(get, `pg-ol-gap-trace-${key}`, () =>
    inPage<{ t: number[]; gravity: number[]; speed: number[] }>(
      get,
      OL,
      `const t=[],gravity=[],speed=[];
       for(let i=0;i<=400;i++){const x=10*i/400,f=gapSnapshot(gapConfigurations[a],x);t.push(x);gravity.push(f.gravity);speed.push(f.speed);}
       return {t,gravity,speed};`,
      key,
    ),
  );

interface MutualOrbit {
  valid: boolean;
  period: number | null;
  centerDelay: number | null;
  d: number;
  bodies: { name: string; radius: number; speed: number; clockLoss: number }[];
  positions: P3[];
  probe: { p: P3; path: P3[]; total: number; gravity: number; motion: number; speed: number } | null;
}
const MUTUAL_SETTINGS =
  "{triangle:!!a.triangle,massFactors:a.triangle?[1,a.massB,a.massC]:[1,a.massB],separation:1000*a.separation}";
export const olMutual = (get: LabGetter, p: Any, phase: number) =>
  inPage<MutualOrbit>(
    get,
    OL,
    `const g=gravityOrbitState(latticeState(),${MUTUAL_SETTINGS});
     const pr=gravityProbeState(g,a.phase);
     return {valid:g.valid,period:g.period,centerDelay:g.centerDelay,d:g.d,
       bodies:g.bodies.map(b=>({name:b.name,radius:b.radius,speed:b.speed,clockLoss:b.clockLoss})),
       positions:gravityOrbitPositions(g,a.phase),
       probe:pr&&{p:pr.p,path:pr.path,total:pr.total,gravity:pr.gravity,motion:pr.motion,speed:pr.speed}};`,
    { ...p, phase },
  );

export interface RingProbe {
  id: string;
  label: string;
  /** his #clockRatio text, "1 − 4.005×10⁻⁹" */
  ratio: string;
  /** his #clockRate text */
  rate: string;
  year: string;
  /** seconds behind per distant hour: 3600 × the number printed in `ratio` */
  lagPerHour: number;
}
const SUPERSCRIPT = "⁻⁰¹²³⁴⁵⁶⁷⁸⁹";
/** The number in his `scientific()` readout "1 − m×10ᵉ" (clock-compare.js:19). */
export function ratioValue(text: string): number {
  const m = /([0-9.]+)×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(text);
  if (!m) return Number.NaN;
  const exponent = [...(m[2] ?? "")].map((c) => "-0123456789"[SUPERSCRIPT.indexOf(c)]).join("");
  return Number(`${m[1]}e${exponent}`);
}
/**
 * Levels 6 and 7 keep their model inside orbital-levels.js, so the numbers are read from his own
 * readouts: each probe is chosen in his #clockProbe menu, he draws, and his text is copied out.
 */
export const olRingProbes = (get: LabGetter) =>
  memo(get, "pg-ol-ring-probes", () => {
    const raw = inPage<Record<string, { facts: string[]; probes: Omit<RingProbe, "lagPerHour">[] }>>(
      get,
      OL,
      `const lv=$('level'),sel=$('clockProbe'),prev=lv.value,out={};
       for(const L of [6,7]){
         lv.value=String(L);orbitalLevels.switchLevel(L);orbitalLevels.draw(L);
         const ids=[...sel.options].map(o=>o.value);
         out[L]={facts:[...$('orbitHierarchyFacts').children].map(c=>c.textContent),probes:ids.map(id=>{
           sel.value=id;orbitalLevels.draw(L);
           return {id,label:sel.selectedOptions[0].text,ratio:$('clockRatio').textContent,rate:$('clockRate').textContent,year:$('clockYear').textContent};})};
         sel.value=ids[0];orbitalLevels.draw(L);
       }
       lv.value=prev;lv.onchange();
       return out;`,
    );
    return Object.fromEntries(
      Object.entries(raw).map(([level, v]) => [
        level,
        { facts: v.facts, probes: v.probes.map((q) => ({ ...q, lagPerHour: 3600 * ratioValue(q.ratio) })) },
      ]),
    ) as Record<string, { facts: string[]; probes: RingProbe[] }>;
  });

/** The lag rate his clock-comparison widget is handed at each level's opening state (s per distant hour). */
export function olClockRate(get: LabGetter, level: number): { label: string; lagPerHour: number } {
  if (level >= 6) {
    const probe = olRingProbes(get)[String(level)]?.probes[0];
    return { label: probe?.label ?? "", lagPerHour: probe?.lagPerHour ?? Number.NaN };
  }
  return memo(get, `pg-ol-clock-rate-${level}`, () =>
    inPage<{ label: string; lagPerHour: number }>(
      get,
      OL,
      `if(a===4)return {label:'Lattice center clock',lagPerHour:latticeState().centerDelay};
       if(a===5)return {label:'Free-falling probe clock',lagPerHour:gravityProbeState(gravityOrbitState(),0).total};
       const ph=motionTimes(0),s=chamberInstances(a,ph).flatMap((c,i)=>worldSolids(c,i,$('pattern').value,ph));
       return {label:'Orbiting test clock',lagPerHour:liveCalc(a,ph,orbitState(a,ph,0),s).total};`,
      level,
    ),
  );
}

const olDefs: PlotDef[] = [
  {
    id: "ol-chamber-network",
    title: "Nested chamber component & wave lab · one chamber, 8-chamber cube, full network",
    topics: ["time-chamber", "time-cube"],
    source: { file: OL, lines: [1032, 1059] },
    calls:
      "chamberInstances(level, phases).flatMap((ch, i) => worldSolids(ch, i, pattern, phases)); liveCalc(level, phases, orbitState(level, phases), solids).central; phases = every motion key at time (motion 1) or 0 (motion 0)",
    pages: [OL],
    dims: 3,
    animate: true,
    params: [
      levelParam,
      patternParam,
      {
        id: "motion",
        label: "motion (0 none ticked: his opening state, 1 every motion ticked)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
    ],
    axes: { x: { label: "x", unit: "m" }, y: { label: "y", unit: "m" }, z: { label: "z", unit: "m" } },
    note: "Time runs at his default playback speed (0.05 simulated s per second). With no motion ticked (motion 0, his opening state) nothing moves and the centre reads 13.415, 14.174 and 40.316 as/h for levels 1 to 3.",
    series: (get, p, t) => {
      const r = olNetwork(
        get,
        Math.round(p.level),
        pick(PATTERNS, p.pattern),
        Math.round(p.motion),
        0.05 * t,
      );
      return [
        pts(`Mass spheres (${r.g.length}) in ${r.n} chamber${r.n > 1 ? "s" : ""}`, r.g, 4),
        pts(`Outer magnets (${r.o.length})`, r.o, 3),
        pts(`Central magnets · centre clock ${r.text}`, r.c, 3),
      ];
    },
  },
  {
    id: "ol-orbit-delay",
    title: "Orbiting critical temporal distortion point",
    topics: ["time-cube"],
    source: { file: OL, lines: [670, 707] },
    calls:
      "liveCalc(level, phases, orbitState(level, phases, time), solids).{total, grav, motion} with #orbitHz = orbitHz, #chamberMass = chamberMass and his probe motions 'Travel along orbit' (probeOrbit) and 'Vertical wobble' (probeWobble) ticked or not",
    pages: [OL],
    params: [
      levelParam,
      {
        id: "orbitHz",
        sym: "f",
        label: "orbit frequency (Hz)",
        min: 0,
        max: 50,
        step: 0.000001,
        value: 0.05,
      },
      {
        id: "chamberMass",
        label: "chamber mass (kg)",
        min: 1000,
        max: 505000000,
        step: 1000,
        value: 5050000,
      },
      {
        id: "probeOrbit",
        label: "travel along orbit (0 off: his opening state, 1 on)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
      { id: "probeWobble", label: "vertical wobble (0 off, 1 on)", min: 0, max: 1, step: 1, value: 0 },
    ],
    axes: {
      x: { label: "simulation time", sym: "t", unit: "s", range: [0, 20] },
      y: { label: "clock delay per hour", sym: "Lam", unit: "s/h", scale: "log" },
    },
    note: "His inputs are set for the call and put back afterwards. With the probe motions unticked (his opening state) the motion term is 0 and has no line on the log axis.",
    series: (get, p) => {
      const r = olOrbitDelay(get, { ...p, level: Math.round(p.level) });
      const positive = (y: number[]) => r.x.map((x, i) => [x, y[i] ?? 0]).filter((q) => (q[1] ?? 0) > 0);
      return (
        [
          [`Combined delay ${r.text[0]} · speed ${r.speed.toFixed(4)} m/s`, r.total, { sym: "Lam" }],
          [`Gravity ${r.text[1]}`, r.grav, {}],
          [`Motion ${r.text[2]}`, r.motion, { dashed: true }],
        ] as [string, number[], Partial<Series>][]
      ).flatMap(([label, y, extra]) => {
        const P = positive(y);
        return P.length ? [path(label, P, extra)] : [];
      });
    },
  },
  {
    id: "ol-lattice-potential",
    title: "Layered chamber lattice · clock lag from the centre outward",
    topics: ["time-planet"],
    source: { file: OL, lines: [505, 537] },
    calls:
      "state = latticeState({module: latticeModules.chamber, pitch, radius: 1000·radius, cavity: cavity/100, unitMass: latticeModules.chamber.mass, layerRatio, altitude: 1000·altitude, circular: true}); 3600·latticePotential(state, r); state.centerDelay; state.orbit.total",
    pages: [OL],
    params: [
      { id: "pitch", label: "site spacing (m)", min: 5, max: 100, step: 0.5, value: 10 },
      {
        id: "radius",
        sym: "r",
        label: "outer radius (km)",
        min: 1000,
        max: 20000,
        step: 0.0001,
        value: 6371.0084,
      },
      { id: "cavity", label: "cavity radius (% of outer)", min: 0, max: 99, step: 1, value: 25 },
      { id: "layerRatio", label: "outer / inner layer density", min: 0.01, max: 100, step: 0.01, value: 0.6 },
      { id: "altitude", label: "outer clock altitude (km)", min: 0.01, max: 5000, step: 0.01, value: 300 },
    ],
    axes: {
      x: { label: "radius", sym: "r", unit: "km" },
      y: { label: "clock lag per hour", sym: "Lam", unit: "µs/h" },
    },
    note: "µs/h is his s/h × 1e6. Sliders cover part of his unbounded input ranges.",
    series: (get, p) => {
      const s = olLattice(get, p);
      const out: Series[] = [
        xy(
          `Held clock at radius r · ${sig(s.count)} sites, ${sig(s.mass)} kg`,
          s.r.map((v) => v / 1000),
          s.lag.map((v) => v * 1e6),
          { sym: "Lam" },
        ),
        dots(
          "Cavity wall, layer boundary, outer surface",
          [s.inner, s.boundary, s.radius].map((v) => v / 1000),
          [s.inner, s.boundary, s.radius].map((v) => {
            const i = Math.min(150, Math.round((150 * v) / (1.5 * s.radius)));
            return (s.lag[i] ?? 0) * 1e6;
          }),
          5,
        ),
      ];
      if (s.centerDelay !== null)
        out.push({
          kind: "hline",
          label: `Lattice centre ${sig(s.centerDelay * 1e6, 5)} µs/h`,
          y: s.centerDelay * 1e6,
        });
      if (s.orbit)
        out.push(
          dots(
            `Outer moving clock ${sig(s.orbit.total * 1e6, 5)} µs/h at ${sig(s.orbit.speed / 1000, 5)} km/s`,
            [s.orbitRadius / 1000],
            [s.orbit.total * 1e6],
            7,
          ),
        );
      return out;
    },
  },
  {
    id: "ol-outer-gap-scene",
    title: "Prograde circumbinary gap · two large chambers, a satellite and the gap clock",
    topics: ["time-cube"],
    source: { file: OL, lines: [1061, 1125] },
    calls:
      "gapSnapshot(gapConfigurations[outerCase], time).{chambers, solids, probe}; gapComparison()[outerCase].{path, satellitePath, gravity, motion, gap}",
    pages: [OL],
    dims: 3,
    animate: true,
    params: [
      {
        id: "outerCase",
        label: "case (0 archived midpoint, 1 tighter orbit, 2 wide orbit)",
        min: 0,
        max: 2,
        step: 1,
        value: 1,
      },
    ],
    axes: { x: { label: "x", unit: "m" }, y: { label: "y", unit: "m" }, z: { label: "z", unit: "m" } },
    note: "Plays 0.1 simulated s per second through his 10 s test window.",
    series: (get, p, t) => {
      const key = pick(GAP_CASES, p.outerCase);
      const sum = olGap(get, key);
      const f = inPage<{ centers: P3[]; g: P3[]; m: P3[]; probe: P3; gravity: number; speed: number }>(
        get,
        OL,
        `const f=gapSnapshot(gapConfigurations[a.key],a.t);
         return {centers:f.chambers.map(c=>c.c),g:f.solids.filter(o=>o.type==='gravity').map(o=>o.p),
           m:f.solids.filter(o=>o.type!=='gravity').map(o=>o.p),probe:f.probe,gravity:f.gravity,speed:f.speed};`,
        { key, t: (0.1 * t) % 10 },
      );
      return [
        pts(`${sum.label}: chamber centres, closest gap ${sig(sum.gap)} m`, f.centers, 8),
        pts("Mass spheres", f.g, 3),
        pts("Magnets", f.m, 2),
        pts(
          `Gap clock · gravity ${f.gravity.toExponential(3)} s/h, speed ${sig(f.speed)} m/s`,
          [f.probe],
          6,
          {
            sym: "Lam",
          },
        ),
        path("Gap clock path (first 2 s)", sum.path),
        path("Satellite path (first 2 s)", sum.satellitePath, { dashed: true }),
      ];
    },
  },
  {
    id: "ol-outer-gap-gravity",
    title: "Prograde circumbinary gap · gravity delay of the gap clock over the test window",
    topics: ["time-cube"],
    source: { file: OL, lines: [1099, 1125] },
    calls:
      "gapSnapshot(gapConfigurations[outerCase], time).gravity for time 0..10 s; gapComparison()[outerCase].{gravity, motion, rate}",
    pages: [OL],
    params: [
      {
        id: "outerCase",
        label: "case (0 archived midpoint, 1 tighter orbit, 2 wide orbit)",
        min: 0,
        max: 2,
        step: 1,
        value: 1,
      },
    ],
    axes: {
      x: { label: "time in his test window", sym: "t", unit: "s", range: [0, 10] },
      y: { label: "gravity delay per hour", sym: "Lam", unit: "1e-21 s/h" },
    },
    note: "The y axis is his s/h × 1e21.",
    series: (get, p) => {
      const key = pick(GAP_CASES, p.outerCase);
      const sum = olGap(get, key);
      const tr = olGapTrace(get, key);
      return [
        xy(
          `${sum.label} · motion ${sig(sum.motion * 1e9, 5)} ns/h at ${sig(sum.rate)}× rate`,
          tr.t,
          tr.gravity.map((v) => v * 1e21),
          { sym: "Lam" },
        ),
        { kind: "hline", label: `Mean over the window ${sig(sum.gravity * 1e21, 5)}`, y: sum.gravity * 1e21 },
      ];
    },
  },
  {
    id: "ol-hollow-shell-loss",
    title: "Ideal hollow shell · centre clock loss against shell mass",
    topics: ["time-planet"],
    source: { file: OL, lines: [465, 475] },
    calls:
      "shellAt(1000·planetRadius, mass).{loss, pressureRatio}; his shell at shellMass·earthMass; target line at shellTarget/100",
    pages: [OL],
    params: [
      {
        id: "planetRadius",
        sym: "r",
        label: "shell radius (km)",
        min: 1000,
        max: 100000,
        step: 0.0001,
        value: 6371.0084,
      },
      { id: "shellMass", label: "shell mass (Earth masses)", min: 0.01, max: 1000, step: 0.01, value: 1 },
      { id: "shellTarget", label: "target centre clock loss (%)", min: 0, max: 100, step: 1, value: 10 },
    ],
    axes: {
      x: { label: "shell mass", unit: "kg", scale: "log" },
      y: { label: "fraction of the distant rate", scale: "log" },
    },
    series: (get, p) => {
      const masses = log(1e22, 1e34, 121);
      const rows = inPage<{ loss: number | null; pressureRatio: number | null }[]>(
        get,
        OL,
        "return a.m.map(m=>{const s=shellAt(1000*a.r,m);return {loss:s.loss,pressureRatio:s.pressureRatio};});",
        { r: p.planetRadius, m: masses },
      );
      const own = inPage<{ mass: number; loss: number | null; text: string }>(
        get,
        OL,
        "const s=shellAt(1000*a.r,a.k*earthMass);return {mass:s.mass,loss:s.loss,text:delayFormat(3600*s.loss)};",
        { r: p.planetRadius, k: p.shellMass },
      );
      const keep = (k: "loss" | "pressureRatio") =>
        masses
          .map((m, i) => [m, rows[i]?.[k] ?? Number.NaN])
          .filter((q) => Number.isFinite(q[1]) && (q[1] ?? 0) > 0);
      const out: Series[] = [
        path("Centre clock loss 1 − lapse", keep("loss"), { sym: "Lam" }),
        path("Shell pressure ratio", keep("pressureRatio"), { dashed: true }),
      ];
      if (own.loss !== null && own.loss > 0)
        out.push(
          dots(
            `Shell of ${sig(p.shellMass)} Earth masses: centre clock ${own.text}`,
            [own.mass],
            [own.loss],
            7,
          ),
        );
      if (p.shellTarget > 0)
        out.push({ kind: "hline", label: `Target ${sig(p.shellTarget)}%`, y: p.shellTarget / 100 });
      return out;
    },
  },
  {
    id: "ol-mutual-orbit",
    title: "Level 5 · Mutual gravitational orbits and the free-falling outer clock",
    topics: ["time-pair"],
    source: { file: OL, lines: [544, 584] },
    calls:
      "g = gravityOrbitState(latticeState(), {triangle, massFactors: [1, massB, massC], separation: 1000·separation}); gravityOrbitPositions(g, phase); gravityProbeState(g, phase).{p, path, total}",
    pages: [OL],
    animate: true,
    params: [
      { id: "triangle", label: "shape (0 binary, 1 triangle)", min: 0, max: 1, step: 1, value: 0 },
      { id: "separation", label: "separation (km)", min: 20000, max: 300000, step: 1000, value: 60000 },
      { id: "massB", label: "mass of B (× lattice A)", min: 0.001, max: 1000, step: 0.001, value: 1 },
      {
        id: "massC",
        label: "mass of C (× lattice A, triangle only)",
        min: 0.001,
        max: 1000,
        step: 0.001,
        value: 1,
      },
    ],
    axes: {
      x: { label: "x in the orbit plane", unit: "km" },
      y: { label: "z in the orbit plane", unit: "km" },
    },
    note: "The orbit lies in his x–z plane. One formation turn takes 4 s here (his phase unit, gravityOrbitAngle = 2π·phase/1.6).",
    series: (get, p, t) => {
      const r = olMutual(get, p, (0.4 * t) % 9.6);
      const flat = (P: P3[]) => P.map((q) => [(q[0] ?? 0) / 1000, (q[2] ?? 0) / 1000]);
      const out: Series[] = [
        pts(
          r.valid
            ? `${r.bodies.map((b) => b.name).join(", ")} · period ${sig((r.period ?? 0) / 3600, 5)} h, centre ${r.centerDelay === null ? "occupied" : `${sig(r.centerDelay * 1e6, 5)} µs/h`}`
            : "Lattices (his model withholds this configuration)",
          flat(r.positions),
          9,
        ),
      ];
      if (r.probe) {
        out.push(path("Outer clock path", flat(r.probe.path), { dashed: true }));
        out.push(
          pts(`Free-falling outer clock ${sig(r.probe.total * 1e9, 5)} ns/h`, flat([r.probe.p]), 6, {
            sym: "Lam",
          }),
        );
      }
      return out;
    },
  },
  {
    id: "ol-near-zero-clock",
    title: "Near-zero clock-rate limit",
    topics: ["black-hole-clocks"],
    source: { file: OL, lines: [585, 589] },
    calls: "schwarzschildClockTarget(rate).{orbitRadius, hoverGap}",
    pages: [OL],
    params: [
      {
        id: "rate",
        sym: "nu",
        label: "target clock rate (s/s)",
        min: 0,
        max: 0.999999,
        step: 0.000001,
        value: 0.01,
      },
    ],
    axes: {
      x: { label: "clock rate", sym: "nu", unit: "s/s", range: [0, 1] },
      y: { label: "Schwarzschild radii", unit: "r_s", scale: "log" },
    },
    series: (get, p) => {
      const rates = [...lin(0.001, 0.999, 250), p.rate, Math.SQRT1_2];
      const rows = inPage<{ orbitRadius: number; hoverGap: number }[]>(
        get,
        OL,
        "return a.map(r=>{const s=schwarzschildClockTarget(r);return {orbitRadius:s.orbitRadius,hoverGap:s.hoverGap};});",
        rates,
      );
      const at = rows[250] ?? { orbitRadius: Number.NaN, hoverGap: Number.NaN };
      const stable = rows[251] ?? at;
      const curve = rows.slice(0, 250);
      return [
        xy(
          "Circular orbit radius",
          rates.slice(0, 250),
          curve.map((s) => s.orbitRadius),
          { sym: "r" },
        ),
        xy(
          "Hover gap above the horizon",
          rates.slice(0, 250),
          curve.map((s) => s.hoverGap),
          { dashed: true },
        ),
        dots(
          `Target ${sig(p.rate, 6)} s/s: orbit at ${sig(at.orbitRadius, 6)} r_s, hover gap ${sig(at.hoverGap, 5)} r_s`,
          at.hoverGap > 0 ? [p.rate, p.rate] : [p.rate],
          at.hoverGap > 0 ? [at.orbitRadius, at.hoverGap] : [at.orbitRadius],
        ),
        dots(
          `Minimum stable circular rate 0.707107 s/s at ${sig(stable.orbitRadius)} r_s`,
          [Math.SQRT1_2],
          [stable.orbitRadius],
          5,
        ),
      ];
    },
  },
  {
    id: "ol-ring-probe-clocks",
    title: "Level 6 · Seven-planet ring and Level 7 · Twelve-ring formation: probe clocks",
    topics: ["time-ring", "ring-array"],
    source: { file: `${OL_DIR}/orbital-levels.js`, lines: [162, 222] },
    calls:
      "his readout #clockRatio (clockCompare.update({lagPerHour: 3600·chosen.lag})) after choosing each #clockProbe option at #level 6 and 7 and calling orbitalLevels.draw(level)",
    pages: [OL],
    axes: {
      x: { label: "probe clock (in his menu order)" },
      y: { label: "clock lag per distant hour", sym: "Lam", unit: "µs/h", scale: "log" },
    },
    note: "ring(), clockModel() and tierPotential() are private to his script, so each value is 3600 × the four-digit number in his own readout, in µs/h. The bodies' positions are not readable from his code and are not drawn.",
    series: (get) => {
      const all = olRingProbes(get);
      return ["6", "7"].map((level) => {
        const probes = all[level]?.probes ?? [];
        return dots(
          `Level ${level}: ${probes.map((q) => `${q.label} ${q.rate.replace(" per distant hour", "/h")}`).join(" · ")}`,
          probes.map((_, i) => i + 1),
          probes.map((q) => q.lagPerHour * 1e6),
          7,
        );
      });
    },
  },
  {
    id: "ol-clock-comparison",
    title: "Clock comparison · how far the probe clock falls behind",
    topics: ["two-clocks"],
    source: { file: `${OL_DIR}/clock-compare.js`, lines: [124, 141] },
    calls:
      "lagPerHour handed to clockCompare.update at each level: liveCalc(level, …).total (1–3), latticeState().centerDelay (4), gravityProbeState(gravityOrbitState(), 0).total (5), 3600·chosen.lag read from #clockRatio (6, 7); behind = lagPerHour/3600 × distant; clockCompare.duration()",
    pages: [OL],
    params: [{ id: "level", label: "level (1–7)", min: 1, max: 7, step: 1, value: 1 }],
    axes: {
      x: { label: "distant observer's clock", sym: "t", unit: "s", range: [0, 3600] },
      y: { label: "probe clock behind by", sym: "Lam", unit: "s" },
    },
    note: "A constant rate times the distant time is the branch his widget takes on a new key or a rewind (clock-compare.js:129). Levels use their opening state; levels 6 and 7 use the exterior stationary clock.",
    series: (get, p) => {
      const level = Math.round(p.level);
      const r = olClockRate(get, level);
      const text = inPage<string[]>(
        get,
        OL,
        "return [clockCompare.duration(a),clockCompare.duration(a/3600*31557600)];",
        r.lagPerHour,
      );
      const x = lin(0, 3600, 61);
      return [
        xy(
          `Level ${level} · ${r.label}: ${text[0]} per distant hour, ${text[1]} per year`,
          x,
          x.map((s) => (r.lagPerHour / 3600) * s),
          {
            sym: "Lam",
          },
        ),
      ];
    },
  },
];

// ---------------------------------------------------------------------------------------------------
// 2. interplanetary-3d/index.html (everything on the page is read from latticeTest)
// ---------------------------------------------------------------------------------------------------
const auBox = (half: number) => ({
  x: { label: "x", unit: "AU", range: [-half, half] as [number, number] },
  y: { label: "y", unit: "AU", range: [-half, half] as [number, number] },
  z: { label: "z", unit: "AU", range: [-half, half] as [number, number] },
});

const i3dDefs: PlotDef[] = [
  {
    id: "i3d-natural-orbit-scene",
    title: "Interplanetary lattice in 3D · natural orbit",
    topics: ["planetary-lattice"],
    source: { file: LATTICE, lines: [1, 1] },
    calls:
      "latticeTest.natural.sites × natural.radiusAU, natural.edges, natural.frames[i].{years, nearNsHour, farNsHour}; inertial = 1: his rotateXY(site, 2π·i/192) (viewer.js:46)",
    extraScripts: [LATTICE],
    pages: [I3D],
    dims: 3,
    animate: true,
    params: [
      {
        id: "inertial",
        label: "view (0 rotating with the formation, 1 inertial)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
    ],
    axes: auBox(2.1),
    note: "One orbit plays in 10.5 s, as on his page.",
    series: (get, p, t) => {
      const N = get<Any>("latticeTest").natural;
      const i = Math.round(loop(t, 10.5) * (N.frames.length - 1));
      const f = N.frames[i];
      const still: P3[] = scaled(N.sites, N.radiusAU);
      const sites =
        p.inertial >= 0.5
          ? inPage<P3[]>(get, I3D, "return a.sites.map(q=>rotateXY(q,a.i/(natural.frames.length-1)*tau));", {
              sites: still,
              i,
            })
          : still;
      return [
        pts(
          `12 assemblies, ${sig(N.spacingAU)} AU apart · ${sig(f.years, 3)} of ${sig(N.periodYears)} years`,
          sites,
          7,
        ),
        path("Neighbor links", wire(sites, N.edges)),
        pts(
          `Central primary (${N.primaryMassRatio}× one assembly) · near-outside probe ${sig(f.nearNsHour / 1000, 5)} µs/h, far probe ${sig(f.farNsHour / 1000, 5)} µs/h`,
          [[0, 0, 0]],
          10,
        ),
      ];
    },
  },
  {
    id: "i3d-natural-orbit-lags",
    title: "Interplanetary lattice in 3D · natural orbit: probe clock lags over one orbit",
    topics: ["planetary-lattice"],
    source: { file: LATTICE, lines: [1, 1] },
    calls: "latticeTest.natural.frames.map(f => [f.years, f.nearNsHour, f.farNsHour])",
    extraScripts: [LATTICE],
    axes: {
      x: { label: "time", sym: "t", unit: "years" },
      y: { label: "clock lag per hour", sym: "Lam", unit: "µs/h" },
    },
    note: "µs/h is his ns/h ÷ 1000.",
    series: (get) => {
      const N = get<Any>("latticeTest").natural;
      const years = N.frames.map((f: Any) => f.years);
      return [
        xy(
          `Near-outside probe, starts at ${sig(N.frames[0].nearNsHour / 1000, 5)} µs/h`,
          years,
          N.frames.map((f: Any) => f.nearNsHour / 1000),
          { sym: "Lam" },
        ),
        xy(
          `Far probe, starts at ${sig(N.frames[0].farNsHour / 1000, 5)} µs/h`,
          years,
          N.frames.map((f: Any) => f.farNsHour / 1000),
        ),
      ];
    },
  },
  {
    id: "i3d-held-stasis-scene",
    title: "Interplanetary lattice in 3D · held stasis",
    topics: ["planetary-lattice"],
    source: { file: LATTICE, lines: [1, 1] },
    calls:
      "latticeTest.sites × latticeTest.frames[0].spacingAU, latticeTest.edges, latticeTest.frames[0].{centerNsHour, nearNsHour, farNsHour, compactness}, latticeTest.holdingForceN",
    extraScripts: [LATTICE],
    dims: 3,
    axes: auBox(1.1),
    note: "Each site is one seven-lattice ring; his page draws those rings enlarged, they are not drawn here.",
    series: (get) => {
      const T = get<Any>("latticeTest");
      const f = T.frames[0];
      const sites = scaled(T.sites, f.spacingAU);
      return [
        pts(
          `12 held rings, ${sig(f.spacingAU)} AU apart · holding force ${T.holdingForceN.toExponential(2)} N each`,
          sites,
          7,
        ),
        path("Neighbor links", wire(sites, T.edges)),
        pts(
          `Center ${sig(f.centerNsHour, 4)} ns/h · near probe ${sig(f.nearNsHour / 1000, 4)} µs/h · far probe ${sig(f.farNsHour, 4)} ns/h`,
          [[0, 0, 0]],
          5,
          { sym: "Lam" },
        ),
      ];
    },
  },
];

// ---------------------------------------------------------------------------------------------------
// 3. magnetic-lattice/index.html (precomputed frames of simulate.py)
// ---------------------------------------------------------------------------------------------------
const mlCases = (get: LabGetter, nudge: number): Any[] => {
  const R = get<Any>("ringExperiment");
  return nudge >= 0.5 ? R.smallerCases : R.cases;
};
const nudgeParam = {
  id: "nudge",
  label: "starting nudge (0 = 300 km, 1 = 30 km)",
  min: 0,
  max: 1,
  step: 1,
  value: 0,
};

const mlDefs: PlotDef[] = [
  {
    id: "ml-ring-case",
    title: "Magnetic lattice test · the ring in each case",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls:
      "ringExperiment[nudge ? 'smallerCases' : 'cases'][run].frames[i].{positions, errorPct, minGapKm, lagUsPerHour, orbit}; ringExperiment.nominal, .clock",
    extraScripts: [RING_DATA],
    animate: true,
    params: [
      {
        id: "run",
        label: "case (0 gravity alone, 1 Jupiter-scale dipoles, 2 idealized feedback)",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
      },
      nudgeParam,
    ],
    axes: {
      x: { label: "x (ring radii)", range: [-1.6, 1.6] },
      y: { label: "y (ring radii)", range: [-1.6, 1.6] },
    },
    note: "Stored frames are shown one after another in the rotating view (48 per orbit); his page blends neighbouring frames linearly.",
    series: (get, p, t) => {
      const R = get<Any>("ringExperiment");
      const run = pick(mlCases(get, p.nudge), p.run);
      const f = run.frames[Math.round(loop(t, 10) * (run.frames.length - 1))];
      const bodies: P3[] = f.positions;
      return [
        pts("Nominal positions", R.nominal, 3),
        pts(
          `${run.label}: 7 lattices · spacing error ${sig(f.errorPct, 3)}%, closest gap ${sig(f.minGapKm, 6)} km`,
          bodies.slice(0, R.bodyCount),
          8,
        ),
        pts(`Central mass (${R.centralMassRatio} to 1)`, bodies.slice(R.bodyCount), 11),
        pts(`Gap clock ${sig(f.lagUsPerHour, 5)} µs/h at orbit ${sig(f.orbit, 4)}`, [R.clock], 5, {
          sym: "Lam",
        }),
      ];
    },
  },
  {
    id: "ml-spacing-drift",
    title: "How far the spacing drifts",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls:
      "ringExperiment[nudge ? 'smallerCases' : 'cases'][k].frames.map(f => [f.orbit, f.errorPct]), .summary.endOrbits",
    extraScripts: [RING_DATA],
    params: [nudgeParam],
    axes: { x: { label: "reference orbits" }, y: { label: "spacing error (%)", scale: "log" } },
    note: "Errors below 0.01% are drawn at 0.01%, the floor of his chart (animation.js minimumPct).",
    series: (get, p) =>
      mlCases(get, p.nudge).map((run: Any) =>
        xy(
          `${run.label}, ends at ${sig(run.summary.endOrbits, 5)} orbits`,
          run.frames.map((f: Any) => f.orbit),
          run.frames.map((f: Any) => Math.max(f.errorPct, 0.01)),
        ),
      ),
  },
];

// ---------------------------------------------------------------------------------------------------
// 4. magnetic-lattice/outside-field.html
// ---------------------------------------------------------------------------------------------------
const OF_GRID = 97;
const OF_HALF = 3.25;
const ofSources = (ring: boolean) => (ring ? "ringViews[a.i]" : "arrayBodies");
const ofLength = (ring: boolean) => (ring ? "radiusM" : "AU");
const ofFrame = (t: number) => Math.round(((0.8 * t) % 18) * 48);
const sourcesParam = {
  id: "sources",
  label: "sources (0 all masses, 1 lattices only)",
  min: 0,
  max: 1,
  step: 1,
  value: 0,
};

function ofMap(ring: boolean): PlotDef {
  const unit = ring ? "R" : "AU";
  return {
    id: ring ? "of-ring-map" : "of-array-map",
    title: ring
      ? "Clocks outside the lattice · one orbiting ring"
      : "Clocks outside the lattice · interplanetary lattice",
    topics: [ring ? "time-ring" : "planetary-lattice"],
    source: { file: `${ML_DIR}/outside-field.js`, lines: [51, 59] },
    calls: ring
      ? "lagAt(x, y, ringViews[i], radiusM)[sources ? 'lattices' : 'total'], i = round(48·orbits)"
      : "lagAt(x, y, arrayBodies, AU)[sources ? 'lattices' : 'total']",
    pages: [OF],
    ...(ring ? { animate: true } : {}),
    params: [sourcesParam],
    axes: {
      x: { label: `x (${unit})`, range: [-OF_HALF, OF_HALF] },
      y: { label: `y (${unit})`, range: [-OF_HALF, OF_HALF] },
    },
    note: `The colour is log₁₀ of his ns/h on his 97 × 97 raster.${ring ? " Inside the ring's outer edge his map is blank, and so is this one. 0.8 orbits play per second, as on his page." : ""}`,
    series: (get, p, t) => {
      const i = ring ? ofFrame(t) : 0;
      const r = inPage<{ v: (number | null)[]; bodies: number[][]; orbit: number }>(
        get,
        OF,
        `const src=${ofSources(ring)},k=a.lattices?'lattices':'total',v=[];
         for(let j=0;j<${OF_GRID};j++)for(let i=0;i<${OF_GRID};i++){
           const x=-${OF_HALF}+${2 * OF_HALF}*i/${OF_GRID - 1},y=-${OF_HALF}+${2 * OF_HALF}*j/${OF_GRID - 1};
           v.push(${ring ? "Math.hypot(x,y)<outerEdge?null:" : ""}Math.log10(lagAt(x,y,src,${ofLength(ring)})[k]));}
         return {v,bodies:src,orbit:${ring ? "ring.frames[a.i].orbit" : "0"}};`,
        { i, lattices: p.sources >= 0.5 },
      );
      const v = Float32Array.from(r.v, (q) => (typeof q === "number" ? q : Number.NaN));
      const small = r.bodies.filter((b) => b[3] === 1);
      const big = r.bodies.filter((b) => b[3] !== 1);
      return [
        {
          kind: "heatmap",
          label: `log₁₀ clock lag (ns/h), ${p.sources >= 0.5 ? "lattices only" : "all masses"}${ring ? ` · orbit ${sig(r.orbit, 4)}` : ""}`,
          sym: "Lam",
          nx: OF_GRID,
          ny: OF_GRID,
          x: [-OF_HALF, OF_HALF],
          y: [-OF_HALF, OF_HALF],
          v,
        },
        pts(
          `Lattices (${small.length})`,
          small.map((b) => [b[0] ?? 0, b[1] ?? 0]),
          ring ? 6 : 3,
        ),
        pts(
          `Central mass${big.length > 1 ? "es" : ""} (${big.length})`,
          big.map((b) => [b[0] ?? 0, b[1] ?? 0]),
          ring ? 9 : 5,
        ),
      ];
    },
  };
}

function ofProfile(ring: boolean): PlotDef {
  const unit = ring ? "R" : "AU";
  const probes = ring ? [1.25, 1.5, 2, 3] : [0, 0.5, 1.25, 2, 3];
  return {
    id: ring ? "of-ring-profile" : "of-array-profile",
    title: ring
      ? "Clocks outside the lattice · one orbiting ring: rates along the probe line"
      : "Clocks outside the lattice · interplanetary lattice: rates along the probe line",
    topics: [ring ? "time-ring" : "planetary-lattice"],
    source: { file: `${ML_DIR}/outside-field.js`, lines: [172, 181] },
    calls: ring
      ? "lagAt(r, 0, ringViews[i], radiusM).{total, lattices} for r from outerEdge to 3.25; fixedProbes.ring[probe]"
      : "lagAt(r, 0, arrayBodies, AU).{total, lattices} for r from 0 to 3.25; fixedProbes.array[probe]",
    pages: [OF],
    ...(ring ? { animate: true } : {}),
    params: [
      {
        id: "probe",
        label: `probe clock (${probes.map((v, i) => `${i} = ${v} ${unit}`).join(", ")})`,
        min: 0,
        max: probes.length - 1,
        step: 1,
        value: probes.indexOf(2),
      },
    ],
    axes: {
      x: { label: `distance from center (${unit})`, sym: "r", range: [0, OF_HALF] },
      y: { label: "clock lag per hour", sym: "Lam", unit: "ns/h", scale: "log" },
    },
    series: (get, p, t) => {
      const r = inPage<{
        r: number[];
        total: (number | null)[];
        lattices: (number | null)[];
        at: number;
        probe: { total: number; lattices: number };
      }>(
        get,
        OF,
        `const src=${ofSources(ring)},start=${ring ? "outerEdge" : "0"},r=[],total=[],lattices=[];
         for(let i=0;i<120;i++){const x=start+(3.25-start)*i/119,v=lagAt(x,0,src,${ofLength(ring)});r.push(x);total.push(v.total);lattices.push(v.lattices);}
         const at=fixedProbes.${ring ? "ring" : "array"}[a.probe];
         return {r,total,lattices,at,probe:lagAt(at,0,src,${ofLength(ring)})};`,
        { i: ring ? ofFrame(t) : 0, probe: Math.round(p.probe) },
      );
      const keep = (y: (number | null)[]) =>
        r.r.map((x, i) => [x, y[i] ?? Number.NaN]).filter((q) => Number.isFinite(q[1]) && (q[1] ?? 0) > 0);
      return [
        path("All masses", keep(r.total), { sym: "Lam" }),
        path("Lattices only", keep(r.lattices), { dashed: true }),
        dots(
          `Clock at ${r.at} ${unit}: ${r.probe.total.toFixed(3)} ns/h, of which lattices ${r.probe.lattices.toFixed(3)} ns/h`,
          [r.at, r.at],
          [r.probe.total, r.probe.lattices],
        ),
      ];
    },
  };
}

const ofDefs: PlotDef[] = [ofMap(true), ofProfile(true), ofMap(false), ofProfile(false)];

// ---------------------------------------------------------------------------------------------------
// 7. temporal-field-lab/level-8.html (its script only formats calls into the lab globals)
// ---------------------------------------------------------------------------------------------------
const L8_JS = `${TFL_DIR}/level-8.js`;
const holeParams = [
  { id: "mass", label: "black-hole mass (10⁹ solar masses)", min: 0.001, max: 100, step: 0.001, value: 10 },
  { id: "spin", sym: "spin" as const, label: "spin a", min: 0, max: 0.998, step: 0.001, value: 0.6 },
  { id: "inclination", label: "inclination (°)", min: 0, max: 45, step: 0.5, value: 12 },
];
const SETUP_CALL =
  "data = levelEight.setup({mass: mass·1e9, spin, inclination, limit: 0.006, margin: 1, hover: 2.2, near: 0.5, far: 365.25, rider: 0})";
/** levelEight.setup with his page defaults for the inputs that have no slider here (level-8.js:46). */
export const l8Data = (get: LabGetter, p: Any): Any =>
  memo(get, `pg-l8-${p.mass ?? 10}/${p.spin ?? 0.6}/${p.inclination ?? 12}`, () =>
    get<Any>("levelEight").setup({
      mass: (p.mass ?? 10) * 1e9,
      spin: p.spin ?? 0.6,
      inclination: p.inclination ?? 12,
      limit: 0.006,
      margin: 1,
      hover: 2.2,
      near: 0.5,
      far: 365.25,
      rider: 0,
    }),
  );
const PLACEMENTS = ["site", "cavity", "rider"] as const;
const ROLES = ["held", "near", "free", "driven"] as const;
const PRESETS = ["baseline", "compact", "wide"] as const;
const TIDES = [0.003, 0.006, 0.01, 0.03] as const;
const l8Embedded = (get: LabGetter, placement: string, galactic: boolean): Any =>
  memo(get, `pg-l8-embedded-${placement}-${galactic}`, () =>
    get<Any>("levelEight").embedded(l8Data(get, {}), placement, 0, galactic),
  );
const index = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const l8Defs: PlotDef[] = [
  {
    id: "l8-black-hole-readings",
    title: "Level 8 · Black-hole comparison: the clocks",
    topics: ["ring-array", "black-hole-clocks"],
    source: { file: L8_JS, lines: [119, 140] },
    calls: `${SETUP_CALL}; r = levelEight.readings(data, 0); levelEight.join(r.{edge, core, hover, formation, ring, probe8, nearby}, levelEight.galaxy(0).potential); r.whiteDwarf, r.neutron`,
    params: holeParams,
    axes: {
      x: { label: "clock (in his table order)" },
      y: { label: "seconds lost per second, against infinity", sym: "Lam", scale: "log" },
    },
    note: "The galactic background is included, as his 'Include modeled galactic background' box is ticked by default.",
    series: (get, p) => {
      const E = get<Any>("levelEight");
      const r = E.readings(l8Data(get, p), 0);
      const bg = E.galaxy(0).potential;
      const rows: [string, number | null][] = [
        ["Free probe near the stability boundary", r.edge === null ? null : E.join(r.edge, bg)],
        ["Standing on the Level 7 core", r.core === null ? null : E.join(r.core, bg)],
        ["Clock hovering beside the black hole", r.hover === null ? null : E.join(r.hover, bg)],
        ["Level 8 formation center", r.formation === null ? null : E.join(r.formation, bg)],
        ["Nested Level 6 central body", r.ring === null ? null : E.join(r.ring, bg)],
        ["Free probe at 8 GM/c²", r.probe8 === null ? null : E.join(r.probe8, bg)],
        ["Nearby held clock", r.nearby === null ? null : E.join(r.nearby, bg)],
        ["White dwarf surface", r.whiteDwarf],
        ["Neutron-star surface", r.neutron],
      ];
      return rows.flatMap(([name, loss], i) =>
        typeof loss === "number" && loss > 0
          ? [dots(`${i + 1} · ${name} ${sig(loss, 5)}`, [i + 1], [loss], 7)]
          : [],
      );
    },
  },
  {
    id: "l8-level-readings",
    title: "Clock Tuning Lab · readings for levels 1–7",
    topics: ["ring-array"],
    source: { file: L8_JS, lines: [144, 175] },
    calls:
      "levelEight.inspection(level, 0, 'baseline', data.far, true, 1).clocks[0..3].loss, .held; data = levelEight.setup(his defaults)",
    params: [{ id: "level", label: "level (1–7)", min: 1, max: 7, step: 1, value: 1 }],
    axes: {
      x: { label: "clock (in his table order)" },
      y: { label: "lag per hour, against infinity", sym: "Lam", unit: "s/h", scale: "log" },
    },
    note: "s/h is his fractional loss × 3600. Baseline layout, original chamber, 1 T dipole: his defaults.",
    series: (get, p) => {
      const level = Math.round(p.level);
      const insp = memo(get, `pg-l8-inspection-${level}`, () =>
        get<Any>("levelEight").inspection(level, 0, "baseline", l8Data(get, {}).far, true, 1, undefined),
      );
      if (!insp) return [dots("Layout has overlapping chamber envelopes", [1], [1e-30], 1)];
      const names = [insp.held, "Nearby held clock", "Far held clock", "Driven clock near the exterior"];
      return names.flatMap((name: string, i: number) => {
        const loss = insp.clocks[i]?.loss;
        return typeof loss === "number" && loss > 0
          ? [dots(`${name} ${(3600 * loss).toExponential(3)} s/h`, [i + 1], [3600 * loss], 7)]
          : [];
      });
    },
  },
  {
    id: "l8-ledger",
    title: "One clock, from the chamber up",
    topics: ["ring-array"],
    source: { file: L8_JS, lines: [207, 218] },
    calls:
      "levelEight.embedded(data, ['site','cavity','rider'][placement], 0, galaxy = 1).ledger[k].{total, increment}",
    heavy: true,
    params: [
      {
        id: "placement",
        label: "clock position (0 lattice site, 1 cavity, 2 rider)",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
      },
    ],
    axes: {
      x: { label: "ledger row (chamber parts → black-hole orbit)" },
      y: { label: "lag per hour", sym: "Lam", unit: "s/h", scale: "log" },
    },
    note: "s/h is his fractional loss × 3600, against a reference at infinity. The binary row (5) is a side branch with no increment of its own.",
    series: (get, p) => {
      const e = l8Embedded(get, pick(PLACEMENTS, p.placement), true);
      const rows: Any[] = e.ledger;
      const inc = rows
        .map((row, i) => [i + 1, row.increment === null ? Number.NaN : 3600 * row.increment])
        .filter((q) => (q[1] ?? 0) > 0);
      return [
        xy(
          `Running total, ends at ${sig(3600 * e.total, 5)} s/h`,
          index(rows.length),
          rows.map((row) => 3600 * row.total),
          { sym: "Lam" },
        ),
        pts("Added by each row", inc, 6),
        dots(
          `Row 1 · ${rows[0].name} ${(3600 * rows[0].total).toExponential(4)} s/h`,
          [1],
          [3600 * rows[0].total],
          4,
        ),
      ];
    },
  },
  {
    id: "l8-tuning",
    title: "Tune clock rates at every level",
    topics: ["ring-array"],
    source: { file: L8_JS, lines: [239, 247] },
    calls:
      "levelEight.tuning(data, level, 0, preset, ['held','near','free','driven'][role], true).loss for level 1–8 and preset baseline, compact, wide",
    heavy: true,
    params: [
      {
        id: "role",
        label: "clock (0 held, 1 nearby, 2 free orbit, 3 driven)",
        min: 0,
        max: 3,
        step: 1,
        value: 0,
      },
    ],
    axes: {
      x: { label: "level" },
      y: { label: "lag per hour, against infinity", sym: "Lam", unit: "s/h", scale: "log" },
    },
    note: "s/h is his fractional loss × 3600. A layout he leaves unresolved at a level has no point.",
    series: (get, p) => {
      const role = pick(ROLES, p.role);
      const table = memo(get, `pg-l8-tuning-${role}`, () =>
        index(8).map((level) =>
          PRESETS.map(
            (preset) =>
              get<Any>("levelEight").tuning(l8Data(get, {}), level, 0, preset, role, true)?.loss ?? null,
          ),
        ),
      );
      const names = ["Baseline layout", "Closer / denser layout", "Wider layout"];
      return PRESETS.flatMap((_, k) => {
        const P = table
          .map((row, i) => [i + 1, row[k] === null ? Number.NaN : 3600 * row[k]])
          .filter((q) => (q[1] ?? 0) > 0);
        return P.length ? [pts(names[k] ?? "", P, 7 - k)] : [];
      });
    },
  },
  {
    id: "l8-alternates",
    title: "Alternate Levels 6 and 7",
    topics: ["time-ring", "ring-array"],
    source: { file: L8_JS, lines: [281, 296] },
    calls:
      "clockDesigns.alternatives(0, [0.003, 0.006, 0.01, 0.03][tide], planet, core === 1).{basePlanet, planet, baseSurface, surface, center}; planet = levelEight.embedded(data, 'site', 0, true).ledger row 4 total",
    heavy: true,
    params: [
      {
        id: "tide",
        label: "tide budget (0 = 0.3%, 1 = 0.6%, 2 = 1%, 3 = 3%)",
        min: 0,
        max: 3,
        step: 1,
        value: 3,
      },
      { id: "core", label: "central body (0 baseline, 1 compact)", min: 0, max: 1, step: 1, value: 1 },
    ],
    axes: {
      x: { label: "level", range: [5.5, 7.5] },
      y: { label: "lag per hour, against infinity", sym: "Lam", unit: "µs/h", scale: "log" },
    },
    note: "µs/h is his fractional loss × 3600 × 1e6.",
    series: (get, p) => {
      const budget = pick(TIDES, p.tide);
      const compact = p.core >= 0.5;
      const designs: Any[] = memo(get, `pg-l8-alternates-${budget}-${compact}`, () => {
        const planet = l8Embedded(get, "site", true).ledger.find((row: Any) =>
          row.name.startsWith("4"),
        ).total;
        return get<Any>("clockDesigns").alternatives(0, budget, planet, compact);
      });
      const u = 3600e6;
      const series = (label: string, key: string) => {
        const P = designs
          .map((d) => [d.level, typeof d[key] === "number" ? d[key] * u : Number.NaN])
          .filter((q) => (q[1] ?? 0) > 0);
        return P.length
          ? [pts(`${label}: ${P.map((q) => `L${q[0]} ${sig(q[1] ?? 0, 5)}`).join(", ")}`, P, 7)]
          : [];
      };
      return [
        ...series("Baseline planet clock", "basePlanet"),
        ...series("Alternate planet clock", "planet"),
        ...series("Baseline central surface", "baseSurface"),
        ...series("Alternate central surface", "surface"),
        ...series("Alternate core center", "center"),
      ];
    },
  },
  {
    id: "l8-hollow-cluster",
    title: "A hollow galaxy of orbiting modules",
    topics: ["held-structures", "ring-array"],
    source: { file: L8_JS, lines: [298, 318] },
    calls:
      "c = clockDesigns.cluster({suns: 1e12, radius: clockDesigns.PC·radius, hole: hole/100, unit, beta: 0}); 3600·c.loss(r); c.atCenter, c.outer, c.far",
    params: [
      { id: "radius", sym: "r", label: "outer radius (pc)", min: 1000, max: 100000, step: 100, value: 15000 },
      { id: "hole", label: "inner edge (% of outer radius)", min: 0.01, max: 30, step: 0.01, value: 1 },
      { id: "unit", label: "module (1, 4 or 7: his level of one module)", min: 1, max: 7, step: 3, value: 7 },
    ],
    axes: {
      x: { label: "distance from center", sym: "r", unit: "pc", scale: "log" },
      y: { label: "held clock lag per hour", sym: "Lam", unit: "ms/h" },
    },
    note: "ms/h is his fractional loss × 3600 × 1000. Total mass stays at his default 10¹² solar masses; sliders cover part of his input ranges.",
    series: (get, p) => {
      const D = get<Any>("clockDesigns");
      const R = D.PC * p.radius;
      const c = D.cluster({ suns: 1e12, radius: R, hole: p.hole / 100, unit: Math.round(p.unit), beta: 0 });
      if (!c.valid)
        return [dots("Inside his radial-stability screen: no supported clock result", [p.radius], [0], 1)];
      const u = 3600e3;
      const rs = log(c.inner / 3, 10 * R, 160);
      return [
        xy(
          "Held clock at distance r",
          rs.map((r) => r / D.PC),
          rs.map((r) => c.loss(r) * u),
          { sym: "Lam" },
        ),
        dots(
          `Held chamber at the center ${sig(c.atCenter * u, 5)} · outer edge ${sig(c.outer * u, 5)} · 10 × radius ${sig(c.far * u, 5)} ms/h`,
          [c.inner / 3 / D.PC, p.radius, 10 * p.radius],
          [c.atCenter * u, c.outer * u, c.far * u],
        ),
      ];
    },
  },
  {
    id: "l8-scene-3d",
    title: "Level 8 in 3D · twelve formations around the black hole",
    topics: ["ring-array", "black-hole-clocks"],
    source: { file: L8_JS, lines: [402, 432] },
    calls: `${SETUP_CALL}; levelEight.centers(data, t) for t over data.geodesic.cycle; orbitLab.scale(data.nearDirection, data.nearDistance)`,
    dims: 3,
    animate: true,
    params: holeParams.slice(1),
    axes: {
      x: { label: "x", unit: "light-days" },
      y: { label: "y", unit: "light-days" },
      z: { label: "z", unit: "light-days" },
    },
    note: "Light-days are his metres ÷ fieldLab.LIGHT_DAY. One preview cycle plays in 10 s, as on his page. The three axes scale on their own, so the tilt reads steeper than it is.",
    series: (get, p, t) => {
      const E = get<Any>("levelEight");
      const LD: number = get<Any>("fieldLab").LIGHT_DAY;
      const s = l8Data(get, { ...p, mass: 10 });
      const tracks = memo(get, `pg-l8-tracks-${p.spin}/${p.inclination}`, () => {
        const frames: P3[][] = Array.from({ length: 91 }, (_, j) =>
          E.centers(s, (j / 90) * s.geodesic.cycle),
        );
        return index(12).map((i) => frames.map((f) => (f[i - 1] ?? []).map((v) => v / LD)));
      });
      const now: P3[] = E.centers(s, loop(t, 10) * s.geodesic.cycle);
      const receiver: P3 = get<Any>("orbitLab").scale(s.nearDirection, s.nearDistance);
      return [
        ...tracks.map((track, i) => path(`Track ${i + 1}`, track)),
        pts(
          `12 Level 7 formations · cycle ${sig(s.geodesic.cycle / E.YEAR, 4)} years`,
          now.map((q) => q.map((v) => v / LD)),
          6,
        ),
        pts("Black hole", [[0, 0, 0]], 10),
        pts("Nearby held clock", [receiver.map((v) => v / LD)], 5, { sym: "Lam" }),
      ];
    },
  },
  {
    id: "l8-tide-check",
    title: "How close can the full formation go? · stored tide checks",
    topics: ["ring-array"],
    source: { file: L8_CHECKS, lines: [1, 148] },
    calls:
      "levelEightChecks[k].{limit, result.fine.worstSpacing, result.coarse.worstSpacing}; levelEight.retained(result)",
    extraScripts: [L8_CHECKS],
    axes: {
      x: { label: "tide limit (%)" },
      y: { label: "largest neighbor drift (%)", scale: "log" },
    },
    note: "The stored rows are his finished runs for 10 billion solar masses, spin 0.6, inclination 12°. Their radii (4.665e15 m at 0.6%) differ from levelEight.setup() with the same inputs (5.12e15 m); both are shown as he stores them.",
    series: (get) => {
      const E = get<Any>("levelEight");
      const rows: Any[] = get<Any>("levelEightChecks");
      const kept = rows.filter((r) => E.retained(r.result));
      const lost = rows.filter((r) => !E.retained(r.result));
      const P = (list: Any[], k: "fine" | "coarse") =>
        list.map((r) => [100 * r.limit, 100 * r.result[k].worstSpacing]);
      return [
        path("Coarse run", P(rows, "coarse"), { dashed: true }),
        path("Refined run", P(rows, "fine")),
        ...(kept.length ? [pts(`Kept its spacing (${kept.length})`, P(kept, "fine"), 7)] : []),
        ...(lost.length ? [pts(`Lost its spacing (${lost.length})`, P(lost, "fine"), 7)] : []),
      ];
    },
  },
  {
    id: "l8-tide-check-lag",
    title: "How close can the full formation go? · clock lag at each stored radius",
    topics: ["ring-array"],
    source: { file: L8_CHECKS, lines: [1, 148] },
    calls: "levelEightChecks[k].{limit, lag, radius}",
    extraScripts: [L8_CHECKS],
    axes: {
      x: { label: "tide limit (%)" },
      y: { label: "formation clock lag per hour", sym: "Lam", unit: "s/h" },
    },
    note: "s/h is his stored fractional lag × 3600.",
    series: (get) => {
      const rows: Any[] = get<Any>("levelEightChecks");
      const P = rows.map((r) => [100 * r.limit, 3600 * r.lag]);
      return [
        path("Stored tide checks", P, { sym: "Lam" }),
        pts(`Radii ${rows.map((r) => r.radius.toExponential(3)).join(", ")} m`, P, 6),
      ];
    },
  },
  {
    id: "l8-passing-well-trace",
    title: "The passing well on a nearby clock",
    topics: ["ring-array", "wells-and-waves"],
    source: { file: L8_JS, lines: [435, 443] },
    calls:
      "his sampleTrace() with #trace-window = pass (window 0) or orbit (window 1): trace.values = 3600·(1 − levelEight.surfaceLoss(data, p))·levelEight.localContribution(data, levelEight.centers(data, offset + width·i/512), p), trace.width",
    pages: [L8],
    params: [
      { id: "window", label: "time span (0 one pass, 1 one orbit)", min: 0, max: 1, step: 1, value: 0 },
    ],
    axes: {
      x: { label: "time", sym: "t", unit: "hours" },
      y: { label: "added lag from passing formations", sym: "Lam", unit: "µs/h" },
    },
    note: "µs/h is his s/h × 1e6; the 513 samples and the window width are read from his page after his sampleTrace() runs. Time 0 is the closest passage (one pass) or the start of the orbit.",
    series: (get, p) => {
      const short = p.window < 0.5;
      const tr = memo(get, `pg-l8-trace-${short}`, () =>
        inPage<{ values: number[]; width: number; note: string }>(
          get,
          L8,
          `const w=el('trace-window'),keep=w.value;w.value=a?'pass':'orbit';sampleTrace();
           const out={values:trace.values,width:trace.width,note:el('trace-note').textContent};
           w.value=keep;sampleTrace();return out;`,
          short,
        ),
      );
      const peak = Math.max(...tr.values);
      const swing = peak - Math.min(...tr.values);
      const start = short ? -tr.width / 2 : 0;
      return [
        xy(
          `Peak ${sig(peak * 1e6, 4)} µs/h · swing ${sig(swing * 1e6, 4)} µs/h · ${tr.note.split(". ")[1] ?? ""}`,
          tr.values.map((_, i) => (start + (tr.width * i) / 512) / 3600),
          tr.values.map((v) => v * 1e6),
          { sym: "Lam" },
        ),
      ];
    },
  },
];

// ---------------------------------------------------------------------------------------------------
// 8. temporal-field-lab/orbits.html (run as a page: it embeds the 3.6 MB integrated-orbit samples)
// ---------------------------------------------------------------------------------------------------
const ORB_JS = `${TFL_DIR}/orbits.js`;
const SYSTEMS = [6, 7, 12] as const;
const LAYOUTS = ["flat", "tilted", "wide", "nested"] as const;
const RATIOS = [0.25, 0.5, 1, 2, 4] as const;
const systemParam = {
  id: "system",
  label: "formation (0 = 6 planets, 1 = 7 planets, 2 = 12 rings)",
  min: 0,
  max: 2,
  step: 1,
  value: 0,
};
const layoutParam = {
  id: "layout",
  label: "layout (0 one plane, 1 inclined, 2 inclined staggered, 3 nested: 12 rings only)",
  min: 0,
  max: 3,
  step: 1,
  value: 2,
};
/** His own rule (orbits.js:37): the nested layout exists for 12 rings only, otherwise he falls back to wide. */
const layoutOf = (p: Any) => {
  const n = pick(SYSTEMS, p.system);
  const kind = pick(LAYOUTS, p.layout);
  return { n, kind: kind === "nested" && n !== 12 ? "wide" : kind };
};

interface GravityRun {
  rows: { name: string; mean: number; span: number | null; values: number[] | null }[];
  seconds: number;
  contact: boolean;
  near: number;
  baselineNear: number;
}
/** His setup() with #system, #layout and #distance set; the three probe traces are copied out. */
export const orbGravity = (get: LabGetter, n: number, kind: string) =>
  memo(get, `pg-orb-gravity-${n}-${kind}`, () =>
    inPage<GravityRun>(
      get,
      ORB,
      `const keep=[el('system').value,el('layout').value,el('distance').value];
       el('system').value=String(a.n);el('layout').value=a.kind;el('distance').value='1';setup();
       const out={rows:state.gravity.map(g=>({name:g.name,mean:g.mean,span:g.span,values:g.values})),
         seconds:state.orbit.duration*state.sys.timeUnit,contact:state.orbit.contact,near:state.near,baselineNear:state.baselineNear};
       el('system').value=keep[0];el('layout').value=keep[1];el('distance').value=keep[2];setup();
       return out;`,
      { n, kind },
    ),
  );

const KERR_PICK =
  "const sys=O.system(a.n),inc=Math.PI*a.inclination/180,b=O.radialBench(sys,a.spin,inc);const g=a.kerr===0?b.physical:a.kerr===1?b.compact:O.kerr(5,a.spin,inc,sys.primaryMass);";
const DRIVEN_RUN =
  "const sys=O.system(a.n);const d=O.rateExperiment(sys,a.outer/100,a.inner/100,a.axes,a.drive,1,'formation',.5);";
const drivenParams = [
  systemParam,
  {
    id: "outer",
    sym: "beta" as const,
    label: "outer speed bound (% of c)",
    min: 0,
    max: 99.9,
    step: 0.1,
    value: 75,
  },
  { id: "inner", label: "inner speed bound (% of c)", min: 0, max: 99.9, step: 0.1, value: 35 },
  {
    id: "axes",
    label: "tilt / main rate (0 = ¼, 1 = ½, 2 = 1, 3 = 2, 4 = 4)",
    min: 0,
    max: 4,
    step: 1,
    value: 2,
  },
  {
    id: "drive",
    label: "drive ratio (0 = ¼, 1 = ½, 2 = 1, 3 = 2, 4 = 4)",
    min: 0,
    max: 4,
    step: 1,
    value: 2,
  },
];
const drivenArg = (p: Any) => ({
  n: pick(SYSTEMS, p.system),
  outer: p.outer,
  inner: p.inner,
  axes: pick(RATIOS, p.axes),
  drive: pick(RATIOS, p.drive),
});
const DRIVEN_CALL =
  "d = orbitLab.rateExperiment(orbitLab.system([6, 7, 12][system]), outer/100, inner/100, ratios[axes], ratios[drive], 1, 'formation', 0.5)";
interface DrivenRun {
  motion: number[];
  magnetic: number[];
  window: number;
  mean: number;
  span: number;
  magneticSpan: number;
  maxBeta: number;
  f: number;
  magnetHz: number;
  retarded: boolean;
  settings: Any;
}
export const orbDriven = (get: LabGetter, p: Any) => {
  const a = drivenArg(p);
  return memo(get, `pg-orb-driven-${JSON.stringify(a)}`, () =>
    inPage<DrivenRun>(
      get,
      ORB,
      `${DRIVEN_RUN}return {motion:d.motion,magnetic:d.magnetic,window:d.settings.window,mean:d.mean,span:d.span,
         magneticSpan:d.magneticSpan,maxBeta:d.maxBeta,f:d.f,magnetHz:d.magnetHz,retarded:d.retarded,settings:d.settings};`,
      a,
    ),
  );
};
const ORB_KEYS = [
  "6-flat",
  "6-tilted",
  "6-wide",
  "7-flat",
  "7-tilted",
  "7-wide",
  "12-flat",
  "12-tilted",
  "12-wide",
  "12-nested",
];

const orbDefs: PlotDef[] = [
  {
    id: "orb-gravity-scene",
    title: "Orbit & Frequency Experiments · mutual gravity",
    topics: ["time-ring", "ring-array"],
    source: { file: ORB_JS, lines: [34, 97] },
    calls:
      "orbitLab.integrateFrame(orbitLab.system([6, 7, 12][system]), layout, u).points for u 0..1 over the saved preview (integratedOrbits[count-layout])",
    pages: [ORB],
    dims: 3,
    animate: true,
    params: [systemParam, layoutParam],
    axes: { x: { label: "x", unit: "km" }, y: { label: "y", unit: "km" }, z: { label: "z", unit: "km" } },
    note: "km is his metres ÷ 1000. The saved preview plays in 10 s, as on his page. The three axes scale on their own.",
    series: (get, p, t) => {
      const { n, kind } = layoutOf(p);
      const trail = memo(get, `pg-orb-trail-${n}-${kind}`, () =>
        inPage<{ path: P3[]; contact: boolean; orbits: number }>(
          get,
          ORB,
          `const sys=O.system(a.n),r=integratedOrbits[sys.count+'-'+a.kind];
           return {path:Array.from({length:97},(_,j)=>O.integrateFrame(sys,a.kind,j/96).points[1]),contact:r.contact,orbits:r.orbits};`,
          { n, kind },
        ),
      );
      const points = inPage<P3[]>(get, ORB, "return O.integrateFrame(O.system(a.n),a.kind,a.u).points;", {
        n,
        kind,
        u: loop(t, 10),
      });
      return [
        path("Path of body 1 over the preview", scaled(trail.path, 1e-3), { dashed: true }),
        pts(
          `${points.length - 1} bodies · ${trail.contact ? "reached contact" : "no contact"} in ${sig(trail.orbits)} periods tested`,
          scaled(points.slice(1), 1e-3),
          kind === "nested" ? 3 : 7,
        ),
        pts("Central mass", scaled(points.slice(0, 1), 1e-3), 10),
      ];
    },
  },
  {
    id: "orb-gravity-trace",
    title: "Orbit & Frequency Experiments · mutual gravity: clock traces",
    topics: ["time-ring", "ring-array"],
    source: { file: ORB_JS, lines: [56, 67] },
    calls:
      "his setup() with #system = [6, 7, 12][system], #layout = layout, #distance = 1 light-day: state.gravity[k].{values, mean, span} (orbitLab.potential at orbitLab.probes for each of the 481 saved frames)",
    pages: [ORB],
    params: [systemParam, layoutParam],
    axes: {
      x: { label: "time in the saved preview", sym: "t", unit: "hours" },
      y: { label: "clock lag, variation around its mean", sym: "Lam", unit: "ns/h" },
    },
    note: "ns/h is his s/h × 1e9. Each line is values − mean, as in his trace; the distant clock uses his steady monopole when the swing is unresolved and then has no line.",
    series: (get, p) => {
      const { n, kind } = layoutOf(p);
      const run = orbGravity(get, n, kind);
      const out: Series[] = [];
      for (const row of run.rows) {
        const label = `${row.name}: mean ${row.mean.toExponential(4)} s/h${row.span === null ? ", steady field only" : `, swing ${row.span.toExponential(3)} s/h`}`;
        if (!row.values) continue;
        const m = row.values.length - 1;
        out.push(
          xy(
            label,
            row.values.map((_, i) => ((i / m) * run.seconds) / 3600),
            row.values.map((v) => (v - row.mean) * 1e9),
          ),
        );
      }
      const steady = run.rows.filter((row) => !row.values);
      for (const row of steady)
        out.push({
          kind: "hline",
          label: `${row.name}: steady ${row.mean.toExponential(4)} s/h (drawn at 0)`,
          y: 0,
        });
      return out;
    },
  },
  {
    id: "orb-kerr-scene",
    title: "Orbit & Frequency Experiments · relativistic test orbits",
    topics: ["black-hole-clocks", "ring-array"],
    source: { file: ORB_JS, lines: [124, 133] },
    calls:
      "b = orbitLab.radialBench(orbitLab.system([6, 7, 12][system]), spin, inclination); geodesic = [b.physical, b.compact, orbitLab.kerr(5, spin, inclination, sys.primaryMass)][kerr]; kerrPoints(geodesic, sys, t); geodesic.{cycle, meanLoss, stable}",
    pages: [ORB],
    dims: 3,
    animate: true,
    params: [
      systemParam,
      { id: "spin", sym: "spin", label: "spin a", min: 0, max: 0.998, step: 0.001, value: 0.6 },
      { id: "inclination", label: "inclination (°)", min: 0, max: 45, step: 0.5, value: 12 },
      {
        id: "kerr",
        label: "orbit radius (0 the formation's own, 1 = 8 GM/c², 2 = 5 GM/c²)",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
      },
    ],
    axes: { x: { label: "x", unit: "km" }, y: { label: "y", unit: "km" }, z: { label: "z", unit: "km" } },
    note: "km is his metres ÷ 1000. One polar cycle plays in 10 s. The three axes scale on their own.",
    series: (get, p, t) => {
      const arg = {
        n: pick(SYSTEMS, p.system),
        spin: p.spin,
        inclination: p.inclination,
        kerr: Math.round(p.kerr),
      };
      const still = memo(get, `pg-orb-kerr-${JSON.stringify(arg)}`, () =>
        inPage<{ ok: boolean; cycle: number; meanLoss: number; stable: boolean; track: P3[] }>(
          get,
          ORB,
          `${KERR_PICK}if(!g)return {ok:false,cycle:0,meanLoss:0,stable:false,track:[]};
           return {ok:true,cycle:g.cycle,meanLoss:g.meanLoss,stable:g.stable,
             track:Array.from({length:97},(_,j)=>kerrPoints(g,sys,g.cycle*j/96)[1])};`,
          arg,
        ),
      );
      if (!still.ok) return [pts("No bound prograde solution at this radius", [[0, 0, 0]], 6)];
      const points = inPage<P3[]>(get, ORB, `${KERR_PICK}return kerrPoints(g,sys,g.cycle*a.u);`, {
        ...arg,
        u: loop(t, 10),
      });
      return [
        path("Track of body 1 over one polar cycle", scaled(still.track, 1e-3), { dashed: true }),
        pts(
          `${points.length - 1} test bodies · ${still.stable ? "radially stable" : "radially unstable"} · rider's mean lag ${(3600 * still.meanLoss).toExponential(4)} s/h`,
          scaled(points.slice(1), 1e-3),
          7,
          { sym: "Lam" },
        ),
        pts("Central mass", [[0, 0, 0]], 10),
      ];
    },
  },
  {
    id: "orb-driven-scene",
    title: "Orbit & Frequency Experiments · driven dual axes",
    topics: ["time-ring", "rule-3"],
    source: { file: ORB_JS, lines: [143, 146] },
    calls: `${DRIVEN_CALL}; orbitLab.drivenPoint(sys, d.settings, t, i).orbit.p for t over d.settings.window`,
    pages: [ORB],
    dims: 3,
    animate: true,
    params: drivenParams,
    axes: { x: { label: "x", unit: "km" }, y: { label: "y", unit: "km" }, z: { label: "z", unit: "km" } },
    note: "km is his metres ÷ 1000. His trace window plays in 10 s. Frequency reference 'formation' and a 0.5 m dipole probe are his defaults.",
    series: (get, p, t) => {
      const run = orbDriven(get, p);
      const points = inPage<P3[]>(
        get,
        ORB,
        "const sys=O.system(a.n);return Array.from({length:sys.count},(_,i)=>O.drivenPoint(sys,a.settings,a.e,i).orbit.p);",
        { n: pick(SYSTEMS, p.system), settings: run.settings, e: loop(t, 10) * run.window },
      );
      return [
        pts(
          `${points.length} driven bodies · peak rider speed ${sig(100 * run.maxBeta, 5)}% of c`,
          scaled(points, 1e-3),
          7,
        ),
        pts("Central mass", [[0, 0, 0]], 10),
      ];
    },
  },
  {
    id: "orb-driven-trace",
    title: "Orbit & Frequency Experiments · driven dual axes: the rider's motion-induced lag",
    topics: ["time-ring", "rule-3"],
    source: { file: ORB_JS, lines: [30, 32] },
    calls: `${DRIVEN_CALL}; d.motion over d.settings.window, d.mean, d.span, d.f`,
    pages: [ORB],
    params: drivenParams,
    axes: {
      x: { label: "physical time", sym: "t", unit: "s" },
      y: { label: "rider lag per hour", sym: "Lam", unit: "s/h" },
    },
    series: (get, p) => {
      const d = orbDriven(get, p);
      const m = d.motion.length - 1;
      return [
        xy(
          `Rider's lag · peak to peak ${sig(d.span, 5)} s/h, dominant line ${sig(d.f, 5)} Hz`,
          d.motion.map((_, i) => (i / m) * d.window),
          d.motion,
          { sym: "Lam" },
        ),
        { kind: "hline", label: `Mean ${sig(d.mean, 6)} s/h`, y: d.mean },
      ];
    },
  },
  {
    id: "orb-driven-dipole",
    title: "Orbit & Frequency Experiments · driven dual axes: the dipole clock's magnetic contribution",
    topics: ["magnetic-sources", "rule-3"],
    source: { file: ORB_JS, lines: [30, 32] },
    calls: `${DRIVEN_CALL}; d.magnetic over one precession cycle, d.magneticSpan, d.magnetHz`,
    pages: [ORB],
    params: drivenParams,
    axes: {
      x: { label: "fraction of one precession cycle" },
      y: { label: "magnetic contribution to the lag", sym: "Lam", unit: "s/h" },
    },
    note: "When his model says the retarded field is required, the stored samples are still his but he does not draw them; the label says so.",
    series: (get, p) => {
      const d = orbDriven(get, p);
      const m = Math.max(1, d.magnetic.length - 1);
      return [
        xy(
          d.retarded
            ? "Retarded field required (he withholds this trace)"
            : `Dipole clock at 0.5 m · swing ${d.magneticSpan.toExponential(4)} s/h, drive ${sig(d.magnetHz, 5)} Hz`,
          d.magnetic.map((_, i) => i / m),
          d.magnetic,
          { sym: "Lam" },
        ),
      ];
    },
  },
  {
    id: "orb-formation-tests",
    title: "Formation tests",
    topics: ["time-ring", "ring-array"],
    source: { file: `${TFL_DIR}/orbit-samples.js`, lines: [1, 1] },
    calls: "integratedOrbits[key].{orbits, radial, contact, gap} for the ten saved runs",
    pages: [ORB],
    axes: {
      x: { label: "periods tested before contact or the end of the run" },
      y: { label: "largest radial excursion (%)", scale: "log" },
    },
    series: (get) => {
      const rows = memo(get, "pg-orb-tests", () =>
        inPage<{ key: string; orbits: number; radial: number; contact: boolean }[]>(
          get,
          ORB,
          "return a.map(key=>{const r=integratedOrbits[key];return {key,orbits:r.orbits,radial:r.radial,contact:r.contact};});",
          ORB_KEYS,
        ),
      );
      const layout: Record<string, string> = {
        flat: "one plane",
        tilted: "inclined, equal radii",
        wide: "inclined, staggered radii",
        nested: "12 tilted rings + planets (97 bodies)",
      };
      return rows.map((r) => {
        const [count = "", kind = ""] = r.key.split("-");
        return dots(
          `${count}${count === "12" ? " rings" : " planets"} · ${layout[kind]} · ${r.contact ? "contact" : "clear over run"} · ${sig(r.orbits)} periods · ${sig(100 * r.radial)}%`,
          [r.orbits],
          [100 * r.radial],
          r.contact ? 8 : 5,
        );
      });
    },
  },
];

export const defs: PlotDef[] = [...olDefs, ...i3dDefs, ...mlDefs, ...ofDefs, ...l8Defs, ...orbDefs];

// ---------------------------------------------------------------------------------------------------
// The demos of these pages, one Visual each
// ---------------------------------------------------------------------------------------------------
const live = (
  id: string,
  title: string,
  where: string,
  shows: string,
  sources: string[],
  plots: string[],
  reason?: string,
): Visual => {
  const note = NOTES[id] ?? (id.startsWith("tfl-") ? TFL_NOTE : undefined);
  return {
    id: `archive-${id}`,
    kind: "archive-viewer",
    title,
    where,
    shows,
    ...(note ? { live: note[0], differences: note[1] } : {}),
    sources,
    plots,
    status: "live",
    ...(reason ? { reason } : {}),
  };
};

const NO_CAMERA =
  "His canvas is a projected 3D drawing with drag, zoom and focus controls; the plot uses the app's own 3D box, whose axes scale independently.";
const TFL_NOTE: [string, string[]] = [
  "The root toolkit's live plots listed here, which call the same lab scripts this page loads.",
  [
    "Not a separate copy of this page: it is redrawn by the toolkit group's plots, and their own differences (listed on the toolkit Visuals) apply.",
    "This page's visible level menu and settings rail are replaced by the sliders of those plots; settings they do not expose stay at his defaults.",
    "His page opens on level 7; each toolkit plot opens on its own default.",
  ],
];
/** id → [what the live plots show, every difference from his original]. */
const NOTES: Record<string, [string, string[]]> = {
  "ol-level-1": [
    "3D points for the 6 mass spheres, 3 outer magnets and the central magnet of each chamber at his positions, with his centre-clock readout in the legend; a level, pattern and motion slider.",
    [
      NO_CAMERA,
      "Solids are drawn as points, not as his shaded spheres and cylinders with spin stripes; trails, shell, axes, labels and wave rings (his six checkboxes, the overlay menu and the wave gain) are not drawn.",
      "His 64 separate motion checkboxes are one slider: none ticked (his opening state) or all ticked.",
      "His time and speed sliders are replaced by the plot clock at his default speed 0.05.",
      "The probe orbit marker and the metrics box are not in this plot (the orbit readouts are in ol-orbit-delay).",
      "Levels 1, 2 and 3 share one plot with a level slider (his level menu).",
    ],
  ],
  "ol-level-4-lattice": [
    "A 2D curve of 3600·latticePotential against radius out to 1.5 outer radii in µs/h, his centre delay as a line, the three layer radii and the outer moving clock as points; sliders for pitch, radius, cavity, layer ratio and altitude.",
    [
      "His page draws the lattice as a 3D array of sampled sites and prints readouts; the plot draws the radial clock-lag profile instead, which his page does not chart.",
      "The module menu (chamber or network), unit mass, speed mode and prescribed speed are not offered (chamber, 5,050,000 kg, circular: his defaults).",
      "Slider ranges cover part of his unbounded inputs (pitch 5–100 m, radius 1,000–20,000 km, altitude up to 5,000 km).",
      "Readouts for peak compactness, critical mass, local compactness, boundary and surface compactness and orbital period are not shown.",
      "The linked layered-lattice-cutaway plot draws his inspectionData sites, not this page's latticeGeometry subsample.",
    ],
  ],
  "ol-level-4-outer-gap": [
    "A 3D scene of the three chamber centres, their solids, the gap clock and the first 2 s of the clock and satellite paths, plus a 2D trace of the gap clock's gravity delay over his 10 s window with its mean; a case slider.",
    [
      NO_CAMERA,
      "Solids are points, not shaded bodies; chamber envelopes are not drawn.",
      "The scene plays his reference motion (gapSnapshot(config, time)) at 0.1 simulated s per second; his preview driven by the gap motion checkboxes and the comparison's rate factor is not reproduced.",
      "The 2D gravity trace is not on his page (he prints its mean in a table); the table's motion, clearance and gap columns appear only in legends.",
      "The y axis of the trace is his s/h × 1e21.",
    ],
  ],
  "ol-level-4-shell": [
    "A 2D log–log curve of shellAt(radius, mass).loss and .pressureRatio against shell mass, a point for his chosen shell mass and a line at the target loss; sliders for radius, shell mass and target.",
    [
      "His page prints readouts for one shell; the curve across masses is not on his page.",
      "The icosahedral planetary array drawing and its readouts (array mass, module mass, array delay, packing) are not drawn.",
      "Readouts for Schwarzschild radius, compactness, status, target mass and target networks are not shown; the 'Use Earth mass' and 'Apply target' buttons are not offered.",
      "Slider ranges cover part of his inputs (radius 1,000–100,000 km, shell mass 0.01–1,000 Earth masses).",
    ],
  ],
  "ol-level-5": [
    "A 2D view of his orbit plane (x–z) with the two or three lattices, the free-falling outer clock and its path, period, centre delay and probe lag in the legend; sliders for shape, separation and the masses of B and C.",
    [
      "Drawn flat in his orbit plane instead of his 3D canvas; lattices are points, not layered spheres, and the potential and wave overlays are not drawn.",
      "The module menu, 'Load light triple', the lattice settings link and the near-zero panel's inputs are not offered.",
      "Per-body rows (speed, cavity clock loss), clearance, tide and wave-lifetime readouts are not shown.",
      "Separation slider covers 20,000–300,000 km of his unbounded input.",
      "The formation turns once per 4 s of plot time; his page advances it by the 'formation' motion checkbox and time slider.",
    ],
  ],
  "ol-level-6": [
    "A 2D log plot of the three Level 6 probe-clock lags in µs/h read from his readouts, and the lab-model ring picture with the same three clocks.",
    [
      "His animated ring canvas (planets, central mass, orbit timeline, inertial or rotating frame, focus menu, overlays) is not redrawn from this page: its geometry is private to his script.",
      "Lags come from his four-digit readout (#clockRatio × 3600), not the full-precision value.",
      "The six orbit facts (period, spacing, mass ratio, compactness) are not plotted; they are read and checked in the test.",
      "Levels 6 and 7 share one probe plot with no level control.",
      "The ring picture (time-ring-clock-spots) uses fieldLab with his planet mass swapped in, a different code path that gives the same printed numbers.",
    ],
  ],
  "ol-level-7": [
    "A 2D log plot of the four Level 7 probe-clock lags in µs/h read from his readouts, and the lab-model formation pictures.",
    [
      "His animated twelve-ring canvas (timeline, reference frame, focus drill-down, overlays) is not redrawn from this page: its geometry is private to his script.",
      "Lags come from his four-digit readout (#clockRatio × 3600), not the full-precision value.",
      "The six orbit facts are not plotted; they are read and checked in the test.",
      "Levels 6 and 7 share one probe plot with no level control.",
      "The formation pictures (level-7-*) use fieldLab with his planet mass swapped in, a different code path that gives the same printed numbers.",
    ],
  ],
  "ol-orbit-calculator": [
    "A 2D log plot of his combined, gravity and motion delay per hour over his 0–20 s time range, with his formatted readouts and the speed in the legend; sliders for level, orbit frequency, chamber mass and the two probe motions.",
    [
      "His calculator prints live numbers at one instant; the plot draws them against his time slider's range, which his page does not chart.",
      "'Restore original orbit' and 'Match 2.420 ns/h speed' buttons and the two probe-plane rotation checkboxes are not offered.",
      "Readouts for radius, mean motion, proper time, difference from the centre and clearance are not shown.",
      "Chamber mass slider starts at 1,000 kg (his input allows 0, where every value is 0 and a log axis has nothing to draw).",
      "With no probe motion ticked (his opening state) the motion term is 0 and has no line.",
    ],
  ],
  "ol-clock-comparison": [
    "A 2D line of how far the probe clock is behind against the distant clock's seconds over one hour, with his duration() readouts per hour and per year in the legend; a level slider.",
    [
      "His two clock faces and lag dial are drawn as one line.",
      "The line is lagPerHour/3600 × distant time (his widget's branch for a new key or a rewind), not his running trapezoid sum over played time.",
      "The rate is each level's opening state; on his page it follows whatever the level is doing at that moment.",
      "For levels 6 and 7 only the exterior stationary clock is used, from his four-digit readout; his probe menu is not offered.",
      "The readouts '1 − rate', elapsed distant time and the probe note are not shown.",
    ],
  ],
  "ol-near-zero-clock-limit": [
    "A 2D log plot of schwarzschildClockTarget(rate).orbitRadius and .hoverGap against clock rate, with points at the chosen rate and at his limiting 0.707107 s/s; a rate slider with his range and default.",
    [
      "His panel prints three readouts for one rate; the curves across all rates are not on his page.",
      "Specific energy is not shown, and his status sentence is not shown.",
    ],
  ],
  "ol-nested-inspection": [
    "Three 3D plots from latticeInspection.scene(path): one ring, one lattice's sampled sites and one chamber's ten bodies.",
    [
      NO_CAMERA,
      "His click-through drill-down with a trail and focus menu is three fixed plots at paths ['0'], ['0','0'] and one chamber; other rings, lattices, chambers and the single-body level are not offered.",
      "Bodies are points and guide lines, not his shaded solids; his title and info text are in legends only.",
    ],
  ],
  "i3d-natural-orbit": [
    "A 3D scene of the 12 assemblies at 1 AU with their links and the central primary, playing one orbit in 10.5 s with the near and far probe lags in the legend, and a 2D plot of both lags over the orbit; a rotating or inertial view slider.",
    [
      NO_CAMERA,
      "Each assembly is one point; his enlarged seven-lattice ring glyphs around each site are not drawn.",
      "The near and far probe markers are not drawn (their positions are set inside his viewer); their lags are in the legend.",
      "The 2D lag plot is not on his page (he prints the two numbers for the current frame).",
      "Readouts for compactness, Schwarzschild radius, body compactness and the four findings are not shown; zoom, reset view, time slider and component picker are not offered.",
      "Lags are shown in µs/h (his ns/h ÷ 1000), as his page prints them.",
    ],
  ],
  "i3d-held-stasis": [
    "A 3D scene of the 12 held rings at 1 AU with their links, the holding force and the centre, near and far lags in the legend; and the lattice with the pull on each ring.",
    [
      NO_CAMERA,
      "Each ring is one point; his enlarged seven-lattice ring glyphs are not drawn.",
      "Near and far probe markers are not drawn; the three lags sit on a point at the centre.",
      "Compactness, Schwarzschild radius and magnetic support ratio readouts are not shown.",
      "The linked lattice-pull-held-still plot adds force arrows his page does not draw.",
    ],
  ],
  "i3d-release-from-rest": [
    "The explainer group's 3D contraction scene and the 2D plot of the centre, near and far lags against years, both from latticeTest.frames.",
    [
      NO_CAMERA,
      "Redrawn by the explainer group's two plots; their differences are listed on lattice-release.gif.",
      "The 2D lag plot is not on his page (he prints the current frame's numbers); the fixed or follow zoom menu is not offered.",
    ],
  ],
  "i3d-inspection": [
    "Three 3D plots from latticeInspection.scene(path): one ring, one lattice's sampled sites and one chamber's ten bodies.",
    [
      NO_CAMERA,
      "His component picker with a trail is three fixed plots; other components are not offered.",
      "The title and facts panel are in legends only.",
    ],
  ],
  "ml-ring-cases": [
    "A 2D view in ring radii of the 7 lattices, the central mass, the nominal positions and the gap clock for one case, playing its stored frames, with spacing error, closest gap, lag rate and orbit in the legend; sliders for case and nudge.",
    [
      "His page shows the three cases side by side; the plot shows one at a time with a case slider.",
      "The inertial view is not offered (rotating view only).",
      "Stored frames are stepped through in 10 s per run; his page blends neighbouring frames linearly on a shared orbit clock with a time slider.",
      "The accumulated lag (elapsedLagUs), the header facts (radius, mass ratio, period, spacing) and the three findings are not shown.",
      "Bodies are points, not sized disks; contact is not marked.",
    ],
  ],
  "ml-spacing-drift-chart": [
    "A 2D log plot of spacing error (%) against reference orbits for the three cases, with each run's end in the legend; a nudge slider.",
    [
      "His moving cursor at the current time is not drawn.",
      "His y axis tops out at a power of ten from the data and bottoms at 0.01%; the plot autoscales (values are floored at his 0.01%).",
      "Case names are his labels, with the end orbit added.",
    ],
  ],
  "of-ring": [
    "A 97 × 97 heatmap of lagAt over ±3.25 ring radii with the 7 lattices and the central mass, playing at his 0.8 orbits per second, and a 2D log plot of total and lattice-only lag along the probe line with the chosen probe clock's two readouts; sliders for sources and probe.",
    [
      "The map colour is log₁₀ of the lag; his is linear and clipped at a cap (10,500 or 900 ns/h).",
      "The probe marker and its range rings on the map are not drawn; the probe is a point on the profile only.",
      "His play button and 0–18 orbit time slider are the plot clock.",
      "The min–max band over the run and the three findings are not shown; the profile autoscales instead of his decade bounds.",
      "The two linked explainer plots redraw the same scene by another code path; their differences are listed on exterior-clocks.gif.",
    ],
  ],
  "of-array": [
    "A 97 × 97 heatmap of lagAt over ±3.25 AU with the 96 bodies, and a 2D log plot of total and lattice-only lag along the probe line with the chosen probe's readouts; sliders for sources and probe.",
    [
      "The map colour is log₁₀ of the lag; his is linear and clipped at a cap (360 or 19 ns/h).",
      "Bodies above and below the plane are drawn like the in-plane ones; his are hollow markers.",
      "The probe marker on the map and the findings text are not shown; the profile autoscales instead of his decade bounds.",
      "Profile samples that land on a body (infinite lag) are left out.",
    ],
  ],
  "l8-readings": [
    "A 2D log plot of the four clocks of a chosen level (his opening scope is Level 1) in s/h, and a second plot of nine clocks of the black-hole comparison as fractional loss; a level slider on the first, mass, spin and inclination on the second.",
    [
      "His table and three featured cards are drawn as points on a log axis.",
      "The black-hole plot leaves out his rows 'Clock embedded in a planet', 'Driven rider', 'Level 8 far clock' and the two Earth rows.",
      "The level plot leaves out the rows he adds from level 4 up (clock carried inside a planet, alternate core centre).",
      "Layout, original-chamber, dipole, reference, duration, limit, margin, hover, near, far and speed controls are not offered (his defaults); the hollow-cluster scope is in l8-hollow-cluster.",
      "Values are against infinity; his 'elapsed per reference second' and lag-over-duration columns are not shown.",
    ],
  ],
  "l8-ledger": [
    "A 2D log plot of the running total and each row's increment in s/h for the eleven ledger rows; a clock-position slider.",
    [
      "His table is drawn as a line and points; row names and notes are not shown except row 1.",
      "His opening scope (Level 1) shows rows 1–7 only; the plot always shows all rows through the black-hole orbit.",
      "The galaxy checkbox is fixed on (his default) and the Earth comparison sentences are not shown.",
      "Drawn on click (levelEight.embedded takes about a second).",
    ],
  ],
  "l8-tuning": [
    "A 2D log plot of the lag in s/h at levels 1–8 for his three layouts; a clock-role slider.",
    [
      "His table shows the chosen and the best layout per level with a change column and notes; the plot shows all three layouts as points.",
      "His opening scope shows levels 1–7 plus a hollow-cluster row; the plot shows levels 1–8 and no cluster row.",
      "Per-level arrangement menus and 'inspect' buttons are not offered; a failed finite spacing check is not marked.",
      "Drawn on click (about 1.5 s).",
    ],
  ],
  "l8-alternates": [
    "A 2D log plot in µs/h of the baseline and alternate planet clock, central surface and core centre for levels 6 and 7; sliders for tide budget and central body.",
    [
      "His table is drawn as points; orbit radius, tide and drift columns are not shown.",
      "'Read alternate' buttons are not offered.",
      "Drawn on click (about a second).",
    ],
  ],
  "l8-hollow-cluster": [
    "A 2D curve of the held-clock lag (ms/h) against distance from the centre on a log axis, with the centre, outer-edge and 10 × radius readouts as points; sliders for outer radius, inner edge and module.",
    [
      "His canvas of ten representative circular tracks is not drawn; the radial lag curve is not on his page (he lists the three readouts).",
      "Total mass is fixed at his default 10¹² solar masses; the diffuse, sparse and extreme presets are not offered.",
      "Compactness, circular speed, spacing, module diameter, encounter estimate and the finding sentence are not shown.",
      "Slider ranges cover part of his inputs (radius 1,000–100,000 pc).",
      "The centre readout is drawn at a third of the inner radius.",
    ],
  ],
  "l8-scene-3d": [
    "A 3D scene in light-days of the 12 formation centres moving along their 12 tracks around the black hole, with the nearby held clock; spin and inclination sliders.",
    [
      NO_CAMERA,
      "The inside view of one formation (focus menu, transported axes) is not offered.",
      "Mass, limit, margin, hover, near, far and speed inputs are fixed at his defaults; the phase slider is the plot clock (one cycle in 10 s, as his).",
      "Positions are in light-days (his metres ÷ fieldLab.LIGHT_DAY); his canvas has no axis units.",
      "The black hole is a point, not a disc of his horizon radius.",
    ],
  ],
  "l8-tide-check": [
    "A 2D log plot of the refined and coarse largest neighbour drift (%) against tide limit for his six stored runs, marked kept or lost, and a second plot of the stored clock lag in s/h.",
    [
      "His sweep table and status line are drawn as two plots.",
      "'Run selected tide check' and the sweep buttons are not offered.",
      "The system readout list (orbital radius, cycle, Hill radius and so on) is not shown; stored radii are in a legend.",
    ],
  ],
  "l8-passing-well-trace": [
    "A 2D line of his 513 trace values in µs/h against hours, with peak, swing and his note in the legend; a one-pass or one-orbit slider.",
    [
      "The x axis is in hours for both windows; his caption gives hours for one pass and years for one orbit, with no axis ticks.",
      "The y axis is absolute µs/h; his canvas scales the trace between its own minimum and maximum.",
      "The Level 8 inputs are his defaults; they are not offered here.",
    ],
  ],
  "orb-gravity": [
    "A 3D scene in km of the bodies and central mass playing his saved preview, with the path of body 1, and a 2D plot of each probe clock's variation around its mean in ns/h; formation and layout sliders.",
    [
      NO_CAMERA,
      "Only body 1's path is drawn; his canvas draws a trail for every body.",
      "The far-clock distance input is fixed at his default 1 light-day; focus, fit and phase controls are not offered.",
      "His trace gives each clock its own vertical scale; the plot uses one ns/h axis, so the smaller swing looks flat.",
      "The readings list (closest gap, radial excursion, one-plane control, tide bound) is not shown; the distant clock's steady value is a line at 0.",
    ],
  ],
  "orb-kerr": [
    "A 3D scene in km of the test bodies on his Kerr orbit with the track of body 1, stability and the rider's mean lag in the legend; sliders for formation, spin, inclination and orbit radius.",
    [
      NO_CAMERA,
      "Only body 1's track is drawn; his canvas draws one per body.",
      "His trace panel (a flat line at the mean lag) is given as a legend number.",
      "Polar cycle, nodal precession, radial stability coefficient and the nested-track rows are not shown.",
    ],
  ],
  "orb-driven": [
    "A 3D scene in km of the driven bodies over his trace window, a 2D trace of the rider's lag in s/h with its mean, and a 2D trace of the dipole clock's magnetic contribution; sliders for formation, the two speed bounds, axis ratio and drive ratio.",
    [
      NO_CAMERA,
      "No trails are drawn; inner planet orbits and surface rotation are not drawn.",
      "Frequency reference, dipole probe distance, timescale, swap and invert controls are not offered (his defaults).",
      "The two traces are separate plots with absolute axes; his are stacked, each on its own scale around its mean.",
      "The axis and frequency sweep table is not plotted; the speed-bound and frequency readouts are only partly in legends.",
    ],
  ],
  "orb-formation-tests": [
    "A 2D log scatter of the ten saved runs: periods tested against largest radial excursion (%), one legend entry per run with contact or clear.",
    [
      "His table is drawn as a scatter; the closest-gap and refinement columns are not shown.",
      "The current row is not highlighted.",
    ],
  ],
};
for (const k of ["ol-level-2", "ol-level-3"]) NOTES[k] = NOTES["ol-level-1"] as [string, string[]];

const TFL_LEVELS = [
  "Single chamber",
  "Eight-chamber cube",
  "Diamond network of cubes",
  "Planet lattice",
  "Orbiting binary",
  "Seven-planet ring",
  "Twelve-ring formation",
  "Galactic formation",
  "Einstein cluster of cubes",
  "Held well + ring stack",
  "Held well + stability shell",
];
/**
 * The Temporal Field Lab page is the root toolkit's engine, so its demos are redrawn by the toolkit
 * groups' plots: the plots of every toolkit Visual whose id starts with one of the prefixes.
 */
const toolkitPlots = (...prefixes: string[]) => {
  // only plots that exist in the visual groups right now (a toolkit Visual may name an older id)
  const drawn = new Set([g1, g2, g3, g4, tka, tkb].flatMap((g) => g.defs.map((d) => d.id)));
  return [
    ...new Set(
      [...tka.visuals, ...tkb.visuals]
        .filter((v) => prefixes.some((q) => v.id.startsWith(q)))
        .flatMap((v) => v.plots)
        .filter((id) => drawn.has(id)),
    ),
  ];
};
const TFL_SAME =
  "The page runs the same scripts as the root toolkit (temporal-field-lab/*.js are byte-identical to lab/*.js), so the toolkit's live plots redraw it.";

export const visuals: Visual[] = [
  // --- orbital-levels/time_machine.html ---
  ...(["one full chamber", "8-chamber cube", "full 3-level network"] as const).map((name, i) =>
    live(
      `ol-level-${i + 1}`,
      `${i + 1} — ${name}`,
      `${OL}:110`,
      `${[1, 8, 48][i]} chamber${i ? "s" : ""} with their ten moving solids each, and the live clock delay at the centre.`,
      [
        `${OL}:1032 chamberInstances(level, phases)`,
        `${OL}:720 chamberState(ch, index, pattern, phases)`,
        `${OL}:1057 worldSolids`,
        `${OL}:688 liveCalc → central`,
      ],
      ["ol-chamber-network", "ol-orbit-delay"],
    ),
  ),
  live(
    "ol-level-4-lattice",
    "Layered chamber lattice",
    `${OL}:306`,
    "A two-layer lattice of chambers the size of a planet: site count, mass, the clock lag at the centre and on an outer moving clock.",
    [`${OL}:505 latticeState(settings)`, `${OL}:951 latticePotential(lattice, radius)`],
    ["ol-lattice-potential", "layered-lattice-cutaway"],
    "His sampled lattice sites (latticeGeometry) are a display subsample and are not drawn; the cutaway plot uses his inspectionData sites.",
  ),
  live(
    "ol-level-4-outer-gap",
    "Prograde circumbinary gap",
    `${OL}:349`,
    "Two large chambers, a small satellite and a clock held in the gap, in three configurations with their gravity and motion delays.",
    [
      `${OL}:768 gapConfigurations`,
      `${OL}:1061 gapSnapshot(config, time)`,
      `${OL}:1099 summarizeGap`,
      `${OL}:1115 gapComparison()`,
    ],
    ["ol-outer-gap-scene", "ol-outer-gap-gravity"],
  ),
  live(
    "ol-level-4-shell",
    "Planetary array and ideal hollow shell",
    `${OL}:375`,
    "The clock loss at the centre of an ideal hollow shell of a chosen radius and mass, with the mass needed for a target loss.",
    [`${OL}:465 shellAt(radius, mass)`, `${OL}:476 planetaryState()`],
    ["ol-hollow-shell-loss"],
    "The twelve-network icosahedral array picture (arrayVertices) is not drawn; its one number, arrayDelay, is not plotted either.",
  ),
  live(
    "ol-level-5",
    "Level 5 · Mutual gravitational orbits",
    `${OL}:251`,
    "Two or three lattices in a mutual circular orbit, with a free-falling outer clock integrated around them.",
    [
      `${OL}:544 gravityOrbitState(lattice, settings)`,
      `${OL}:1431 gravityOrbitPositions`,
      `${OL}:1469 gravityProbeState(state, phase)`,
    ],
    ["ol-mutual-orbit"],
  ),
  live(
    "ol-level-6",
    "Level 6 · Seven-planet ring",
    `${OL}:110`,
    "Seven planets around a central mass, with three probe clocks (exterior, on Planet 1, on the central mass).",
    [
      `${OL_DIR}/orbital-levels.js:47 ring()`,
      `${OL_DIR}/orbital-levels.js:162 clockModel()`,
      `${OL_DIR}/orbital-levels.js:209 reportClock → clockCompare.update`,
    ],
    ["ol-ring-probe-clocks", "time-ring-clock-spots"],
    "The model is private to his script, so the probe lags are read from his own readouts. The ring picture comes from the lab model (time-ring-clock-spots), which gives the same 14.4, 24.0 and 68.3 µs/h.",
  ),
  live(
    "ol-level-7",
    "Level 7 · Twelve-ring formation",
    `${OL}:110`,
    "Twelve rings around one central mass, with four probe clocks.",
    [
      `${OL_DIR}/orbital-levels.js:435 ring(12, …)`,
      `${OL_DIR}/orbital-levels.js:178 clockChoices()`,
      `${OL_DIR}/orbital-levels.js:209 reportClock`,
    ],
    ["ol-ring-probe-clocks", "level-7-formation", "level-7-ring-one", "level-7-clocks"],
    "The model is private to his script, so the probe lags are read from his own readouts. The formation pictures come from the lab model with his planet mass swapped in (level-7-*), which gives the same 3.01 years, 19.91 µs/h and 12.04 ms/h.",
  ),
  live(
    "ol-orbit-calculator",
    "Orbiting critical temporal distortion point",
    `${OL}:418`,
    "A test clock orbiting through the chamber field: gravity, motion and combined delay per hour.",
    [`${OL}:670 orbitState`, `${OL}:688 liveCalc`, `${OL}:685 potentialAt`, `${OL}:686 srDeficit`],
    ["ol-orbit-delay"],
  ),
  live(
    "ol-clock-comparison",
    "Clock comparison",
    `${OL}:128`,
    "A distant observer's clock beside the level's probe clock, and how far the probe has fallen behind.",
    [
      `${OL_DIR}/clock-compare.js:124 clockCompare.update({lagPerHour, distant})`,
      `${OL_DIR}/clock-compare.js:12 duration()`,
    ],
    ["ol-clock-comparison"],
    "The clock faces and the lag dial are a drawing of the same lag and are not redrawn.",
  ),
  live(
    "ol-near-zero-clock-limit",
    "Near-zero clock-rate limit",
    `${OL}:287`,
    "Where a circular orbit or a hovering clock would have to sit, in Schwarzschild radii, for a chosen clock rate.",
    [`${OL}:585 schwarzschildClockTarget(rate)`],
    ["ol-near-zero-clock"],
  ),
  live(
    "ol-nested-inspection",
    "Nested drill-down: Ring → Lattice → Chamber → body",
    `${OL}:125`,
    "Opening one ring, one lattice, one chamber and one body of the formation, each from his frozen geometry.",
    [
      `${I3D_DIR}/inspection.js:33 latticeInspection.scene(path)`,
      `${I3D_DIR}/inspection-data.js:1 inspectionData`,
    ],
    ["nested-zoom-ring", "nested-zoom-planet", "nested-zoom-chamber"],
  ),
  // --- interplanetary-3d/index.html ---
  live(
    "i3d-natural-orbit",
    "Natural orbit",
    `${I3D}:83`,
    "Twelve assemblies orbiting a central primary, with the lag of a near-outside and a far probe over one orbit.",
    [`${I3D_DIR}/lattice-data.js:1 latticeTest.natural`, `${I3D_DIR}/viewer.js:106 drawFormation`],
    ["i3d-natural-orbit-scene", "i3d-natural-orbit-lags"],
    "The probe markers' positions are set inside his viewer and are not drawn; their lags are.",
  ),
  live(
    "i3d-held-stasis",
    "Held stasis",
    `${I3D}:84`,
    "The twelve rings held still on a cuboctahedron 1 AU apart, with the centre, near and far clock lags.",
    [`${I3D_DIR}/lattice-data.js:1 latticeTest.sites, .edges, .frames[0], .holdingForceN`],
    ["i3d-held-stasis-scene", "lattice-pull-held-still"],
  ),
  live(
    "i3d-release-from-rest",
    "Release from rest",
    `${I3D}:85`,
    "The same lattice let go: it contracts to the test cutoff in 3.71 years while the three clock lags rise.",
    [`${I3D_DIR}/lattice-data.js:1 latticeTest.frames[193]`],
    ["lattice-release-scene", "lattice-release"],
  ),
  live(
    "i3d-inspection",
    "Open a component",
    `${I3D}:109`,
    "The same nested drill-down as on the orbital-levels page.",
    [`${I3D_DIR}/inspection.js:33 latticeInspection.scene(path)`],
    ["nested-zoom-ring", "nested-zoom-planet", "nested-zoom-chamber"],
  ),
  // --- magnetic-lattice/index.html ---
  live(
    "ml-ring-cases",
    "Magnetic lattice test: gravity alone, Jupiter-scale dipoles, idealized feedback",
    `${ML}:147`,
    "The seven-lattice ring after a 300 km or 30 km nudge in three cases, with spacing error, closest gap and the gap clock's lag.",
    [
      `${RING_DATA}:1 ringExperiment.cases, .smallerCases (frames of simulate.py)`,
      `${ML_DIR}/animation.js:117 getPose`,
    ],
    ["ml-ring-case", "ring-nudge-gravity-alone", "ring-nudge-magnetic-feedback"],
  ),
  live(
    "ml-spacing-drift-chart",
    "How far the spacing drifts",
    `${ML}:123`,
    "Spacing error against reference orbits for the three cases, on a log axis.",
    [
      `${RING_DATA}:1 ringExperiment.cases[k].frames[].{orbit, errorPct}`,
      `${ML_DIR}/animation.js:192 drawChart`,
    ],
    ["ml-spacing-drift", "ring-nudge-spacing-error"],
  ),
  // --- magnetic-lattice/outside-field.html ---
  live(
    "of-ring",
    "One orbiting ring",
    `${OF}:64`,
    "A map of the lag of clocks held outside the orbiting ring, and the rates along a line through the probe clock.",
    [`${ML_DIR}/outside-field.js:51 lagAt(x, y, sources, length)`, `${ML_DIR}/outside-field.js:20 ringViews`],
    ["of-ring-map", "of-ring-profile", "held-clock-outside-ring", "held-clock-wobble"],
  ),
  live(
    "of-array",
    "Interplanetary lattice",
    `${OF}:65`,
    "The same map and probe line for the twelve-ring interplanetary lattice held at 1 AU.",
    [`${ML_DIR}/outside-field.js:51 lagAt`, `${ML_DIR}/outside-field.js:37 arrayBodies`],
    ["of-array-map", "of-array-profile"],
  ),
  // --- temporal-field-lab/index.html ---
  ...TFL_LEVELS.map((name, i) =>
    live(
      `tfl-level-${i + 1}`,
      `${i + 1} · ${name}`,
      `${TFL}:35`,
      `Level ${i + 1} of the full lab: the 3D temporal field canvas (warped lattice, clock-rate well, contour slices or field lines), the three probe clock readings and the level's settings rail.`,
      [
        "lab/viewer.js:122 configuration",
        "lab/viewer.js:2247 renderMap",
        "lab/model.js fieldLab.configuration / snapshot / gravity / magnetic",
      ],
      toolkitPlots(`toolkit-tk-level-${String(i + 1).padStart(2, "0")}-`),
      TFL_SAME,
    ),
  ),
  live(
    "tfl-level-12",
    "12 · Chamber icosahedron and beam",
    `${TFL}:35`,
    "The chamber icosahedron and its beam and pulse.",
    [
      "lab/viewer.js:1036 renderBeamMap",
      "lab/chamber-beam.js chamberBeam.frame",
      "lab/emitted-pulse.js emittedPulse.model",
    ],
    toolkitPlots("toolkit-l12-"),
    TFL_SAME,
  ),
  live(
    "tfl-level-13",
    "13 · Temporal crystal",
    `${TFL}:35`,
    "The temporal crystal's wave map and core build-up by frequency.",
    ["lab/viewer.js:1268 crystalSolve", "lab/temporal-crystal.js temporalCrystal.build / solve"],
    toolkitPlots("toolkit-l13-"),
    TFL_SAME,
  ),
  live(
    "tfl-level-14",
    "14 · Time stasis chamber",
    `${TFL}:35`,
    "The beam-fed crystal, the concentric shells and the focused-wave model.",
    [
      "lab/viewer.js:1814 renderStasisMap",
      "lab/stasis-wave.js createStasisWave",
      "lab/stasis-shells.js",
      "lab/stasis-focus.js",
    ],
    toolkitPlots("toolkit-l14-"),
    TFL_SAME,
  ),
  live(
    "tfl-level-15",
    "15 · Temporal-charge Time Chamber",
    `${TFL}:35`,
    "The temporal-charge chamber parts up to the calm Time Stasis Chamber.",
    ["lab/viewer.js:2067 renderCalmChamber", "lab/calm-chamber.js calmChamber", "lab/calm-chamber-data.js"],
    toolkitPlots("toolkit-l15-", "toolkit-calm-"),
    TFL_SAME,
  ),
  live(
    "tfl-wave-trace",
    "Temporal wave trace",
    `${TFL}:293`,
    "The lag of the core, near and far probe over one cycle, or across the speed range.",
    ["lab/viewer.js:2347 renderWave", "lab/viewer.js:197 sampled"],
    toolkitPlots("toolkit-tk-wave-trace"),
    TFL_SAME,
  ),
  live(
    "tfl-clock-race",
    "Ticking clocks at each level’s highest time dilation",
    `${TFL}:309`,
    "Each level's slowest clock ticking against the distant one.",
    ["lab/viewer.js:2470 renderTicking", "lab/lab-readings.js labReadings.peak"],
    toolkitPlots("toolkit-tk-ticking-clocks"),
    TFL_SAME,
  ),
  live(
    "tfl-compare-levels",
    "Compare all eleven levels",
    `${TFL}:318`,
    "Core, near and far clock lag for every level side by side.",
    ["lab/viewer.js:351 updateComparison"],
    toolkitPlots("toolkit-tk-compare-all-levels"),
    TFL_SAME,
  ),
  live(
    "tfl-ledger",
    "One clock, from the chamber up",
    `${TFL}:326`,
    "One planet clock's lag added up level by level.",
    ["lab/viewer.js:402 updatePanels", "lab/lab-readings.js labReadings.ledger"],
    toolkitPlots("toolkit-tk-one-clock-ledger"),
    TFL_SAME,
  ),
  live(
    "tfl-tuner",
    "Tune clock rates at every level",
    `${TFL}:332`,
    "Baseline, closer and wider layouts at each level and what they do to the clock.",
    ["lab/viewer.js:429 updatePanels", "lab/lab-readings.js labReadings.tuner"],
    toolkitPlots("toolkit-tk-tuner"),
    TFL_SAME,
  ),
  live(
    "tfl-findings",
    "What changes the planet clock?",
    `${TFL}:337`,
    "The alternate Level 6 and 7 layouts against the baseline.",
    ["lab/viewer.js:290 updateDesignControls", "lab/clock-designs.js clockDesigns.alternatives"],
    toolkitPlots("toolkit-tk-planet-clock-findings"),
    TFL_SAME,
  ),
  live(
    "tfl-rate-experiments",
    "Clock-rate experiments",
    `${TFL}:347`,
    "The chamber-beam frequency sweep.",
    ["lab/clock-rate-experiments.js:287", "lab/clock-rate-sweep-data.js clockRateSweepData.readings"],
    toolkitPlots("toolkit-tk-beam-frequency-sweep"),
    TFL_SAME,
  ),
  live(
    "tfl-slow-clock-designs",
    "Clock / Elapsed s/s / Model requirements",
    `${TFL}:355`,
    "Designs that reach one second per hundred reference seconds.",
    ["lab/clock-rate-experiments.js:360", "lab/clock-designs.js clockDesigns.heldStack"],
    toolkitPlots("toolkit-tk-slow-clock-designs"),
    TFL_SAME,
  ),
  live(
    "tfl-research-v2",
    "Temporal waves v2: what makes them, and what they do to clocks",
    `${TFL}:364`,
    "Four button-run studies: the network flip, a planet of cubes, a breathing planet and orbits.",
    ["lab/viewer.js:2831 runResearch", "lab/temporal-research.js temporalResearch"],
    toolkitPlots("toolkit-tk-research-"),
    TFL_SAME,
  ),
  // --- temporal-field-lab/level-8.html ---
  live(
    "l8-readings",
    "Readings for Level N",
    `${L8}:49`,
    "The clock table for a chosen level, or the black-hole comparison with held, free and reference clocks.",
    [
      `${L8_JS}:119 blackHoleClocks → levelEight.readings`,
      `${L8_JS}:144 inspectedClocks → levelEight.inspection`,
    ],
    ["l8-black-hole-readings", "l8-level-readings"],
    "The hollow-cluster scope of the same table is covered by l8-hollow-cluster; his Earth reference rows are not plotted.",
  ),
  live(
    "l8-ledger",
    "One clock, from the chamber up",
    `${L8}:59`,
    "One planet clock followed from its chamber into the black-hole orbit, row by row.",
    [`${L8_JS}:207 updateLedger`, "lab/level8-model.js levelEight.embedded(data, placement, beta, galactic)"],
    ["l8-ledger"],
  ),
  live(
    "l8-tuning",
    "Tune clock rates at every level",
    `${L8}:69`,
    "The lag of a held, nearby, free or driven clock at levels 1 to 8 for the baseline, closer and wider layouts.",
    [`${L8_JS}:239 updateTuning`, "lab/level8-model.js levelEight.tuning"],
    ["l8-tuning"],
  ),
  live(
    "l8-alternates",
    "Alternate Levels 6 and 7",
    `${L8}:77`,
    "Tide-screened alternates of the ring and the formation against their baselines.",
    [`${L8_JS}:281 showAlternates`, "lab/clock-designs.js clockDesigns.alternatives"],
    ["l8-alternates"],
  ),
  live(
    "l8-hollow-cluster",
    "A hollow galaxy of orbiting modules",
    `${L8}:87`,
    "A hollow cluster of orbiting modules and the lag of a clock held at its centre, edge and far outside.",
    [`${L8_JS}:298 showCluster`, "lab/clock-designs.js clockDesigns.cluster(inputs).loss(r)"],
    ["l8-hollow-cluster"],
    "The ten representative circular tracks in his canvas are a fixed drawing (level-8.js renderCluster) and are not redrawn.",
  ),
  live(
    "l8-scene-3d",
    "Level 8 in 3D",
    `${L8}:109`,
    "Twelve Level 7 formations on inclined orbits around a spinning black hole, with a nearby held clock.",
    [`${L8_JS}:402 renderScene`, "lab/level8-model.js levelEight.centers(data, t)"],
    ["l8-scene-3d"],
    "The inside view of one formation (childFrame, level-8.js:386) is his script's own transport drawing and is not redrawn.",
  ),
  live(
    "l8-tide-check",
    "How close can the full formation go?",
    `${L8}:115`,
    "Six stored tide checks: how much the inner formation's spacing drifts at each orbital radius.",
    [`${L8_CHECKS}:3 levelEightChecks`, "lab/level8-model.js levelEight.retained"],
    ["l8-tide-check", "l8-tide-check-lag"],
    "His 'Run selected tide check' button (levelEight.test, about a second) is not offered; the six stored runs are plotted.",
  ),
  live(
    "l8-passing-well-trace",
    "The passing well on a nearby clock",
    `${L8}:124`,
    "The lag the passing formations add to a clock held just outside their orbit.",
    [`${L8_JS}:435 sampleTrace`, "lab/level8-model.js levelEight.localContribution, .surfaceLoss, .centers"],
    ["l8-passing-well-trace"],
  ),
  // --- temporal-field-lab/orbits.html ---
  live(
    "orb-gravity",
    "Mutual gravity",
    `${ORB}:30`,
    "The saved N-body previews of 6, 7 or 12 bodies in four layouts, with three clock traces.",
    [
      `${ORB_JS}:34 setup`,
      `${TFL_DIR}/orbit-samples.js:1 integratedOrbits`,
      "lab/orbit-model.js orbitLab.integrateFrame, .potential, .probes",
    ],
    ["orb-gravity-scene", "orb-gravity-trace"],
  ),
  live(
    "orb-kerr",
    "Relativistic test orbits",
    `${ORB}:31`,
    "The same bodies as test orbits in a Kerr field, with the rider's mean lag and radial stability.",
    [`${ORB_JS}:124 kerrPoints`, "lab/orbit-model.js orbitLab.radialBench, .kerr"],
    ["orb-kerr-scene", "black-hole-orbit-clock"],
  ),
  live(
    "orb-driven",
    "Driven dual axes",
    `${ORB}:32`,
    "Bodies driven around two axes at chosen speed bounds, with the rider's lag and the dipole clock's swing.",
    [`${ORB_JS}:30 experiment → orbitLab.rateExperiment`, "lab/orbit-model.js orbitLab.drivenPoint"],
    ["orb-driven-scene", "orb-driven-trace", "orb-driven-dipole"],
    "His axis and frequency sweep table (ten more rateExperiment runs) is not plotted.",
  ),
  live(
    "orb-formation-tests",
    "Formation tests",
    `${ORB}:77`,
    "The ten saved integrations: contact or clear, periods tested and the largest radial excursion.",
    [`${ORB_JS}:317 fillTable`, `${TFL_DIR}/orbit-samples.js:1 integratedOrbits`],
    ["orb-formation-tests"],
  ),
];
