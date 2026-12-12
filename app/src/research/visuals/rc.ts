// Group rc: the HTML viewers of research-archive/rotating_chambers_research_archive (33 demos).
// His pages run unmodified (PlotDef.pages) and every plotted number is the return of one of their own
// functions, a read of their state or DOM readouts after their own step / draw code, or a row of his
// result CSV. The loops that drive his step functions are his: frame() / step() of each page and
// runCase() of receiver_processor_browser_test.py. Defaults are each page's values at load.
import type { Param, Series } from "@/plot/contract";
import { type Any, type LabGetter, lin, memo, type PageEval, type PlotDef } from "../plot-def";
import type { Visual } from "./types";

export const RC = "research-archive/rotating_chambers_research_archive";
const CR = `${RC}/clock_reversal_simulator.html`;
const ECHO = `${RC}/continuous_receiver_echo.html`;
const PROC = `${RC}/continuous_receiver_processor.html`;
const WAVE = `${RC}/nested_component_wave_lab_live_orbit.html`;
const SINGLE = `${RC}/single_chamber_3d_fixed.html`;
const ATLAS_PAGE = `${RC}/multi_chamber_orbital_atlas.html`;
const GAP_HTML = `${RC}/nested_chamber_3d_viewer.html`;
export const GAP_CSV = `${RC}/nested_chamber_3d_grid.csv`;
const REPORT = `${RC}/rotating_chambers_temporal_fields_report.html`;

const J = JSON.stringify;
const page = (get: LabGetter, path: string) => get<PageEval>(`page:${path}`);
const sl = (id: string, label: string, min: number, max: number, step: number, value: number): Param => ({
  id,
  label,
  min,
  max,
  step,
  value,
});
const col = (rows: number[][], i: number) => rows.map((r) => r[i] as number);
const pick = <T>(list: readonly T[], i: number) =>
  list[Math.max(0, Math.min(list.length - 1, Math.round(i)))] as T;
const signed = (v: number, n = 3) => `${v >= 0 ? "+" : ""}${v.toFixed(n)}`;
const circle = (R: number, n = 97) => {
  const a = lin(0, 2 * Math.PI, n);
  return { x: a.map((v) => R * Math.cos(v)), y: a.map((v) => R * Math.sin(v)) };
};

/** The last result per slot: his runs are redone only when a slider that feeds them moves. */
function latest<T>(get: LabGetter, slot: string, key: string, make: () => T): T {
  const h = memo(get, `rc-${slot}`, () => ({ key: "", value: undefined as unknown }));
  if (h.key !== key || h.value === undefined) {
    h.value = make();
    h.key = key;
  }
  return h.value as T;
}

// ---------------------------------------------------------------------------------------------
// clock_reversal_simulator.html

/** One display frame of his step(ts) loop, in ms (he caps a frame at 50 ms). */
export const CR_FRAME_MS = 1000 / 60;

interface CrRun {
  t: number[];
  g: number[];
  fe: number[];
  phase: number[];
  count: number[];
  /** his clock hand tip (SVG x2, y2), his #dirStat and #bigCount after each frame */
  hx: number[];
  hy: number[];
  dir: string[];
  big: string[];
  /** his hand's fixed end (SVG x1, y1) */
  hub: [number, number];
  gc: number | null;
  thresholdEq: string;
}

/** Sets his sliders, plays his own step(ts) loop from t = 0 to T at 1×, then puts his state back. */
export function crRun(get: LabGetter, p: Any): CrRun {
  const A = {
    fc: p.fc,
    fr: p.fr,
    fa: p.fa,
    ginf: p.ginf,
    tau: p.tau,
    T: p.T,
    stepsPerCycle: p.stepsPerCycle,
  };
  const key = J(A);
  return latest(get, "cr", key, () =>
    JSON.parse(
      page(
        get,
        CR,
      )(`(()=>{const A=${key};
const keep=[playing,simTime,lastFrame,phaseCycles,count,prevCount,history],speed0=els.speed.value;
for(const k in A)els[k].value=A[k];els.speed.value=1;
playing=true;simTime=0;lastFrame=null;phaseCycles=0;count=0;prevCount=0;history=[];
const p=getP(),h=vals.clockHand,o={t:[],g:[],fe:[],phase:[],count:[],hx:[],hy:[],dir:[],big:[]};let ts=0;
const put=()=>{const g=gOfT(simTime,p);o.t.push(simTime);o.g.push(g);o.fe.push(fEffOfG(g,p));o.phase.push(phaseCycles);o.count.push(count);o.hx.push(+h.getAttribute('x2'));o.hy.push(+h.getAttribute('y2'));o.dir.push(vals.dirStat.textContent);o.big.push(vals.bigCount.textContent)};
step(0);put();while(playing){ts+=${CR_FRAME_MS};step(ts);put()}
o.hub=[+h.getAttribute('x1'),+h.getAttribute('y1')];o.gc=gCrit(p);o.thresholdEq=vals.thresholdEq.textContent;
[playing,simTime,lastFrame,phaseCycles,count,prevCount,history]=keep;els.speed.value=speed0;render();
return JSON.stringify(o)})()`),
    ),
  );
}

const crParams: Param[] = [
  sl("fc", "clock mode f_c (Hz)", -5, 10, 0.1, 1),
  sl("fr", "reference f_r (Hz)", -5, 10, 0.1, 0),
  sl("fa", "auxiliary mode f_a (Hz)", 0, 40, 0.1, 21),
  sl("ginf", "final coupling g∞ (Hz)", 0, 10, 0.01, 6),
  sl("tau", "coupling build-up τ (s)", 0.2, 10, 0.1, 3),
  sl("T", "simulation length T (s)", 4, 30, 1, 16),
  sl("stepsPerCycle", "counter steps per cycle", 1, 16, 1, 4),
  sl("speed", "playback speed ×", 0.1, 4, 0.1, 1),
];
const crCalls =
  "step(ts) played from 0 to T with sliders fc, fr, fa, ginf, tau, stepsPerCycle (speed moves the playhead): gOfT(t, p), fEffOfG(g, p), phaseCycles, countFromPhase(phaseCycles, stepsPerCycle), gCrit(p); #clockHand, #dirStat, #bigCount, #thresholdEq as his render() writes them";
/** The frame of his run the play clock is at. */
export const crIndex = (r: CrRun, p: Any, t: number) => {
  const tc = (t * p.speed) % p.T;
  let i = 0;
  while (i < r.t.length - 1 && (r.t[i + 1] as number) <= tc) i++;
  return i;
};
const crBase = { topics: ["time-chamber"], calls: crCalls, params: crParams, pages: [CR], animate: true };

const clockReversalDefs: PlotDef[] = [
  {
    ...crBase,
    id: "clock-reversal-frequency",
    title: "Emergent Clock-Reversal Simulator: relative frequency",
    source: { file: CR, lines: [217, 229] },
    axes: { x: { label: "external time t (s)", sym: "t" }, y: { label: "relative frequency f_eff (Hz)" } },
    note: "His threshold text is printed as his page writes it: for the default modes gCrit(p) is null (“No real reversal threshold for these mode frequencies.”) although his own fEffOfG crosses zero in the same run. Not corrected here.",
    series: (get, p, t) => {
      const r = crRun(get, p);
      const i = crIndex(r, p, t);
      return [
        {
          kind: "line",
          label: `blue: relative frequency · t = ${(r.t[i] as number).toFixed(2)} s, g = ${(r.g[i] as number).toFixed(3)} Hz, f_eff = ${(r.fe[i] as number).toFixed(3)} Hz, ${r.dir[i]} · threshold status: ${r.thresholdEq}`,
          x: r.t,
          y: r.fe,
        },
      ];
    },
  },
  {
    ...crBase,
    id: "clock-reversal-count",
    title: "Emergent Clock-Reversal Simulator: count",
    source: { file: CR, lines: [265, 351] },
    axes: { x: { label: "external time t (s)", sym: "t" }, y: { label: "digital count" } },
    note: "The count is the one his step() keeps (trapezoid phase sum, one step per 1/60 s frame).",
    series: (get, p, t) => {
      const r = crRun(get, p);
      const i = crIndex(r, p, t);
      return [
        {
          kind: "line",
          label: `gold: count · now ${r.count[i]} (display ${r.big[i]}), phase cycles = ${(r.phase[i] as number).toFixed(3)}, ${r.dir[i]}`,
          x: r.t,
          y: r.count,
        },
      ];
    },
  },
  {
    ...crBase,
    id: "clock-reversal-hand",
    title: "Emergent Clock-Reversal Simulator: phase clock",
    source: { file: CR, lines: [286, 292] },
    axes: {
      x: { label: "his SVG x (px)", range: [55, 215] },
      y: { label: "−(his SVG y) (px)", range: [-200, -40] },
    },
    note: "The hand is read from his #clockHand after each of his frames; SVG y grows downward, so it is drawn negated.",
    series: (get, p, t) => {
      const r = crRun(get, p);
      const i = crIndex(r, p, t);
      return [
        {
          kind: "line",
          label: `phase clock hand · count ${r.big[i]} · ${r.dir[i]}`,
          x: [r.hub[0], r.hx[i] as number],
          y: [-r.hub[1], -(r.hy[i] as number)],
        },
      ];
    },
  },
];

// ---------------------------------------------------------------------------------------------
// continuous_receiver_echo.html / continuous_receiver_processor.html: the chamber clock

const GEOM = ["overlap", "perp"] as const;
const CENTER = ["co", "still", "counter", "orbit", "antiOrbit", "spin", "antiSpin", "off"] as const;
const MODEL = [
  "det",
  "mod",
  "beta",
  "rot",
  "ginf",
  "tau",
  "orbit",
  "spin",
  "outer",
  "central",
  "mass",
  "displacement",
  "fg",
] as const;

/** p for his field/stepState, from the slider values. */
export const chamberP = (p: Any) => ({
  ...Object.fromEntries(MODEL.map((k) => [k, p[k]])),
  geom: pick(GEOM, p.geom),
  center: pick(CENTER, p.center),
  dropout: p.dropout >= 0.5,
});

/** columns of a sampled observe() row */
export const K = {
  t: 0,
  phase: 1,
  count: 2,
  rate: 3,
  amp: 4,
  g: 5,
  eig: 6,
  control: 7,
  controlCount: 8,
  zr: 9,
  zi: 10,
  a: 11,
  o: 12,
  s: 13,
  cm: 14,
  rx: 15,
  ry: 16,
  bx: 17,
  by: 18,
  vis: 19,
  Q: 20,
  pop: 21,
  valid: 22,
} as const;
/** The same row, as an expression on his observe() result `o` (shared with the test). */
export const CHAMBER_ROW =
  "[o.t,o.phase,o.count,o.rate,o.amp,o.g,o.eig,o.control,o.controlCount,o.zr,o.zi,o.f.a,o.f.o,o.f.s,o.f.cm,o.f.rx,o.f.ry,o.f.bx,o.f.by,o.f.vis,o.f.Q,o.pop,+o.valid]";

