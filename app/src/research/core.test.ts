import { describe, expect, it } from "vitest";
import { CORE_PLOTS } from "./core";
import { plotDefs } from "./plots";

describe("core simulations", () => {
  it("every id is a registered plot, listed once", () => {
    const ids = new Set(plotDefs.map((d) => d.id));
    expect(CORE_PLOTS.filter((id) => !ids.has(id))).toEqual([]);
    expect(new Set(CORE_PLOTS).size).toBe(CORE_PLOTS.length);
  });
});
