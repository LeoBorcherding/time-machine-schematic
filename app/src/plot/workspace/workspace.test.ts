import { beforeEach, describe, expect, it } from "vitest";
import { groups, plotDefs, topics } from "@/research/registry";
import type { PlotSpec } from "../contract";
import {
  adhocEntry,
  allAxesMatch,
  axesMatch,
  buildLibrary,
  flatOrder,
  libraryChips,
  librarySections,
  neighbour,
  overlaySpec,
  parseKey,
  searchLibrary,
} from "./library";
import { pushRecent, recentPlots, resetRecent } from "./recent";
import {
  decodeParams,
  encodeParams,
  formatPinned,
  MAX_PINNED,
  parsePinned,
  parsePlotSearch,
  togglePinned,
} from "./url";

const line = (id: string, x: string, y: string, extra: Partial<PlotSpec> = {}): PlotSpec => ({
  id,
  title: `Plot ${id}`,
  dims: 2,
  axes: { x: { label: x }, y: { label: y } },
  series: [{ kind: "line", sym: "v", label: "curve", x: [0, 1], y: [1, 2] }],
  ...extra,
});

const agent = [
  {
    id: "p_old",
    created: 1_700_000_000,
    exprs: { y: "fieldLab.deficit(x)" },
    plot: {
      ...line("agent-a", "speed", "deficit"),
      title: "Deficit near c",
      provenance: "agent-generated" as const,
    },
  },
  { id: "p_new", created: 1_700_000_500, plot: { ...line("agent-b", "r", "lag"), title: "Lag by radius" } },
];
const saved = [
  {
    id: 3,
    specId: "speed-deficit",
    title: "My saved deficit",
    json: line("speed-deficit", "β", "δ"),
    createdAt: 5,
  },
  { id: 7, specId: "x", title: "Later one", json: line("x", "a", "b"), createdAt: 9 },
];
const lib = () => buildLibrary({ defs: plotDefs, topics, groups, agent, saved });

describe("library index", () => {
  it("lists every research plot once, under a real group, then agent and saved plots", () => {
    const entries = lib();
    const research = entries.filter((e) => e.kind === "research");
    expect(research.map((e) => e.key).sort()).toEqual(plotDefs.map((d) => d.id).sort());
    expect(new Set(entries.map((e) => e.key)).size).toBe(entries.length);
    const groupIds = new Set(groups.map((g) => g.id));
    for (const e of research) {
      expect(groupIds.has(e.group), e.key).toBe(true);
      expect(e.topicTitle, e.key).toBeTruthy();
      expect(e.provenance).toBe("computed-from-austins-model");
    }
    expect(entries.slice(research.length).map((e) => e.key)).toEqual([
      "agent:p_new",
      "agent:p_old",
      "saved:7",
      "saved:3",
    ]);
  });

  it("keeps the registry's heavy flag and sliders", () => {
    const byKey = new Map(lib().map((e) => [e.key, e]));
    for (const d of plotDefs) {
      expect(!!byKey.get(d.id)?.heavy, d.id).toBe(!!d.heavy);
      expect(byKey.get(d.id)?.params.length, d.id).toBe(d.params?.length ?? 0);
    }
  });

  it("orders research plots by the topic tree", () => {
    const order = groups.map((g) => g.id);
    const seen = lib()
      .filter((e) => e.kind === "research")
      .map((e) => order.indexOf(e.group));
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
  });

  it("round-trips keys", () => {
    expect(parseKey("speed-deficit")).toEqual({ kind: "research", id: "speed-deficit" });
    expect(parseKey("agent:p_1")).toEqual({ kind: "agent", id: "p_1" });
    expect(parseKey("saved:12")).toEqual({ kind: "saved", id: "12" });
    expect(parseKey("adhoc:wave")).toEqual({ kind: "adhoc", id: "wave" });
    expect(adhocEntry("adhoc:wave", line("wave", "x", "y")).kind).toBe("adhoc");
  });
});

