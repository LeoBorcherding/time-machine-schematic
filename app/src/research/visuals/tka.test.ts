// Group tka: every toolkit demo of levels 1-11 has a Visual, and every plot carries his numbers.
// The expected demo list is derived from his files (time_machine.html, lab/viewer.js,
// lab/toolkit.js); the plots run against his unmodified lab scripts in a node vm.
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab, readRepoFile } from "../lab-node";
import { defaultParams, makeSpec, plotDefs } from "../plots";
import { defs, LEVEL_TITLES, lagText, visuals } from "./tka";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);
const slow = Boolean(process.env.TM_SLOW);
const def = (id: string) => {
  const d = defs.find((v) => v.id === id);
  if (!d) throw new Error(`no def ${id}`);
  return d;
};
const build = (id: string, params: Record<string, number> = {}, t = 0): Series[] =>
  def(id).series(get, { ...defaultParams(def(id)), ...params }, t);
type Line = Extract<Series, { kind: "line" | "points" }>;
const lp = (s: Series | undefined): { x: number[]; y: number[]; z: number[]; label: string } => {
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error("not a line or points series");
  const l = s as Line;
  return { x: Array.from(l.x), y: Array.from(l.y), z: Array.from(l.z ?? []), label: l.label };
};
const labelled = (series: Series[], text: string) => {
  const s = series.find((v) => v.label.includes(text));
  if (!s) throw new Error(`no series labelled "${text}" in: ${series.map((v) => v.label).join(" | ")}`);
  return s;
};
/** Relative closeness to a number printed on his page (4 significant digits there). */
const near = (value: number | undefined, printed: number, rel = 6e-4) => {
  expect(value).toBeDefined();
  expect(Math.abs((value as number) / printed - 1)).toBeLessThan(rel);
};

function checkSeries(id: string, series: Series[]) {
  expect(series.length, id).toBeGreaterThan(0);
  let drawn = 0;
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, `${id} ${s.label}`).toBe(s.y.length);
      expect(s.x.length, `${id} ${s.label}`).toBeGreaterThan(0);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])])
        expect(Number.isFinite(v), `${id} ${s.label}`).toBe(true);
      drawn += s.x.length;
    } else if (s.kind === "surface" || s.kind === "heatmap") {
      const v = s.kind === "surface" ? s.z : s.v;
      expect(v.length).toBe(s.nx * s.ny);
      expect(
        v.filter((w) => Number.isFinite(w)).length / v.length,
        `${id} ${s.label}`,
      ).toBeGreaterThanOrEqual(0.9);
      drawn += v.length;
    } else if (s.kind === "vectors") {
      expect(s.origins.length).toBe(s.dirs.length);
      for (const v of [...s.origins, ...s.dirs]) expect(Number.isFinite(v)).toBe(true);
      drawn += s.origins.length;
    } else if (s.kind === "hline") expect(Number.isFinite(s.y)).toBe(true);
  }
  expect(drawn, id).toBeGreaterThan(1);
}

// --- The demo list, derived from his files -----------------------------------------------------
const html = readRepoFile("time_machine.html");
const viewer = readRepoFile("lab/viewer.js");
const toolkit = readRepoFile("lab/toolkit.js");
const select = (id: string) => {
  const m = html.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`));
  if (!m?.[1]) throw new Error(`no select#${id}`);
  return [...m[1].matchAll(/<option value="([^"]*)"[^>]*>([^<]*)</g)].map((o) => ({
    value: o[1] as string,
    text: (o[2] as string).replace(/&amp;/g, "&"),
  }));
};
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const names: string[] = JSON.parse(
  (viewer.match(/const names = (\[[^\]]*\]);/)?.[1] ?? "[]").replace(/'/g, '"'),
);
const levels = select("level").filter((o) => Number(o.value) <= 11);

function expectedIds(): string[] {
  const ids: string[] = [];
  // level scenes: select#level options ≤ 11, slug of names[N] (viewer.js:6)
  for (const o of levels)
    ids.push(`tk-level-${o.value.padStart(2, "0")}-${slug(names[Number(o.value)] ?? "")}`);
  // views and field layers
  for (const o of select("view")) ids.push(`tk-view-${o.value}`);
  for (const m of html.matchAll(/<button type="button" data-field="([a-z]+)"/g)) ids.push(`tk-layer-${m[1]}`);
  // scene variants: the option of each level control that swaps the scene
  const has = (id: string, value: string) => select(id).some((o) => o.value === value);
  if (has("network-layout", "research/flipped")) ids.push("tk-level-03-research-network");
  if (select("planet-pulse").some((o) => Number(o.value) > 0)) ids.push("tk-level-04-breathing-planet");
  if (has("inner-layout", "alternate")) {
    // viewer.js: alternate layouts apply at level ≥ 6, and the control hides at level ≥ 8
    expect(viewer).toContain("level>=6&&element('inner-layout').value==='alternate'");
    expect(viewer).toContain("element('inner-layout-control').hidden=level>=8");
    ids.push("tk-level-06-tide-screened", "tk-level-07-tide-screened");
  }
  if (has("galactic-design", "kerr")) ids.push("tk-level-08-black-hole-comparison");
  if (/params\.get\('original'\)==='1'/.test(viewer)) ids.push("tk-level-01-archive-chamber");
  // shared controls and readout panels, by their element ids
  const element: Record<string, string> = {
    speed: "tk-chamber-speed",
    near: "tk-probe-clocks",
    component: "tk-nested-navigation",
    "rider-lag": "tk-rider-clock",
    "clock-cards": "tk-three-clock-readings",
  };
  for (const [id, demo] of Object.entries(element)) {
    expect(html, id).toContain(`id="${id}"`);
    ids.push(demo);
  }
  // analyses dock: every canvas and table body, plus the two trace modes and the definitions table
  const dock = html.slice(html.indexOf('id="lab-analyses"'), html.indexOf('id="notes-title"'));
  const panel: Record<string, string> = {
    waves: "tk-wave-trace",
    "clock-faces": "tk-ticking-clocks",
    "ticking-rows": "tk-ticking-clocks",
    "comparison-rows": "tk-compare-all-levels",
    "ledger-rows": "tk-one-clock-ledger",
    "tuner-rows": "tk-tuner",
    "findings-rows": "tk-planet-clock-findings",
    "beam-chart": "tk-beam-frequency-sweep",
    "beam-table": "tk-beam-frequency-sweep",
    "rate-designs": "tk-slow-clock-designs",
    "research-network": "tk-research-1-network-flip",
    "research-flip": "tk-research-1-network-flip",
    "research-planet": "tk-research-2-planet-of-cubes",
    "research-pulse": "tk-research-3-breathing-planet",
    "research-orbit": "tk-research-4-orbits",
  };
  for (const m of dock.matchAll(/<(?:canvas|tbody) id="([a-z0-9-]+)"/g)) {
    const demo = panel[m[1] as string];
    expect(demo, `dock element #${m[1]} has no demo id`).toBeDefined();
    ids.push(demo as string);
  }
  for (const o of select("trace"))
    ids.push(o.value === "wave" ? "tk-wave-trace" : `tk-${o.value}-sweep-trace`);
  if (dock.includes('<table class="definitions">')) ids.push("tk-research-definitions");
  // toolkit cards that open the Level 1 viewer path: view {charge:'chamber'…} in GROUPS
  for (const m of toolkit.matchAll(/\{id:'([a-z0-9-]+)'[\s\S]*?view:\{([^}]*)\}/g))
    if (/charge:'chamber'/.test(m[2] as string)) ids.push(`kit-${m[1]}`);
  return [...new Set(ids)].map((id) => `toolkit-${id}`);
}