interface ChamberRun {
  rows: number[][];
  peak: number;
  firstReverse: number | null;
  minAmp: number;
  centralRate: number;
}

/** His frame() loop without the receiver: initial(), then stepState(s, p) kept every SAMPLE_EVERY steps. */
export function chamberRun(get: LabGetter, file: string, p: Any): ChamberRun {
  const key = J([chamberP(p), p.window]);
  return latest(get, `chamber-${file}`, key, () =>
    JSON.parse(
      page(
        get,
        file,
      )(`(()=>{const [A,win]=${key};const p=Object.assign({},defaults,A),s=initial(),rows=[];
const put=o=>rows.push(${CHAMBER_ROW});
put(observe(s,p));const n=Math.round(win/DT);for(let i=0;i<n;i++){const o=stepState(s,p);if(s.steps%SAMPLE_EVERY===0)put(o)}
return JSON.stringify({rows,peak:s.peak,firstReverse:s.firstReverse,minAmp:s.minAmp,centralRate:centralRate(p)})})()`),
    ),
  );
}

const chamberParams: Param[] = [
  sl("det", "initial beat frequency (Hz)", 0.2, 3, 0.05, 1),
  sl("mod", "opposing modulation (Hz)", 0, 1, 0.01, 0.12),
  sl("beta", "amplitude balance modulation β", 0, 2, 0.05, 0.45),
  sl("rot", "wave rotation (Hz)", -6, 6, 0.25, 2),
  sl("ginf", "coupling scale (Hz; his “Reversal demo” preset is 8, “Below threshold” 2.5)", 0, 12, 0.001, 0),
  sl("tau", "coupling buildup time (s)", 0.05, 10, 0.01, 3),
  sl("orbit", "outer orbital rotation (Hz)", -6, 6, 0.25, 2),
  sl("spin", "outer spin, relative to orbit (Hz)", -8, 8, 0.25, 3),
  sl("outer", "outer field modulation", 0, 0.8, 0.05, 0.25),
  sl("central", "central magnet influence", 0, 1, 0.05, 0.8),
  sl("mass", "mass of each object (kg)", 0, 40, 1, 10),
  sl("displacement", "mass displacement (m)", 0, 0.075, 0.005, 0.05),
  sl("fg", "mass oscillation rate (Hz)", 0.25, 3, 0.25, 1),
  sl(
    "geom",
    "geom: spatial geometry (0 overlapping, separate polarizations; 1 perpendicular axes)",
    0,
    1,
    1,
    0,
  ),
  sl(
    "center",
    "center: central magnet (0 co-rotating with wave, 1 stationary, 2 counter-rotating with wave, 3 with outer orbit, 4 against outer orbit, 5 with outer lab spin, 6 against outer lab spin, 7 absent)",
    0,
    7,
    1,
    0,
  ),
  sl("dropout", "dropout: detector blackout (0 off, 1 hold count)", 0, 1, 1, 0),
  sl("window", "history window (s)", 10, 120, 5, 30),
  sl("speed", "playback speed ×", 0.1, 3, 0.1, 1),
];
const chamberCalls =
  "initial(), then stepState(s, p) every DT with p = {det, mod, beta (β), rot, ginf, tau, orbit, spin, outer, central, mass, displacement, fg, geom, center, dropout}, kept every SAMPLE_EVERY steps for window seconds (speed moves the playhead); each row is observe(s, p) with field(s, p)";
const chamberNote =
  "Sliders start at his page-load values (“No auxiliary coupling”: coupling scale 0 Hz, so nothing reverses); set coupling scale to 8 Hz for his “Reversal demo” preset. The run restarts from initial() when a slider moves and replays the first window seconds; his page keeps its state and runs on.";

export const chamberAt = (r: ChamberRun, p: Any, t: number) => {
  const tc = (t * p.speed) % p.window;
  const dt = ((r.rows[1]?.[K.t] as number) ?? 1) - ((r.rows[0]?.[K.t] as number) ?? 0);
  const i = Math.max(0, Math.min(r.rows.length - 1, Math.floor(tc / dt + 1e-9)));
  return { i, row: r.rows[i] as number[], soFar: r.rows.slice(0, i + 1) };
};
const direction = (row: number[]) =>
  !row[K.valid]
    ? "DETECTOR HOLD"
    : Math.abs(row[K.rate] as number) < 0.02
      ? "NEAR ZERO"
      : (row[K.rate] as number) < 0
        ? "REVERSE"
        : "FORWARD";

function chamberDefs(file: string, prefix: string, name: string, at: (line: number) => number): PlotDef[] {
  const base = {
    topics: ["time-chamber"],
    calls: chamberCalls,
    params: chamberParams,
    pages: [file],
    animate: true,
  };
  /** One strip of his History graph: the trace so far, his dashed comparison, the zero line, the current point. */
  const strip = (
    id: string,
    title: string,
    unit: string,
    key: keyof typeof K,
    other: keyof typeof K,
    names: [string, string],
    readout: (row: number[], r: ChamberRun) => string,
  ): PlotDef => ({
    ...base,
    id: `${prefix}-${id}`,
    title: `${name}: History · ${title}`,
    source: { file, lines: [at(45), at(55)] },
    axes: { x: { label: "external time (s)", sym: "t" }, y: { label: unit } },
    note: chamberNote,
    series: (get, p, t) => {
      const r = chamberRun(get, file, p);
      const { row, soFar } = chamberAt(r, p, t);
      const x = col(soFar, K.t);
      return [
        { kind: "line", label: names[0], x, y: col(soFar, K[key]) },
        { kind: "line", label: names[1], x, y: col(soFar, K[other]), dashed: true },
        { kind: "hline", label: "0", y: 0 },
        {
          kind: "points",
          label: `t = ${(row[K.t] as number).toFixed(2)} s: ${readout(row, r)}`,
          x: [row[K.t] as number],
          y: [row[K[key]] as number],
          size: 5,
        },
      ];
    },
  });
  return [
    {
      ...base,
      id: `${prefix}-chamber-top-view`,
      title: `${name}: Chamber · top view`,
      source: { file, lines: [at(35), at(40)] },
      axes: {
        x: { label: "W ← x (m) → E", range: [-0.3, 0.3] },
        y: { label: "S ← y (m) → N", range: [-0.3, 0.3] },
      },
      note: `${chamberNote} Masses sit at his rx, ry; angles are his a, o, s, cm. The coil orbit radius (114 px), wave length (±92 px), magnet lengths and arrow length (62 px) are his canvas sizes at his 840 px/m: drawing sizes, not model lengths.`,
      series: (get, p, t) => {
        const r = chamberRun(get, file, p);
        const { row } = chamberAt(r, p, t);
        const v = (k: keyof typeof K) => row[K[k]] as number;
        const P = chamberP(p);
        const px = 1 / 840;
        const axis = (label: string, ang: number, half: number, extra: Partial<Series> = {}): Series =>
          ({
            kind: "line",
            label,
            x: [-half * Math.cos(ang), half * Math.cos(ang)],
            y: [-half * Math.sin(ang), half * Math.sin(ang)],
            ...extra,
          }) as Series;
        const track = circle(114 * px);
        const bn = Math.hypot(v("bx"), v("by")) || 1;
        const ox = 114 * px * Math.cos(v("o"));
        const oy = 114 * px * Math.sin(v("o"));
        const out: Series[] = [
          {
            kind: "points",
            label: `moving masses (${p.mass} kg): E/W at ±${v("rx").toFixed(4)} m, N/S at ±${v("ry").toFixed(4)} m · directional tide Q = ${v("Q").toExponential(2)} s⁻²`,
            x: [v("rx"), -v("rx"), 0, 0],
            y: [0, 0, v("ry"), -v("ry")],
            size: 9,
          },
          axis("wave A", v("a"), 92 * px),
          axis("wave B", v("a") + (P.geom === "perp" ? Math.PI / 2 : 0), 92 * px, { dashed: true }),
          { kind: "line", label: "outer magnet orbit", x: track.x, y: track.y, dashed: true },
          {
            kind: "line",
            label: `OUTER COIL: orbit ${p.orbit.toFixed(2)} Hz · lab spin ${(p.orbit + p.spin).toFixed(2)} Hz`,
            x: [ox - 28 * px * Math.cos(v("s")), ox + 28 * px * Math.cos(v("s"))],
            y: [oy - 28 * px * Math.sin(v("s")), oy + 28 * px * Math.sin(v("s"))],
          },
          {
            kind: "vectors",
            label: `outer field at the centre · g = ${v("g").toFixed(3)} Hz · β visibility ${v("vis").toFixed(3)}`,
            origins: new Float32Array([0, 0]),
            dirs: new Float32Array([(62 * px * v("bx")) / bn, (62 * px * v("by")) / bn]),
          },
        ];
        if (P.center !== "off")
          out.push(axis(`CENTRAL MAGNET: ${r.centralRate.toFixed(2)} Hz lab`, v("cm"), 25 * px));
        return out;
      },
    },
    {
      ...base,
      id: `${prefix}-iq-plane`,
      title: `${name}: Phase detector · I/Q plane`,
      source: { file, lines: [at(45), at(51)] },
      axes: {
        x: { label: "I", range: [-1.15, 1.15] },
        y: { label: "Q", range: [-1.15, 1.15] },
      },
      note: `${chamberNote} z = conj(a) × reference amplitude from his observe(), drawn at 2·z as on his canvas, so his outer circle is full coherence. The trail is his: the last 1.1 s.`,
      series: (get, p, t) => {
        const r = chamberRun(get, file, p);
        const { i, row } = chamberAt(r, p, t);
        const dt = (r.rows[1]?.[K.t] as number) - (r.rows[0]?.[K.t] as number);
        const trail = r.rows.slice(Math.max(0, i - Math.round(1.1 / dt)), i + 1);
        const unit = circle(1);
        const half = circle(0.5);
        const zr = row[K.zr] as number;
        const zi = row[K.zi] as number;
        const state = row[K.valid]
          ? (row[K.rate] as number) < 0
            ? "REVERSE PHASE ↻"
            : "FORWARD PHASE ↺"
          : "DETECTOR BLACKOUT · HOLD";
        return [
          { kind: "line", label: "detector circle", x: unit.x, y: unit.y, dashed: true },
          { kind: "line", label: "half circle", x: half.x, y: half.y, dashed: true },
          {
            kind: "line",
            label: "last 1.1 s",
            x: trail.map((q) => 2 * (q[K.zr] as number)),
            y: trail.map((q) => 2 * (q[K.zi] as number)),
          },
          {
            kind: "line",
            label: `${state} · Angle ${((Math.atan2(zi, zr) * 180) / Math.PI).toFixed(1)}° · coherence ${(row[K.amp] as number).toFixed(3)} · count ${row[K.count]}`,
            x: [0, 2 * zr],
            y: [0, 2 * zi],
          },
        ];
      },
    },
    strip(
      "phase-history",
      "Relative phase (cycles)",
      "relative phase (cycles)",
      "phase",
      "control",
      ["relative phase", "zero auxiliary coupling, same detuning"],
      (row, r) =>
        `unwrapped relative phase ${(row[K.phase] as number).toFixed(3)} cycles · ${r.firstReverse === null ? "no negative phase rate yet" : `first negative phase rate at ${r.firstReverse.toFixed(2)} s`} (whole window)`,
    ),
    strip(
      "rate-history",
      "Relative frequency (Hz)",
      "relative frequency (Hz)",
      "rate",
      "eig",
      ["measured relative frequency", "instantaneous eigenfrequency estimate"],
      (row) =>
        `${signed(row[K.rate] as number)} Hz ${direction(row)} · coupling g(t) ${(row[K.g] as number).toFixed(3)} Hz · dressed-mode estimate ${(row[K.eig] as number).toFixed(3)} Hz · readout amplitude ${(100 * (row[K.amp] as number)).toFixed(1)}% · auxiliary population ${(100 * (row[K.pop] as number)).toFixed(2)}%`,
    ),
    strip(
      "count-history",
      "Persistent signed count",
      "signed count (quadrature transitions)",
      "count",
      "controlCount",
      ["retained digital count", "zero auxiliary coupling count"],
      (row, r) => `count ${row[K.count]} · peak count ${r.peak} (whole window)`,
    ),
  ];
}

