// Group tka: the toolkit (time_machine.html) levels 1-11 and its shared viewer, redrawn from the
// lab libraries only. lab/viewer.js and lab/clock-rate-experiments.js drive the page's DOM and are
// not loaded here, so every number below comes from the globals they call (fieldLab, labReadings,
// temporalSources, clockDesigns, levelEight, temporalResearch, clockRateSweepData) with the
// arguments the viewer passes. Readouts the viewer computes with math typed inline are left out and
// named in each Visual's `reason`.
import type { Series } from "@/plot/contract";
import { type Any, grid, type LabGetter, lin, memo, type PlotDef } from "../plot-def";
import type { Visual } from "./types";

const TM = "time_machine.html";
const VIEWER = "lab/viewer.js";
const READINGS = "lab/lab-readings.js";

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
const xy = (kind: "line" | "points", label: string, x: number[], y: number[], extra: Partial<Series> = {}) =>
  ({ kind, label, x, y, ...extra }) as Series;

const pick = <T>(list: readonly T[], i: number): T =>
  list[Math.max(0, Math.min(list.length - 1, Math.round(i)))] as T;
const sig = (v: number, n = 4) =>
  Number(v.toPrecision(n)).toLocaleString("en-US", { maximumSignificantDigits: n });

/** Seconds per hour in the units his lag() picks (viewer.js:26). Formatting only. */
export function lagText(sPerHour: number | null | undefined): string {
  if (sPerHour === null || sPerHour === undefined || Number.isNaN(sPerHour)) return "—";
  if (sPerHour === 0) return "0 s/h";
  const units: [number, string][] = [
    [1, "s"],
    [1e-3, "ms"],
    [1e-6, "µs"],
    [1e-9, "ns"],
    [1e-12, "ps"],
    [1e-15, "fs"],
    [1e-18, "as"],
  ];
  for (const [scale, name] of units)
    if (Math.abs(sPerHour) >= scale) return `${sig(sPerHour / scale)} ${name}/h`;
  return `${sPerHour.toExponential(2)} s/h`;
}
function distText(m: number): string {
  const PC = 3.085677581491367e16;
  const AU = 1.495978707e11;
  if (m >= 1e3 * PC) return `${sig(m / (1e3 * PC))} kpc`;
  if (m >= PC) return `${sig(m / PC)} pc`;
  if (m >= 0.05 * AU) return `${sig(m / AU)} AU`;
  if (m >= 1e3) return `${sig(m / 1000)} km`;
  return `${sig(m)} m`;
}
function timeText(s: number): string {
  if (s >= 31557600) return `${sig(s / 31557600)} yr`;
  if (s >= 86400) return `${sig(s / 86400)} days`;
  if (s >= 3600) return `${sig(s / 3600)} h`;
  if (s >= 60) return `${sig(s / 60)} min`;
  return `${sig(s)} s`;
}

// --- His controls (time_machine.html:37-91) ----------------------------------------------------
/** Option text of select#level, 1..11 (time_machine.html:37-40). */
export const LEVEL_TITLES = [
  "",
  "1 · Single chamber",
  "2 · Eight-chamber cube",
  "3 · Diamond network of cubes",
  "4 · Planet lattice",
  "5 · Orbiting binary",
  "6 · Seven-planet ring",
  "7 · Twelve-ring formation",
  "8 · Galactic formation",
  "9 · Einstein cluster of cubes",
  "10 · Held well + ring stack",
  "11 · Held well + stability shell",
];
const SOURCES = ["all", "magnets", "spheres"] as const;
const LAYOUTS = ["diamond/flipped", "diamond/in step", "research/flipped"] as const;
const NETWORK_SIZES = [38, 56, 116] as const;
const LAYERS = ["both", "gravity", "magnetic", "overlap", "stacks"] as const;
const LAYER_TITLES = {
  both: "Temporal field",
  gravity: "Gravity",
  magnetic: "Magnetic energy",
  overlap: "Magnetic interference (clock-rate term)",
  stacks: "Ring stacks’ own field",
};
/** Default radius of the Level 8 hollow galaxy in parsecs (viewer.js:95). */
const GALAXY_PC = 2639.728456;
/** One loop of his play button: phase += dt / 9500 ms (viewer.js:2667). */
const LOOP = 9.5;

interface Controls {
  level: number;
  beta: number;
  source: string;
  original: boolean;
  charge: boolean;
  layout: string;
  networkSize: number;
  pulse: number;
  inner: string;
  primary: string;
  design: string;
  einsteinUnit: number;
  einsteinSize: number;
  hold: string;
  size: number;
  layers: number;
  step: number;
  turn: number;
  family: string;
  frame: string;
}
/** Slider values → his control values, each with his default. */
function controls(p: Any): Controls {
  return {
    level: Math.round(p.level ?? 1),
    beta: p.beta ?? 0,
    source: pick(SOURCES, p.source ?? 0),
    original: (p.original ?? 0) >= 0.5,
    charge: Boolean(p.charge),
    layout: pick(LAYOUTS, p.layout ?? 0),
    networkSize: pick(NETWORK_SIZES, p.networkSize ?? 1),
    pulse: p.pulse ?? 0,
    inner: pick(["baseline", "alternate"], p.inner ?? 0),
    primary: pick(["compact", "baseline"], p.primary ?? 0),
    design: pick(["cluster", "kerr"], p.design ?? 0),
    einsteinUnit: Math.round(p.einsteinUnit ?? 2),
    einsteinSize: 10 ** Math.round(p.einsteinSize ?? 1),
    hold: pick(["limit", "half"], p.hold ?? 0),
    size: p.size ?? 1,
    layers: Math.max(1, Math.min(40, Math.round(p.layers ?? 10))),
    step: p.step ?? 0.3,
    turn: p.turn ?? 0,
    family: pick(["riding", "held"], p.family ?? 0),
    frame: pick(["cavity", "ball"], p.frame ?? 0),
  };
}

const libs = (get: LabGetter) => ({
  L: get<Any>("fieldLab"),
  R: get<Any>("labReadings"),
  T: get<Any>("temporalSources"),
  D: get<Any>("clockDesigns"),
  E: get<Any>("levelEight"),
});

/** clockDesigns.alternatives with the viewer's arguments (alternateLayouts, viewer.js:98-107). */
function alternates(get: LabGetter, beta: number, source: string, compact: boolean): Any[] {
  return memo(get, `tka-alt-${beta}-${source}-${compact}`, () => {
    const { L, D } = libs(get);
    const planet = L.configuration(4, beta, false, source);
    const planetLoss = L.gravity(planet, null, 0.82 * planet.extent, 0, 0);
    return D.alternatives(beta, 0.03, planetLoss, compact, source);
  });
}

/**
 * The viewer's configuration(level, β, source) (viewer.js:120-131) through the same library calls.
 * Levels 3 and 4 read fieldLab.network, which #network-layout, #network-size and #planet-pulse set
 * through fieldLab.setNetwork (viewer.js:2818): it is set, read and put back here so no other plot
 * sees the change.
 */
function config(get: LabGetter, c: Controls): Any {
  return memo(get, `tka-cfg-${JSON.stringify(c)}`, () => {
    const { L, R, D } = libs(get);
    const { level, beta, source } = c;
    if (level >= 10)
      return R.stackWell({
        hold: c.hold,
        size: c.size,
        layers: c.layers,
        step: c.step,
        family: c.family,
        frame: c.frame,
        turn: c.turn,
        layout: level === 10 ? "coaxial" : "shell",
      });
    if (level === 9) return R.einstein({ size: c.einsteinSize, unit: c.einsteinUnit });
    if (level === 8)
      return R.galaxy(c.design, { suns: 1e12, hole: 0.01, radius: D.PC * GALAXY_PC, unit: 7 }, beta, source);
    if (level >= 6 && c.inner === "alternate") {
      const design = alternates(get, beta, source, c.primary === "compact")[level - 6];
      return { ...design.alternate, coreCenterLoss: design.center };
    }
    if (level === 3 || level === 4) {
      const before = { ...L.network };
      const [layout, mode] = c.layout.split("/");
      L.setNetwork({ layout, mode, size: c.networkSize, pulse: c.pulse });
      try {
        return L.configuration(level, beta, false, source);
      } finally {
        L.setNetwork(before);
      }
    }
    // Level 15 part 1 (the four base-chamber toolkit cards): his clone at viewer.js:123
    if (level === 1 && c.charge) return { ...L.configuration(1, beta, false, source), pattern: "sync" };
    return L.configuration(level, beta, c.original && level === 1, source);
  });
}

interface Stage {
  cfg: Any;
  spin: number;
  period: number;
  time: number;
  scene: Any;
  bodies: Any[];
  sets: Any[];
  side: number;
}
/** readState + frameState (viewer.js:148-166, 624-640) at the play clock `t` or at a set phase. */
function stage(get: LabGetter, c: Controls, t: number, tesla = 1, phase = (t / LOOP) % 1): Stage {
  const { L, R, T } = libs(get);
  const cfg = config(get, c);
  const spin: number = T.defaultSpin(cfg);
  const period: number = cfg.kind === "chamber" ? Math.min(cfg.period, 4 / spin) : cfg.period;
  const time = phase * (period || 0);
  const scene = R.frame(cfg, time);
  const bodies: Any[] =
    cfg.kind === "chamber" && cfg.beta > 0
      ? L.snapshot(cfg, (time / cfg.period) % 1, true).bodies
      : scene.bodies;
  // The magnetic term of a planet lattice or a cluster does not change in time (checked in the
  // test) and costs 17-50 ms to build, so it is built once; a breathing planet is rebuilt on 24
  // steps of the loop.
  const k = Math.round(phase * 24) % 24;
  const sets: Any[] =
    cfg.kind === "shell" || cfg.kind === "cluster"
      ? memo(get, `tka-sets-${JSON.stringify(c)}-${tesla}-${cfg.pulse ? k : 0}`, () => {
          const at = cfg.pulse ? (k / 24) * period : 0;
          return R.sources(cfg, at, spin, tesla, R.frame(cfg, at), true);
        })
      : R.sources(cfg, time, spin, tesla, scene, cfg.kind !== "chamber");
  const side: number = cfg.viewExtent || 1.06 * Math.max(cfg.extent, Math.min(1.35 * cfg.extent, cfg.near));
  return { cfg, spin, period, time, scene, bodies, sets, side };
}

/** farRadius (viewer.js:79): where the distant probe sits for a distance in light-days. */
const farRadius = (get: LabGetter, cfg: Any, near: number, days: number): number =>
  Math.max(near * 1.01, cfg.extent * (cfg.level >= 8 ? 10 : 1.01), days * libs(get).L.LIGHT_DAY);
/** nearRadius (viewer.js:76): his 0-100 slider. */
const nearRadius = (cfg: Any, slider: number): number =>
  Math.min(cfg.near * 25, cfg.near * Math.exp((slider / 100) * Math.log(25)));

/** The three probe positions he marks (paintProbes, viewer.js:981-986). */
function probePoints(get: LabGetter, s: Stage, near: number, far: number): Record<string, P3> {
  const { cfg } = s;
  if (cfg.level >= 8)
    return {
      core: cfg.kind === "kerr" ? s.scene.centers[0] : [0, 0, 0],
      near: [near, 0, 0],
      far: [far, 0, 0],
    };
  return libs(get).L.samplePoints(cfg, cfg.period ? (s.time / cfg.period) % 1 : 0, near, far, 0, "surface");
}
/** Clock lag (fraction) at the three probes at this instant, through the map's own call. */
function probeLosses(get: LabGetter, c: Controls, s: Stage, near: number, far: number): (number | null)[] {
  const { R } = libs(get);
  if (s.cfg.level >= 8)
    return memo(get, `tka-l8probes-${JSON.stringify(c)}-${near}-${far}`, () =>
      R.levelEightProbes(s.cfg, near, far, 0).map((q: Any) => q.loss),
    );
  const P = probePoints(get, s, near, far);
  return ["core", "near", "far"].map((k) => R.layers(s.cfg, s.scene, s.sets, P[k]).total);
}

const circle = (r: number, a: P3, b: P3, n = 72): P3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const c = Math.cos((2 * Math.PI * i) / n);
    const d = Math.sin((2 * Math.PI * i) / n);
    return [0, 1, 2].map((k) => r * (c * (a[k] ?? 0) + d * (b[k] ?? 0)));
  });
/** Three great circles in one stroke: (a,b), (a,c), a quarter of (a,b) again, then (b,c). */
const threeCircles = (r: number, a: P3 = [1, 0, 0], b: P3 = [0, 1, 0], c: P3 = [0, 0, 1]): P3[] => [
  ...circle(r, a, b),
  ...circle(r, a, c),
  ...circle(r, a, b).slice(0, 19),
  ...circle(r, b, c),
];

const BODY_TITLES: Record<string, string> = {
  body: "heavy spheres",
  core: "central magnets",
  magnet: "orbiting electromagnets",
  planet: "planet lattices",
  ring: "Level 6 rings",
  module: "orbiting units",
};
const BODY_SIZE: Record<string, number> = { body: 7, core: 5, magnet: 3.5, planet: 8, ring: 6, module: 4 };