describe("library search", () => {
  const entries = lib();
  it("returns everything for an empty query", () => {
    expect(searchLibrary(entries)).toHaveLength(entries.length);
    expect(searchLibrary(entries, { q: "   " })).toHaveLength(entries.length);
  });
  it("needs every word, case-insensitively, and ranks title matches first", () => {
    const hits = searchLibrary(entries, { q: "DEFICIT" });
    expect(hits.length).toBeGreaterThan(1);
    expect(hits[0]!.title.toLowerCase()).toContain("deficit");
    expect(hits.map((e) => e.key)).toContain("speed-deficit");
    expect(hits.map((e) => e.key)).toContain("agent:p_old");
    expect(searchLibrary(entries, { q: "deficit zzzz-not-a-word" })).toEqual([]);
  });
  it("finds a plot by the function it calls, its source file and its topic", () => {
    const d = plotDefs[0]!;
    expect(searchLibrary(entries, { q: d.source.file }).map((e) => e.key)).toContain(d.id);
    expect(searchLibrary(entries, { q: "fieldlab.deficit" }).map((e) => e.key)).toContain("speed-deficit");
    const topic = topics.find((t) => t.id === d.topics[0])!;
    expect(searchLibrary(entries, { q: topic.title }).map((e) => e.key)).toContain(d.id);
  });
  it("filters by group and combines with the query", () => {
    const g = entries[0]!.group;
    const inGroup = searchLibrary(entries, { group: g });
    expect(inGroup.length).toBeGreaterThan(0);
    expect(inGroup.every((e) => e.group === g)).toBe(true);
    expect(searchLibrary(entries, { group: "agent" }).map((e) => e.key)).toEqual([
      "agent:p_new",
      "agent:p_old",
    ]);
    expect(searchLibrary(entries, { group: "saved", q: "later" }).map((e) => e.key)).toEqual(["saved:7"]);
  });
});

describe("library tree", () => {
  const entries = lib();
  const sections = librarySections(entries, groups);
  it("groups by topic group, then topic, and keeps every entry", () => {
    expect(flatOrder(sections)).toEqual(entries);
    expect(sections.at(-2)?.title).toBe("Agent plots");
    expect(sections.at(-1)?.title).toBe("Saved plots");
    for (const s of sections) {
      expect(s.count).toBe(s.runs.reduce((n, r) => n + r.entries.length, 0));
      if (s.id !== "agent" && s.id !== "saved") for (const r of s.runs) expect(r.title, s.id).toBeTruthy();
    }
  });
  it("makes one chip per group that has plots, with counts that add up", () => {
    const chips = libraryChips(entries, groups);
    expect(chips.reduce((n, c) => n + c.count, 0)).toBe(entries.length);
    expect(chips.every((c) => c.count > 0)).toBe(true);
    expect(chips.at(-1)).toEqual({ id: "saved", label: "Saved", count: 2 });
  });
  it("steps to the next and previous plot, wrapping", () => {
    const order = flatOrder(sections);
    expect(neighbour(order, order[0]!.key, 1)).toBe(order[1]);
    expect(neighbour(order, order[0]!.key, -1)).toBe(order.at(-1));
    expect(neighbour(order, order.at(-1)!.key, 1)).toBe(order[0]);
    expect(neighbour(order, "nope", 1)).toBe(order[0]);
    expect(neighbour(order, undefined, -1)).toBe(order.at(-1));
    expect(neighbour([], "x", 1)).toBeUndefined();
  });
});

describe("compare", () => {
  it("matches axes by symbol, else by label and unit", () => {
    const a = line("a", "radius", "lag");
    expect(axesMatch(a, line("b", "Radius ", "lag"))).toBe(true);
    expect(axesMatch(a, line("b", "radius", "loss"))).toBe(false);
    expect(axesMatch(a, { ...line("b", "radius", "lag"), dims: 3 })).toBe(false);
    const withUnit = { ...a, axes: { x: { label: "radius", unit: "m" }, y: a.axes.y } };
    expect(axesMatch(a, withUnit)).toBe(false);
    const sym = (label: string): PlotSpec => ({
      ...a,
      axes: { x: { label, sym: "r" }, y: { label: "lag" } },
    });
    expect(axesMatch(sym("orbit radius"), sym("r (m)"))).toBe(true);
    expect(allAxesMatch([a])).toBe(false);
    expect(allAxesMatch([a, line("b", "radius", "lag"), line("c", "radius", "lag")])).toBe(true);
  });
  it("overlays plots on the first one's axes, one labelled color per curve", () => {
    const a = line("a", "radius", "lag");
    const b = line("b", "radius", "lag", { provenance: "agent-generated" });
    const o = overlaySpec([
      { spec: a, series: a.series },
      { spec: b, series: [...b.series, { kind: "hline", label: "limit", y: 2, bad: true }] },
    ]);
    expect(o.id).toBe("overlay-a+b");
    expect(o.axes).toBe(a.axes);
    expect(o.series.map((s) => s.label)).toEqual(["Plot a: curve", "Plot b: curve", "Plot b: limit"]);
    expect(o.series.some((s) => "sym" in s && s.sym)).toBe(false);
    expect(o.provenance).toBeUndefined();
    expect(o.build).toBeUndefined();
    expect(a.series[0]).toHaveProperty("sym", "v");
  });
});