// ---------------------------------------------------------------------------------------------
// the coherent receiver and the processor (page state: rx, proc)

const MODES = ["live", "input", "off"] as const;
/** The slider's integer as his 5-digit bit string (his default "10110" = 22). */
export const bits = (n: number) => Math.round(n).toString(2).padStart(5, "0");

interface RxRun {
  rows: number[][]; // t, input, outR, outI, q, phase, energy, incident, outgoing
  procRows: number[][]; // t, f, energy (his procRecord)
  modes: number[][];
  off: number | null;
  sent: string;
  decoded: string;
  inE: number;
  postE: number;
  energy: number;
  minF: number | null;
  /** his readouts after rxRender() / procRender() at the end of the run, by element id */
  read: Record<string, string>;
  RN: number;
  tEnd: number;
}
export const rxArgs = (p: Any) => ({
  msg: bits(p.message ?? 22),
  target: p.rxTarget ?? 6.633,
  loss: p.rxLoss ?? 0,
  mode: pick(MODES, p.processorMode ?? 0),
  gain: p.procGain ?? 1,
  drift: p.procDrift ?? 0,
});

/**
 * runCase() of his receiver_processor_browser_test.py, on his page: defaults, tau .12, coupling 0,
 * the bit train from 0.5 s, stepState + rxStep every DT until 4.2 s after the train, setTarget(target)
 * when the transmitter turns off. His own rxRender / procRender write the end readouts. His page state
 * and inputs are put back afterwards.
 */
export function rxRun(get: LabGetter, file: string, p: Any): RxRun {
  const key = J(rxArgs(p));
  return latest(get, `rx-${file}`, key, () =>
    JSON.parse(
      page(
        get,
        file,
      )(`(()=>{const A=${key},hasProc=typeof processorInitial==='function';
const ids=[...Object.keys(defaults),'rxLoss','geom','center','quickCoupling','rxTarget'].concat(hasProc?['processorMode','procGain','procDrift']:[]);
const keepV=ids.map(k=>$(k).value),keepD=$('dropout').checked,keepHint=$('rxHint').textContent,keepG=[p,state,rx,current,playing,hasProc?proc:null];
playing=false;
for(const[k,v]of Object.entries(defaults))$(k).value=v;$('tau').value=.12;$('ginf').value=0;$('geom').value='overlap';$('center').value='co';$('dropout').checked=false;$('rxLoss').value=A.loss;
if(hasProc){$('processorMode').value=A.mode;$('procGain').value=A.gain;$('procDrift').value=A.drift}
liveChange();state=initial();rx=receiverInitial();if(hasProc)proc=processorInitial();
const start=.5,end=start+A.msg.length*RSLOT;rx.tx={bits:A.msg,start,end};
let switched=false,nrow=0;const modes=[];
while(state.t<end+4.2){const t=state.t,b=state.b,m=b+(p.ginf-b)*(-Math.expm1(-DT/(2*p.tau)));stepState(state,p,DT);rxStep(t,b,m,state.b,DT);
if(!switched&&rx.off!==null){switched=true;setTarget(A.target)}
if(rx.rows.length>nrow){nrow=rx.rows.length;if(nrow%5===1){const a=[];for(let j=0;j<RN;j+=4)a.push(rx.a[2*j],rx.a[2*j+1]);modes.push(a)}}}
rxRender();if(hasProc)procRender();const read={};
for(const k of ['rxStatus','rxQ','rxEnergy','rxInEnergy','rxOutEnergy','sentBits','echoBits'].concat(hasProc?['procFidelity','procStateFidelity','procMin','procResidual']:[]))read[k]=$(k).textContent;
const out={rows:rx.rows.map(r=>[r.t,r.input,r.outR,r.outI,r.q,r.phase,r.energy,r.incident,r.outgoing]),procRows:hasProc?proc.rows.map(r=>[r.t,r.f,r.energy]):[],modes,off:rx.off,sent:rx.sent,decoded:rx.decoded,inE:rx.inE,postE:rx.postE,energy:rx.energy,minF:hasProc?proc.min:null,read,RN,tEnd:state.t};
[p,state,rx,current,playing]=keepG;if(hasProc)proc=keepG[5];ids.forEach((k,i)=>{$(k).value=keepV[i]});$('dropout').checked=keepD;$('rxHint').textContent=keepHint;labels();render();
return JSON.stringify(out)})()`),
    ),
  );
}

const rxParams: Param[] = [
  sl("message", "message: 5 bits, the slider value in binary (his 10110 = 22)", 0, 31, 1, 22),
  sl(
    "rxTarget",
    "rxTarget: live coupling target after transmitter off (Hz; 0 store, threshold 4.583, echo target 6.633)",
    0,
    12,
    0.001,
    6.633,
  ),
  sl("rxLoss", "rxLoss: memory energy loss rate (s⁻¹)", 0, 1, 0.01, 0),
  sl("speed", "playback speed ×", 0.1, 3, 0.1, 1),
];
const procParams: Param[] = [
  ...rxParams.slice(0, 3),
  sl(
    "processorMode",
    "processorMode: connection (0 bidirectional field, 1 disconnect after transmission, 2 uncoupled)",
    0,
    2,
    1,
    0,
  ),
  sl("procGain", "procGain: processor interaction strength ×", 0, 2, 0.05, 1),
  sl("procDrift", "procDrift: independent drift (rad/s)", 0, 2, 0.01, 0),
  sl("speed", "playback speed ×", 0.1, 3, 0.1, 1),
];
const rxCalls =
  "his “Run echo demo”: defaults with tau .12, ginf 0; rx.tx = {bits: message, start: .5}; stepState(state, p, DT); rxStep(t, b0, bmid, b1, DT) until 4.2 s after the train; setTarget(rxTarget) at transmitter off; loss = rxLoss; rows = rx.rows; rxRender() readouts (speed moves the playhead)";
const procCalls = `${rxCalls}; processorMode, procGain, procDrift feed procStep(e, dt, mode, gain, drift); proc.rows from procRecord(t); procRender() readouts`;
const rxNote =
  "The run is his “Run echo demo (reset)” as scripted by runCase() of his receiver_processor_browser_test.py (the recipe behind receiver_processor_test_results.json), restarted when a slider moves. The coupling target starts at 6.633 Hz, the value his demo sets itself when the transmitter turns off (his slider reads 0 Hz at page load, before anything is sent).";

export const rxAt = (r: RxRun, p: Any, t: number) => {
  const tc = (t * p.speed) % r.tEnd;
  const dt = (r.rows[1]?.[0] as number) - (r.rows[0]?.[0] as number);
  const i = Math.max(0, Math.min(r.rows.length - 1, Math.floor(tc / dt + 1e-9)));
  return { i, row: r.rows[i] as number[] };
};
const txOff = (r: RxRun, now: number, lo: number, hi: number, label: string): Series[] =>
  r.off === null || r.off > now
    ? []
    : [{ kind: "line", label, x: [r.off, r.off], y: [lo, hi], dashed: true }];

function receiverDefs(file: string, prefix: string, name: string, at: (line: number) => number): PlotDef[] {
  const base = { topics: ["time-chamber"], calls: rxCalls, params: rxParams, pages: [file], animate: true };
  return [
    {
      ...base,
      id: `${prefix}-transmit-recover`,
      title: `${name}: Transmit → store → recover`,
      source: { file, lines: [at(73), at(84)] },
      axes: { x: { label: "external time (s)", sym: "t" }, y: { label: "field · I" } },
      note: rxNote,
      series: (get, p, t) => {
        const r = rxRun(get, file, p);
        const { i, row } = rxAt(r, p, t);
        const soFar = r.rows.slice(0, i + 1);
        const x = col(soFar, 0);
        return [
          {
            kind: "line",
            label: `Incoming field · I · t = ${(row[0] as number).toFixed(2)} s: memory phase rate q ${signed(row[4] as number)}, stored signal energy ${(row[6] as number).toFixed(4)}, incident field energy ${(row[7] as number).toFixed(4)}`,
            x,
            y: col(soFar, 1),
          },
          {
            kind: "line",
            label: `Outgoing field · I · at the end of the run: transmitted sequence ${r.read.sentBits}, detected outgoing pulses ${r.read.echoBits}, post-shutdown / total incident energy ${r.read.rxOutEnergy}`,
            x,
            y: col(soFar, 2),
          },
          ...txOff(r, row[0] as number, -1.15, 1.15, "TX off"),
        ];
      },
    },
    {
      ...base,
      id: `${prefix}-memory-modes`,
      title: `${name}: Coherent memory · complex mode amplitudes`,
      source: { file, lines: [at(60), at(78)] },
      axes: { x: { label: "Re a_j" }, y: { label: "Im a_j" } },
      note: `${rxNote} Every fourth mode of rx.a (81 of 321), as he draws them, at snapshots every 50 ms of his run.`,
      series: (get, p, t) => {
        const r = rxRun(get, file, p);
        const { i } = rxAt(r, p, t);
        const k = Math.max(0, Math.min(r.modes.length - 1, Math.floor(i / 5)));
        const a = r.modes[k] as number[];
        const row = r.rows[Math.min(r.rows.length - 1, 5 * k)] as number[];
        const x: number[] = [];
        const y: number[] = [];
        for (let j = 0; j < a.length; j += 2) {
          x.push(0, a[j] as number);
          y.push(0, a[j + 1] as number);
        }
        const q = row[4] as number;
        return [
          {
            kind: "line",
            label: `${a.length / 2} of ${r.RN} shown · t = ${(row[0] as number).toFixed(2)} s · ${q < 0 ? "negative" : "positive"} detuning rate (q ${signed(q)}) · internal detuning coordinate ${(row[5] as number).toFixed(2)} s`,
            x,
            y,
          },
        ];
      },
    },
  ];
}

