// The plot request every page, the math agent and the paper exporter speak. The engine in this
// folder renders it; nothing outside src/plot draws plots by hand.
import type { Formula, SourceRef, SymbolDef, SymbolId } from "@/symbols/contract";

export type Scale = "linear" | "log";

export interface Axis {
  label: string;
  sym?: SymbolId;
  unit?: string;
  scale?: Scale;
  range?: [number, number];
}

type Num = number[] | Float32Array | Float64Array;

export type Series =
  | { kind: "line"; sym?: SymbolId; label: string; x: Num; y: Num; z?: Num; dashed?: boolean }
  | {
      kind: "points";
      sym?: SymbolId;
      label: string;
      x: Num;
      y: Num;
      z?: Num;
      size?: number;
      measured?: boolean;
    }
  | {
      kind: "surface";
      sym?: SymbolId;
      label: string;
      nx: number;
      ny: number;
      x: [number, number];
      y: [number, number];
      z: Float32Array;
      colormap?: string;
      /**
       * Fixed value range of the colormap (requested by the research plots; additive, optional).
       * Without it the renderer scales colors to each frame's own min/max, so an animated field
       * flickers and neighbouring maps cannot share one scale. Renderers may ignore it for now.
       */
      range?: [number, number];
    }
  | {
      kind: "heatmap";
      sym?: SymbolId;
      label: string;
      nx: number;
      ny: number;
      x: [number, number];
      y: [number, number];
      v: Float32Array;
      colormap?: string;
      /**
       * Fixed value range of the colormap (requested by the research plots; additive, optional).
       * Without it the renderer scales colors to each frame's own min/max, so an animated field
       * flickers and neighbouring maps cannot share one scale. Renderers may ignore it for now.
       */
      range?: [number, number];
    }
  | { kind: "vectors"; sym?: SymbolId; label: string; origins: Float32Array; dirs: Float32Array }
  | {
      kind: "mesh";
      sym?: SymbolId;
      label: string;
      positions: Float32Array;
      indices?: Uint32Array;
      normals?: Float32Array;
    }
  | { kind: "hline"; label: string; y: number; bad?: boolean };

export interface Param {
  id: string;
  sym?: SymbolId;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
}

export interface PlotSpec {
  id: string;
  title: string;
  dims: 2 | 3;
  axes: { x: Axis; y: Axis; z?: Axis };
  series: Series[];
  /** Sliders. When present, `build(params)` regenerates series live. */
  params?: Param[];
  build?: (p: Record<string, number>, t: number) => Series[];
  animate?: boolean;
  symbols?: SymbolDef[];
  formulas?: Formula[];
  source?: SourceRef;
  /** Simulated vs measured, the same provenance rule as the papers. */
  provenance?: "computed-from-austins-model" | "measured" | "agent-generated";
  /** Typed by the user in the formula bar: neither Austin's nor the agent's (no provenance set). */
  byUser?: boolean;
  note?: string;
}

/** JSON-safe form for the agent and saved plots (typed arrays become number[]; no `build`). */
export type PlotJSON = Omit<PlotSpec, "build">;
