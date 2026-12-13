import { describe, expect, it } from "vitest";
import { CORE_PLOTS, legacyPlot } from "./core";
import { plotDefs } from "./plots";

describe("core simulations", () => {
  it("every id is a registered plot, listed once", () => {
    const ids = new Set(plotDefs.map((d) => d.id));
    expect(CORE_PLOTS.filter((id) => !ids.has(id))).toEqual([]);
    expect(new Set(CORE_PLOTS).size).toBe(CORE_PLOTS.length);
  });

  it("retired layer plots land on the level scene with their style and layer", () => {
    expect(legacyPlot("toolkit-layer-gravity-well")).toEqual({
      id: "toolkit-level-scene",
      p: "style:4,layer:0",
    });
    expect(legacyPlot("toolkit-layer-magnetic-interference-slices-3d")?.p).toBe("style:3,layer:2");
    expect(legacyPlot("toolkit-level-scene")).toBeUndefined();
  });
});