const processorDefs: PlotDef[] = [
  {
    id: "receiver-processor-fidelity",
    title: "Receiver + reversible processor: Recover the message · undo its effects",
    topics: ["time-chamber"],
    source: { file: PROC, lines: [65, 68] },
    calls: procCalls,
    params: procParams,
    pages: [PROC],
    animate: true,
    axes: { x: { label: "external time (s)", sym: "t" }, y: { label: "fraction", range: [0, 1] } },
    note: `${rxNote} With the defaults this is cases[0] of receiver_processor_test_results.json.`,
    series: (get, p, t) => {
      const r = rxRun(get, PROC, p);
      const { i, row } = rxAt(r, p, t);
      const soFar = r.procRows.slice(0, i + 1);
      const now = pick(r.procRows, i);
      const x = col(soFar, 0);
      return [
        {
          kind: "line",
          label: `Blue: processor operation fidelity · now ${(100 * (now[1] as number)).toFixed(4)}% · at the end of the run: fidelity to identity ${r.read.procFidelity}, state restoration (initial |0⟩) ${r.read.procStateFidelity}, lowest in run ${r.read.procMin}`,
          x,
          y: col(soFar, 1),
        },
        {
          kind: "line",
          label: `gold: remaining receiver energy / incident energy · at the end of the run ${r.read.procResidual}`,
          x,
          y: col(soFar, 2),
        },
        ...txOff(r, row[0] as number, 0, 1, "transmitter shutdown"),
      ];
    },
  },
];

// ---------------------------------------------------------------------------------------------
// nested_component_wave_lab_live_orbit.html

const WAVE_PATTERN = ["fixed", "sync", "alternating", "traveling"] as const;
const WAVE_READS = [
  "centerRead",
  "orbitRead",
  "liveRadius",
  "liveSpeed",
  "liveGravity",
  "liveMotion",
  "liveTotal",
  "liveDifference",
  "liveMeanMotion",
  "liveProper",
  "liveClearance",
  "chamberCount",
  "partCount",
] as const;
export type WaveKey = "R" | "f" | "speed" | "grav" | "motion" | "total" | "central" | "mean" | "clear";
interface WaveFrame {
  solids: [string, number, number, number][];
  fit: number;
  probe: number[];
  /** his liveCalc result, as his draw() stored it (clockCalculation()) */
  calc: Record<WaveKey, number>;
  /** his readouts after draw(), by element id */
  read: Record<(typeof WAVE_READS)[number], string>;
}
export const waveArgs = (p: Any, t: number, focus: "center" | "orbit") => ({
  level: Math.round(p.level),
  pattern: pick(WAVE_PATTERN, p.pattern),
  orbitHz: p.orbitHz ?? 0.05,
  chamberMass: p.chamberMass ?? 5050000,
  focus,
  t,
});
/**
 * Sets his controls and time, runs his draw() (which builds the solids, runs liveCalc and writes the
 * readouts), and reads clockCalculation(), his readouts and the same solids his draw() lays out
 * (chamberInstances × chamberState, each shifted to its chamber centre).
 */
export const waveFrame = (get: LabGetter, p: Any, t: number, focus: "center" | "orbit"): WaveFrame =>
  JSON.parse(
    page(
      get,
      WAVE,
    )(`(()=>{const A=${J(waveArgs(p, t, focus))},t0=t,f0=focusMode;
$('level').value=A.level;$('pattern').value=A.pattern;$('orbitHz').value=A.orbitHz;$('chamberMass').value=A.chamberMass;t=A.t;focusMode=A.focus;draw();
const c=clockCalculation(),solids=[];chamberInstances(A.level).forEach((ch,ci)=>{chamberState(t+ci*.017,ch.s,A.pattern,true,true,ch.psi).out.forEach(o=>{const q=add(o.p,ch.c);solids.push([o.type,q[0],q[1],q[2]])})});
const read={};for(const k of ${J(WAVE_READS)})read[k]=$(k).textContent;
const out={solids,fit:fitRadius(A.level,'all'),probe:c.O.p,read,calc:{R:c.O.R,f:c.O.f,speed:c.speed,grav:c.grav,motion:c.motion,total:c.total,central:c.central,mean:c.mean,clear:c.clear}};
t=t0;focusMode=f0;return JSON.stringify(out)})()`),
  );

const waveLevel = sl(
  "level",
  "level (1 one full chamber, 2 8-chamber cube, 3 full 3-level network)",
  1,
  3,
  1,
  1,
);
const wavePattern = sl(
  "pattern",
  "pattern: radial pattern (0 fixed radius, 1 synchronized, 2 alternating 180°, 3 traveling 120°)",
  0,
  3,
  1,
  3,
);
const waveSpeed = sl("speed", "speed ×", 0.1, 2, 0.05, 0.55);
const waveAxes: PlotDef["axes"] = {
  x: { label: "X ÷ fit radius", range: [-1, 1] },
  y: { label: "Y ÷ fit radius", range: [-1, 1] },
  z: { label: "Z ÷ fit radius", range: [-1, 1] },
};
const waveNote =
  "Positions are divided by his fitRadius(level, 'all') so the three levels fill the same box (the size is in the first label). The delays are his live estimates, read from his readouts after his own draw().";
const waveSeries = (focus: "center" | "orbit") => (get: LabGetter, p: Any, t: number) => {
  const f = waveFrame(get, p, (t * p.speed) % 20, focus);
  const k = 1 / f.fit;
  const of = (type: string, label: string, size: number): Series => {
    const s = f.solids.filter((o) => o[0] === type);
    return {
      kind: "points",
      label,
      x: s.map((o) => o[1] * k),
      y: s.map((o) => o[2] * k),
      z: s.map((o) => o[3] * k),
      size,
    };
  };
  const n = Number(f.read.chamberCount);
  const big = n === 1 ? 9 : n === 8 ? 4 : 2.5;
  const out: Series[] = [
    of(
      "gravity",
      `Gravity spheres · displayed chambers: ${f.read.chamberCount}, total moving solids: ${f.read.partCount} · box = ±${f.fit.toFixed(2)} m`,
      big,
    ),
    of("outer", "Orbiting magnets", big * 0.6),
    of("central", "Central magnet", big * 0.6),
  ];
  if (focus === "center")
    out.push({
      kind: "points",
      label: `${n === 1 ? "Local chamber center" : n === 8 ? "Shared cube center" : "Global criticality center"} · live clock-rate estimates: center ${f.read.centerRead}, orbit ${f.read.orbitRead}`,
      x: [0],
      y: [0],
      z: [0],
      size: 7,
    });
  else
    out.push({
      kind: "points",
      label: `Moving clock probe · radius ${f.read.liveRadius}, speed ${f.read.liveSpeed} · gravity ${f.read.liveGravity} + motion ${f.read.liveMotion} = total ${f.read.liveTotal} · orbit − center ${f.read.liveDifference} · mean motion ${f.read.liveMeanMotion} · proper time per hour ${f.read.liveProper} · ${f.read.liveClearance}`,
      x: [(f.probe[0] as number) * k],
      y: [(f.probe[1] as number) * k],
      z: [(f.probe[2] as number) * k],
      size: 7,
    });
  return out;
};

const waveDefs: PlotDef[] = [
  {
    id: "wave-lab-network",
    title: "Nested chamber component & wave lab",
    topics: ["time-chamber", "time-cube"],
    source: { file: WAVE, lines: [52, 83] },
    calls:
      "draw() with #level, #pattern at time t (advancing at speed×): chamberInstances(level) × chamberState(t + ci·0.017, s, pattern, true, true, psi).out; clockCalculation(); #centerRead, #orbitRead, #chamberCount, #partCount; fitRadius(level, 'all')",
    params: [waveLevel, wavePattern, waveSpeed],
    pages: [WAVE],
    animate: true,
    dims: 3,
    axes: waveAxes,
    note: waveNote,
    series: waveSeries("center"),
  },
  {
    id: "wave-lab-orbit-calculator",
    title: "Nested chamber lab: Orbiting critical temporal distortion point",
    topics: ["time-chamber", "time-cube"],
    source: { file: WAVE, lines: [42, 48] },
    calls:
      "draw() with the orbit tab, #level, #pattern, #orbitHz, #chamberMass at time t (advancing at speed×): orbitState(level, t).p; liveCalc(level, solids, t) → renderCalc readouts #liveRadius, #liveSpeed, #liveGravity, #liveMotion, #liveTotal, #liveDifference, #liveMeanMotion, #liveProper, #liveClearance",
    params: [
      waveLevel,
      wavePattern,
      sl("orbitHz", "orbitHz: orbit frequency (Hz)", 0, 50, 0.01, 0.05),
      sl("chamberMass", "chamberMass: mass per chamber (kg)", 0, 505000000, 1000, 5050000),
      waveSpeed,
    ],
    pages: [WAVE],
    animate: true,
    dims: 3,
    axes: waveAxes,
    note: `${waveNote} The probe orbit and its 5/7 vertical wobble are always on in this page, so the motion term is never zero.`,
    series: waveSeries("orbit"),
  },
];

// ---------------------------------------------------------------------------------------------
// single_chamber_3d_fixed.html