/** The 3D stage of one level: bodies, guides and the two probes inside the view (renderMap). */
function sceneSeries(get: LabGetter, p: Any, t: number): Series[] {
  const { L, E } = libs(get);
  const c = controls(p);
  const s = stage(get, c, t, p.tesla ?? 1);
  const { cfg, side, scene } = s;
  const u = (p: P3): P3 => [(p[0] ?? 0) / side, (p[1] ?? 0) / side, (p[2] ?? 0) / side];
  const out: Series[] = [];
  const guide = (label: string, P: P3[]) => out.push(path(label, P.map(u), { dashed: true }));

  if (cfg.kind === "chamber" && cfg.level === 1) {
    const Q = L.chamberFrame(((s.time / cfg.period) % 1) * cfg.period, cfg.scale);
    guide(
      `Clearance envelope, radius ${distText(cfg.envelope)}`,
      threeCircles(cfg.envelope, Q([1, 0, 0]), Q([0, 1, 0]), Q([0, 0, 1])),
    );
  }
  if (cfg.kind === "shell") {
    guide(`Planet surface, radius ${distText(cfg.extent)}`, threeCircles(cfg.extent));
    guide(
      `Inner cavity wall, radius ${distText(cfg.bands[0][0])} · lattice scale now ×${scene.scale.toFixed(4)}`,
      threeCircles(cfg.bands[0][0]),
    );
  }
  if (cfg.kind === "ring") guide(`Orbit, radius ${distText(cfg.r)}`, circle(cfg.r, [1, 0, 0], [0, 1, 0]));
  if (cfg.level >= 10) {
    const m = cfg.model;
    guide(`Cavity wall, radius ${distText(m.inner)}`, threeCircles(m.inner));
    if (!cfg.viewExtent) guide(`Held ball edge, radius ${distText(m.ball)}`, threeCircles(m.ball));
    if (m.size > 1 && !cfg.viewExtent) guide(`Mantle edge, radius ${distText(m.R)}`, threeCircles(m.R));
    for (const sign of [1, -1]) {
      const tracks: Any[] = scene.tracks.filter((k: Any) => k.sign === sign);
      const P = tracks.flatMap((k) =>
        lin(0, 2 * Math.PI, 49)
          .slice(0, -1)
          .map((a) => u(k.point(a))),
      );
      out.push(
        pts(`${tracks.length} rings turning ${sign > 0 ? "one way" : "the other way"} (drawn radii)`, P, 1),
      );
    }
  } else if (cfg.kind === "cluster") {
    const tracks: Any[] = scene.tracks;
    const P = tracks.flatMap((k) =>
      lin(0, 2 * Math.PI, 65)
        .slice(0, -1)
        .map((a) => u(k.point(a))),
    );
    out.push(pts(`${tracks.length} tracer orbits`, P, 1));
  }
  if (cfg.kind === "kerr") {
    const orbits = memo(get, `tka-kerr-orbits-${c.beta}-${c.source}`, () =>
      lin(0, cfg.period, 73).flatMap((time) => E.centers(cfg.model, time) as P3[]),
    );
    out.push(pts("Twelve inclined test orbits (one period)", orbits.map(u), 1));
    guide(`Horizon, radius ${distText(cfg.model.horizon)}`, circle(cfg.model.horizon, [1, 0, 0], [0, 1, 0]));
  }

  const types = [...new Set(s.bodies.map((b) => b.type as string))];
  types.forEach((type, i) => {
    const list = s.bodies.filter((b) => b.type === type);
    const small = list.length > 1000 ? 0.25 : list.length > 100 ? 0.45 : 1;
    const name = type === "core" && cfg.kind === "ring" ? "central mass" : (BODY_TITLES[type] ?? type);
    const scale = i === 0 ? ` · 1 unit = ${distText(side)} · loop = ${timeText(s.period)}` : "";
    const lit = c.charge && pick(["", "core", "magnet", "body"], p.light ?? 0) === type;
    out.push(
      pts(
        `${list.length} ${name}${lit ? " (lit)" : ""}${scale}`,
        list.map((b) => u(b.p)),
        (BODY_SIZE[type] ?? 4) * small * (lit ? 1.6 : 1),
      ),
    );
  });

  const near = nearRadius(cfg, p.near ?? 0);
  const far = farRadius(get, cfg, near, p.distance ?? 1);
  const P = probePoints(get, s, near, far);
  const loss = probeLosses(get, c, s, near, far);
  const lag = (v: number | null | undefined) => lagText(v === null || v === undefined ? null : 3600 * v);
  const coreName =
    cfg.kind === "cluster"
      ? "Held at the cavity center"
      : cfg.kind === "kerr"
        ? "Clock on the orbiting Level 7 core"
        : L.clockLabels(cfg, "surface");
  out.push(
    pts(`${coreName}: ${lag(loss[0])}${cfg.level >= 8 ? "" : " now"}`, [u(P.core as P3)], 4, { sym: "Lam" }),
    pts(
      `Nearby clock at ${distText(near)}: ${lag(loss[1])} · Distant clock at ${distText(far)}: ${lag(loss[2])}`,
      [u(P.near as P3)],
      4,
      { sym: "Lam" },
    ),
  );
  return out;
}

const unitBox = () => {
  const a = (label: string) => ({ label: `${label} ÷ view half-width`, range: [-1, 1] as [number, number] });
  return { x: a("x"), y: a("y"), z: a("z") };
};
const SCENE_NOTE =
  "Positions are his, divided by the viewer's half-width for that level (the first body label gives the unit in metres) so one box fits every level. Dot sizes are not to scale. One loop is his 9.5 s play loop over the window in the label; levels 1-3 show the first 2 s of the 5 s breathing cycle, as his viewer does. Probe readings are labReadings.layers(...).total at his probe points at this instant (levels 8-11: labReadings.levelEightProbes).";
const SCENE_CALLS =
  "labReadings.frame(cfg, phase·period).bodies/.tracks; fieldLab.samplePoints(cfg, phase, nearRadius(near), farRadius(distance), 0, 'surface'); labReadings.layers(cfg, scene, labReadings.sources(cfg, t, temporalSources.defaultSpin(cfg), tesla, scene, cfg.kind!=='chamber'), point).total";

const levelParam = (min = 1, max = 11, value = min) => ({
  id: "level",
  label: `level (${min}…${max}, his #level)`,
  min,
  max,
  step: 1,
  value,
});
const betaParam = {
  id: "beta",
  sym: "beta",
  label: "chamber speed β (his #speed ÷ 100)",
  min: 0,
  max: 0.75,
  step: 0.001,
  value: 0,
};
const sourceParam = {
  id: "source",
  label: "apply speed to: source (0 all, 1 magnets, 2 spheres)",
  min: 0,
  max: 2,
  step: 1,
  value: 0,
};
const teslaParam = {
  id: "tesla",
  label: "magnet pole field tesla (T)",
  min: 0,
  max: 10,
  step: 0.1,
  value: 1,
};
const nearParam = {
  id: "near",
  label: "nearby probe radius (his #near slider, 0–100)",
  min: 0,
  max: 100,
  step: 1,
  value: 0,
};
const distanceParam = {
  id: "distance",
  label: "far probe in light-days (his #distance)",
  min: 1,
  max: 3652.5,
  step: 1,
  value: 1,
};
const layerParam = {
  id: "layer",
  label: "field layer (0 temporal field, 1 gravity, 2 magnetic energy, 3 interference, 4 ring stacks)",
  min: 0,
  max: 4,
  step: 1,
  value: 0,
};

/** layerValue (viewer.js:602); "stacks" exists only at levels 10-11, where his button appears. */
function layerOf(p: Any, cfg: Any): (typeof LAYERS)[number] {
  const layer = pick(LAYERS, p.layer ?? 0);
  return layer === "stacks" && cfg.level < 10 ? "both" : layer;
}
const layerValue = (l: Any, layer: string): number | null =>
  layer === "both" ? l.total : (l[layer] ?? null);
/** Seconds per hour → attoseconds per hour, so Float32 surfaces keep his smallest terms. */
const AS = 3600e18;
const gridSize = (cfg: Any) => (cfg.level === 3 ? 17 : cfg.level === 2 ? 25 : 37);

function fieldGrid(get: LabGetter, p: Any, t: number, plane: "xy" | "xz" | "yz") {
  const { R } = libs(get);
  const c = controls(p);
  const s = stage(get, c, t, p.tesla ?? 1);
  const layer = layerOf(p, s.cfg);
  const n = gridSize(s.cfg);
  const at = (a: number, b: number): P3 =>
    plane === "xy"
      ? [a * s.side, b * s.side, 0]
      : plane === "xz"
        ? [a * s.side, 0, b * s.side]
        : [0, a * s.side, b * s.side];
  const v = grid([-1, 1], [-1, 1], n, n, (a, b) => {
    const w = layerValue(R.layers(s.cfg, s.scene, s.sets, at(a, b)), layer);
    return w === null || !(w > 0) ? Number.NaN : AS * w;
  });
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (const w of v)
    if (Number.isFinite(w)) {
      lo = Math.min(lo, w);
      hi = Math.max(hi, w);
    }
  const label = `${LEVEL_TITLES[s.cfg.level]} · ${LAYER_TITLES[layer]}: ${lagText(lo / 1e18)} … ${lagText(hi / 1e18)} on this grid · 1 unit = ${distText(s.side)}`;
  return { v, n, label, s, layer };
}

const FIELD_CALLS =
  "labReadings.layers(cfg, scene, labReadings.sources(cfg, t, spin, tesla, scene, cfg.kind!=='chamber'), [x, y, z])[layer] with cfg = configuration(level, β, source) (levels 10-11: labReadings.stackWell({…, family})), scene = labReadings.frame(cfg, t)";

// --- 2D helpers ------------------------------------------------------------------------------
const lagAxis = (label: string) => ({
  label,
  sym: "Lam" as const,
  unit: "s per hour",
  scale: "log" as const,
});
const positive = (x: number[], y: (number | null | undefined)[]) => {
  const X: number[] = [];
  const Y: number[] = [];
  x.forEach((v, i) => {
    const w = y[i];
    if (typeof w === "number" && Number.isFinite(w) && w > 0) {
      X.push(v);
      Y.push(w);
    }
  });
  return { x: X, y: Y };
};

function hostsAt(get: LabGetter, beta: number) {
  const { L } = libs(get);
  return { six: L.configuration(6, beta, false, "all"), seven: L.configuration(7, beta, false, "all") };
}