describe("tka covers every toolkit demo of levels 1-11", () => {
  const expected = expectedIds();

  it("derives the 49 demos from his files", () => {
    expect(levels.length).toBe(11);
    expect(expected.length).toBe(49);
    expect(expected.filter((id) => id.startsWith("toolkit-kit-")).sort()).toEqual([
      "toolkit-kit-base-chamber",
      "toolkit-kit-core-magnet",
      "toolkit-kit-mass-spheres",
      "toolkit-kit-orbit-magnets",
    ]);
  });

  it("has one Visual per demo and no others", () => {
    const have = visuals.map((v) => v.id);
    for (const id of expected) expect(have, id).toContain(id);
    expect([...have].sort()).toEqual([...expected].sort());
    expect(new Set(have).size).toBe(have.length);
  });

  it("every Visual is a toolkit entry with real plots, what it shows, and every difference written down", () => {
    const known = new Set(plotDefs.map((d) => d.id));
    for (const v of visuals) {
      expect(v.kind).toBe("toolkit");
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      expect(v.where, v.id).toMatch(/^(time_machine\.html|lab\/viewer\.js|lab\/toolkit\.js):\d+$/);
      expect(v.sources.length, v.id).toBeGreaterThan(0);
      for (const id of v.plots) expect(known.has(id), `${v.id} → ${id}`).toBe(true);
      if (v.plots.length) {
        expect(v.status, v.id).toBe("live");
        expect(v.live?.length ?? 0, v.id).toBeGreaterThan(40);
        expect(v.differences?.length ?? 0, v.id).toBeGreaterThan(0);
      } else {
        expect(v.status, v.id).toBe("not-converted");
        expect(v.reason?.length ?? 0, v.id).toBeGreaterThan(60);
      }
    }
    expect(visuals.filter((v) => v.status !== "live").map((v) => v.id)).toEqual([
      "toolkit-tk-speed-sweep-trace",
    ]);
    // every plot of this group is used by some Visual
    const used = new Set(visuals.flatMap((v) => v.plots));
    for (const d of defs) expect(used.has(d.id), d.id).toBe(true);
  });

  it("every slider opens on his page-load default", () => {
    const value = (id: string) => {
      const inner = html.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`))?.[1] ?? "";
      return inner.match(/<option value="([^"]*)" selected/)?.[1] ?? select(id)[0]?.value;
    };
    expect(value("level")).toBe("1");
    expect(value("view")).toBe("lattice");
    expect(value("wave-probe")).toBe("near");
    expect(value("network-layout")).toBe("diamond/flipped");
    expect(value("network-size")).toBe("56");
    expect(value("stack-step")).toBe("0.3");
    expect(value("einstein-size")).toBe("10");
    const want: Record<string, number> = {
      level: 1,
      beta: 0,
      source: 0,
      tesla: 1,
      near: 0,
      distance: 1,
      layer: 0,
      slice: 0,
      family: 0,
      original: 0,
      layout: 0,
      networkSize: 1,
      pulse: 0,
      inner: 0,
      primary: 0,
      design: 0,
      einsteinUnit: 2,
      einsteinSize: 1,
      hold: 0,
      size: 1,
      layers: 10,
      step: 0.3,
      turn: 0,
      frame: 0,
      probe: 1,
      region: 0,
      placement: 0,
      role: 0,
      rocking: 0,
      light: 0,
    };
    for (const d of defs)
      for (const p of d.params ?? []) {
        expect(want[p.id], `${d.id}.${p.id} has no expected default`).toBeDefined();
        // the held-structure plot starts at its lowest level (9); #beam-probe opens on the inside clock
        const own: Record<string, number> = {
          "toolkit-held-structure-scene.level": 9,
          "toolkit-beam-frequency-sweep.probe": 0,
        };
        expect(p.value, `${d.id}.${p.id}`).toBe(own[`${d.id}.${p.id}`] ?? want[p.id]);
      }
    expect(html).toContain('id="tesla" type="number"');
  });
  it("titles and lines match his page", () => {
    for (const o of levels) expect(LEVEL_TITLES[Number(o.value)]).toBe(o.text);
    const lines = html.split("\n");
    // what the cited line of time_machine.html must carry for each demo
    const marker: [RegExp, (id: string) => string][] = [
      [
        /tk-level-(\d\d)-(chamber|cube|network|planet-lattice|binary|planet-ring|ring-formation|galactic-formation|einstein-cluster|held-well)/,
        (id) => LEVEL_TITLES[Number(id.match(/level-(\d\d)/)?.[1])] ?? "?",
      ],
      [/tk-level-03-research/, () => 'id="network-layout"'],
      [/tk-level-04-breathing/, () => 'id="planet-pulse"'],
      [/tide-screened/, () => 'id="inner-layout"'],
      [/black-hole/, () => 'id="galactic-design"'],
      [/tk-view-/, () => 'id="view"'],
      [/tk-layer-/, (id) => `data-field="${id.split("tk-layer-")[1]}"`],
      [/chamber-speed/, () => 'id="speed"'],
      [/probe-clocks/, () => 'id="near"'],
      [/nested-navigation/, () => 'id="component"'],
      [/rider-clock/, () => 'id="rider-title"'],
      [/three-clock/, () => "Three clock readings"],
      [/tk-wave-trace/, () => 'id="waves-title"'],
      [/speed-sweep/, () => 'id="trace"'],
      [/ticking/, () => 'id="ticking-title"'],
      [/compare-all/, () => 'id="comparison-title"'],
      [/ledger/, () => 'id="ledger-title"'],
      [/tk-tuner/, () => 'id="tuner-title"'],
      [/findings/, () => 'id="findings-title"'],
      [/beam-frequency/, () => "Level 12 chamber beam frequency sweep"],
      [/slow-clock/, () => "One second on your clock per 100 reference seconds"],
      [/definitions/, () => 'class="definitions"'],
      [/research-1/, () => "1 · The Level 3 network"],
      [/research-2/, () => "2 · A planet of breathing cubes"],
      [/research-3/, () => "3 · Moving the mass itself"],
      [/research-4/, () => "4 · Orbits"],
    ];
    for (const v of visuals.filter((w) => w.where.startsWith("time_machine.html"))) {
      const line = lines[Number(v.where.split(":")[1]) - 1] ?? "";
      const want = marker
        .filter(([re]) => re.test(v.id))
        .at(-1)?.[1](v.id);
      expect(want, v.id).toBeDefined();
      expect(line, `${v.id} at ${v.where}`).toContain(want);
    }
    expect(viewer.split("\n")[14]).toContain("params.get('original')");
    const kitLines = toolkit.split("\n");
    for (const v of visuals.filter((w) => w.where.startsWith("lab/toolkit.js")))
      expect(kitLines[Number(v.where.split(":")[1]) - 1]).toContain(
        `id:'${v.id.replace("toolkit-kit-", "")}'`,
      );
  });

  it("slider ids appear in each def's calls", () => {
    for (const d of defs)
      for (const p of d.params ?? [])
        expect(d.calls, `${d.id}.${p.id}`).toContain(({ beta: "β" } as Record<string, string>)[p.id] ?? p.id);
  });
});

describe("tka plots build from his functions", () => {
  for (const d of defs.filter((v) => !v.slowSeconds || slow))
    it(`${d.id} returns finite series`, { timeout: 60_000 }, () => {
      const t0 = performance.now();
      const spec = makeSpec(d, get);
      const first = performance.now() - t0;
      checkSeries(d.id, spec.series);
      if (d.animate) {
        const t1 = performance.now();
        checkSeries(d.id, d.series(get, defaultParams(d), 1.7));
        console.log(`${d.id}: first ${first.toFixed(0)} ms, frame ${(performance.now() - t1).toFixed(1)} ms`);
      }
    });

  const L = g("fieldLab");
  const R = g("labReadings");
  const T = g("temporalSources");
  const D = g("clockDesigns");
  const defaults = (level: number) =>
    level <= 7
      ? L.configuration(level, 0, false, "all")
      : level === 8
        ? R.galaxy("cluster", { suns: 1e12, hole: 0.01, radius: D.PC * 2639.728456, unit: 7 }, 0, "all")
        : level === 9
          ? R.einstein({ size: 10, unit: 2 })
          : R.stackWell({
              hold: "limit",
              size: 1,
              layers: 10,
              step: 0.3,
              family: "riding",
              frame: "cavity",
              turn: 0,
              layout: level === 10 ? "coaxial" : "shell",
            });
  const sideOf = (c: { viewExtent?: number; extent: number; near: number }) =>
    c.viewExtent || 1.06 * Math.max(c.extent, Math.min(1.35 * c.extent, c.near));

  it("toolkit-level-scene draws labReadings.frame bodies at every level, with his clock numbers", {
    timeout: 60_000,
  }, () => {
    const counts = [10, 80, 4480, 0, 2, 8, 13, 24, 216, 88, 264];
    for (let level = 1; level <= 11; level++) {
      const t = 1.7;
      const series = build("toolkit-level-scene", { level }, t);
      checkSeries(`scene L${level}`, series);
      const c = defaults(level);
      const period = c.kind === "chamber" ? Math.min(c.period, 4 / T.defaultSpin(c)) : c.period;
      const bodies: { p: number[]; type: string }[] = R.frame(c, ((t / 9.5) % 1) * period).bodies;
      expect(bodies.length).toBe(counts[level - 1]);
      const drawn = series
        .filter(
          (s) =>
            s.kind === "points" && /^\d+ (heavy|central|orbiting e|planet|Level 6|orbiting u)/.test(s.label),
        )
        .map(lp);
      expect(drawn.reduce((n, s) => n + s.x.length, 0)).toBe(bodies.length);
      const type = bodies[0]?.type;
      if (type) {
        const first = drawn[0];
        const b = bodies.find((q) => q.type === type);
        expect(first?.x[0]).toBe((b?.p[0] ?? 0) / sideOf(c));
        expect(first?.z[0]).toBe((b?.p[2] ?? 0) / sideOf(c));
      }
    }
    // printed on his page: Level 4 cavity 3.453 µs/h and nearby 2.308 µs/h; Level 9 2,250 s/h; Level 10 2,517 s/h
    expect(labelled(build("toolkit-level-scene", { level: 4 }), "Inner cavity surface").label).toContain(
      "3.453 µs/h",
    );
    expect(labelled(build("toolkit-level-scene", { level: 4 }), "Nearby clock").label).toContain(
      "2.308 µs/h",
    );
    expect(labelled(build("toolkit-level-scene", { level: 9 }), "Held at the cavity center").label).toContain(
      "2,250 s/h",
    );
    expect(
      labelled(build("toolkit-level-scene", { level: 10 }), "Held at the cavity center").label,
    ).toContain("2,517 s/h");
    expect(labelled(build("toolkit-level-scene", { level: 1 }), "heavy spheres").label).toContain(
      "1 unit = 2.544 m",
    );
    // β > 0 at a chamber level draws the driven snapshot, as his frameState does
    const fast = lp(labelled(build("toolkit-level-scene", { level: 1, beta: 0.3 }, 0), "heavy spheres"));
    const c = L.configuration(1, 0.3, false, "all");
    expect(fast.x[0]).toBe(L.snapshot(c, 0, true).bodies[0].p[0] / sideOf(c));
    // his probe controls: near slider 50 → 12 m; far 365.25 light-days → 9.4607e15 m (1.43e-33 s/h)
    const probes = labelled(
      build("toolkit-level-scene", { level: 1, near: 50, distance: 365.25 }),
      "Nearby clock",
    );
    expect(probes.label).toContain("Nearby clock at 12 m");
    expect(probes.label).toContain("1.43e-33 s/h");
    expect(lp(probes).x[0]).toBeCloseTo(12 / sideOf(L.configuration(1, 0, false, "all")), 12);
    // pole field reaches the reading: 3 T against his direct call
    const c1 = L.configuration(1, 0, false, "all");
    const scene = R.frame(c1, 0);
    const direct = R.layers(c1, scene, R.sources(c1, 0, T.defaultSpin(c1), 3, scene, false), [
      c1.near,
      0,
      0,
    ]).total;
    expect(labelled(build("toolkit-level-scene", { level: 1, tesla: 3 }, 0), "Nearby clock").label).toContain(
      `2.4 m: ${lagText(3600 * direct)}`,
    );
  });

  it("toolkit-base-chamber-scene draws his sync clone for the four cards", () => {
    const c = { ...L.configuration(1, 0, false, "all"), pattern: "sync" };
    for (const t of [0, 1.7, 4.2, 7.9]) {
      const series = build("toolkit-base-chamber-scene", {}, t);
      const bodies: { p: number[]; type: string }[] = R.frame(c, ((t / 9.5) % 1) * 2).bodies;
      const spheres = lp(labelled(series, "heavy spheres"));
      const want = bodies.filter((b) => b.type === "body");
      expect(spheres.x).toEqual(want.map((b) => (b.p[0] ?? 0) / sideOf(c)));
      expect(spheres.z).toEqual(want.map((b) => (b.p[2] ?? 0) / sideOf(c)));
    }
    // all three pairs at the same distance from the center (in sync), unlike his research pattern
    const radii = (cfg: unknown) =>
      (R.frame(cfg, 0.4).bodies as { p: number[]; type: string }[])
        .filter((b) => b.type === "body")
        .map((b) => Math.hypot(...b.p).toFixed(6));
    expect(new Set(radii(c)).size).toBe(1);
    expect(new Set(radii(L.configuration(1, 0, false, "all"))).size).toBeGreaterThan(1);
    // each card lights its own part
    ["", "central magnets", "orbiting electromagnets", "heavy spheres"].forEach((name, light) => {
      const lit = build("toolkit-base-chamber-scene", { light }).filter((s) => s.label.includes("(lit)"));
      expect(lit.map((s) => s.label.replace(/^\d+ /, "").split(" (lit)")[0])).toEqual(name ? [name] : []);
    });
    expect(labelled(build("toolkit-base-chamber-scene"), "heavy spheres").label).toContain(
      "1 unit = 2.544 m",
    );
  });

  it("toolkit-level-variant-scene reproduces his variants and leaves fieldLab.network as it was", {
    timeout: 60_000,
  }, () => {
    const before = JSON.stringify(L.network);
    const research = build("toolkit-level-variant-scene", { level: 3, layout: 2 });
    expect(lp(labelled(research, "heavy spheres")).x.length).toBe(6 * 48);
    const inStep = build("toolkit-level-variant-scene", { level: 3, layout: 1, networkSize: 0 });
    expect(lp(labelled(inStep, "heavy spheres")).x.length).toBe(38 * 48);
    const breathing = build("toolkit-level-variant-scene", { level: 4, pulse: 0.01 });
    expect(labelled(breathing, "Inner cavity wall").label).toContain("×1.0100");
    expect(labelled(breathing, "Inner cavity wall").label).toContain("1,593 km");
    expect(JSON.stringify(L.network)).toBe(before);
    // the same configurations straight from his setNetwork path
    L.setNetwork({ layout: "research", mode: "flipped" });
    const direct = L.configuration(3, 0, false, "all");
    L.setNetwork(JSON.parse(before));
    expect(direct.cubes).toBe(6);
    expect(lp(labelled(research, "heavy spheres")).x[0]).toBe(
      R.frame(direct, 0).bodies[0].p[0] / sideOf(direct),
    );
    // archive chamber: fieldLab.configuration(1, 0, true)
    const archive = L.configuration(1, 0, true, "all");
    const drawn = lp(
      labelled(build("toolkit-level-variant-scene", { level: 1, original: 1 }), "heavy spheres"),
    );
    expect(drawn.y[0]).toBe(R.frame(archive, 0).bodies[0].p[1] / sideOf(archive));
    expect(archive.mass).toBeCloseTo(40.4, 6);
    // tide-screened rings: periods 6,417 s and 142,707 s
    const alt = D.alternatives(
      0,
      0.03,
      L.gravity(L.configuration(4, 0, false, "all"), null, 0.82 * 6371008.4, 0, 0),
      true,
      "all",
    );
    near(alt[0].alternate.period, 6417);
    near(alt[1].alternate.period, 142707);
    const six = build("toolkit-level-variant-scene", { level: 6, inner: 1 });
    expect(labelled(six, "loop =").label).toContain("loop = 1.78");
    expect(labelled(six, "Ring central-mass surface").label).toContain("51.96 µs/h");
    // black-hole comparison: 12 formations, core clock 15.61 s/h
    const kerr = build("toolkit-level-variant-scene", { level: 8, design: 1 });
    expect(lp(labelled(kerr, "orbiting units")).x.length).toBe(12);
    expect(labelled(kerr, "Clock on the orbiting Level 7 core").label).toContain("15.61 s/h");
    expect(labelled(kerr, "Horizon").label).toContain("177.7 AU");
  });

  it("toolkit-held-structure-scene follows stackWell and einstein inputs", () => {
    expect(
      lp(labelled(build("toolkit-held-structure-scene", { level: 10 }), "orbiting units")).x.length,
    ).toBe(88);
    expect(
      lp(labelled(build("toolkit-held-structure-scene", { level: 11 }), "orbiting units")).x.length,
    ).toBe(264);
    const twenty = build("toolkit-held-structure-scene", { level: 11, layers: 20 });
    expect(
      twenty.filter((s) => /rings turning/.test(s.label)).map((s) => Number.parseInt(s.label, 10)),
    ).toEqual([60, 60]);
    // half the limit: cavity clocks at 44.09% speed, core 2,013 s/h; mantle to 10×: 3,589 s/h
    expect(
      labelled(build("toolkit-held-structure-scene", { level: 10, hold: 1 }), "Held at the cavity").label,
    ).toContain("2,013 s/h");
    expect(
      labelled(build("toolkit-held-structure-scene", { level: 10, size: 10 }), "Held at the cavity").label,
    ).toContain("3,589 s/h");
    // Einstein cluster sizes: 1,200 / 2,250 / 2,841 / 3,173 s/h
    const core = [0, 1, 2, 3].map(
      (einsteinSize) =>
        labelled(build("toolkit-held-structure-scene", { level: 9, einsteinSize }), "Held at the cavity")
          .label,
    );
    ["1,200 s/h", "2,250 s/h", "2,841 s/h", "3,173 s/h"].forEach((text, i) => {
      expect(core[i]).toContain(text);
    });
    // marker positions against his frame() for three different inputs
    for (const [params, make] of [
      [{ level: 9, einsteinUnit: 3 }, () => R.einstein({ size: 10, unit: 3 })],
      [
        { level: 10, step: 0.5, turn: 0.3 },
        () =>
          R.stackWell({
            hold: "limit",
            size: 1,
            layers: 10,
            step: 0.5,
            family: "riding",
            frame: "cavity",
            turn: 0.3,
            layout: "coaxial",
          }),
      ],
      [
        { level: 11, layers: 4, hold: 1 },
        () =>
          R.stackWell({
            hold: "half",
            size: 1,
            layers: 4,
            step: 0.3,
            family: "riding",
            frame: "cavity",
            turn: 0,
            layout: "shell",
          }),
      ],
    ] as const) {
      const c = make();
      const t = 3.1;
      const drawn = lp(labelled(build("toolkit-held-structure-scene", params, t), "orbiting units"));
      const bodies: { p: number[] }[] = R.frame(c, ((t / 9.5) % 1) * c.period).bodies;
      expect(drawn.x).toEqual(bodies.map((b) => (b.p[0] ?? 0) / sideOf(c)));
      expect(drawn.y).toEqual(bodies.map((b) => (b.p[1] ?? 0) / sideOf(c)));
    }
    const ball = build("toolkit-held-structure-scene", { level: 10, frame: 1 });
    expect(ball.some((s) => s.label.startsWith("Held ball edge"))).toBe(true);
  });

  const AS = 3600e18;
  it("toolkit-clock-rate-well equals labReadings.layers on the viewer's square", { timeout: 60_000 }, () => {
    for (const [level, layer] of [
      [1, 0],
      [1, 2],
      [6, 1],
      [10, 4],
      [11, 4],
    ] as const) {
      const [s] = build("toolkit-clock-rate-well", { level, layer }, 0);
      if (s?.kind !== "surface") throw new Error("no surface");
      const c = defaults(level);
      const scene = R.frame(c, 0);
      const sets = R.sources(c, 0, T.defaultSpin(c), 1, scene, c.kind !== "chamber");
      const side = sideOf(c);
      const key = ["total", "gravity", "magnetic", "overlap", "stacks"][layer] as string;
      for (const [i, j] of [
        [0, 0],
        [5, 30],
        [s.nx - 1, 17],
      ] as const) {
        const p = [(-1 + (2 * i) / (s.nx - 1)) * side, (-1 + (2 * j) / (s.ny - 1)) * side, 0];
        const direct = R.layers(c, scene, sets, p)[key];
        expect(s.z[j * s.nx + i]).toBe(Math.fround(AS * direct));
      }
    }
    // his legend at Level 1: 1.141e-21 … 3.985e-21 (temporal field), 2.118e-42 … 2.037e-41 (magnetic)
    const range = (layer: number, level = 1) => {
      const [s] = build("toolkit-clock-rate-well", { level, layer }, 0);
      if (s?.kind !== "surface") throw new Error("no surface");
      const v = Array.from(s.z).filter(Number.isFinite);
      return [Math.min(...v) / AS, Math.max(...v) / AS];
    };
    // (his legend clips at the 3% and 99.7% quantiles, so it sits inside the grid's true range)
    expect(range(0)[0]).toBeLessThanOrEqual(1.141e-21);
    expect(range(0)[1]).toBeGreaterThanOrEqual(3.985e-21);
    expect(range(0)[1]).toBeLessThan(2 * 3.985e-21);
    expect(range(2)[0]).toBeLessThanOrEqual(2.118e-42);
    expect(range(2)[1]).toBeGreaterThanOrEqual(2.037e-41);
    // "stacks" below level 10 falls back to the temporal field, as his button does
    expect(build("toolkit-clock-rate-well", { level: 5, layer: 4 })[0]?.label).toContain("Temporal field");
    // family: held clocks at level 10 use the held loss, riders the riding loss
    const held = build("toolkit-clock-rate-well", { level: 10, layer: 1, family: 1 })[0];
    const c = R.stackWell({
      hold: "limit",
      size: 1,
      layers: 10,
      step: 0.3,
      family: "held",
      frame: "cavity",
      turn: 0,
      layout: "coaxial",
    });
    if (held?.kind !== "surface") throw new Error("no surface");
    expect(held.z[0]).toBe(Math.fround(AS * R.gravity(c, R.frame(c, 0), [-sideOf(c), -sideOf(c), 0])));
  });

  it("the magnetic term of planets and clusters is the same at every time (built once in the plots)", () => {
    for (const level of [4, 8, 9, 10, 11]) {
      const c = defaults(level);
      const p = [0.3 * c.extent, 0.2 * c.extent, 0.1 * c.extent];
      const at = (t: number) => {
        const scene = R.frame(c, t);
        const l = R.layers(c, scene, R.sources(c, t, T.defaultSpin(c), 1, scene, true), p);
        return [l.magnetic, l.overlap];
      };
      expect(at(0.37 * c.period)).toEqual(at(0));
      expect(at(0.81 * c.period)).toEqual(at(0));
    }
  });

  it("toolkit-contour-slices equals labReadings.layers on each plane", () => {
    const c = defaults(6);
    const scene = R.frame(c, 0);
    const sets = R.sources(c, 0, T.defaultSpin(c), 1, scene, true);
    const side = sideOf(c);
    const planes = [
      (a: number, b: number) => [a, b, 0],
      (a: number, b: number) => [a, 0, b],
      (a: number, b: number) => [0, a, b],
    ];
    planes.forEach((at, slice) => {
      const [s] = build("toolkit-contour-slices", { level: 6, slice }, 0);
      if (s?.kind !== "heatmap") throw new Error("no heatmap");
      const i = 7;
      const j = 22;
      const p = at((-1 + (2 * i) / (s.nx - 1)) * side, (-1 + (2 * j) / (s.ny - 1)) * side);
      expect(s.v[j * s.nx + i]).toBe(Math.fround(AS * R.layers(c, scene, sets, p).total));
    });
  });

  it("toolkit-magnetic-field-vectors points along temporalSources.field", () => {
    for (const level of [1, 2, 3]) {
      const series = build("toolkit-magnetic-field-vectors", { level, tesla: 2 }, 0);
      const v = series.find((s) => s.kind === "vectors");
      if (v?.kind !== "vectors") throw new Error("no vectors");
      const c = defaults(level);
      const scene = R.frame(c, 0);
      const instant = R.sources(c, 0, T.defaultSpin(c), 2, scene, false)[0];
      const set =
        instant.list.length > 40
          ? {
              list: instant.groups.map((q: { p: number[]; r: number; m: number[] }) => ({
                p: q.p,
                r: q.r,
                m: q.m,
              })),
              t: instant.t,
            }
          : instant;
      const side = sideOf(c);
      const k = 3 * 11;
      const x = [0, 1, 2].map((a) => (v.origins[k + a] ?? 0) * side);
      const b: number[] = T.field(set, x, false);
      const mag = Math.hypot(...b);
      const len = Math.hypot(v.dirs[k] ?? 0, v.dirs[k + 1] ?? 0, v.dirs[k + 2] ?? 0);
      [0, 1, 2].forEach((a) => {
        expect((v.dirs[k + a] ?? 0) / len).toBeCloseTo((b[a] ?? 0) / mag, 3);
      });
    }
    expect(build("toolkit-magnetic-field-vectors", { tesla: 0 }).some((s) => s.kind === "vectors")).toBe(
      false,
    );
  });

  it("toolkit-rider-clock uses fieldLab.velocities, deficit and peak", () => {
    const series = build("toolkit-rider-clock");
    const body = lp(series[0]);
    const magnet = lp(series[1]);
    expect(body.x.length).toBe(96);
    const types: string[] = L.snapshot(T.block, 0, true).bodies.map((b: { type: string }) => b.type);
    body.x.forEach((ph, i) => {
      const v = L.velocities(T.block, ph);
      expect(body.y[i]).toBe(Math.hypot(...v[types.indexOf("body")]));
      expect(magnet.y[i]).toBe(Math.hypot(...v[types.indexOf("magnet")]));
    });
    // his ticking table: Level 1 "Riding a heavy sphere" 89.73 ps/h (almost all motion)
    expect(body.label).toContain("Riding a heavy sphere");
    expect(body.label).toContain("89.73 ps/h");
    // his readout at 30% of c: 165.8 s/h
    near(3600 * L.deficit(0.3), 165.8);
    expect(lp(build("toolkit-rider-clock", { beta: 0.3 })[0]).label).toContain("165.8 s/h");
  });

  it("toolkit-probe-wave-trace equals labReadings.layers at his probe points", { timeout: 60_000 }, () => {
    const keys = ["gravity", "magnetic", "overlap", "total"] as const;
    for (const [level, probe] of [
      [1, 1],
      [1, 0],
      [2, 2],
      [6, 1],
    ] as const) {
      const lanes = build("toolkit-probe-wave-trace", { level, probe }).map(lp);
      const names = [
        "Gravity",
        "Magnetic field energy",
        "Magnetic interference",
        "Temporal field (all combined)",
      ];
      const lane = (i: number) => lanes.find((l) => l.label.startsWith(`${names[i]}:`));
      const c = defaults(level);
      const spin = T.defaultSpin(c);
      const window = c.kind === "chamber" ? 2 : c.period;
      expect(lane(0)?.x.length).toBe(81);
      expect(lane(0)?.x.at(-1)).toBe(window);
      for (const i of [0, 13, 57, 80]) {
        const t = (i / 80) * window;
        const scene = R.frame(c, t);
        const sets = R.sources(c, t, spin, 1, scene, c.kind !== "chamber");
        const points = L.samplePoints(
          c,
          (t / c.period) % 1,
          c.near,
          Math.max(1.01 * c.extent, L.LIGHT_DAY),
          0,
          "surface",
        );
        const direct = R.layers(c, scene, sets, points[["core", "near", "far"][probe] as string]);
        keys.forEach((k, n) => {
          const at = lane(n)?.x.indexOf(t) ?? -1;
          if (direct[k] > 0) expect(lane(n)?.y[at], `L${level} ${k} at ${t}`).toBe(3600 * direct[k]);
          else expect(at).toBe(-1);
        });
      }
    }
    // distant clock at Level 1: 5.21e-31 s/h at one light-day
    near(lp(build("toolkit-probe-wave-trace", { level: 1, probe: 2 }).at(-1)).y[0], 5.21e-31, 2e-3);
    for (const level of [3, 4, 5, 8, 11])
      checkSeries(`trace L${level}`, build("toolkit-probe-wave-trace", { level }));
  });

  it("toolkit-compare-levels-now carries his table where the level is steady", { timeout: 60_000 }, () => {
    const series = build("toolkit-compare-levels-now").map(lp);
    const at = (probe: number, level: number) => series[probe]?.y[(series[probe]?.x ?? []).indexOf(level)];
    // Level 4: 3.453 µs/h / 2.308 µs/h / 594.5 fs/h
    near(at(0, 4), 3.453e-6);
    near(at(1, 4), 2.308e-6);
    near(at(2, 4), 594.5e-15);
    // Level 8: 303.6 ms/h / 61.57 ms/h / 6.526 ms/h
    near(at(0, 8), 303.6e-3);
    near(at(1, 8), 61.57e-3);
    near(at(2, 8), 6.526e-3);
    // Level 9: 2,250 / 619.3 / 60.51 s/h; Levels 10 and 11: 2,517 / 1,817 / 8.592 s/h
    near(at(0, 9), 2250);
    near(at(1, 9), 619.3);
    near(at(2, 9), 60.51);
    for (const level of [10, 11]) {
      near(at(0, level), 2517);
      near(at(1, level), 1817);
      near(at(2, level), 8.592);
    }
    const c8 = defaults(8);
    expect(at(0, 8)).toBe(3600 * R.levelEightProbes(c8, c8.near, 10 * c8.extent, 0)[0].loss);
    const c1 = defaults(1);
    const scene = R.frame(c1, 0);
    const sets = R.sources(c1, 0, T.defaultSpin(c1), 1, scene, false);
    expect(at(0, 1)).toBe(3600 * R.layers(c1, scene, sets, [c1.magnetRadius, 0, 0]).total);
    for (const level of [2, 5, 6, 7]) {
      const c = defaults(level);
      const sc = R.frame(c, 0);
      const ss = R.sources(c, 0, T.defaultSpin(c), 1, sc, c.kind !== "chamber");
      const P = L.samplePoints(c, 0, c.near, Math.max(1.01 * c.extent, L.LIGHT_DAY), 0, "surface");
      (["core", "near", "far"] as const).forEach((k, i) => {
        expect(at(i, level)).toBe(3600 * R.layers(c, sc, ss, P[k]).total);
      });
    }
    // chamber speed and far distance reach the table, as on his page
    const moved = build("toolkit-compare-levels-now", { beta: 0.3, distance: 30 }).map(lp);
    const c4 = L.configuration(4, 0.3, false, "all");
    expect(moved[2]?.y[3]).toBe(3600 * L.gravity(c4, R.frame(c4, 0), 30 * L.LIGHT_DAY, 0, 0));
    // the same order of size as his Level 1 mean, 8.551 as/h
    expect((at(0, 1) ?? 0) / 8.551e-18).toBeGreaterThan(0.5);
    expect((at(0, 1) ?? 0) / 8.551e-18).toBeLessThan(2);
  });

  it("toolkit-ticking-peaks equals labReadings.peak and his ticking table", { timeout: 60_000 }, () => {
    const series = build("toolkit-ticking-peaks").map(lp);
    const loss = series[0];
    expect(loss?.x).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const hosts = { six: defaults(6), seven: defaults(7) };
    for (const level of [1, 4, 5, 7, 10])
      expect(loss?.y[level - 1]).toBe(3600 * R.peak(defaults(level), 1, 2, false, hosts).loss);
    const printed = [
      89.73e-12, 103.7e-12, 97.97e-12, 3.453e-6, 3.774e-6, 51.68e-6, 9.107e-3, 303.6e-3, 2250, 3502, 3502,
    ];
    printed.forEach((v, i) => {
      near(loss?.y[i], v);
    });
    expect(loss?.label).toContain("Riding a heavy sphere");
    expect(loss?.label).toContain("Riding the top ring (γ = 11.1)");
  });

  it("toolkit-one-clock-ledger equals labReadings.ledger: this clock loses 142 ms/h", {
    timeout: 60_000,
  }, () => {
    const site = build("toolkit-one-clock-ledger").map((s) => (s.kind === "hline" ? s : lp(s)));
    const total = site[0] as ReturnType<typeof lp>;
    const local = site[1] as ReturnType<typeof lp>;
    const branch = site[2] as ReturnType<typeof lp>;
    expect(total.label).toContain("142 ms/h");
    near(local.y[0], 8.551e-18); // 1 · Chamber parts
    near(total.y[total.x.indexOf(4)], 19.71e-18); // after "2 · Other chambers in the cube"
    near(total.y.at(-1), 142e-3);
    expect(branch.x).toEqual([10, 14, 15, 16]);
    near(branch.y[0], 320.8e-9); // 5 · Binary host (alternate path)
    near(branch.y[1], 2250);
    expect(site[3]?.label).toContain("4.477 µs/h");
    expect(site[4]?.label).toContain("57.78 µs/h");
    const direct = R.ledger({
      placement: "cavity",
      beta: 0,
      source: "all",
      tesla: 1,
      spinHz: T.defaultSpin(T.block),
      six: defaults(6),
      seven: defaults(7),
      galaxyConfig: defaults(8),
      einsteinConfig: defaults(9),
      stackConfig: defaults(10),
      shellConfig: defaults(11),
    });
    const cavity = lp(build("toolkit-one-clock-ledger", { placement: 2 })[1]);
    const rows = direct.rows.filter(
      (r: { branch?: boolean; local: number | null }) => !r.branch && r.local !== null && r.local > 0,
    );
    expect(cavity.y).toEqual(rows.map((r: { local: number }) => 3600 * r.local));
    near(cavity.y[0], 3.453e-6); // 4 · Rest of the planet, at the hollow center
  });

  it("toolkit-tuner equals labReadings.tuner", { timeout: 60_000 }, () => {
    const series = build("toolkit-tuner").map(lp);
    const row = (name: string, level: number) => {
      const s = series.find((v) => v.label === name);
      return s?.y[s.x.indexOf(level)];
    };
    near(row("Baseline", 1), 8.551e-18);
    near(row("Wider", 2), 13.71e-18);
    near(row("Closer / denser", 5), 1.653e-6);
    near(row("Tide-screened", 7), 368e-3);
    near(row("Baseline", 8), 264e-3);
    near(row("Closer / denser", 8), 440e-3);
    expect(row("Closer / denser", 2)).toBeUndefined(); // "Not available" in his table
    const planet = L.configuration(4, 0, false, "all");
    const alternates = D.alternatives(
      0,
      0.03,
      L.gravity(planet, null, 0.82 * planet.extent, 0, 0),
      true,
      "all",
    );
    const clusterInputs = { suns: 1e12, hole: 0.01, radius: D.PC * 2639.728456, unit: 7 };
    (["held", "near"] as const).forEach((role, i) => {
      const direct = R.tuner({ beta: 0, source: "all", role, alternates, clusterInputs });
      const drawn = build("toolkit-tuner", { role: i }).map(lp);
      for (const r of direct)
        for (const item of r.items)
          if (item.loss > 0) {
            const name = {
              baseline: "Baseline",
              compact: "Closer / denser",
              wide: "Wider",
              alternate: "Tide-screened",
            }[item.preset as string];
            const s = drawn.find((v) => v.label === name);
            expect(s?.y[s.x.indexOf(r.level)], `${role} ${r.level} ${item.preset}`).toBe(3600 * item.loss);
          }
    });
  });

  it("toolkit-planet-clock-findings equals clockDesigns.alternatives", () => {
    const series = build("toolkit-planet-clock-findings").map(lp);
    const planet = L.configuration(4, 0, false, "all");
    const alt = D.alternatives(0, 0.03, L.gravity(planet, null, 0.82 * planet.extent, 0, 0), true, "all");
    expect(series[0]?.x).toEqual([6, 7]);
    ["basePlanet", "planet", "surface", "center"].forEach((k, i) => {
      expect(series[i]?.y).toEqual(alt.map((d: Record<string, number>) => 3600 * (d[k] as number)));
    });
    // Level 6: 18.51 | 32.53 | 51.96 | 103.3 µs/h; Level 7: 35.19 µs/h | 298.7 µs/h | 368 ms/h | 863.4 ms/h
    [18.51e-6, 32.53e-6, 51.96e-6, 103.3e-6].forEach((v, i) => {
      near(series[i]?.y[0], v);
    });
    [35.19e-6, 298.7e-6, 368e-3, 863.4e-3].forEach((v, i) => {
      near(series[i]?.y[1], v);
    });
    expect(series[2]?.label).toContain("0.3376% spacing drift");
    expect(series[2]?.label).toContain("1.767% nested drift");
    // original-radius primary: Level 7 core surface differs
    expect(lp(build("toolkit-planet-clock-findings", { primary: 1 })[2]).y[1]).not.toBe(series[2]?.y[1]);
  });

  it("toolkit-beam-frequency-sweep reads clockRateSweepData", () => {
    const study = g("clockRateSweepData");
    const series = build("toolkit-beam-frequency-sweep");
    const original = lp(series[0]);
    const reversed = lp(series[1]);
    expect(original.x.length).toBe(54);
    expect(original.y).toEqual(
      study.readings.map((r: { inside: { extraLagPerHour: number } }) => r.inside.extraLagPerHour),
    );
    const i = original.x.indexOf(0.32);
    // his table at 0.32 Hz: +1.84e-21 | +5.64e-21 s/h
    near(original.y[i], 1.84e-21, 3e-3);
    near(reversed.y[i], 5.64e-21, 3e-3);
    const control = lp(build("toolkit-beam-frequency-sweep", { rocking: 1, probe: 1 })[0]);
    expect(control.y).toEqual(
      study.without016HzRocking.map((r: { target: { extraLagPerHour: number } }) => r.target.extraLagPerHour),
    );
    expect(control.x.length).toBe(4);
  });

  it("toolkit-slow-clock-designs equals clockDesigns.heldStack", { timeout: 60_000 }, () => {
    for (const [hold, name] of [
      [0, "limit"],
      [1, "half"],
    ] as const) {
      const cavity = lp(build("toolkit-slow-clock-designs", { hold })[0]);
      cavity.x.forEach((size, i) => {
        if (i % 3 === 0) expect(cavity.y[i]).toBe(D.heldStack({ hold: name, size }).alpha);
      });
    }
    const cavity = lp(build("toolkit-slow-clock-designs")[0]);
    // his numbers: α = 0.300902 at the limit (30.09% speed), 0.440856 at half
    expect(cavity.y[0]).toBeCloseTo(0.300902, 6);
    expect(lp(build("toolkit-slow-clock-designs", { hold: 1 })[0]).y[0]).toBeCloseTo(0.440856, 6);
    // the 0.01 target is crossed either side of his solved mantle size 5.485×
    expect(cavity.y[cavity.x.indexOf(5)]).toBeGreaterThan(0.01);
    expect(cavity.y[cavity.x.indexOf(6)]).toBeLessThan(0.01);
  });

  it.runIf(slow)(
    "toolkit-research-network-flip equals temporalResearch.networkStudy",
    { timeout: 120_000 },
    () => {
      const lines = build("toolkit-research-network-flip").map(lp);
      const study = g("temporalResearch").networkStudy();
      expect(lines.length).toBe(6);
      study.forEach((r: { trace: { first: number[]; second: number[] } }, i: number) => {
        expect(lines[2 * i]?.y).toEqual(r.trace.first.map((v) => 3600 * v));
        expect(lines[2 * i + 1]?.y).toEqual(r.trace.second.map((v) => 3600 * v));
        expect(lines[2 * i]?.x.length).toBe(200);
      });
      // his table: correlations +1.000, +1.000, -0.975; center clocks 40.49, 186.2, 198.1 as/h
      ["+1.000", "+1.000", "-0.975"].forEach((text, i) => {
        expect(lines[2 * i]?.label).toContain(text);
      });
      ["40.49 as/h", "186.2 as/h", "198.1 as/h"].forEach((text, i) => {
        expect(lines[2 * i]?.label).toContain(text);
      });
    },
  );

  it("toolkit-research-planet-of-cubes equals temporalResearch.planetStudy", () => {
    const X = g("temporalResearch");
    const series = build("toolkit-research-planet-of-cubes").map(lp);
    const flipped = X.planetStudy("flipped", [8, 16, 32, 64]);
    expect(series[0]?.x).toEqual(flipped.map((r: { radius: number }) => r.radius));
    expect(series[0]?.y).toEqual(flipped.map((r: { mean: number }) => 3600 * r.mean));
    expect(series[1]?.y).toEqual(flipped.map((r: { swing: number }) => 3600 * r.swing));
    // his rows: flipped 135.5 m 1.559 fs/h ± 2.69e-21 s/h; 1.084 km 99.95 fs/h ± 5.97e-24; in step 93.99 fs/h at 1.153 km
    near(series[0]?.x[0], 135.5);
    near(series[0]?.y[0], 1.559e-15);
    near(series[1]?.y[0], 2.69e-21, 3e-3);
    near(series[0]?.y[3], 99.95e-15);
    near(series[1]?.y[3], 5.97e-24, 3e-3);
    near(series[2]?.y[3], 93.99e-15);
    expect(series[1]?.label).toContain("6.0e-11");
  });

  it("toolkit-research-breathing-planet equals his viewer expression", () => {
    const [steady, breathing] = build("toolkit-research-breathing-planet").map(lp);
    const base = L.configuration(4, 0);
    breathing?.y.forEach((v, i) => {
      expect(v).toBe(
        3600 *
          L.gravity(
            { ...base, pulse: 0.01, period: 86400 },
            { scale: 1 + 0.01 * Math.cos((L.TAU * i) / 96) },
            0,
            0,
            0,
          ),
      );
    });
    // his row: steady 3.453 µs/h; breathing ± 34.53 ns/h
    near(steady?.y[0], 3.453e-6);
    near((Math.max(...(breathing?.y ?? [])) - Math.min(...(breathing?.y ?? []))) / 2, 34.53e-9);
  });

  it("toolkit-research-orbits equals temporalResearch.orbitStudy", () => {
    const rows = g("temporalResearch").orbitStudy();
    const series = build("toolkit-research-orbits").map(lp);
    expect(series[0]?.x).toEqual([0, 0.5, 0.8]);
    (["mean", "swing", "peak", "held"] as const).forEach((k, i) => {
      expect(series[i]?.y).toEqual(rows.map((r: Record<string, number>) => 3600 * (r[k] as number)));
    });
    // his rows: mean 2.277 ms/h; wave 0 / ± 2.024 / ± 6.746; peaks 2.277 / 5.313 / 14.42; held 1.518 / 3.036 / 7.589 ms/h
    [2.277e-3, 2.277e-3, 2.277e-3].forEach((v, i) => {
      near(series[0]?.y[i], v);
    });
    expect(series[1]?.y[0]).toBe(0);
    near(series[1]?.y[1], 2.024e-3);
    near(series[1]?.y[2], 6.746e-3);
    [2.277e-3, 5.313e-3, 14.42e-3].forEach((v, i) => {
      near(series[2]?.y[i], v);
    });
    [1.518e-3, 3.036e-3, 7.589e-3].forEach((v, i) => {
      near(series[3]?.y[i], v);
    });
  });
});