const PATTERN = ["traveling", "alternating", "sync", "fixed"] as const;
interface SingleFrame {
  out: {
    id: string;
    type: string;
    p: number[];
    n: number[];
    r: number;
    len?: number;
    m: number;
    spin: number;
  }[];
  trails: number[][][];
}
export const singleArgs = (p: Any, t: number) => ({
  t,
  s: p.scale >= 3 ? 5 : 1,
  pattern: pick(PATTERN, p.pattern),
  extra: p.extra >= 0.5,
  global: p.global >= 0.5,
  psi: (p.phase * Math.PI) / 180,
});
export const singleFrame = (get: LabGetter, p: Any, t: number): SingleFrame =>
  JSON.parse(
    page(
      get,
      SINGLE,
    )(`(()=>{const A=${J(singleArgs(p, t))},f=tt=>chamberState(tt,A.s,A.pattern,A.extra,A.global,A.psi).out;
const out=f(A.t),trails=out.map(()=>[]);for(let j=0;j<=55;j++)f(A.t-.12*A.s*(1-j/55)).forEach((o,i)=>trails[i].push(o.p));
return JSON.stringify({out,trails})})()`),
  );

const singleDef: PlotDef = {
  id: "single-rotating-chamber",
  title: "Inside one rotating chamber",
  topics: ["time-chamber"],
  source: { file: SINGLE, lines: [34, 35] },
  calls: "chamberState(t, scale, pattern, extra, global, phase·π/180).out (t advances at speed×)",
  params: [
    sl(
      "pattern",
      "pattern (0 traveling 120°, 1 alternating 180°, 2 synchronized, 3 fixed radii)",
      0,
      3,
      1,
      0,
    ),
    sl("scale", "scale (1 original 40.4 kg, 5 large replica 5,050 kg)", 1, 5, 4, 1),
    sl("phase", "phase offset ψ (°)", 0, 360, 1, 0),
    sl("global", "global: whole chamber rotation (0 off, 1 on)", 0, 1, 1, 1),
    sl("extra", "extra: local tilts (0 off, 1 on)", 0, 1, 1, 1),
    sl("speed", "speed ×", 0.01, 1, 0.01, 0.1),
  ],
  pages: [SINGLE],
  animate: true,
  dims: 3,
  axes: {
    x: { label: "X ÷ s (m)", range: [-0.53, 0.53] },
    y: { label: "Y ÷ s (m)", range: [-0.53, 0.53] },
    z: { label: "Z ÷ s (m)", range: [-0.53, 0.53] },
  },
  note: "Centre positions and body axes only, as his page says: no clock number is computed here. Positions are divided by the size multiplier s, as his view does. Trails are his: 56 samples over the last 0.12·s seconds.",
  series: (get, p, t) => {
    const s = singleArgs(p, 0).s;
    const f = singleFrame(get, p, (t * p.speed) % 20);
    const k = 1 / s;
    const of = (type: string) => f.out.filter((o) => o.type === type);
    const pts = (type: string, label: string, size: number): Series => ({
      kind: "points",
      label,
      x: of(type).map((o) => (o.p[0] as number) * k),
      y: of(type).map((o) => (o.p[1] as number) * k),
      z: of(type).map((o) => (o.p[2] as number) * k),
      size,
    });
    const mass = f.out.reduce((a, o) => a + o.m, 0);
    const g = of("gravity")[0];
    const origins: number[] = [];
    const dirs: number[] = [];
    for (const o of f.out) {
      const half = (o.len ? o.len * 0.9 : o.r * 1.14) * k;
      origins.push(...o.p.map((v, i) => v * k - (o.n[i] as number) * half));
      dirs.push(...o.n.map((v) => 2 * v * half));
    }
    const out: Series[] = [
      pts(
        "gravity",
        `Gravity spheres G1±…G3± (mass ${g?.m.toFixed(5)} kg, radius ${((g?.r ?? 0) * 100).toFixed(4)} cm, axial spin term ${g?.spin} Hz)`,
        9,
      ),
      pts("central", `Central magnet C (axial spin term ${of("central")[0]?.spin} Hz)`, 6),
      pts("outer", `Outer electromagnets E1…E3 (axial spin term ${of("outer")[0]?.spin} Hz)`, 6),
      {
        kind: "vectors",
        label: `axial directions · total mass ${mass.toLocaleString("en-US", { maximumFractionDigits: 1 })} kg`,
        origins: new Float32Array(origins),
        dirs: new Float32Array(dirs),
      },
    ];
    f.out.forEach((o, i) => {
      if (o.type === "central") return;
      const tr = f.trails[i] as number[][];
      out.push({
        kind: "line",
        label: `${o.id} trail`,
        x: tr.map((q) => (q[0] as number) * k),
        y: tr.map((q) => (q[1] as number) * k),
        z: tr.map((q) => (q[2] as number) * k),
      });
    });
    return out;
  },
};

// ---------------------------------------------------------------------------------------------
// multi_chamber_orbital_atlas.html

/** His `defs` keys and titles, in his order (the test reads them back from his page). */
export const ATLAS: [string, string][] = [
  ["single", "Single chamber"],
  ["nestedA", "Small chamber orbiting large"],
  ["nestedB", "Large chamber orbiting small"],
  ["triple", "Orbiting pair around third chamber"],
  ["binary", "Circular binary"],
  ["ecc", "Eccentric binary"],
  ["triangle", "Ternary / triangular"],
  ["dualtriangle", "Dual-axis triangular ternary"],
  ["hier", "Hierarchical triple"],
  ["pp", "Circumbinary / P-type · prograde"],
  ["pr", "Circumbinary / P-type · retrograde"],
  ["polar", "Circumbinary / P-type · polar"],
  ["sp", "Circumprimary / S-type · prograde"],
  ["sr", "Circumprimary / S-type · retrograde"],
  ["quad22", "Quaternary · 2+2"],
  ["quad31", "Quaternary · 3+1"],
  ["square", "Quaternary · square"],
  ["pent", "Pentagonal"],
  ["octa", "Octahedral · 6 chambers"],
  ["cube", "Cubic · 8 chambers"],
  ["eight", "Figure-eight ternary"],
  ["hybrid", "Combined 11-chamber hierarchy"],
];
const ATLAS_PHASE = ["shared", "opposite", "travel"] as const;

interface AtlasFrame {
  C: number[][];
  sc: number[];
  bodies: [string, number, number, number][];
  trail: number[][][];
  extent: number;
  a: number;
  title: string;
  parameters: string;
  mass: string;
  details: string;
}
export const atlasArgs = (p: Any, t: number) => ({
  key: pick(ATLAS, p.family)[0],
  scale: p.scale >= 3 ? 5 : 1,
  orbit: Math.round(p.orbit),
  pattern: pick(PATTERN, p.pattern),
  phase: pick(ATLAS_PHASE, p.phase),
  t,
});
/**
 * Sets his controls and time, runs his draw() for its readouts and view extent, and reads his exported
 * geometry functions. For the single chamber his extent and mass do not depend on time, so his draw()
 * (a full interior repaint) runs once per slider setting instead of once per frame.
 */
export const atlasFrame = (get: LabGetter, p: Any, t: number): AtlasFrame => {
  const A = atlasArgs(p, t);
  const run = (draw: boolean): AtlasFrame =>
    JSON.parse(
      page(
        get,
        ATLAS_PAGE,
      )(`(()=>{const A=${J(A)};
if(key()!==A.key){$('system').value=A.key;changeSystem()}
$('scale').value=A.scale;$('orbit').value=A.orbit;$('pattern').value=A.pattern;$('version').value='latest';$('phase').value=A.phase;$('global').checked=true;$('mass').value='1';$('focus').value='all';$('inspect').value='0';
const t0=t;t=A.t;${draw ? "draw();" : ""}
const g=orbitalGeometry(A.key,A.t,scale(),orb()),d=defs.find(d=>d[0]===A.key);
const bodies=viewerBodies(A.key,A.t).flat().map(o=>[o.type,o.p[0],o.p[1],o.p[2]]);
const trail=g.C.map(()=>[]);if(g.C.length>1)for(let j=0;j<=140;j++)orbitalGeometry(A.key,A.t-1+j/140,scale(),orb()).C.forEach((q,i)=>trail[i].push(q));
const out={C:g.C,sc:g.sc,bodies,trail,extent,a,title:d[1],parameters:d[3],mass:$('massTotal').textContent,details:$('details').textContent};
t=t0;return JSON.stringify(out)})()`),
    );
  if (A.key !== "single") return run(true);
  const still = latest(get, "atlas-single", J({ ...A, t: 0 }), () => run(true));
  return { ...run(false), extent: still.extent, mass: still.mass, details: still.details };
};

const atlasDef: PlotDef = {
  id: "orbital-atlas",
  title: "From one chamber to orbital systems",
  topics: ["time-cube", "time-pair"],
  source: { file: ATLAS_PAGE, lines: [43, 75] },
  calls:
    "orbitalGeometry(defs[family][0], t, scale, orbit).C / .sc; viewerBodies(key, t) with #pattern, #phase; centre paths over t − 1…t; draw() readouts #massTotal, #details and its view extent (t advances at speed×)",
  params: [
    sl(
      "family",
      `family: system (${ATLAS.map(([k], i) => `${i} ${k}`).join(", ")})`,
      0,
      ATLAS.length - 1,
      1,
      0,
    ),
    sl(
      "orbit",
      "orbit: extra system rotation (0 none, 1 X 0.7 Hz / Z 0.9 Hz, 2 X 2 Hz / Z 2 Hz)",
      0,
      2,
      1,
      0,
    ),
    sl(
      "pattern",
      "pattern (0 traveling 120°, 1 alternating 180°, 2 synchronized, 3 fixed radii)",
      0,
      3,
      1,
      0,
    ),
    sl(
      "phase",
      "phase between chambers (0 shared phase, 1 alternating neighbors, 2 traveling phases)",
      0,
      2,
      1,
      0,
    ),
    sl("scale", "scale, single chamber only (1 original · 40.4 kg, 5 large · 5,050 kg)", 1, 5, 4, 1),
    sl("speed", "speed ×", 0.01, 1, 0.01, 0.1),
  ],
  pages: [ATLAS_PAGE],
  animate: true,
  dims: 3,
  axes: {
    x: { label: "X ÷ view extent", range: [-0.56, 0.56] },
    y: { label: "Y ÷ view extent", range: [-0.56, 0.56] },
    z: { label: "Z ÷ view extent", range: [-0.56, 0.56] },
  },
  note: "Geometry only: the atlas computes no clock number. Positions are divided by his own view extent (the `extent` his draw() sets; its size is in the first label) so every family fills the box. Internal bodies use his latest geometry (independent pair tilts) with whole-chamber rotation on.",
  series: (get, p, t) => {
    const f = atlasFrame(get, p, (t * p.speed) % 20);
    const k = 1 / f.extent;
    const n = f.C.length;
    const gap = /Nearest envelope gap(.+)$/.exec(f.details)?.[1] ?? "";
    const of = (type: string, label: string, size: number): Series => {
      const s = f.bodies.filter((o) => o[0] === type);
      return {
        kind: "points",
        label,
        x: s.map((o) => o[1] * k),
        y: s.map((o) => o[2] * k),
        z: s.map((o) => o[3] * k),
        size,
      };
    };
    const out: Series[] = [
      {
        kind: "points",
        label: `${f.title}: ${n} chamber${n === 1 ? "" : "s"}, ${n * 10} solid sources, total mass ${f.mass} · ${f.parameters} · box = ±${(0.56 * f.extent).toFixed(2)} m`,
        x: f.C.map((c) => (c[0] as number) * k),
        y: f.C.map((c) => (c[1] as number) * k),
        z: f.C.map((c) => (c[2] as number) * k),
        size: n === 1 ? 3 : 7,
      },
      of(
        "gravity",
        `Gravity spheres (${n * 6})${n > 1 ? ` · C1 nearest envelope gap ${gap}` : ""}`,
        n === 1 ? 9 : 2.5,
      ),
      of("outer", `Outer electromagnets (${n * 3})`, n === 1 ? 6 : 2),
      of("central", `Central magnets (${n})`, n === 1 ? 6 : 2),
    ];
    if (n > 1)
      f.trail.forEach((tr, i) => {
        out.push({
          kind: "line",
          label: `C${i + 1} center path (${f.sc[i] === 5 ? "large replica" : "original"}, envelope radius ${((0.4 + f.a) * (f.sc[i] as number)).toFixed(5)} m)`,
          x: tr.map((q) => (q[0] as number) * k),
          y: tr.map((q) => (q[1] as number) * k),
          z: tr.map((q) => (q[2] as number) * k),
        });
      });
    return out;
  },
};