export const defs: PlotDef[] = [
  // --- The 3D stage -----------------------------------------------------------------------------
  {
    id: "toolkit-level-scene",
    title: "Toolkit levels 1–11: the formation in 3D",
    topics: [
      "time-chamber",
      "time-cube",
      "time-planet",
      "time-pair",
      "time-ring",
      "ring-array",
      "held-structures",
    ],
    source: { file: VIEWER, lines: [2247, 2281] },
    calls: `cfg = level≤7 ? fieldLab.configuration(level, β, false, source) : level 8 ? labReadings.galaxy('cluster', {suns:1e12, hole:.01, radius:PC·2639.728456, unit:7}, β, source) : level 9 ? labReadings.einstein({size:10, unit:2}) : labReadings.stackWell({hold:'limit', size:1, layers:10, step:.3, family:'riding', frame:'cavity', turn:0, layout}); ${SCENE_CALLS}`,
    params: [levelParam(), betaParam, sourceParam, teslaParam, nearParam, distanceParam],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: SCENE_NOTE,
    series: (get, p, t) => sceneSeries(get, p, t),
  },
  {
    id: "toolkit-level-variant-scene",
    title:
      "Toolkit level variants: archive chamber, research network, breathing planet, tide-screened rings, black-hole comparison",
    topics: ["time-cube", "time-planet", "ring-array"],
    source: { file: VIEWER, lines: [120, 131] },
    calls: `fieldLab.configuration(1, 0, original, 'all'); fieldLab.setNetwork({layout, size: networkSize, pulse}) then fieldLab.configuration(level, 0, false, 'all') (levels 3-4, network put back after); clockDesigns.alternatives(0, .03, planetLoss, primary==='compact', 'all')[level−6].alternate when inner = alternate; labReadings.galaxy(design, …, 0, 'all'); ${SCENE_CALLS}`,
    params: [
      levelParam(1, 8),
      {
        id: "original",
        label: "level 1: original (0 building-block chamber, 1 archive chamber ?original=1)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
      {
        id: "layout",
        label: "level 3: layout (0 diamond flipped, 1 diamond in step, 2 research network)",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
      },
      {
        id: "networkSize",
        label: "level 3: networkSize (0 38 cubes, 1 56 cubes, 2 116 cubes)",
        min: 0,
        max: 2,
        step: 1,
        value: 1,
      },
      {
        id: "pulse",
        label: "level 4: pulse (0 steady, 0.01 breathing ±1% each day)",
        min: 0,
        max: 0.01,
        step: 0.01,
        value: 0,
      },
      {
        id: "inner",
        label: "levels 6-7: inner layout (0 baseline rings, 1 tide-screened rings)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
      {
        id: "primary",
        label: "level 7: primary (0 same-mass white dwarf, 1 original radius)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
      {
        id: "design",
        label: "level 8: design (0 hollow galaxy, 1 black-hole comparison)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
    ],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: `Each control acts on its own level, as on his page. ${SCENE_NOTE}`,
    series: (get, p, t) => sceneSeries(get, p, t),
  },
  {
    id: "toolkit-held-structure-scene",
    title: "Toolkit levels 9–11: Einstein cluster and held wells with ring stacks",
    topics: ["held-structures"],
    source: { file: READINGS, lines: [29, 79] },
    calls: `level 9: labReadings.einstein({size: 10^einsteinSize, unit: einsteinUnit}); levels 10-11: labReadings.stackWell({hold, size, layers, step, family:'riding', frame, turn, layout}); ${SCENE_CALLS}`,
    params: [
      levelParam(9, 11),
      {
        id: "einsteinUnit",
        label: "level 9: einsteinUnit (2 cube, 3 diamond network, 4 planet lattice)",
        min: 2,
        max: 4,
        step: 1,
        value: 2,
      },
      {
        id: "einsteinSize",
        label: "level 9: outer radius 10^einsteinSize × core (0, 1, 2, 3)",
        min: 0,
        max: 3,
        step: 1,
        value: 1,
      },
      {
        id: "hold",
        label: "holding stress: hold (0 at relativity's limit, 1 half the limit)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
      {
        id: "size",
        label: "well size (1 held ball only … 10 ball + mantle to 10×)",
        min: 1,
        max: 10,
        step: 9,
        value: 1,
      },
      { id: "layers", label: "rings per stack (layers)", min: 1, max: 40, step: 1, value: 10 },
      { id: "step", label: "each ring slides at step (× c)", min: 0.1, max: 0.5, step: 0.1, value: 0.3 },
      { id: "turn", label: "turn the stacks on two axes (× c)", min: 0, max: 0.99, step: 0.01, value: 0 },
      {
        id: "frame",
        label: "frame (0 cavity and ring stacks, 1 whole held ball)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
    ],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: `The Level 9 picture shows 36 of its rings, and the stacks' drawn radii are spread out (his laneTracks and stackTracks). ${SCENE_NOTE}`,
    series: (get, p, t) => sceneSeries(get, p, t),
  },
  {
    id: "toolkit-base-chamber-scene",
    title: "The base Time Chamber: Core Magnet, Orbit Magnets, Mass Spheres breathing in sync",
    topics: ["time-chamber", "breathing-chamber"],
    source: { file: VIEWER, lines: [120, 123] },
    calls: `cfg = {...fieldLab.configuration(1, β, false, 'all'), pattern: 'sync'} (viewer.js:123, Level 15 part 1; the card's light picks the part marked “lit”); ${SCENE_CALLS.replace("tesla,", "1,").replace("nearRadius(near)", "cfg.near").replace("farRadius(distance)", "far")}`,
    params: [
      {
        id: "light",
        label: "toolkit card: light (0 Base Time Chamber, 1 Core Magnet, 2 Orbit Magnets, 3 Mass Spheres)",
        min: 0,
        max: 3,
        step: 1,
        value: 0,
      },
      betaParam,
    ],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: `The four base-chamber toolkit cards all show this scene; “light” is the part each card highlights. ${SCENE_NOTE}`,
    series: (get, p, t) => sceneSeries(get, { ...p, level: 1, charge: 1 }, t),
  },
  {
    id: "toolkit-clock-rate-well",
    title: "Clock-rate well of each level and field layer",
    topics: ["wells-and-waves", "time-chamber", "held-structures"],
    source: { file: READINGS, lines: [147, 156] },
    calls: `${FIELD_CALLS}, [x, y, 0] over the viewer's square`,
    params: [
      levelParam(),
      layerParam,
      betaParam,
      sourceParam,
      teslaParam,
      {
        id: "family",
        label: "levels 10-11: map clocks family (0 riding the rings, 1 held still)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
    ],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x ÷ view half-width", range: [-1, 1] },
      y: { label: "y ÷ view half-width", range: [-1, 1] },
      z: { label: "clock lag", sym: "Lam", unit: "attoseconds per hour", scale: "log" },
    },
    note: "The lag is his value in the orbital plane, drawn upward on a log axis (his well view pulls it downward through its own normalizer). Attoseconds per hour = his fraction × 3600 × 10¹⁸. Layer 3 is the interference term of labReadings.layers; his interference button paints an energy density instead (see the visual's reason). Grid 37×37 (25×25 at level 2, 17×17 at level 3). Zero or negative values are left as holes.",
    series: (get, p, t) => {
      const g = fieldGrid(get, p, t, "xy");
      return [
        { kind: "surface", label: g.label, nx: g.n, ny: g.n, x: [-1, 1], y: [-1, 1], z: g.v, sym: "Lam" },
      ];
    },
  },
  {
    id: "toolkit-contour-slices",
    title: "Field slices through each level",
    topics: ["wells-and-waves"],
    source: { file: VIEWER, lines: [731, 756] },
    calls: `${FIELD_CALLS} on the plane chosen by slice`,
    params: [
      levelParam(),
      layerParam,
      {
        id: "slice",
        label: "slice (0 orbital plane xy, 1 vertical x–z, 2 vertical y–z)",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
      },
      betaParam,
      teslaParam,
    ],
    animate: true,
    axes: {
      x: { label: "first in-plane axis ÷ view half-width", range: [-1, 1] },
      y: { label: "second in-plane axis ÷ view half-width", range: [-1, 1] },
    },
    note: "A heat map of his layer value (attoseconds per hour) on one of the three planes his slices view cuts. His contour levels sit at fixed steps of his own normalizer and are not redrawn.",
    series: (get, p, t) => {
      const g = fieldGrid(get, p, t, pick(["xy", "xz", "yz"] as const, p.slice ?? 0));
      return [
        { kind: "heatmap", label: g.label, nx: g.n, ny: g.n, x: [-1, 1], y: [-1, 1], v: g.v, sym: "Lam" },
      ];
    },
  },
  {
    id: "toolkit-magnetic-field-vectors",
    title: "Magnetic field of the chamber magnets (levels 1–3)",
    topics: ["magnetic-sources", "time-chamber"],
    source: { file: VIEWER, lines: [757, 775] },
    calls:
      "temporalSources.field(labReadings.sources(cfg, t, spin, tesla, scene, false)[0], x, false) with cfg = fieldLab.configuration(level, 0, false, 'all'); at level 3 each chamber acts through its net moment (set.groups), as in his paintLines",
    params: [levelParam(1, 3), teslaParam],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: "Arrows show the direction of his field B at grid points; every arrow has the same length, and the range of |B| is in the label. His view traces field lines from each magnet with its own step rule; those lines are not redrawn.",
    series: (get, p, t) => {
      const { R, T } = libs(get);
      const c = controls(p);
      const s = stage(get, c, t, p.tesla);
      const u = (q: P3): P3 => q.map((v) => v / s.side);
      const magnets = s.bodies.filter((b) => b.type !== "body");
      const out: Series[] = [
        pts(
          `${magnets.length} magnets · 1 unit = ${distText(s.side)}`,
          magnets.map((b) => u(b.p)),
          magnets.length > 100 ? 1.5 : 4,
        ),
      ];
      if (!(p.tesla > 0)) return out;
      const instant = R.sources(s.cfg, s.time, s.spin, p.tesla, s.scene, false)[0];
      const many = instant.list.length > 40;
      const set = many
        ? {
            list: instant.groups
              .filter((g: Any) => Math.hypot(...(g.m as P3)) > 0)
              .map((g: Any) => ({ p: g.p, r: g.r, m: g.m })),
            t: instant.t,
          }
        : instant;
      const n = many ? 6 : 7;
      const origins: number[] = [];
      const dirs: number[] = [];
      let lo = Number.POSITIVE_INFINITY;
      let hi = 0;
      const len = 0.8 / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          for (let k = 0; k < n; k++) {
            const q = [i, j, k].map((v) => ((2 * (v + 0.5)) / n - 1) * 0.92);
            const b: P3 | null = T.field(
              set,
              q.map((v) => v * s.side),
              false,
            );
            if (!b) continue;
            const mag = Math.hypot(...b);
            if (!mag) continue;
            lo = Math.min(lo, mag);
            hi = Math.max(hi, mag);
            origins.push(...q);
            dirs.push(...b.map((v) => (v / mag) * len));
          }
      out.push({
        kind: "vectors",
        label: `Field direction; |B| from ${lo.toExponential(2)} to ${hi.toExponential(2)} T at ${p.tesla} T poles`,
        origins: new Float32Array(origins),
        dirs: new Float32Array(dirs),
      });
      return out;
    },
  },
  // --- Shared controls --------------------------------------------------------------------------
  {
    id: "toolkit-rider-clock",
    title: "Clock riding a heavy sphere: the parts' speeds over one cycle",
    topics: ["time-chamber", "rule-1"],
    source: { file: VIEWER, lines: [169, 193] },
    calls:
      "|fieldLab.velocities(temporalSources.block, phase)[k]| for the first heavy sphere and the first orbiting electromagnet; 3600·fieldLab.deficit(β) at speed; 3600·labReadings.peak(fieldLab.configuration(1, 0, false, 'all'), 1, 2).motion",
    params: [betaParam],
    axes: {
      x: { label: "phase of the 5 s research cycle" },
      y: { label: "speed", unit: "m/s" },
    },
    note: "Speeds of the part centers from his velocities() at the 96 phases his rider readout samples. His readout adds the sphere's own spin at its surface and averages inline in the viewer; that mean is not redrawn. The label's motion lag is the one his highest-dilation search returns for the same rider (48 phases).",
    series: (get, p) => {
      const { L, R, T } = libs(get);
      const data = memo(get, "tka-rider", () => {
        const c = T.block;
        const types: string[] = L.snapshot(c, 0, true).bodies.map((b: Any) => b.type);
        const xs = lin(0, 1, 97).slice(0, -1);
        const speed = (type: string) =>
          xs.map((ph) => Math.hypot(...(L.velocities(c, ph)[types.indexOf(type)] as P3)));
        const peak = R.peak(L.configuration(1, 0, false, "all"), 1, T.defaultSpin(c));
        return { xs, body: speed("body"), magnet: speed("magnet"), peak };
      });
      const rider = p.beta > 0 ? 3600 * L.deficit(p.beta) : 3600 * data.peak.motion;
      return [
        xy(
          "line",
          p.beta > 0
            ? `Heavy sphere center (at ${sig(100 * p.beta)}% of c the rider loses ${lagText(rider)})`
            : `Heavy sphere center (“${data.peak.name}” motion lag ${lagText(rider)})`,
          data.xs,
          data.body,
        ),
        xy("line", "Orbiting electromagnet center", data.xs, data.magnet),
      ];
    },
  },
  // --- Readouts and dock analyses ---------------------------------------------------------------
  {
    id: "toolkit-probe-wave-trace",
    title: "Temporal wave trace",
    topics: ["wells-and-waves", "time-chamber"],
    source: { file: READINGS, lines: [147, 156] },
    calls:
      "3600·labReadings.layers(cfg, labReadings.frame(cfg, t), labReadings.sources(cfg, t, spin, tesla, scene, cfg.kind!=='chamber'), point).{gravity, magnetic, overlap, total}, point = fieldLab.samplePoints(cfg, t/cfg.period, cfg.near, far(distance), 0, 'surface')[probe], cfg = configuration(level, β, source)",
    params: [
      levelParam(),
      {
        id: "probe",
        label: "probe (0 surface / center, 1 nearby clock, 2 distant clock)",
        min: 0,
        max: 2,
        step: 1,
        value: 1,
      },
      betaParam,
      sourceParam,
      teslaParam,
      distanceParam,
    ],
    axes: {
      x: { label: "time in the displayed window", sym: "t", unit: "s" },
      y: lagAxis("clock lag at the probe"),
    },
    note: "His four lanes on one log axis: the value at every sample of the window (80 samples; 40 at level 3, 12 for the planet lattice), plotted at the time it was sampled. His trace subtracts each lane's mean and gives each lane its own scale; at levels 1-3 it also stretches the gravity lane (sampled over 2 s but indexed by the 5 s cycle). Neither is done here. Negative interference values cannot sit on the log axis and are skipped.",
    series: (get, p) => {
      const c = controls(p);
      const key = `tka-trace-${JSON.stringify(c)}-${p.probe}-${p.tesla}-${p.distance}`;
      return memo(get, key, () => {
        const { R } = libs(get);
        const cfg = config(get, c);
        const n = cfg.kind === "shell" ? 12 : cfg.level === 3 ? 40 : 80;
        const probe = pick(["core", "near", "far"] as const, p.probe);
        const far = farRadius(get, cfg, cfg.near, p.distance);
        const times: number[] = [];
        const rows: Any[] = [];
        for (let i = 0; i <= n; i++) {
          const s = stage(get, c, 0, p.tesla, i / n);
          times.push((i / n) * s.period);
          rows.push(R.layers(cfg, s.scene, s.sets, probePoints(get, s, cfg.near, far)[probe] as P3));
        }
        const lane = (name: string, k: string) => {
          const v = positive(
            times,
            rows.map((l) => (l[k] === null ? null : 3600 * l[k])),
          );
          const range = v.y.length
            ? `${lagText(Math.min(...v.y))} … ${lagText(Math.max(...v.y))}`
            : "none above zero";
          return xy("line", `${name}: ${range}`, v.x, v.y, k === "total" ? { sym: "Lam" } : {});
        };
        return [
          lane("Gravity", "gravity"),
          lane("Magnetic field energy", "magnetic"),
          lane("Magnetic interference", "overlap"),
          lane("Temporal field (all combined)", "total"),
        ].filter((l) => l.kind !== "line" || l.x.length > 0);
      });
    },
  },
  {
    id: "toolkit-compare-levels-now",
    title: "Compare all eleven levels: the three probe clocks",
    topics: ["two-clocks", "ring-array", "held-structures"],
    source: { file: VIEWER, lines: [351, 383] },
    calls:
      "levels 1-7: 3600·labReadings.layers(cfg, frame, sources, fieldLab.samplePoints(cfg, 0, cfg.near, far(distance), 0, 'surface')[probe]).total; levels 8-11: 3600·labReadings.levelEightProbes(cfg, cfg.near, far, 0)[i].loss; cfg = configuration(level, β, 'all')",
    params: [betaParam, distanceParam],
    axes: { x: { label: "level" }, y: lagAxis("clock lag") },
    note: "Levels 4 and 8-11 are steady, so these are the numbers of his table. At levels 1-3 and 5-7 the table averages each clock over its cycle with code typed in the viewer; here those levels show the reading at the start of the window instead.",
    series: (get, p) =>
      memo(get, `tka-compare-${p.beta}-${p.distance}`, () => {
        const rows = Array.from({ length: 11 }, (_, i) => {
          const c = controls({ level: i + 1, beta: p.beta });
          const s = stage(get, c, 0, 1, 0);
          return probeLosses(get, c, s, s.cfg.near, farRadius(get, s.cfg, s.cfg.near, p.distance));
        });
        const levels = rows.map((_, i) => i + 1);
        return ["Surface / center", "Nearby", "Distant"].map((name, k) => {
          const v = rows.map((r) => (r[k] === null || r[k] === undefined ? null : 3600 * (r[k] as number)));
          return xy(
            "line",
            `${name} (level 4: ${lagText(v[3])}, level 9: ${lagText(v[8])})`,
            ...(Object.values(positive(levels, v)) as [number[], number[]]),
            { sym: "Lam" },
          );
        });
      }),
  },
  {
    id: "toolkit-ticking-peaks",
    title: "Each level's highest time dilation",
    topics: ["two-clocks", "held-structures"],
    source: { file: READINGS, lines: [255, 310] },
    calls:
      "labReadings.peak(cfg, 1, temporalSources.defaultSpin(cfg), region===1, {six: configuration(6, β), seven: configuration(7, β)}).{loss, gravity, motion} for cfg = configuration(level 1…11, β, 'all')",
    params: [
      {
        id: "region",
        label: "clock sites: region (0 surfaces, cavities and carried clocks, 1 include dense core centers)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
      betaParam,
    ],
    heavy: true,
    axes: { x: { label: "level" }, y: lagAxis("lag per distant hour at the slowest site") },
    note: "The numbers of his “Ticking clocks” table. His clock faces advance by elapsed × (1 − loss), a step typed in the viewer; the faces are not redrawn. The Level 3 search takes about 1.5 s.",
    series: (get, p) =>
      memo(get, `tka-peaks-${p.region}-${p.beta}`, () => {
        const { R, T } = libs(get);
        const hosts = hostsAt(get, p.beta);
        const peaks: Any[] = Array.from({ length: 11 }, (_, i) => {
          const cfg = config(get, controls({ level: i + 1, beta: p.beta }));
          return R.peak(cfg, 1, T.defaultSpin(cfg), p.region >= 0.5, hosts);
        });
        const levels = peaks.map((_, i) => i + 1);
        const part = (k: string) =>
          positive(
            levels,
            peaks.map((q) => (q ? 3600 * q[k] : null)),
          );
        const total = part("loss");
        return [
          xy(
            "line",
            `Slowest clock (1: “${peaks[0]?.name}” ${lagText(total.y[0])}; 11: “${peaks[10]?.name}” ${lagText(total.y[10])})`,
            total.x,
            total.y,
            { sym: "Lam" },
          ),
          xy("points", "Gravity part", part("gravity").x, part("gravity").y, { size: 4 }),
          xy("points", "Motion part", part("motion").x, part("motion").y, { size: 4 }),
        ];
      }),
  },
  {
    id: "toolkit-one-clock-ledger",
    title: "One clock, from the chamber up",
    topics: ["two-clocks", "ring-array"],
    source: { file: READINGS, lines: [323, 395] },
    calls:
      "labReadings.ledger({placement, beta: β, source:'all', tesla:1, spinHz: temporalSources.defaultSpin(temporalSources.block), six, seven, galaxyConfig, einsteinConfig, stackConfig, shellConfig}).rows[i].{local, total, branch}",
    params: [
      {
        id: "placement",
        label:
          "clock location: placement (0 held on a chamber's magnet, 1 carried on a heavy sphere, 2 held at a planet's hollow center)",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
      },
      betaParam,
    ],
    heavy: true,
    axes: {
      x: { label: "row of his ledger (1 chamber parts … hosts up to the galaxy, then alternate paths)" },
      y: lagAxis("lag per hour"),
    },
    note: "Rows are in his order. Alternate paths (binary, Einstein cluster, held wells) are not added to the running total, as in his table. Negative or zero rows (interference terms) cannot sit on the log axis and are skipped. Takes about 1.4 s for the first two placements.",
    series: (get, p) =>
      memo(get, `tka-ledger-${p.placement}-${p.beta}`, () => {
        const { R, T } = libs(get);
        const cfg = (level: number) => config(get, controls({ level, beta: p.beta }));
        const result = R.ledger({
          placement: pick(["site", "rider", "cavity"], p.placement),
          beta: p.beta,
          source: "all",
          tesla: 1,
          spinHz: T.defaultSpin(T.block),
          ...hostsAt(get, p.beta),
          galaxyConfig: cfg(8),
          einsteinConfig: cfg(9),
          stackConfig: cfg(10),
          shellConfig: cfg(11),
        });
        const rows: Any[] = result.rows;
        const idx = rows.map((_, i) => i + 1);
        const main = (k: string) =>
          positive(
            idx,
            rows.map((r) => (r.branch || r.local === null ? null : 3600 * r[k])),
          );
        const branch = positive(
          idx,
          rows.map((r) => (r.branch ? 3600 * r.local : null)),
        );
        return [
          xy(
            "line",
            `Running total: this clock loses ${lagText(3600 * result.total)}`,
            main("total").x,
            main("total").y,
            { sym: "Lam" },
          ),
          xy("points", "Added by each row", main("local").x, main("local").y, { size: 5 }),
          xy("points", "Alternate paths (not added)", branch.x, branch.y, { size: 5 }),
          {
            kind: "hline",
            label: `Ordinary clock at Earth's center: ${lagText(3600 * result.earth)}`,
            y: 3600 * result.earth,
          },
          {
            kind: "hline",
            label: `…with the Sun and Earth's orbit: ${lagText(3600 * result.earthSolar)}`,
            y: 3600 * result.earthSolar,
          },
        ] as Series[];
      }),
  },
  {
    id: "toolkit-tuner",
    title: "Tune clock rates at every level",
    topics: ["ring-array", "time-ring"],
    source: { file: READINGS, lines: [398, 420] },
    calls:
      "labReadings.tuner({beta: β, source:'all', role, alternates: clockDesigns.alternatives(β, .03, planetLoss, true, 'all'), clusterInputs:{suns:1e12, hole:.01, radius:PC·2639.728456, unit:7}})[level].items[preset].loss",
    params: [
      {
        id: "role",
        label:
          "clock role (0 held surface or center, 1 held just outside, 2 driven clock at the selected speed)",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
      },
      betaParam,
    ],
    heavy: true,
    axes: { x: { label: "level" }, y: lagAxis("lag per hour") },
    note: "One dot per arrangement his tuner tries. Arrangements he reports as not available are absent. Takes about 2.5 s.",
    series: (get, p) =>
      memo(get, `tka-tuner-${p.role}-${p.beta}`, () => {
        const { R, D } = libs(get);
        const out: Any[] = R.tuner({
          beta: p.beta,
          source: "all",
          role: pick(["held", "near", "driven"], p.role),
          alternates: alternates(get, p.beta, "all", true),
          clusterInputs: { suns: 1e12, hole: 0.01, radius: D.PC * GALAXY_PC, unit: 7 },
        });
        const names = {
          baseline: "Baseline",
          compact: "Closer / denser",
          wide: "Wider",
          alternate: "Tide-screened",
        };
        return Object.entries(names).map(([preset, name]) => {
          const rows = out.flatMap((r) => {
            const item = r.items.find((q: Any) => q.preset === preset);
            return item && item.loss > 0 ? [[r.level, 3600 * item.loss] as P3] : [];
          });
          return xy(preset === "baseline" ? "line" : "points", name, col(rows, 0), col(rows, 1), { size: 5 });
        });
      }),
  },
  {
    id: "toolkit-planet-clock-findings",
    title: "What changes the planet clock?",
    topics: ["time-ring", "ring-array"],
    source: { file: "lab/clock-designs.js", lines: [87, 130] },
    calls:
      "clockDesigns.alternatives(0, .03, fieldLab.gravity(planet, null, .82·planet.extent, 0, 0), primary===0, 'all')[i].{basePlanet, planet, surface, center}",
    params: [
      {
        id: "primary",
        label: "Level 7 primary (0 same-mass white dwarf, 1 original radius)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
    ],
    axes: {
      x: { label: "level (6 seven-planet ring, 7 twelve-ring formation)" },
      y: lagAxis("lag per hour"),
    },
    note: "The four columns of his findings table for the tide-screened layouts. His drift column is in the label.",
    series: (get, p) => {
      const items = alternates(get, 0, "all", p.primary < 0.5);
      const x = items.map((d) => d.level as number);
      const row = (name: string, k: string) =>
        xy(
          "line",
          `${name}: ${items.map((d) => lagText(3600 * d[k])).join(" → ")}`,
          x,
          items.map((d) => 3600 * d[k]),
          { sym: "Lam" },
        );
      const drift = items
        .map(
          (d) =>
            `${sig(100 * (d.nested ? d.nested.fine.drift : d.own.fine.drift))}% ${d.nested ? "nested" : "spacing"} drift`,
        )
        .join(", ");
      return [
        row("Baseline planet clock", "basePlanet"),
        row("Tide-screened planet clock", "planet"),
        row(`Alternate core surface (${drift})`, "surface"),
        row("Idealized core center", "center"),
      ];
    },
  },
  {
    id: "toolkit-beam-frequency-sweep",
    title: "Level 12 chamber beam frequency sweep, by probe and rocking",
    topics: ["hyper-time-cube", "breathing-chamber"],
    source: { file: "lab/clock-rate-sweep-data.js" },
    calls:
      "clockRateSweepData[rocking ? 'without016HzRocking' : 'readings'][i][probe].{extraLagPerHour, phaseReversedExtraLagPerHour}",
    params: [
      {
        id: "rocking",
        label: "array rocking (0 both axes, 1 0.16 Hz axis off)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
      {
        id: "probe",
        label: "clock probe (0 inside clock, 1 outside clock)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
    ],
    axes: {
      x: { label: "drive frequency", sym: "f", unit: "Hz", scale: "log" },
      y: { label: "extra lag with the drive on (signed)", sym: "Lam", unit: "s per hour" },
    },
    note: "His precomputed sweep for the research array. The bench-scale option multiplies by a rate scale worked out in clock-rate-experiments.js and is not offered here.",
    series: (get, p) => {
      const study = get<Any>("clockRateSweepData");
      const rows: Any[] = p.rocking >= 0.5 ? study.without016HzRocking : study.readings;
      const probe = p.probe >= 0.5 ? "target" : "inside";
      const x = rows.map((r) => r.frequencyHz as number);
      const at = rows.find((r) => r.frequencyHz === 0.32);
      return [
        xy(
          "points",
          "Original phase",
          x,
          rows.map((r) => r[probe].extraLagPerHour),
          { size: 4 },
        ),
        xy(
          "points",
          `Reversed phase${at ? ` (0.32 Hz: ${at[probe].phaseReversedExtraLagPerHour.toExponential(2)} s/h)` : ""}`,
          x,
          rows.map((r) => r[probe].phaseReversedExtraLagPerHour),
          { size: 4 },
        ),
        { kind: "hline", label: "no change", y: 0 },
      ];
    },
  },
  {
    id: "toolkit-slow-clock-designs",
    title: "One second on your clock per 100 reference seconds: the Level 10 held cavity",
    topics: ["held-structures", "clock-result"],
    source: { file: "lab/clock-designs.js", lines: [272, 369] },
    calls: "clockDesigns.heldStack({hold, size}).alpha for size = 1…40",
    params: [
      {
        id: "hold",
        label: "Level 10 holding stress: hold (0 at the modeled limit, 1 half the limit)",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
      },
    ],
    axes: {
      x: { label: "held mantle size (× ball radius)", scale: "log" },
      y: { label: "cavity clock rate", sym: "nu", unit: "s per reference s", scale: "log" },
    },
    note: "Where the curve meets the 0.01 line is his “Level 10 · Held cavity” row (mantle 5.485× at the limit). He solves that crossing, and the other three rows, in clock-rate-experiments.js; those solved rows are not redrawn.",
    series: (get, p) => {
      const hold = pick(["limit", "half"], p.hold);
      return memo(get, `tka-slow-${hold}`, () => {
        const { D } = libs(get);
        const xs = [1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 30, 40];
        const cavity = xs.map((size) => D.heldStack({ hold, size }).alpha as number);
        return [
          xy("line", `Held cavity clock (ball only: ${sig(cavity[0] ?? 0, 6)} s/s)`, xs, cavity, {
            sym: "nu",
          }),
          { kind: "hline", label: "target 0.01 s/s", y: 0.01 },
        ] as Series[];
      });
    },
  },
  {
    id: "toolkit-research-network-flip",
    title: "1 · The Level 3 network: does the field flip?",
    topics: ["time-cube", "wells-and-waves"],
    source: { file: "lab/temporal-research.js", lines: [23, 58] },
    calls: "temporalResearch.networkStudy()[i].trace.{first, second}, .flip, .centerMean, .centerSwing",
    heavy: true,
    slowSeconds: 10,
    axes: {
      x: { label: "time", sym: "t", unit: "s" },
      y: { label: "clock lag at the cube center", sym: "Lam", unit: "s per hour" },
    },
    note: "His 200 samples over 10 s for the two central cubes of each of his three networks, as lag per hour. His canvas subtracts each trace's mean and rescales each network's row to its own swing; here all six traces share one axis. His study takes about 9.4 s.",
    series: (get) => {
      const study: Any[] = memo(get, "tka-network-study", () => get<Any>("temporalResearch").networkStudy());
      return study.flatMap((r) => {
        const n = r.trace.first.length;
        const x = Array.from({ length: n }, (_, i) => (r.trace.window * i) / n);
        const y = (v: number[]) => v.map((w) => 3600 * w);
        return [
          xy(
            "line",
            `${r.name}: cube A (correlation ${r.flip > 0 ? "+" : ""}${r.flip.toFixed(3)}; center clock ${lagText(3600 * r.centerMean)} ± ${lagText(3600 * r.centerSwing)})`,
            x,
            y(r.trace.first),
            { sym: "Lam" },
          ),
          xy("line", `${r.name}: cube B`, x, y(r.trace.second), { sym: "Lam", dashed: true }),
        ];
      });
    },
  },
  {
    id: "toolkit-research-planet-of-cubes",
    title: "2 · A planet of breathing cubes: is a steady model hiding waves?",
    topics: ["time-planet", "wells-and-waves"],
    source: { file: "lab/temporal-research.js", lines: [77, 99] },
    calls:
      "temporalResearch.planetStudy('flipped', [8,16,32,64]) and planetStudy('in step', [8,16,32,64]): .radius, .mean, .swing",
    axes: {
      x: { label: "lattice radius", sym: "r", unit: "m", scale: "log" },
      y: lagAxis("cavity clock, and its wave (±)"),
    },
    note: "His eight table rows. The wave ÷ clock ratio of the largest lattice is in each wave label.",
    series: (get) =>
      memo(get, "tka-planet-study", () => {
        const X = get<Any>("temporalResearch");
        return ["flipped", "in step"].flatMap((mode) => {
          const rows: Any[] = X.planetStudy(mode, [8, 16, 32, 64]);
          const x = rows.map((r) => r.radius as number);
          const last = rows.at(-1);
          return [
            xy(
              "line",
              `Cavity clock, ${mode} (${lagText(3600 * last.mean)} at ${distText(last.radius)})`,
              x,
              rows.map((r) => 3600 * r.mean),
              { sym: "Lam" },
            ),
            xy(
              "line",
              `Cavity wave ±, ${mode} (wave ÷ clock ${(last.swing / last.mean).toExponential(1)})`,
              x,
              rows.map((r) => 3600 * r.swing),
              { dashed: true },
            ),
          ];
        });
      }),
  },
  {
    id: "toolkit-research-breathing-planet",
    title: "3 · Moving the mass itself: a breathing planet",
    topics: ["time-planet", "wells-and-waves", "rule-2"],
    source: { file: VIEWER, lines: [2844, 2850] },
    calls:
      "fieldLab.gravity({...fieldLab.configuration(4, 0), pulse, period: 86400}, {scale: 1 + pulse·cos(2π i/96)}, 0, 0, 0) for pulse = 0 and 0.01, i = 0…95",
    axes: {
      x: { label: "time", sym: "t", unit: "hours" },
      y: { label: "cavity clock lag", sym: "Lam", unit: "s per hour" },
    },
    note: "The 96 samples of one day his experiment takes; the clone of his Level 4 configuration is the one written in his viewer.",
    series: (get) => {
      const { L } = libs(get);
      const steady = L.configuration(4, 0);
      const xs = Array.from({ length: 96 }, (_, i) => (24 * i) / 96);
      return [0, 0.01].map((pulse) => {
        const c = { ...steady, pulse, period: 86400 };
        const y = xs.map(
          (_, i) => 3600 * L.gravity(c, { scale: 1 + pulse * Math.cos((L.TAU * i) / 96) }, 0, 0, 0),
        );
        return xy(
          "line",
          pulse
            ? `Breathing ±1% per day: ${lagText(Math.min(...y))} … ${lagText(Math.max(...y))}`
            : `Steady: ${lagText(y[0])}`,
          xs,
          y,
          { sym: "Lam", dashed: !pulse },
        );
      });
    },
  },
  {
    id: "toolkit-research-orbits",
    title: "4 · Orbits: the largest waves",
    topics: ["time-pair", "wells-and-waves", "black-hole-clocks"],
    source: { file: "lab/temporal-research.js", lines: [105, 119] },
    calls: "temporalResearch.orbitStudy()[i].{e, mean, swing, peak, held}",
    axes: {
      x: { label: "eccentricity e", sym: "ecc" },
      y: { label: "clock lag", sym: "Lam", unit: "s per hour" },
    },
    note: "The four lag columns of his table for his three orbits (circular, e = 0.5, e = 0.8).",
    series: (get) => {
      const table: Any[] = get<Any>("temporalResearch").orbitStudy();
      const x = table.map((r) => r.e as number);
      const column = (name: string, k: string) =>
        xy(
          "line",
          `${name}: ${table.map((r) => lagText(3600 * r[k])).join(" | ")}`,
          x,
          table.map((r) => 3600 * r[k]),
          k === "mean" ? { sym: "Lam" } : {},
        );
      return [
        column("Mean lag", "mean"),
        column("Wave (±)", "swing"),
        column("Peak rate", "peak"),
        column("Held at the closest point", "held"),
      ];
    },
  },
];

// --- The map: every demo of levels 1-11 and the shared viewer ---------------------------------
interface Entry {
  shows: string;
  live: string;
  differences: string[];
  sources: string[];
  plots: string[];
  reason?: string;
}
const tk = (id: string, title: string, where: string, e: Entry): Visual => ({
  id: `toolkit-${id}`,
  kind: "toolkit",
  title,
  where,
  shows: e.shows,
  ...(e.plots.length ? { live: e.live, differences: e.differences } : {}),
  sources: e.sources,
  plots: e.plots,
  status: e.plots.length ? "live" : "not-converted",
  ...(e.reason ? { reason: e.reason } : {}),
});

const CLOCK_MEANS =
  "The three clock readings averaged over the window (sampled(), series() and clockLoss(), viewer.js:197-262 and 345-349) are computed by code typed in the viewer and are left out; the plot labels give the same probes' readings at the instant drawn.";
const STAGE_SHOWS =
  "Canvas #field in metres under a perspective camera (drag, zoom), by default in the “Warped lattice” view of the “Temporal field” layer with a min/max legend; probe markers “Highest time dilation”, “Surface / center clock”, “Nearby clock”, “Distant clock”; scope note; play button and time slider (“0 s / 2 s”), one loop per 9.5 s. Controls: level, chamber speed (0–75% of c, ramp, limit, apply-to), magnet pole field, magnet precession, nearby probe radius, far probe distance and presets, view, field layer, slice, open component, fit view / look down. Beside it the rider clock and the three clock cards.";
const STAGE_LIVE =
  "3D box with his body positions as dots, his guide curves dashed, and the surface / center and nearby probe points labelled with their clock lag; the distant clock's lag is in the same label. Plays his 9.5 s loop over the same window. Sliders: level, chamber speed β, apply-to, magnet pole field, nearby probe radius, far probe distance.";
const STAGE_DIFFS = [
  "Axes are x, y, z divided by the viewer's half-width for the level (the unit in metres is printed in the first body label); his canvas has no axes and works in metres.",
  "Bodies are dots of fixed size per type; his are spheres sized by their radius, with magnets as short cylinders along their axis.",
  "The scene carries no field: his stage always overlays one of four field views (warped lattice by default) with a legend. The field is on the separate well, slices and field-vector plots.",
  "Probe markers: surface / center and nearby are drawn; the distant clock lies outside the box and appears only as a reading in the label; the “Highest time dilation” marker is missing.",
  "Probe readings are the map's value at the instant drawn (labReadings.layers(...).total; levels 8-11 labReadings.levelEightProbes), not the cycle means of his clock cards.",
  "Missing controls: ramp speed and speed limit, magnet precession (Hz), view, field layer, slice, open component / open one chamber, fit view, look down, play / pause and the time slider (the plot always plays), click-to-place probe bearing (bearing 0).",
  "Far-probe slider runs 1 to 3,652.5 light-days in steps of 1 with no presets; his number input accepts 1e-9 to 3.6525e10 and has five presets.",
  "Level slider covers 1-11; his select also lists 12-15 (drawn by the tkb plots).",
  "Scope note, map note and design note text are not shown; the loop window and the unit are in a label instead.",
];
const SCENE_SOURCES = [
  "lab/lab-readings.js:110 frame(c, time): bodies and tracks",
  "lab/model.js:239 snapshot(config, phase)",
  "lab/model.js:399 samplePoints (probe positions)",
  "lab/lab-readings.js:147 layers (probe readings)",
  "lab/viewer.js:2247 renderMap, :624 frameState (the calls reproduced)",
];
const level = (
  n: number,
  slug: string,
  shows: string,
  live: string,
  extra: string[],
  sources: string[],
  reason = CLOCK_MEANS,
): Visual =>
  tk(
    `tk-level-${String(n).padStart(2, "0")}-${slug}`,
    LEVEL_TITLES[n] as string,
    `${TM}:${n <= 4 ? 38 : n <= 8 ? 39 : 40}`,
    {
      shows: `${shows} ${STAGE_SHOWS}`,
      live: `${live} ${STAGE_LIVE}`,
      differences: [
        ...extra,
        ...(n === 1
          ? []
          : [`The plot opens at level 1 (his page-load default); set the level slider to ${n}.`]),
        ...STAGE_DIFFS,
      ],
      sources: [...sources, ...SCENE_SOURCES],
      plots: n >= 9 ? ["toolkit-level-scene", "toolkit-held-structure-scene"] : ["toolkit-level-scene"],
      reason,
    },
  );
const variant = (
  id: string,
  title: string,
  where: string,
  shows: string,
  live: string,
  set: string,
  extra: string[],
  sources: string[],
  plots: string[] = [],
  reason = CLOCK_MEANS,
): Visual =>
  tk(id, title, where, {
    shows: `${shows} Otherwise the same stage as its level: ${STAGE_SHOWS}`,
    live: `${live} ${STAGE_LIVE.replace("Sliders: level, chamber speed β, apply-to, magnet pole field, nearby probe radius, far probe distance.", "Sliders: level and his seven variant controls.")}`,
    differences: [
      `The plot opens on his page-load defaults (level 1, every variant control at its default); ${set}`,
      "All seven variant sliders are always visible; his page shows each only at its own level (and ?original=1 is a URL flag, not a control).",
      "Chamber speed is fixed at 0, apply-to at all, pole field at 1 T and the probes at their default radii in this plot.",
      ...extra,
      ...STAGE_DIFFS.filter((d) => !d.startsWith("Far-probe") && !d.startsWith("Level slider")),
    ],
    sources: [...sources, ...SCENE_SOURCES],
    plots: ["toolkit-level-variant-scene", ...plots],
    reason,
  });
const FIELD_SOURCES = [
  "lab/lab-readings.js:147 layers(c, scene, sets, p): gravity, magnetic, overlap, total, stacks",
  "lab/lab-readings.js:140 sources (spin-averaged above level 3)",
  "lab/viewer.js:602 layerValue",
];
const FIELD_LIVE =
  "The same layer value from labReadings.layers on a 37×37 grid (25×25 at level 2, 17×17 at level 3) over the viewer's square: as a 3D surface over the orbital plane with the lag on a log axis in attoseconds per hour, and as a heat map on one chosen plane. Both play his 9.5 s loop; the grid's min and max are in the label. Sliders: level, field layer, chamber speed β, apply-to (well only), magnet pole field, map-clocks family (well only), slice (slices only).";
const FIELD_DIFFS = [
  "Values are colored and labelled as lag in attoseconds per hour on a linear color scale; his coloring runs through his own normalizer (log scale between the 3% and 99.7% quantiles) and his legend prints that clipped range in s/h units.",
  "x and y are divided by the viewer's half-width; his canvas has no axes.",
  "Bodies, guide curves and probe markers are not drawn on the field plots (they are on the scene plot); his view draws them together.",
  "Grid density differs at levels 2, 3 and 8-11 (his: 36 cells, 26 at level 3, 72 for clusters, 56 for stacks).",
  "Layer is an integer slider 0-4 instead of five buttons; “stacks” below level 10 falls back to the temporal field (his button is hidden there).",
  "Missing controls: magnet precession, probes, play / pause and time slider.",
];
const layerEntry = (
  id: string,
  title: string,
  line: number,
  shows: string,
  n: number,
  sources: string[],
  extra: string[] = [],
  reason?: string,
): Visual =>
  tk(`tk-layer-${id}`, `Field layer: ${title}`, `${TM}:${line}`, {
    shows: `Button “${title}”: ${shows} It recolors whichever of the four views is open (default warped lattice) and its legend.`,
    live: FIELD_LIVE,
    differences: [
      ...(n
        ? [`The plots open on layer 0 (Temporal field, his default); set the layer slider to ${n}.`]
        : []),
      ...extra,
      "Shown on the well and slice plots only; his button also recolors the warped lattice (not redrawn) and is unavailable in the field-lines view.",
      ...FIELD_DIFFS,
    ],
    sources: [...sources, ...FIELD_SOURCES],
    plots: ["toolkit-clock-rate-well", "toolkit-contour-slices"],
    ...(reason ? { reason } : {}),
  });
const KIT_REASON =
  "The card numbers 99%, 98%, ≳ 3 × 10⁷ and ±2.5 × 10⁻¹² are text in lab/toolkit.js with no function behind them in the lab scripts, and the rider readout (62.59 s/h, mean 0.1668c, peak 0.262c) comes from a stroke formula typed in riderMotion (viewer.js:171-177); these are left out.";
const kit = (id: string, title: string, line: number, light: number, shows: string): Visual =>
  tk(`kit-${id}`, title, `lab/toolkit.js:${line}`, {
    shows: `${shows} The Level 1 viewer stage with the chamber's three sphere pairs breathing in sync (±0.25 m at 1.75 m; one breath per cycle standing for 50 MHz), the highlighted part circled in dashed gold and the others dimmed, zig-zag “springs” from the core to each sphere, two outgoing rings, the warped lattice of the temporal field, and the card text with its numbers. Rider readout “Clock riding a charged sphere · 62.59 s/h”; clocks 8.271 as/h / 5.716 as/h / 5.21e-31 s/h.`,
    live: "3D box with the ten parts of his chamber from the same configuration clone (pattern 'sync'), the clearance envelope, and the surface and nearby probes with their lag now; the lit part's dots are larger and its label says “(lit)”. Plays his 9.5 s loop over the 2 s window. Sliders: light (which card), chamber speed β.",
    differences: [
      ...(light
        ? [`The plot opens on the Base Time Chamber card (light 0); set light to ${light} for this card.`]
        : []),
      "Highlight is a larger dot and “(lit)” in the label; his is a dashed gold circle with the other parts dimmed to 22%.",
      "The zig-zag springs, the glow and the two outgoing rings (paintChargeChamber, decoration) are not drawn.",
      "The card text and its “numbers” list are not shown.",
      "The rider readout for the charged sphere is missing.",
      "“light” is a slider; on his page the card you open sets it.",
      ...STAGE_DIFFS.filter((d) => !d.startsWith("Far-probe") && !d.startsWith("Level slider")),
    ],
    sources: [
      "lab/toolkit.js:9-31 GROUPS (card text and view {charge:'chamber', light})",
      "lab/viewer.js:123 configuration(): {...fieldLab.configuration(1, β, false, source), pattern:'sync'}",
      "lab/model.js:43 chamberLocal(t, s, pattern)",
      ...SCENE_SOURCES,
    ],
    plots: ["toolkit-base-chamber-scene"],
    reason: `${KIT_REASON} ${CLOCK_MEANS}`,
  });
const TABLE_DIFF =
  "The original is an HTML table of formatted numbers; the plot draws the same numbers as points on a log axis in s per hour, with some of them repeated in the labels.";

export const visuals: Visual[] = [
  // Level scenes
  level(
    1,
    "chamber",
    "The building-block chamber (“Building-block chamber · 5,050 t”): six heavy spheres, the central magnet and three orbiting electromagnets, 0.45 s motion trails, and three clearance-envelope circles turning with the chamber.",
    "Ten parts and the three envelope circles.",
    ["The 0.45 s motion trails are not drawn."],
    ["lab/model.js:175 configuration(1, β, false, source)", "lab/model.js:69 chamberFrame"],
  ),
  level(
    2,
    "cube",
    "Eight mirrored chambers at the corners of a cube: 48 spheres, 8 central magnets, 24 electromagnets, with 0.45 s trails; parts are clickable as “Chamber 1-8”.",
    "The 80 parts.",
    ["The 0.45 s motion trails are not drawn."],
    ["lab/model.js:175 configuration(2, …)"],
  ),
  level(
    3,
    "network",
    "56 cubes on a diamond lattice (2,688 spheres, 448 central magnets, 1,344 electromagnets) with a dot at each cube center; controls for the network layout and size.",
    "The 4,480 parts as small dots.",
    [
      "His cube-center dots (means of chamber centers, viewer.js:972) are not drawn.",
      "The network layout and size controls are on the variant plot, not this one.",
    ],
    ["lab/model.js:175 configuration(3, …) with fieldLab.network"],
  ),
  level(
    4,
    "planet-lattice",
    "The planet lattice as a translucent sphere with circles at its surface and inner cavity wall on three planes, and a schematic equatorial cut of the diamond lattice whose nodes swell with the breathing; all three clock readings steady (3.453 µs/h / 2.308 µs/h / 594.5 fs/h).",
    "The surface and cavity-wall circles on three planes; no bodies (his model has none at this level).",
    [
      "His schematic lattice cut and the translucent sphere are not drawn.",
      "The planet-pulse control is on the variant plot.",
    ],
    ["lab/model.js:175 configuration(4, …): extent, bands"],
    "His equatorial diamond cut (planetLattice, viewer.js:854) is a schematic with spacing R/7 chosen for the drawing, not lattice positions from the model, and is left out. Level 4 is steady, so the probe readings are the numbers of his cards.",
  ),
  level(
    5,
    "binary",
    "Two planet lattices on a shared orbit circle of radius 30,000 km, period 14.63 h; the surface clock rides lattice A; extra control “Binary reference” (stand on lattice A / hold at barycenter).",
    "Two planets and the orbit circle.",
    ["The “Binary reference” control is missing (always “Stand on lattice A”)."],
    ["lab/model.js:175 configuration(5, …)"],
  ),
  level(
    6,
    "planet-ring",
    "Seven planets around a central mass on a 300,000 km orbit circle; the window is one seventh of an orbit (4.646 h); design controls for the layout.",
    "Central mass, seven planets and the orbit circle.",
    ["The layout control is on the variant plot."],
    ["lab/model.js:175 configuration(6, …)"],
  ),
  level(
    7,
    "ring-formation",
    "Twelve Level 6 rings around a main central mass with the orbit circle; the window is one twelfth of an orbit (105.3 days).",
    "Central mass, twelve rings and the orbit circle.",
    ["The layout and primary controls are on the variant plot."],
    ["lab/model.js:175 configuration(7, …)"],
  ),
  level(
    8,
    "galactic-formation",
    "The hollow galaxy: 24 tracer formations on 12 tilted circular orbit curves around a central cavity; controls for the model (hollow galaxy / black hole), orbiting unit, galactic radius and two fit buttons; a design note with the encounter estimate.",
    "24 formations with the 12 orbits as dotted curves.",
    [
      "Orbit curves are drawn as rows of dots, not lines.",
      "Missing controls: orbiting unit, galactic radius, “Fit sparse radius”, “Use the planet cluster” (his default radius 2,639.73 pc and unit 7 are used); the model control is on the variant plot.",
    ],
    [
      "lab/lab-readings.js:17 galaxy('cluster', {suns:1e12, hole:.01, radius, unit:7}, β, source)",
      "lab/lab-readings.js:94 clusterTracks",
      "lab/lab-readings.js:158 levelEightProbes",
    ],
    "His encounter note is text built in the viewer and is not repeated.",
  ),
  level(
    9,
    "einstein-cluster",
    "The Einstein cluster of cubes: 36 of its rings (alternating gold and blue), each tilted from the one inside it, six markers per ring; controls for the orbiting unit and outer radius; a design note with ring and cube counts.",
    "216 markers with the 36 rings as dotted curves; the second plot adds his orbiting-unit and outer-radius controls.",
    [
      "Ring curves are drawn as rows of dots in one color.",
      "On the first plot the orbiting unit and outer radius are fixed at his defaults (cube, 10 × core).",
    ],
    ["lab/lab-readings.js:29 einstein({size, unit})", "lab/lab-readings.js:37 laneTracks"],
    "His design note (ring and cube counts) is text assembled in the viewer from cfg.model and is not repeated.",
  ),
  level(
    10,
    "held-well-ring-stack",
    "A held ball of the planet lattice with two mirrored coaxial stacks of ten counter-rotating rings in its cavity (88 markers, rings colored by direction and brighter when faster), circles at the cavity wall, a shaded ball, and seven stack controls.",
    "88 markers, the 20 rings as dotted curves in two groups by direction, and the cavity-wall circles; the second plot adds his stack controls.",
    [
      "Ring curves are rows of dots; brightness by ring speed and the shaded ball are not drawn.",
      "On the first plot the stack controls are fixed at his defaults.",
      "On the second plot the well-size slider steps 1 → 10 like his two options, ring step moves in 0.1c steps (his options 0.1, 0.2, 0.3, 0.5), turn in 0.01c steps (his options 0, 0.1, 0.3, 0.6, 0.9, 0.99); “Map clocks” is on the field plots.",
    ],
    [
      "lab/lab-readings.js:52 stackWell({…, layout:'coaxial'})",
      "lab/lab-readings.js:61 stackTracks",
      "lab/clock-designs.js:272 heldStack",
    ],
    `${CLOCK_MEANS} His long design note is text assembled in the viewer.`,
  ),
  level(
    11,
    "held-well-stability-shell",
    "The same held well with the stability shell: three mirrored pairs of stacks in the X–Y, Y–Z and Z–X planes (60 rings, 264 markers), with the same circles and controls as Level 10.",
    "264 markers, the 60 rings as dotted curves in two groups by direction, and the cavity-wall circles; the second plot adds his stack controls.",
    [
      "Ring curves are rows of dots; brightness by ring speed and the shaded ball are not drawn.",
      "On the first plot the stack controls are fixed at his defaults.",
      "Stack sliders step as described for Level 10.",
    ],
    ["lab/lab-readings.js:52 stackWell({…, layout:'shell'})", "lab/lab-readings.js:61 stackTracks"],
    `${CLOCK_MEANS} His long design note is text assembled in the viewer.`,
  ),
  // Scene variants
  variant(
    "tk-level-01-archive-chamber",
    "Archive chamber · 40.4 kg (?original=1)",
    `${VIEWER}:15`,
    "With ?original=1 in the URL, Level 1 shows the original 40.4 kg research chamber at its own scale (extent 0.46 m, 1 s window; clocks 3.42e-22 / 2.19e-22 / 4.17e-36 s/h).",
    "The archive chamber's ten parts and envelope.",
    "set original to 1.",
    ["The 0.45 s motion trails are not drawn."],
    ["lab/model.js:175 configuration(1, β, true, source)"],
  ),
  variant(
    "tk-level-03-research-network",
    "Level 3 network: Research network (48 chambers)",
    `${TM}:69`,
    "The Level 3 network select: diamond lattice with flipped sublattices (default), diamond lattice in step, or the archived six-cube research network; the size select offers 38, 56 or 116 cubes (disabled for the research network).",
    "The chosen network's parts as small dots.",
    "set level to 3 and layout to 2 (networkSize picks 38 / 56 / 116 cubes).",
    [
      "His cube-center dots are not drawn.",
      "networkSize stays enabled for the research network, where it has no effect on his model.",
    ],
    [
      "lab/model.js setNetwork({layout, mode, size, pulse}) (viewer.js:2818 applyNetwork)",
      "lab/model.js:175 configuration(3, …)",
    ],
  ),
  variant(
    "tk-level-04-breathing-planet",
    "Planet lattice: Breathing ±1% each day",
    `${TM}:71`,
    "The planet lattice breathing by ±1% once a day (window 86,400 s): the schematic lattice swells and shrinks, the wave probe is forced to the cavity clock, which swings ±34.5 ns/h while outside clocks do not.",
    "The surface and cavity circles with the lattice scale now (×1.0100 … ×0.9900) in the label and the cavity clock's lag changing through the day.",
    "set level to 4 and pulse to 0.01.",
    [
      "Nothing in the drawing swells: his breathing lattice cut is a schematic and is not drawn, so the breathing shows only in the label and the readings.",
    ],
    [
      "lab/model.js setNetwork({pulse: .01}) → configuration(4, …).pulse, period 86,400 s",
      "lab/model.js:243 snapshot: scale = 1 + pulse·cos(2π phase)",
    ],
    ["toolkit-research-breathing-planet"],
    "His schematic lattice drawing that swells with the breathing is not model output and is left out.",
  ),
  variant(
    "tk-level-06-tide-screened",
    "Layout: Tide-screened rings (Level 6)",
    `${TM}:74`,
    "The alternate seven-planet ring found by the tide screen (period 6,417 s, extent 1.648e8 m; core 51.96 µs/h, nearby 19.25 µs/h) with the note “The finite spacing check passed at this speed.”",
    "The alternate ring's central mass, seven planets and orbit circle.",
    "set level to 6 and inner to 1.",
    ["The spacing-check note is not shown."],
    [
      "lab/clock-designs.js:87 alternatives(β, .03, planetLoss, compact, source)[0].alternate",
      "lab/viewer.js:98 alternateLayouts",
    ],
    ["toolkit-planet-clock-findings"],
  ),
  variant(
    "tk-level-07-tide-screened",
    "Layout: Tide-screened rings (Level 7)",
    `${TM}:74`,
    "The alternate twelve-ring formation (period 142,707 s; core 368 ms/h), with the Level 7 primary as a same-mass white dwarf (default) or at its original radius (core 9.109 ms/h), and the spacing-check note.",
    "The alternate formation's central mass, twelve rings and orbit circle.",
    "set level to 7 and inner to 1 (primary picks the white dwarf or the original radius).",
    ["The spacing-check note is not shown."],
    ["lab/clock-designs.js:87 alternatives(…)[1].alternate", "lab/viewer.js:98 alternateLayouts"],
    ["toolkit-planet-clock-findings"],
  ),
  variant(
    "tk-level-08-black-hole-comparison",
    "Level 8 model: Black-hole comparison",
    `${TM}:76`,
    "Twelve Level 7 formations on inclined test orbits around a spinning black hole (period 63.33 yr): 12 orbit guide curves, a dark horizon disk, and the clock on the orbiting core (15.61 s/h; nearby 10.4 s/h, far 1.038 s/h); note “Comparison only…”.",
    "Twelve formations, their orbits as dotted curves and the horizon as a circle in the equatorial plane.",
    "set level to 8 and design to 1.",
    [
      "The horizon is a dashed circle, not a filled disk; orbit guides are rows of dots.",
      "The “Comparison only” note is not shown.",
    ],
    [
      "lab/lab-readings.js:17 galaxy('kerr', {}, β, source) → levelEight.setup({rider: β, source})",
      "lab/level8-model.js centers(model, t), readings(model, 0)",
      "lab/lab-readings.js:158 levelEightProbes",
    ],
    [],
    "The readings here are his levelEightProbes losses (means over his 128 steps), so nothing is left out of the three clocks.",
  ),
  // Views
  tk("tk-view-lattice", "View: Warped lattice", `${TM}:212`, {
    shows:
      "Default view of the stage: a 3D grid of (n+1)³ nodes over ±0.66 of the view (n = 8; 6 at level 3; 16 for clusters), each node pulled toward slower clocks and each segment colored by the chosen field layer, with the bodies, probes and a min/max legend.",
    live: FIELD_LIVE,
    differences: [
      "The warped 3D grid itself is not drawn: the plots show the same layer on flat planes (heat map) and as a surface over the orbital plane.",
      "Values off the three coordinate planes are not shown at all.",
      ...FIELD_DIFFS,
    ],
    sources: ["lab/viewer.js:660 paintLattice", ...FIELD_SOURCES],
    plots: ["toolkit-contour-slices", "toolkit-clock-rate-well"],
    reason:
      "How far each node is pulled is worked out in the viewer (normalizer and pull = 0.6·cell·tanh(5|∇n|)/|∇n|, viewer.js:606 and 660-690), so the warped grid is not redrawn.",
  }),
  tk("tk-view-well", "View: Clock-rate well", `${TM}:212`, {
    shows:
      "The chosen layer in the orbital plane as a surface that dips where clocks run slow (depth −0.6·view × normalized value), 37×37 nodes (27 at level 3, 73 clusters, 57 stacks), with the bodies and probes lifted onto it and a min/max legend.",
    live: FIELD_LIVE,
    differences: [
      "The surface rises with lag on a log axis in attoseconds per hour; his dips downward by his normalized value and has no axis.",
      "Bodies and probes are not lifted onto the surface.",
      ...FIELD_DIFFS,
    ],
    sources: ["lab/viewer.js:693 paintWell", ...FIELD_SOURCES],
    plots: ["toolkit-clock-rate-well"],
    reason:
      "His well's depth is −0.6·side × his normalizer (log scale between quantiles, viewer.js:606), typed in the viewer; the plot draws the lag itself instead.",
  }),
  tk("tk-view-slices", "View: Contour slices", `${TM}:212`, {
    shows:
      "Contour lines of the chosen layer at ten fixed normalized levels on the orbital plane and the two vertical planes together in 3D (slice control: three planes / orbital plane / vertical X–Z / vertical Y–Z), with bodies, probes and legend.",
    live: FIELD_LIVE,
    differences: [
      "Contours are drawn as a heat map of the values.",
      "One plane at a time in 2D (slice 0 orbital plane, 1 X–Z, 2 Y–Z); his default shows all three planes together in 3D.",
      ...FIELD_DIFFS,
    ],
    sources: ["lab/viewer.js:731 paintSlices", ...FIELD_SOURCES],
    plots: ["toolkit-contour-slices"],
    reason:
      "His contour lines are marching-squares cuts at fixed steps of his normalizer, traced in the viewer; they are not redrawn.",
  }),
  tk("tk-view-lines", "View: Magnetic field lines", `${TM}:212`, {
    shows:
      "Field lines of the chamber magnets at levels 1-3 (58 lines at level 1, 146 at level 2, 96 at level 3), seeded on each magnet, colored by log |B|, with white arrows for the magnetic moments and a legend in tesla; levels 4 and up show the note “No field lines at this scale…”, and 0 T shows “No magnetic field at 0 T.”",
    live: "3D box with the magnets as dots and an arrow at each node of a 7×7×7 grid (6×6×6 at level 3) pointing along his field B, all arrows the same length; the range of |B| on the grid is in the label. Plays his 9.5 s loop. Sliders: level (1-3), magnet pole field.",
    differences: [
      "Field lines are drawn as direction arrows on a grid, not as traced lines.",
      "Field strength is not colored; only its range is printed.",
      "The white moment arrows on the magnets are missing.",
      "Levels 4-11 are not offered (his view shows a note there); at 0 T the arrows vanish with no note.",
      "Coordinates are divided by the viewer's half-width; the heavy spheres are not drawn.",
      "Missing controls: chamber speed, apply-to, precession, probes, play / pause, time slider.",
    ],
    sources: [
      "lab/viewer.js:757 paintLines",
      "lab/temporal-sources.js:245 field(set, x, retarded)",
      "lab/temporal-sources.js:65 fieldOf(src, x)",
    ],
    plots: ["toolkit-magnetic-field-vectors"],
    reason:
      "The lines are traced by a midpoint stepper typed in the viewer (seeds, step rule and stops at viewer.js:776-800); they are not redrawn.",
  }),
  // Field layers
  layerEntry(
    "both",
    "Temporal field",
    216,
    "gravity joined with the magnetic terms, the combined clock lag (default layer).",
    0,
    [],
  ),
  layerEntry("gravity", "Gravity", 217, "the gravitational clock lag alone.", 1, [
    "lab/lab-readings.js:124 gravity(c, scene, p)",
    "lab/model.js:291 gravity",
  ]),
  layerEntry(
    "magnetic",
    "Magnetic energy",
    218,
    "the clock lag from each magnet's own field energy (above level 3: each chamber's local field energy carried with the matter).",
    2,
    ["lab/temporal-sources.js:227 terms(set, scene, p).magnetic"],
  ),
  layerEntry(
    "overlap",
    "Magnetic interference",
    219,
    "where the magnets' fields cross, as a signed energy density B₁·B₂/μ₀ in J/m³ (magenta positive, green negative; ±4.229 J/m³ at level 1).",
    3,
    [
      "lab/viewer.js:643 overlapDensity(f, x) = Σ pairs B₁·B₂/μ₀",
      "lab/temporal-sources.js:227 terms(set, scene, p).overlap",
    ],
    [
      "A different quantity is drawn: the interference term of the clock lag (labReadings.layers(...).overlap, attoseconds per hour), not his energy density in J/m³.",
      "Only positive values appear (log axis on the well; the sign coloring is lost).",
    ],
    "His button paints the signed energy density from overlapDensity (viewer.js:643-655), a pair sum typed in the viewer; that map is left out.",
  ),
  layerEntry(
    "stacks",
    "Ring stacks’ own field",
    220,
    "the ring stacks' own clock-rate field, offered at levels 10 and 11 only.",
    4,
    ["lab/lab-readings.js:80 stackField(scene, p)"],
    ["Set the level slider to 10 or 11 as well."],
  ),
  // Shared controls
  tk("tk-chamber-speed", "Chamber speed", `${TM}:54`, {
    shows:
      "Slider 0–75% of c (output “Baseline” / “30% of c”), “Ramp speed” (16 s ease to 0.75c or 0.999c) and “Apply speed to” (all / magnets / spheres). Raising it adds mass-energy to the chambers, so every reading on the page changes: rider clock “165.8 s/h” at 0.3c, the three clocks, tables and the speed-sweep trace.",
    live: "The β and apply-to sliders on the stage plot change the configuration the same way (fieldLab.configuration(level, β, false, source)), moving the bodies (driven snapshot at chamber levels) and the probe readings; the rider plot's β slider gives 3600·fieldLab.deficit(β).",
    differences: [
      "No “Ramp speed” button and no speed-limit select; β stops at 0.75.",
      "No “Baseline / 30% of c” output; the slider shows β as a fraction of c.",
      "Probe readings are instant values, not his card means; “vs baseline” lines are missing.",
    ],
    sources: [
      "lab/model.js:22 load(β, source)",
      "lab/model.js:21 deficit(β)",
      "lab/model.js:175 configuration(level, β, false, source)",
      "lab/viewer.js:148 readState",
    ],
    plots: ["toolkit-level-scene", "toolkit-rider-clock"],
    reason:
      "The 16 s speed ramp (toggleRamp, viewer.js:2709) is an easing typed in the viewer and is left out.",
  }),
  tk("tk-probe-clocks", "Probe clocks", `${TM}:63`, {
    shows:
      "“Nearby probe radius” slider 0–100 (output e.g. “2.4 m”, “12 m” at 50), “Far probe in light-days” number input (1e-9 … 3.6525e10, default 1) with presets (1 light-day, 1 light-month, 1 light-year, 10 years, below 1% of Earth), and click-to-place on the orbital plane; the nearby and distant markers move and their clock cards update.",
    live: "The near and distance sliders on the stage plot place the same two probes (his nearRadius and farRadius rules) and the label gives each probe's radius and lag now.",
    differences: [
      "No presets; the far slider runs 1 to 3,652.5 light-days in steps of 1.",
      "No click-to-place (bearing fixed at 0).",
      "The distant marker is outside the box, so only its reading shows.",
      "Readings are instant values, not his card means.",
    ],
    sources: [
      "lab/viewer.js:76 nearRadius, :79 farRadius",
      "lab/model.js:399 samplePoints",
      "lab/lab-readings.js:147 layers",
    ],
    plots: ["toolkit-level-scene"],
    reason: `The preset “Below 1% of Earth” (viewer.js:2752) is a formula typed in the viewer and is not offered. ${CLOCK_MEANS}`,
  }),
  tk("tk-nested-navigation", "Open one chamber / open a nested component", `${TM}:236`, {
    shows:
      "A select “Open or focus component…”, the button “Open one chamber” and a breadcrumb: clicking a part recentres on it (level 1) or opens the lower level it is made of (“Chamber n” → level 1, “Cube n” → level 2, “Lattice n” → level 4, “Ring n” → level 6 …) in the “Local frame of the selected component”.",
    live: "The level slider of the stage plot shows the same lower level.",
    differences: [
      "No component select, button, breadcrumb or click targets: you pick the lower level on the slider yourself.",
      "No recentring on one part of a chamber (focus).",
      "The scope note “Local frame of the selected component” is not shown.",
    ],
    sources: ["lab/viewer.js:924 addBodies hit targets", "lab/viewer.js:2282 openComponent"],
    plots: ["toolkit-level-scene"],
    reason: "Opening a component shows the plain lower level with no new numbers; recentring is camera work.",
  }),
  // Readout panels
  tk("tk-rider-clock", "Clock riding a heavy sphere", `${TM}:264`, {
    shows:
      "A text readout: title “Clock riding a heavy sphere” (or “…an orbiting electromagnet” when speed applies to magnets), the lag “89.66 ps/h”, and “Motion lag per local hour in one chamber · mean speed 65.29 m/s, peak 89.05 m/s”; with chamber speed set it reads 3600·deficit(β) (“165.8 s/h” at 30% of c).",
    live: "A 2D plot of speed (m/s) against phase of the 5 s cycle at his 96 phases, for the center of the first heavy sphere and of the first orbiting electromagnet; the label gives the rider's motion lag from his highest-dilation search (89.73 ps/h) or, with β set, 3600·fieldLab.deficit(β).",
    differences: [
      "The original is three lines of text; the plot draws the speed samples behind them as two curves.",
      "The sphere curve is its center's speed: the sphere's own surface spin, which his rider adds, is missing.",
      "His lag 89.66 ps/h, mean 65.29 m/s and peak 89.05 m/s are not shown; the label shows 89.73 ps/h from labReadings.peak (48 phases) instead.",
      "The title does not switch with “Apply speed to”; both parts are always drawn.",
    ],
    sources: [
      "lab/viewer.js:169 riderMotion",
      "lab/model.js velocities(config, phase)",
      "lab/model.js:21 deficit",
      "lab/lab-readings.js:255 peak (same rider, 48 phases)",
    ],
    plots: ["toolkit-rider-clock"],
    reason:
      "His readout adds the sphere's surface spin (ω × d) and averages over 96 phases inside riderMotion (viewer.js:181-192), code typed in the viewer; those three numbers are left out.",
  }),
  tk("tk-three-clock-readings", "Three clock readings · Lag per distant hour", `${TM}:268`, {
    shows:
      "Three cards (surface / center clock with the level's own label, nearby held clock, distant held clock), each with the lag now, the location, gravity swing and magnetic swing peak to peak, vs-baseline, percent of Earth's surface lag, and a breakdown (gravity mean, magnetic field energy mean, interference mean, magnet frequencies, orbital motion, resolved change now, modeled clock rate now, lag over the selected window). Controls: accumulation window (1 hour / 1 day / 1 year) and, at level 5, the binary reference.",
    live: "The wave-trace plot draws gravity, magnetic energy, interference and the combined field at the chosen probe across the window; the compare plot gives all three probes at every level; the stage plot labels the three probes with their lag now.",
    differences: [
      "The cards are text; the plots are curves and points.",
      "Means, swings, “vs baseline”, percent of Earth, magnet frequencies, orbital-motion and accumulation-window lines are missing.",
      "One probe at a time on the trace plot (slider), not three cards side by side.",
      "Missing controls: accumulation window, binary reference.",
    ],
    sources: [
      "lab/viewer.js:197 sampled, :462 renderClocks",
      "lab/model.js:399 samplePoints",
      "lab/lab-readings.js:147 layers",
      "lab/lab-readings.js:158 levelEightProbes",
    ],
    plots: ["toolkit-probe-wave-trace", "toolkit-compare-levels-now", "toolkit-level-scene"],
    reason: CLOCK_MEANS,
  }),
  // Analyses dock
  tk("tk-wave-trace", "Temporal wave trace", `${TM}:296`, {
    shows:
      "A 3D waterfall on canvas #waves: four lanes over one window (Gravity, Magnetic field energy, Magnetic interference, Temporal field all combined), each mean-removed on its own vertical scale with “mean …” and “swing …” labels and a cursor at the current phase. Controls: trace (clock-rate trace / chamber speed sweep), probe (surface-center, nearby (default), distant), reset view. Notes give the window and the radiation remark.",
    live: "A 2D plot of the same four quantities at the chosen probe against time in the window, each sampled through labReadings.layers at his probe point, on one log axis in s per hour, with each lane's min and max in its label. Sliders: level, probe (default nearby), chamber speed β, apply-to, magnet pole field, far probe distance.",
    differences: [
      "Four lanes share one log axis in absolute s per hour; his lanes are mean-removed, each on its own linear scale, in a 3D waterfall.",
      "Gravity and the combined field coincide on this axis wherever the magnetic terms are tiny.",
      "Negative interference values are skipped (log axis).",
      "Labels give each lane's range, not his “mean” and “swing”.",
      "No cursor at the current phase (the plot does not play).",
      "At levels 1-3 the gravity lane is plotted at the times it was sampled; his is stretched (sampled over 2 s, indexed by the 5 s cycle).",
      "Samples use the map's source set for every probe; his sampled() switches to spin-averaged sources and ring averages for far probes.",
      "Window and radiation notes are not shown; the trace select is not offered (the speed sweep is a separate entry).",
    ],
    sources: ["lab/viewer.js:2347 renderWave", "lab/viewer.js:197 sampled", "lab/lab-readings.js:147 layers"],
    plots: ["toolkit-probe-wave-trace"],
    reason:
      "His lanes subtract each channel's mean and index it by phase (series() and deviation(), viewer.js:84-92 and 454-457), code typed in the viewer; the mean and swing readouts are left out.",
  }),
  tk("tk-speed-sweep-trace", "Added gravitational lag across the speed range", `${TM}:297`, {
    shows:
      "With trace = “Chamber speed sweep”, three lanes (surface / center, nearby clock, distant clock) of added gravitational lag against chamber speed from 0 to the limit, with a cursor at the current speed and labels such as “3.915 as/h at 0.75c”, “2.77 as/h at 0.75c”, “2.66e-31 s/h at 0.75c” at level 1.",
    live: "",
    differences: [],
    sources: ["lab/viewer.js:265 limitData, :2360-2366 the sweep lanes", "lab/model.js:22 load(β, source)"],
    plots: [],
    reason:
      "Each lane is (mean at the limit − baseline mean) × fieldLab.load(β, source)/fieldLab.load(limit, source). Both means come from the viewer's sampled() averaging (viewer.js:197-262) and the product is typed at viewer.js:2362; no function in the lab scripts returns either, so nothing of this trace can be drawn from his exported code.",
  }),
  tk("tk-ticking-clocks", "Ticking clocks at each level’s highest time dilation", `${TM}:307`, {
    shows:
      "Thirteen clock faces (reference, selected experiment, levels 1-11) starting at 10:08 and ticking at each level's rate at its slowest site, plus a table per level: site name, elapsed on this clock, behind the reference, lag per distant hour, steadiness (wobble), what slows it (gravity, motion, magnetic, interference). Controls: clock sites, start / reset, compare, hands, playback, jump by + advance.",
    live: "A 2D plot against level 1-11 on a log axis in s per hour: the lag per distant hour at the slowest site (line), with its gravity part and motion part as points; the level 1 and level 11 site names are in the label. Sliders: clock sites (his #peak-region), chamber speed β. Drawn on click.",
    differences: [
      "No clock faces and no ticking.",
      "Elapsed, behind-the-reference and steadiness columns are missing; magnetic and interference parts are not drawn.",
      "Only two site names appear (in a label); his table names every level's site.",
      "Missing controls: start / reset, compare, hands, playback, jump and advance.",
      TABLE_DIFF,
    ],
    sources: [
      "lab/lab-readings.js:255 peak(c, tesla, spinHz, deep, hosts)",
      "lab/viewer.js:381 updateComparison, :2470 renderTicking",
    ],
    plots: ["toolkit-ticking-peaks"],
    reason:
      "The clock faces and the elapsed / behind columns advance by elapsed × (1 − gain·loss), typed in the viewer; they are left out.",
  }),
  tk("tk-compare-all-levels", "Compare all eleven levels", `${TM}:323`, {
    shows:
      "A table of 11 rows × Surface / center, Nearby, Distant: each cell the mean lag per hour with “± wobble (share%)” or “steady”; rows are buttons that open the level. It follows chamber speed, apply-to, pole field, precession, far distance and every level-variant control.",
    live: "A 2D plot against level on a log axis in s per hour with three lines (surface / center, nearby, distant). Sliders: chamber speed β, far probe distance.",
    differences: [
      "Levels 1-3 and 5-7 show the reading at the start of the window, not his cycle mean (so e.g. level 1 is not 8.551 as/h); levels 4 and 8-11 match his table.",
      "No “± wobble” or “steady” notes.",
      "Rows are not clickable.",
      "It does not follow apply-to, pole field, precession or the level-variant controls (his defaults are used).",
      TABLE_DIFF,
    ],
    sources: [
      "lab/viewer.js:351 updateComparison",
      "lab/lab-readings.js:158 levelEightProbes",
      "lab/lab-readings.js:147 layers",
    ],
    plots: ["toolkit-compare-levels-now"],
    reason:
      "At levels 1-3 and 5-7 his table shows cycle means and a ± wobble from sampled() (viewer.js:197-262, 364-374), code typed in the viewer; those are left out.",
  }),
  tk("tk-one-clock-ledger", "One clock, from the chamber up", `${TM}:332`, {
    shows:
      "A table following one clock through every level that holds it: per row what it sits inside, added lag per hour, running total per hour and a note (16 rows for the default placement; alternate paths in brackets and not added), then the sentence “This clock loses 142 ms/h. An ordinary clock at Earth's center loses 4.477 µs/h from Earth alone, or 57.78 µs/h with the Sun and Earth's orbit.” Control: clock location (on a chamber's magnet / on a heavy sphere / at a planet's hollow center).",
    live: "A 2D plot against row number on a log axis in s per hour: running total (line), added by each row (points), alternate paths (points), and two horizontal lines for the Earth-center clocks; the total is in the label. Sliders: clock location, chamber speed β. Drawn on click.",
    differences: [
      "Row names and notes are not shown; rows are numbered in his order.",
      "Rows with a negative or zero entry (interference terms) are skipped on the log axis; his table lists them.",
      "It uses his default layout and galaxy; his table follows the layout, primary and galaxy controls.",
      TABLE_DIFF,
    ],
    sources: [
      "lab/lab-readings.js:323 ledger({placement, beta, source, tesla, spinHz, six, seven, galaxyConfig, …})",
      "lab/viewer.js:402 updatePanels",
    ],
    plots: ["toolkit-one-clock-ledger"],
  }),
  tk("tk-tuner", "Tune clock rates at every level", `${TM}:338`, {
    shows:
      "A table for levels 1-8 × arrangements (Baseline, Closer / denser, Wider, Tide-screened): lag per hour, “vs baseline ×”, clock location note, with the slowest row of each level highlighted. Control: clock (held surface or center / held just outside / driven at the selected speed).",
    live: "A 2D plot against level on a log axis in s per hour with one series per arrangement. Sliders: clock role, chamber speed β. Drawn on click.",
    differences: [
      "No “vs baseline ×” column, no location notes and no highlight of the slowest row.",
      "Arrangements he lists as “—” (not available) are simply absent.",
      "It uses the white-dwarf primary and orbiting unit 7; his follows those two controls.",
      TABLE_DIFF,
    ],
    sources: [
      "lab/lab-readings.js:398 tuner({beta, source, role, alternates, clusterInputs})",
      "lab/level8-model.js tuning",
      "lab/clock-designs.js sparseRadius, cluster",
    ],
    plots: ["toolkit-tuner"],
  }),
  tk("tk-planet-clock-findings", "What changes the planet clock?", `${TM}:343`, {
    shows:
      "A two-row table (Level 6, Level 7): baseline planet clock, tide-screened planet clock, alternate core surface, idealized core center, and drift (“0.3376% spacing drift”, “1.767% nested drift”); button “Try the tide-screened rings” switches the stage to level 7 with the alternate layout. Follows the Level 7 primary control.",
    live: "A 2D plot against level (6, 7) on a log axis in s per hour with the four clock columns as lines; values and the two drifts are in the labels. Slider: Level 7 primary.",
    differences: [
      "No “Try the tide-screened rings” button.",
      "The drift column is text inside a label.",
      TABLE_DIFF,
    ],
    sources: [
      "lab/clock-designs.js:87 alternatives(0, .03, planetLoss, compact, 'all')",
      "lab/viewer.js:329 the findings rows",
    ],
    plots: ["toolkit-planet-clock-findings"],
  }),
  tk("tk-beam-frequency-sweep", "Level 12 chamber beam frequency sweep", `${TM}:352`, {
    shows:
      "A chart of signed clock lag against drive frequency on a log axis (ticks 0.02, 0.1, 1, 10, 20 Hz) with two dot series, original and reversed phase, for the selected probe; a table row per frequency (lag, reverse phase, wobble at drive frequency); setup, rate, effect and hypothesis sentences. Controls (in the Level 12 rail): array (research / bench), frequency (default 0.32 Hz), drive phase, array rocking (both axes / 0.16 Hz axis off), clock (inside / outside).",
    live: "A 2D plot of the same two dot series (s per hour, signed) against drive frequency on a log axis with a zero line; the reversed-phase value at 0.32 Hz is in the label. Sliders: array rocking, clock probe.",
    differences: [
      "Missing controls: array (research only), frequency (nothing is highlighted) and drive phase.",
      "The table's wobble column and the setup / rate / effect / hypothesis sentences are missing.",
      "Axis ticks are the engine's decades, not his five labelled frequencies.",
    ],
    sources: [
      "lab/clock-rate-sweep-data.js clockRateSweepData.readings, .without016HzRocking",
      "lab/clock-rate-experiments.js:4 beamSelection, :228 drawSweep",
    ],
    plots: ["toolkit-beam-frequency-sweep"],
    reason:
      "The bench-scale array multiplies every value by rateScale = (benchMassKg/massKg)/benchLengthScale, worked out in beamSelection (clock-rate-experiments.js:8-10), and the hypothesis line is assembled there too; both are left out.",
  }),
  tk("tk-slow-clock-designs", "One second on your clock per 100 reference seconds", `${TM}:364`, {
    shows:
      "A four-row table, every row 0.01000 s/s: “Level 10 · Held cavity” (5.66 AU outer radius, 229.4 million solar masses, 5.485× mantle), “Level 10 · Top-ring rider” (13 rings at 0.305123c per layer), “Muon · 5 T ring” and “Straight coasting clock”, each with model requirements and an “open in lab” button. Control: Level 10 holding stress (limit / half).",
    live: "A 2D log-log plot of the held cavity's clock rate (clockDesigns.heldStack({hold, size}).alpha) against mantle size 1-40, with a horizontal line at the 0.01 target; the crossing is his first row. Slider: holding stress.",
    differences: [
      "A curve is drawn where the original has a table of four solved designs.",
      "Only the held-cavity route appears; the top-ring rider, muon ring and coasting clock rows are missing.",
      "The solved numbers (5.485× mantle, 5.66 AU, 229.4 million solar masses) are not printed; the crossing must be read off the curve.",
      "No “Apply preset” / “Compare clock” buttons.",
    ],
    sources: [
      "lab/clock-designs.js:272 heldStack({hold, size, layers, step})",
      "lab/clock-rate-experiments.js:333 renderTargetDesigns",
    ],
    plots: ["toolkit-slow-clock-designs"],
    reason:
      "The solved designs (size = (α/0.01)^(2(1−u)/u), step = tanh(acosh(α/0.01)/13)) and the muon-ring and coasting-clock rows are formulas and constants typed in renderTargetDesigns (clock-rate-experiments.js:333-360); they are left out.",
  }),
  tk("tk-research-definitions", "Temporal waves v2: definitions", `${TM}:373`, {
    shows:
      "A static table of eight terms from A Mathematical Guide to Temporal Mechanics: term, definition (formula) and what it means here. No numbers are computed.",
    live: "The rectification row only: mean and peak gain against swing ratio from temporalResearch.rectification.",
    differences: [
      "Seven of the eight rows have no plot (they are text).",
      "The rectification row is a curve; his row is a formula in words.",
    ],
    sources: ["time_machine.html:373-381 static table", "lab/temporal-research.js:121 rectification"],
    plots: ["rectification"],
    reason:
      "The table is text with no computation. Its rectification row is the only one with a function in the lab scripts.",
  }),
  tk("tk-research-1-network-flip", "1 · The Level 3 network: does the field flip?", `${TM}:384`, {
    shows:
      "After “Run the experiments”: a table of three networks (research, diamond in step, diamond flipped) with cubes, mass, center clock, center wave ±, cube-center clocks, spread between cubes, cube wave ± and the correlation between bonded cubes (+1.000, +1.000, −0.975); and canvas #research-flip with, per network, the mean-removed traces of the two central cubes over 10 s (gold cube A, blue cube B), each row scaled to its own swing.",
    live: "A 2D plot of lag per hour against time (0-10 s, his 200 samples) with six lines: cube A and cube B for each network; each network's correlation, center clock and center wave are in its label. Drawn on click (his study takes about 9.4 s).",
    differences: [
      "Traces are absolute lag on one shared axis; his are mean-removed and each network's row is scaled to its own swing, so the small swings look flat here.",
      "Table columns mass, cube-center clocks, spread and cube wave are missing.",
      "No “Run the experiments” button; the study runs when the plot is drawn.",
    ],
    sources: [
      "lab/temporal-research.js:23 networkStudy(samples=200, window=10)",
      "lab/viewer.js:2831 runResearch, :2865 drawFlip",
    ],
    plots: ["toolkit-research-network-flip"],
  }),
  tk(
    "tk-research-2-planet-of-cubes",
    "2 · A planet of breathing cubes: is a steady model hiding waves?",
    `${TM}:388`,
    {
      shows:
        "A table of eight rows (flipped and in step × four lattice radii 135.5 m … 1.084 km): radius, cubes, cavity clock, cavity wave ±, wave ÷ clock.",
      live: "A 2D log-log plot against lattice radius in metres: cavity clock (solid) and cavity wave ± (dashed) for both lattices, in s per hour; the largest lattice's values and wave ÷ clock are in the labels.",
      differences: [
        "The cubes column is missing.",
        "Wave ÷ clock is printed for the largest lattice only.",
        TABLE_DIFF,
      ],
      sources: ["lab/temporal-research.js:77 planetStudy(mode, [8,16,32,64])"],
      plots: ["toolkit-research-planet-of-cubes"],
    },
  ),
  tk("tk-research-3-breathing-planet", "3 · Moving the mass itself: a breathing planet", `${TM}:391`, {
    shows:
      "A two-row table (Steady; Breathing ±1% per day): cavity clock mean (3.453 µs/h), cavity wave (± 34.53 ns/h), change in mean (+5.0e-3%), peak wall speed (4.633 m/s).",
    live: "A 2D plot of the cavity clock lag (s per hour) against time over one day: the 96 samples his table is reduced from, steady (dashed) and breathing; the range is in the label.",
    differences: [
      "The original is a table of four reduced numbers; the plot draws the 96 samples they come from.",
      "Mean, ± wave, change in mean and wall speed are not printed (the label gives min and max).",
    ],
    sources: [
      "lab/viewer.js:2844-2850 fieldLab.gravity on the cloned Level 4 configuration",
      "lab/model.js:291 gravity",
    ],
    plots: ["toolkit-research-breathing-planet"],
    reason:
      "His table's mean, half-swing, change in mean and wall speed are reductions typed in the viewer (viewer.js:2848-2849) and are left out.",
  }),
  tk("tk-research-4-orbits", "4 · Orbits: the largest waves", `${TM}:394`, {
    shows:
      "A three-row table (circular, eccentricity 0.5, eccentricity 0.8): closest / farthest distance, mean lag, wave ±, peak rate, held at the closest point; followed by a findings paragraph built from all four experiments.",
    live: "A 2D plot against eccentricity (0, 0.5, 0.8) in s per hour with four lines: mean lag, wave ±, peak rate, held at the closest point; all values are in the labels.",
    differences: [
      "The closest / farthest distance column is missing.",
      "The findings paragraph is not shown.",
      "The original is a table; the plot joins its three rows with lines on a linear axis.",
    ],
    sources: ["lab/temporal-research.js:105 orbitStudy(eccentricities=[0,.5,.8])"],
    plots: ["toolkit-research-orbits"],
  }),
  // Toolkit cards on the Level 1 viewer path
  kit(
    "core-magnet",
    "Core Magnet",
    11,
    1,
    "Card “Core Magnet · The spinning magnet at the centre” (Job: volume spring; Round-wave share 99%).",
  ),
  kit(
    "orbit-magnets",
    "Orbit Magnets",
    16,
    2,
    "Card “Orbit Magnets · Three electromagnets on tilted orbits” (Count 3; Required quality factor ≳ 3 × 10⁷).",
  ),
  kit(
    "mass-spheres",
    "Mass Spheres",
    21,
    3,
    "Card “Mass Spheres · Six charged spheres in three pairs” (Pairs 3, in sync; Breath ±0.25 m at 1.75 m; Rate 50 million per second; Peak speed 0.26 c).",
  ),
  kit(
    "base-chamber",
    "Base Time Chamber",
    26,
    0,
    "Card “Base Time Chamber · The brick everything is built from” (Across 4.61 m; Mass 5,050 t; Frequency 50 MHz; Share of the best round wave 98%; Wave at 10 m ±2.5 × 10⁻¹²).",
  ),
];