describe("URL state", () => {
  const defs = [
    { id: "spin", label: "spin", min: 0, max: 0.998, value: 0.6 },
    { id: "frequency", label: "f", min: 25e6, max: 100e6, value: 50e6 },
  ];
  it("writes only the sliders that moved, and reads them back", () => {
    expect(encodeParams({ spin: 0.6, frequency: 50e6 }, defs)).toBeUndefined();
    const p = encodeParams({ spin: 0.25, frequency: 50e6 }, defs);
    expect(p).toBe("spin:0.25");
    expect(decodeParams(p, defs)).toEqual({ spin: 0.25 });
    const both = encodeParams({ spin: 0.1 + 0.2, frequency: 7.5e7, other: 1 }, defs);
    expect(both).toBe("spin:0.3,frequency:75000000");
    expect(decodeParams(both, defs)).toEqual({ spin: 0.3, frequency: 7.5e7 });
  });
  it("clamps to the slider range and ignores junk", () => {
    expect(decodeParams("spin:5,frequency:1,nope:3,bad,spin2:,x:abc", defs)).toEqual({
      spin: 0.998,
      frequency: 25e6,
    });
    expect(decodeParams(undefined, defs)).toEqual({});
    expect(decodeParams("a:1,b:-2.5e-3")).toEqual({ a: 1, b: -0.0025 });
    expect(encodeParams({ a: Number.NaN, b: 2 })).toBe("b:2");
  });
  it("round-trips every research plot's sliders at their range ends", () => {
    for (const d of plotDefs) {
      if (!d.params?.length) continue;
      const lo = Object.fromEntries(d.params.map((p) => [p.id, p.min]));
      expect(decodeParams(encodeParams(lo, d.params), d.params), d.id).toEqual(
        Object.fromEntries(d.params.filter((p) => p.min !== p.value).map((p) => [p.id, p.min])),
      );
    }
  });
  it("keeps 2 to 4 distinct pins", () => {
    expect(parsePinned("a,b,a,,c")).toEqual(["a", "b", "c"]);
    expect(parsePinned(undefined)).toEqual([]);
    expect(parsePinned("a,b,c,d,e")).toHaveLength(MAX_PINNED);
    expect(formatPinned([])).toBeUndefined();
    expect(togglePinned(["a", "b"], "a")).toEqual(["b"]);
    expect(togglePinned(["a", "b", "c", "d"], "e")).toEqual(["b", "c", "d", "e"]);
  });
  it("validates the search, dropping what it doesn't know", () => {
    expect(
      parsePlotSearch({
        id: "speed-deficit",
        p: "spin:0.2",
        cmp: "a,b,a",
        layout: "overlay",
        link: true,
        x: 1,
      }),
    ).toEqual({
      id: "speed-deficit",
      p: "spin:0.2",
      cmp: "a,b",
      layout: "overlay",
      link: true,
      q: undefined,
      g: undefined,
    });
    expect(parsePlotSearch({ id: 12, layout: "grid", link: "no", cmp: "" })).toEqual({
      id: "12",
      p: undefined,
      cmp: undefined,
      layout: undefined,
      link: undefined,
      q: undefined,
      g: undefined,
    });
    expect(parsePlotSearch({ id: "saved:4", g: "agent", q: "lag" })).toMatchObject({
      id: "saved:4",
      g: "agent",
      q: "lag",
    });
  });
});

describe("recent plots", () => {
  beforeEach(() => {
    localStorage.clear();
    resetRecent();
  });
  it("keeps the newest first, without repeats, and survives a reload", () => {
    pushRecent("a");
    pushRecent("b");
    pushRecent("a");
    expect(recentPlots()).toEqual(["a", "b"]);
    resetRecent();
    expect(recentPlots()).toEqual(["a", "b"]);
    for (let i = 0; i < 20; i++) pushRecent(`k${i}`);
    expect(recentPlots()).toHaveLength(12);
    expect(recentPlots()[0]).toBe("k19");
  });
});