// ---------------------------------------------------------------------------------------------
// nested_chamber_3d_viewer.html: its ten Plotly traces are nested_chamber_3d_grid.csv

/** His five dropdown buttons: label, CSV column, and the scale factor his label states. */
export const GAP_QUANTITIES: [string, string, number][] = [
  ["Peak gravity-only slowdown (×10⁻²⁴)", "peak_gravity", 1e24],
  ["Peak frame dragging (×10⁻²¹ rad/s)", "peak_drag", 1e21],
  ["Minimum sampled acceleration (×10⁻⁸ m/s²)", "min_acceleration", 1e8],
  ["Peak Newtonian tidal norm (×10⁻⁶ s⁻²)", "peak_tidal_frobenius", 1e6],
  ["Co-rotating clock SR deficit (×10⁻¹³)", "corotating_SR_deficit", 1e13],
];
export const GAP_CONFIGS: [string, string][] = [
  ["large_fixed", "A: large chamber fixed"],
  ["large_orbiting", "B: large chamber orbiting"],
];
const GAP_BANDS = 5;

interface GapRow {
  configuration: string;
  v: Record<string, number>;
}
const gapRows = (get: LabGetter) =>
  memo(get, "rc-gap-csv", () => {
    const lines = get<string>(`data:${GAP_CSV}`).trim().split(/\r?\n/);
    const cols = (lines[0] ?? "").split(",");
    return lines.slice(1).map((l): GapRow => {
      const c = l.split(",");
      return {
        configuration: c[0] ?? "",
        v: Object.fromEntries(cols.slice(1).map((name, i) => [name, Number(c[i + 1])])),
      };
    });
  });
/** One of his ten traces: the points of a configuration with the chosen column times his factor. */
export function gapTrace(get: LabGetter, quantity: number, config: number) {
  const [label, column, factor] = pick(GAP_QUANTITIES, quantity);
  const all = gapRows(get);
  const rows = all.filter((r) => r.configuration === pick(GAP_CONFIGS, config)[0]);
  const value = (r: GapRow) => (r.v[column] as number) * factor;
  const every = all.map(value);
  return {
    label,
    x: rows.map((r) => r.v.x as number),
    y: rows.map((r) => r.v.y as number),
    z: rows.map((r) => r.v.z as number),
    value: rows.map(value),
    // his shared colour scale: the range over both configurations
    cmin: Math.min(...every),
    cmax: Math.max(...every),
  };
}
const gapScene = (config: number): PlotDef => ({
  id: `chamber-gap-3d-${config === 0 ? "fixed" : "orbiting"}`,
  title: `3-D chamber gap — ${pick(GAP_CONFIGS, config)[1]}`,
  topics: ["time-cube"],
  source: { file: GAP_CSV, lines: [1, 687] },
  calls: `nested_chamber_3d_grid.csv rows with configuration = ${pick(GAP_CONFIGS, config)[0]}: x, y, z and the column of the chosen quantity × its factor`,
  params: [
    sl("quantity", `quantity (${GAP_QUANTITIES.map(([l], i) => `${i} ${l}`).join(", ")})`, 0, 4, 1, 0),
  ],
  data: [GAP_CSV],
  dims: 3,
  axes: {
    x: { label: "Along centerline (m)" },
    y: { label: "Transverse (m)" },
    z: { label: "Height (m)" },
  },
  note: `His viewer is one Plotly figure whose ten traces are this CSV (written by nested_chamber_3d.py) times the factor in each label. He colours each point by its value on a scale shared by the two scenes; here the same shared range is cut into ${GAP_BANDS} equal bands, one series per band (low to high). Grid follows the line of centers; these are numerical samples, not a complete GR solution.`,
  series: (get, p) => {
    const tr = gapTrace(get, p.quantity, config);
    const out: Series[] = [];
    for (let b = 0; b < GAP_BANDS; b++) {
      const lo = tr.cmin + ((tr.cmax - tr.cmin) * b) / GAP_BANDS;
      const hi = tr.cmin + ((tr.cmax - tr.cmin) * (b + 1)) / GAP_BANDS;
      const idx = tr.value
        .map((v, i) => ({ v, i }))
        .filter(
          ({ v }) =>
            Math.min(GAP_BANDS - 1, Math.floor(((v - tr.cmin) / (tr.cmax - tr.cmin)) * GAP_BANDS)) === b,
        )
        .map(({ i }) => i);
      if (!idx.length) continue;
      out.push({
        kind: "points",
        label: `${tr.label}: ${lo.toPrecision(4)} to ${hi.toPrecision(4)} (${idx.length} of ${tr.value.length} points)`,
        x: idx.map((i) => tr.x[i] as number),
        y: idx.map((i) => tr.y[i] as number),
        z: idx.map((i) => tr.z[i] as number),
        size: 3 + 1.5 * b,
      });
    }
    return out;
  },
});
const gapDefs: PlotDef[] = [gapScene(0), gapScene(1)];

// ---------------------------------------------------------------------------------------------

// the echo page lacks the processor block (processor page lines 63-71), so later lines sit 13 higher
const echoLine = (l: number) => (l <= 62 ? l - 4 : l - 13);
const procLine = (l: number) => l;
export const defs: PlotDef[] = [
  ...clockReversalDefs,
  ...chamberDefs(ECHO, "receiver-echo", "Receiver echo", echoLine),
  ...receiverDefs(ECHO, "receiver-echo", "Receiver echo", echoLine),
  ...chamberDefs(PROC, "receiver-processor", "Receiver + reversible processor", procLine),
  ...receiverDefs(PROC, "receiver-processor", "Receiver + reversible processor", procLine),
  ...processorDefs,
  ...waveDefs,
  singleDef,
  atlasDef,
  ...gapDefs,
];

const chamberIds = (prefix: string) =>
  ["chamber-top-view", "iq-plane", "phase-history", "rate-history", "count-history"].map(
    (s) => `${prefix}-${s}`,
  );
const receiverIds = (prefix: string) => ["transmit-recover", "memory-modes"].map((s) => `${prefix}-${s}`);
const chamberSources = (file: string, at: (l: number) => number) => [
  `${file}:${at(35)} field(s, p)`,
  `${file}:${at(43)} initial()`,
  `${file}:${at(45)} observe(s, p)`,
  `${file}:${at(53)} stepState(s, p, dt)`,
];
const receiverSources = (file: string, at: (l: number) => number) => [
  `${file}:${at(62)} receiverInitial()`,
  `${file}:${at(74)} drive(t)`,
  `${file}:${at(78)} rxStep(t, b0, bmid, b1, dt)`,
  `${file}:${at(88)} rxRender() readouts`,
  `${RC}/receiver_processor_browser_test.py:6 runCase() (the run recipe)`,
];

const chamberShows =
  "Three canvases. Chamber · top view: four moving masses (E, W, N, S, with their mass), two rotating standing-wave ribbons (A, B), the outer coil on its orbit ring with its N/S body, the central magnet, an arrow for the outer dipole field at the centre, a ring for the auxiliary-mode population, grid rings and N/S/E/W marks, with g and β visibility printed. Phase detector · I/Q plane: the complex relative phase as an arrow on two circles with its last 1.1 s trail (green forward, gold reverse), FORWARD/REVERSE PHASE, angle and coherence, plus an 8-bit register and six detail readouts. History: three strips against external time over the last window seconds — relative phase (cycles) with the zero-coupling comparison dashed, relative frequency (Hz) with the eigenfrequency estimate dashed, persistent signed count with the zero-coupling count dashed — each with a zero line and the current point. Stat tiles: external time, unwrapped phase, measured relative frequency with direction, retained count. Controls: preset, geometry, 13 model sliders, central-magnet mode, detector blackout, playback speed, history window, quick coupling slider, Play/Pause, Reset, Export CSV. It runs on without end from the state it is in.";
const chamberLive =
  "Five plots from his own stepState run: the top view in metres (masses, wave A/B as straight axes, coil orbit, coil body axis, centre field arrow, central magnet axis; g, β visibility, tide Q in the labels); the I/Q plane with his two circles, 1.1 s trail and arrow, state/angle/coherence/count in the label; and his three history strips, each with its dashed comparison, zero line and current point. All his model sliders, geometry, central-magnet mode, blackout, speed and window are sliders at his page-load values.";
