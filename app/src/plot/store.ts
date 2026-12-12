import Dexie, { type EntityTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import type { SourceRef } from "@/symbols/contract";
import type { PlotJSON, PlotSpec } from "./contract";
import { revivePlotJSON, toPlotJSON } from "./data";
import { exportPlot } from "./export";

export interface SavedPlot {
  id: number;
  specId: string;
  title: string;
  json: PlotJSON;
  params: Record<string, number>;
  provenance?: PlotSpec["provenance"];
  source?: SourceRef;
  createdAt: number;
  thumbnail?: Blob;
}

/** Saved plots live in their own IndexedDB database, next to the app's. */
export const plotDb = new Dexie("time-machine-lab-plots") as Dexie & {
  plots: EntityTable<SavedPlot, "id">;
};
plotDb.version(1).stores({ plots: "++id, specId, createdAt" });

/**
 * Saves a spec (its `build` baked at `params`) or an already baked PlotJSON, with its provenance
 * and a 320×200 PNG thumbnail. Returns the new id.
 */
export async function savePlot(
  plot: PlotSpec | PlotJSON,
  opts: { params?: Record<string, number>; t?: number; thumbnail?: Blob | false } = {},
): Promise<number> {
  const json = toPlotJSON(plot as PlotSpec, opts.params, opts.t);
  let thumbnail: Blob | undefined;
  if (opts.thumbnail instanceof Blob) thumbnail = opts.thumbnail;
  else if (opts.thumbnail !== false)
    thumbnail = await exportPlot(json, {
      width: 320,
      height: 200,
      format: "png",
      scale: 1,
      title: false,
    }).catch(() => undefined);
  const params = Object.fromEntries((json.params ?? []).map((p) => [p.id, p.value]));
  return plotDb.plots.add({
    specId: json.id,
    title: json.title,
    json,
    params,
    provenance: json.provenance,
    source: json.source,
    createdAt: Date.now(),
    thumbnail,
  } as SavedPlot);
}

export async function listPlots(): Promise<SavedPlot[]> {
  return plotDb.plots.orderBy("createdAt").reverse().toArray();
}

export async function getPlot(id: number): Promise<SavedPlot | undefined> {
  const p = await plotDb.plots.get(id);
  return p && { ...p, json: revivePlotJSON(p.json) };
}

export function deletePlot(id: number) {
  return plotDb.plots.delete(id);
}

export function useSavedPlots(): SavedPlot[] | undefined {
  return useLiveQuery(() => listPlots(), []);
}