const chamberDiffs = [
  "the run always starts from initial() and replays the first `window` seconds in a loop; his page runs on without end and keeps its state when a control changes",
  "no preset dropdown: his presets only set sliders (Reversal demo = coupling scale 8 Hz, Below threshold = 2.5 Hz, Counter-rotating magnet = center 2, Perpendicular waves = geom 1); the sliders are there, the one-click presets are not",
  "no quick coupling slider (it mirrors the coupling scale slider), no Play/Pause, Reset state or Export CSV buttons",
  "geometry, central magnet mode and detector blackout are integer sliders instead of a dropdown / checkbox",
  "the history is three separate plots instead of three strips of one canvas; time axis grows from 0 with the run instead of his fixed window with a moving time cursor line",
  "history traces are one colour each; his are green while the phase rate is positive and gold while negative",
  "top view: waves A and B are straight lines along their axes, not his cosine ribbons with the live amplitude and phase of the clock mode",
  "top view: the outer coil and the central magnet are a line along their axis, not his N/S block drawings; the dashed line from coil to centre is not drawn",
  "top view: the auxiliary-population ring and glow, the three grid rings, the cross-hairs and the N/S/E/W letters are not drawn (the axes carry W/E, S/N)",
  "top view: masses are equal-size points; his discs grow with the mass and carry E/W/N/S and “10 kg” labels",
  "I/Q plane: the trail is one colour; no arrowhead; the 8-bit two's-complement register is not drawn",
  "stat tiles and detail readouts are folded into series labels; “Central magnet rate” and “Directional tide Q” appear in the top-view labels; the Live summary's minimum coherence and the integration-check line are not shown",
];
const receiverShows =
  "Two canvases and a readout row. rxGraph: incoming field · I and outgoing field · I against external time in two stacked strips over the last window seconds, a gold dashed “TX off” line. rxModes: 81 of the 321 memory-mode amplitudes as lines from the centre of two circles, scaled to the largest amplitude, gold or green by the sign of the detuning rate, with the amplitude scale and internal detuning coordinate printed. Readouts: transmitter ON/OFF, status text, memory phase rate q, stored signal energy, incident field energy, post-shutdown / total incident energy, transmitted sequence, detected outgoing pulses. Controls: message (1–12 bits), Send bit train, Transmitter off, Erase stored field, Export CSV, live coupling target slider with three set buttons (0, 4.583, 6.633 Hz), memory energy loss rate, Run echo demo (reset).";
const receiverLive =
  "Two plots of his “Run echo demo” run: incoming and outgoing field · I against external time, drawn up to the playhead, with the TX off line; and the 81 mode amplitudes as lines from the origin at the playhead. q, stored and incident energy, the sent and detected sequences and the post-shutdown energy fraction are in the labels (the last three as his readouts print them at the end of the run). Sliders: message, coupling target after transmitter off, loss rate, playback speed.";
const receiverDiffs = [
  "always his “Run echo demo (reset)” run (tau 0.12 s, coupling 0, train starts at 0.5 s, 4.2 s after the train), replayed in a loop; his page lets you send at any time into the running chamber and runs on",
  "coupling target slider starts at 6.633 Hz, the value his echo demo sets itself at transmitter off; his slider reads 0 Hz at page load",
  "the message is a slider over the 32 five-bit messages (value in binary) instead of a 1–12 bit text box",
  "no Send bit train, Transmitter off, Erase stored field, Export receiver CSV buttons; the three “Set target” buttons are the slider values 0, 4.583 and 6.633",
  "incoming and outgoing fields share one axis instead of two stacked strips; the time axis grows from 0 instead of his fixed window",
  "mode amplitudes are drawn at their own size, not rescaled to the largest (“Plot amplitude scale”); his two guide circles and cross-hairs are not drawn; one colour instead of gold/green by sign of q (the sign is in the label)",
  "mode picture updates every 50 ms of his run, not every frame",
  "transmitter ON/OFF node, status text and the transmitted/detected sequences are label text; sequences and the energy fraction are the end-of-run readouts, not live",
];

export const visuals: Visual[] = [
  {
    id: "archive-rc-clock-reversal",
    kind: "archive-viewer",
    title: "Emergent Clock-Reversal Simulator",
    where: `${CR}:124`,
    shows:
      "One SVG: a phase-clock dial with a hand, a 4-digit count, and a small chart with the relative frequency (blue) and the count (gold) against time over 0…T, each scaled to its own range, plus a status line (t, g, f_eff, phase cycles, count). Stat tiles: external time, coupling g(t) in Hz, relative frequency f_eff(t) in Hz, digital count with forward/backward/paused/holding. A threshold panel prints g_crit or that none exists. Controls: f_c, f_r, f_a, g∞, τ, T, steps per cycle, speed; Pause, Reset, Load reversal demo.",
    live: "Three plots from his own step() run: f_eff (Hz) against time, the count against time, and the clock hand in his SVG coordinates. Time, g, f_eff, phase cycles, count, the 4-digit display, direction and his threshold text are in the labels. Sliders: his eight, at his page-load values (the same as his reversal demo).",
    differences: [
      "frequency and count are two plots with real units on the y axis; his are two curves in one small chart, each normalised to its own min–max with no axis numbers",
      "the curves are the values his animation steps through (step(): trapezoid sum at 1/60 s frames); his chart curves come from drawPaths (220 samples, rectangle sum), which can differ by a count near a transition",
      "the playhead restarts at 0 when it reaches T; his animation stops at T",
      "the clock hand is a separate plot (a line from his hub to his hand tip, SVG y negated); the dial circle, hub dot and “phase clock” caption are not drawn",
      "the 4-digit count, stat tiles, status line and threshold text are series-label text; his coloured threshold sentence (“Final coupling exceeds threshold…”) is not shown",
      "no Pause, Reset or Load reversal demo buttons",
    ],
    sources: [
      `${CR}:217 gOfT(t, p)`,
      `${CR}:221 fEffOfG(g, p)`,
      `${CR}:227 gCrit(p)`,
      `${CR}:265 countFromPhase(phaseCycles, stepsPerCycle)`,
      `${CR}:269 render() (#clockHand, #dirStat, #bigCount)`,
      `${CR}:336 step(ts)`,
    ],
    plots: ["clock-reversal-frequency", "clock-reversal-count", "clock-reversal-hand"],
    status: "live",
  },
  {
    id: "archive-rc-echo-chamber",
    kind: "archive-viewer",
    title: "Rotating wave chamber · receiver echo: Chamber · top view, Phase detector · I/Q plane, History",
    where: `${ECHO}:14`,
    shows: chamberShows,
    live: chamberLive,
    differences: chamberDiffs,
    sources: chamberSources(ECHO, echoLine),
    plots: chamberIds("receiver-echo"),
    status: "live",
  },
  {
    id: "archive-rc-echo-receiver",
    kind: "archive-viewer",
    title: "Rotating wave chamber · receiver echo: Transmit → store → recover",
    where: `${ECHO}:12`,
    shows: receiverShows,
    live: receiverLive,
    differences: receiverDiffs,
    sources: receiverSources(ECHO, echoLine),
    plots: receiverIds("receiver-echo"),
    status: "live",
  },
  {
    id: "archive-rc-proc-chamber",
    kind: "archive-viewer",
    title:
      "Rotating wave chamber · receiver + reversible processor: Chamber · top view, Phase detector · I/Q plane, History",
    where: `${PROC}:18`,
    shows: `${chamberShows} (Same chamber code as the echo page.)`,
    live: chamberLive,
    differences: chamberDiffs,
    sources: chamberSources(PROC, procLine),
    plots: chamberIds("receiver-processor"),
    status: "live",
  },
  {
    id: "archive-rc-proc-receiver",
    kind: "archive-viewer",
    title: "Rotating wave chamber · receiver + reversible processor: Transmit → store → recover",
    where: `${PROC}:12`,
    shows: `${receiverShows} (Same receiver as the echo page; here its port field also drives the processor.)`,
    live: receiverLive,
    differences: receiverDiffs,
    sources: receiverSources(PROC, procLine),
    plots: receiverIds("receiver-processor"),
    status: "live",
  },
  {
    id: "archive-rc-proc-processor",
    kind: "archive-viewer",
    title: "Recover the message · undo its effects",
    where: `${PROC}:16`,
    shows:
      "Two canvases and a readout row. procGraph: processor operation fidelity (blue) and remaining receiver energy / incident energy (gold) from 0 to 100% against external time over the last window seconds, a dashed gold line at transmitter shutdown. procSphere: the qubit Bloch vector as an arrow in the X/Z projection of a circle, the initial |0⟩ marked at the north pole, the vector's three components printed. Readouts: operation fidelity to identity, state restoration (initial |0⟩), lowest operation fidelity in run, receiver energy remaining / incident. Controls: processor connection (bidirectional / disconnect after transmission / uncoupled), interaction strength, independent drift, Run processor reversal demo (reset).",
    live: "One plot of his processor reversal demo run: operation fidelity and remaining receiver energy / incident energy (0 to 1) against external time, drawn up to the playhead, with the transmitter-shutdown line. His four readouts are in the labels as he prints them at the end of the run. Sliders: message, coupling target, loss rate, connection, interaction strength, drift, playback speed.",
    differences: [
      "the Bloch sphere (procSphere) is not drawn: the Bloch vector exists only as an expression inside his procRender that paints the canvas; it is neither returned nor written to a readout, so it cannot be read without re-typing his expression",
      "always his demo run replayed in a loop (see the receiver entry); his page runs on",
      "y axis is a 0–1 fraction, his is 0–100%; values are not clipped to 0–100% as his drawing does",
      "the four readouts are end-of-run values in label text, not live; “now” fidelity is taken from his recorded rows",
      "coupling target starts at 6.633 Hz (set by his demo at transmitter off; 0 Hz at page load); message is a 5-bit slider; processor connection is an integer slider instead of a dropdown",
      "the time axis grows from 0 instead of his fixed window",
    ],
    sources: [
      `${PROC}:65 processorInitial()`,
      `${PROC}:67 procStep(e, dt, mode, gain, drift)`,
      `${PROC}:68 procRecord(t)`,
      `${PROC}:69 procRender() readouts`,
      `${RC}/receiver_processor_test_results.json cases[0] (the same run, archived)`,
    ],
    plots: ["receiver-processor-fidelity"],
    status: "live",
    reason:
      "The Bloch vector is computed only inline in procRender for painting; nothing callable or readable yields it.",
  },
  {
    id: "archive-rc-wave-lab",
    kind: "archive-viewer",
    title: "Nested chamber component & wave lab",
    where: `${WAVE}:22`,
    shows:
      "A 3D-style canvas of level 1 (one full chamber), 2 (8-chamber cube) or 3 (full 3-level network, 48 chambers): every gravity sphere, orbiting magnet and central magnet in motion with short motion trails, dashed chamber shells, X/Y/Z axes, hierarchy guide lines, chamber labels, a gold dot at the centre; optional gold/purple “conceptual” wave-contour rings. Side boxes: live clock-rate estimates (centre, orbit), displayed chambers, total moving solids, explanatory text. Controls: level, wave overlay, time, speed, radial pattern, zoom, Pause/Reset, fit and view buttons, six checkboxes, wave gain, centre/orbit emphasis tabs.",
    live: "A 3D plot of the same solids from his chamberInstances × chamberState at his time t, with the centre point; his centre and orbit delay readouts, chamber count and solid count are in the labels. Sliders: level, radial pattern, speed.",
    differences: [
      "positions are divided by his fitRadius so every level fills one box; his canvas rescales the camera instead (same effect, different axis numbers)",
      "motion trails are not drawn",
      "chamber shells, reference axes with X/Y/Z labels, hierarchy guides and “Chamber n” labels are not drawn",
      "the wave-contour overlay (gold gravitational / purple clock-rate rings) and its gain control are not offered: his legend calls them conceptual, nothing computes them",
      "spheres and magnets are points of one size per kind, not shaded spheres and cylinders at their own radii with axis sticks",
      "no time slider, Pause/Reset, zoom, fit or view buttons, checkboxes; the explanatory side text is not shown",
    ],
    sources: [
      `${WAVE}:52 chamberState(t, s, pattern, extra, global, psi)`,
      `${WAVE}:82 chamberInstances(level)`,
      `${WAVE}:46 liveCalc(level, solids, time)`,
      `${WAVE}:83 draw()`,
    ],
    plots: ["wave-lab-network"],
    status: "live",
    reason: "The wave-contour rings are a conceptual overlay with no computed values (his legend says so).",
  },
  {
    id: "archive-rc-wave-lab-orbit-calculator",
    kind: "archive-viewer",
    title: "Orbiting critical temporal distortion point",
    where: `${WAVE}:24`,
    shows:
      "With the orbit tab selected: the same 3D-style scene with a purple moving clock probe on its orbit, and a calculator panel printing the live orbit delay, radius, speed, gravity term, motion term, total, orbit − centre difference, mean motion delay, proper time per hour and a clearance note. Controls: orbit frequency (Hz), Original speed, Match 2.420 ns/h speed*, mass per chamber (kg), plus the page's level/pattern/speed controls.",
    live: "The same 3D plot with the probe at his orbitState position; all nine calculator readouts are in the probe's label exactly as his renderCalc prints them. Sliders: level, radial pattern, orbit frequency, mass per chamber, speed.",
    differences: [
      "the calculator readouts are one long series label, not a panel",
      "no “Original speed” and “Match 2.420 ns/h speed*” buttons (the first is the slider's default; the second sets the slider from his own formula and is not offered)",
      "orbit frequency slider steps by 0.01 Hz over 0–50; his number box steps by 0.000001",
      "positions divided by his fitRadius; trails, shells, axes, guides, labels, wave rings not drawn; bodies are points (as in the wave-lab entry)",
    ],
    sources: [
      `${WAVE}:42 orbitState(level, time)`,
      `${WAVE}:43 potentialAt(p, solids, mass)`,
      `${WAVE}:44 srDeficit(v)`,
      `${WAVE}:46 liveCalc(level, solids, time)`,
      `${WAVE}:47 renderCalc(A)`,
    ],
    plots: ["wave-lab-orbit-calculator"],
    status: "live",
  },
  {
    id: "archive-rc-single-chamber",
    kind: "archive-viewer",
    title: "Inside one rotating chamber",
    where: `${SINGLE}:4`,
    shows:
      "A 3D canvas of one chamber: six gravity spheres (G1±…G3±) with a spin marker and axis stick, three outer electromagnets (E1…E3) and the central magnet (C) as cylinders with axis sticks, motion trails, three dashed envelope circles, fixed and rotating X/Y/Z axes, labels; optional “Conceptual EM fields”. Readouts: time, total mass, and for the inspected part its mass, radius, length, centre, distance from centre, axial direction, axial spin term. Controls: Play, Reset time, four views, pattern, scale (original / large replica), time, speed, zoom, phase offset, seven checkboxes, component inspector.",
    live: "A 3D plot of chamberState(t).out: the ten bodies as points, their axis sticks, and his nine motion trails; mass, radius and spin terms of each kind and the total mass are in the labels. Sliders: pattern, scale, phase offset, whole chamber rotation, local tilts, speed.",
    differences: [
      "the three envelope circles and the fixed / rotating reference axes with their labels are not drawn",
      "the “Conceptual EM fields” overlay is not offered (his page labels it “not solved”)",
      "spheres and cylinders are points with an axis stick; the spin marker on each sphere is not drawn; per-body id labels are not drawn",
      "no component inspector: the per-part centre, distance and axial direction readouts are not shown (mass, radius and spin term per kind are in the labels)",
      "no time slider, Play/Reset, zoom or view buttons, and no labels / trails / axes / envelope checkboxes (trails are always on); starts playing, his page starts paused at t = 0",
      "scale, whole-chamber rotation and local tilts are integer sliders instead of a dropdown / checkboxes",
    ],
    sources: [`${SINGLE}:34 state(t, s, pattern, extra, global, psi) = window.chamberState`],
    plots: ["single-rotating-chamber"],
    status: "live",
    reason: "The “Conceptual EM fields” overlay is a drawing his page labels “not solved”.",
  },
  ...ATLAS.map(
    ([key, title], i): Visual => ({
      id: `archive-rc-atlas-${key}`,
      kind: "archive-viewer",
      title: `From one chamber to orbital systems: ${title}`,
      where: `${ATLAS_PAGE}:${19 + i}`,
      shows: `The atlas canvas with system “${title}” selected: ${key === "single" ? "the chamber interior (ten bodies, trails, envelope circles)" : "each chamber as an envelope disc labelled C1…, its internal bodies where large enough, centre paths over the last second, dashed links between neighbours for ring/polyhedron systems"}, reference axes and a scale bar. Readouts: chamber count, solid sources, spheres / magnets, total mass, the selected chamber's mass, envelope radius, centre and nearest envelope gap, the selected component's data, the system description and orbital parameters. Controls: system, focus, Play/Reset, views, time, speed, zoom, scale (single only), radial pattern, internal geometry version, extra system rotation, phase between chambers, mass multiplier, chamber and component inspectors, seven checkboxes.`,
      live: `The shared atlas plot at family ${i}: chamber centres from orbitalGeometry, every internal body from viewerBodies${key === "single" ? "" : ", and each centre's path over the last second"}; his title, parameter line, total mass${key === "single" ? "" : ", C1's nearest envelope gap"} and envelope radii are in the labels. Sliders: family, extra rotation, pattern, phase, scale, speed.`,
      differences: [
        ...(i === 0
          ? []
          : [
              `this system is family ${i} of one plot whose slider starts at 0 (Single chamber), his page-load system`,
            ]),
        "positions are divided by his view extent so every system fills the box (his canvas does the same with its camera; the axis numbers differ)",
        "envelope discs and circles, C-labels, reference axes, the scale bar and the dashed neighbour links are not drawn",
        "internal bodies are always drawn, as points; he draws them as spheres/cylinders only where a chamber is large enough on screen, else a single dot",
        ...(key === "single" ? ["the single chamber's motion trails are not drawn"] : []),
        "no focus on a selected chamber, no chamber / component inspectors: only C1's nearest envelope gap is shown, and no per-component readout",
        `not offered: internal geometry version “Earlier: no extra pair tilts”, mass multiplier (1/10/100/1000), whole-chamber rotation off, conceptual EM overlay${key === "hybrid" ? ", and the hybrid-only phase modes “Different nested frequencies” and “Closest approach”" : ""}`,
        "no time slider, Play/Reset, zoom or view buttons; starts playing, his page starts paused at t = 0",
      ],
      sources: [
        `${ATLAS_PAGE}:44 geometry(key, t, singleScale, extraOrbit) = window.orbitalGeometry`,
        `${ATLAS_PAGE}:14 state(t, s, pattern, extra, global, psi, rf) = window.chamberState`,
        `${ATLAS_PAGE}:75 window.viewerBodies(key, t)`,
        `${ATLAS_PAGE}:78 draw() (#massTotal, #details, extent)`,
        ...(key === "eight" ? [`${ATLAS_PAGE}:17 figure (1601 frames × 3 bodies)`] : []),
      ],
      plots: ["orbital-atlas"],
      status: "live",
    }),
  ),
  {
    id: "archive-rc-gap3d",
    kind: "archive-viewer",
    title: "3-D chamber gap",
    where: `${GAP_HTML}:3886`,
    shows:
      "One Plotly figure with two 3-D scatter scenes side by side, “A: large chamber fixed” and “B: large chamber orbiting”: 343 points each (a 7×7×7 grid in the gap), axes Along centerline (m), Transverse (m), Height (m), every point coloured by the selected quantity on a colour scale shared by both scenes, with a colour bar and hover values. One dropdown picks the quantity: peak gravity-only slowdown (×10⁻²⁴), peak frame dragging (×10⁻²¹ rad/s), minimum sampled acceleration (×10⁻⁸ m/s²), peak Newtonian tidal norm (×10⁻⁶ s⁻²), co-rotating clock SR deficit (×10⁻¹³).",
    live: "Two 3D plots, one per scene, of the same 343 points each from his CSV (identical to the Plotly traces), with his axis titles; the selected quantity × his factor splits the points into five value bands over his shared colour range, one series per band with its range in the label. One slider picks his five quantities.",
    differences: [
      "colour: five equal value bands (one series each, larger points for higher bands) instead of a continuous colour scale with a colour bar",
      "the two scenes are two plots instead of one figure side by side",
      "no hover read-out of each point's x, y, z and value",
      "the quantity is an integer slider instead of a dropdown",
      "the three axes are scaled independently to their data ranges",
    ],
    sources: [
      `${GAP_CSV}:1 the 686 rows behind the ten Plotly traces`,
      `${RC}/nested_chamber_3d.py the generator`,
    ],
    plots: ["chamber-gap-3d-fixed", "chamber-gap-3d-orbiting"],
    status: "live",
  },
  {
    id: "archive-rc-report-hierarchy-svg",
    kind: "archive-viewer",
    title: "Rotating chambers and distributed clock-rate fields — research report: hierarchy schematic",
    where: `${REPORT}:1`,
    shows:
      "A static inline SVG (680×250) of hand-placed circles and lines: one chamber, the cube of chambers, the network of cubes. No axes, numbers or controls.",
    sources: [],
    plots: [],
    status: "illustration-only",
    reason:
      "A static inline SVG of hand-placed circles and lines in a report with no script; nothing computes it. The real geometry is drawn live by wave-lab-network.",
  },
];
