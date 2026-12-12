// One symbol key for the whole app: the color a variable has in a formula is the color it has in
// the variable key, in the code view and in every plot series that draws it (the widget-code-to-math
// scheme). Colors are a map coloring: symbols that meet in one formula, one plot or one code line
// never share a color; symbols that never meet may reuse one. 8 colors, greedy in importance order.

export const PALETTE = [
  "#1D9E75",
  "#D85A30",
  "#378ADD",
  "#D4537E",
  "#BA7517",
  "#639922",
  "#7F77DD",
  "#E24B4A",
] as const;
export const GREY = "#888780"; // operators (+ − = ≤ min Σ), unassigned symbols
export const BAD = "#E24B4A"; // overflow, instability, out of range: never a symbol's meaning

export type SymbolId = string;

export interface SourceRef {
  /** Path relative to the repo root, e.g. "lab/temporal-sources.js". */
  file: string;
  lines?: [number, number];
}

export interface SymbolDef {
  id: SymbolId;
  /** KaTeX for the bare symbol, e.g. "\\mu_0" or "B_i". */
  tex: string;
  meaning: string;
  unit?: string;
  /** Exact code spellings that are this symbol, colored in place in code views. */
  code?: string[];
  source?: SourceRef;
}

export interface Formula {
  id: string;
  title: string;
  /** KaTeX where every symbol occurrence is wrapped \sym{<SymbolId>}{<tex>}. */
  tex: string;
  symbols: SymbolId[];
  source: SourceRef;
  /** "austin" = transcribed verbatim from his files; "agent" = created by the math agent, never mixed. */
  origin: "austin" | "agent";
  note?: string;
}

/** Greedy map coloring. `groups` are sets of symbols that meet (a formula, a plot, a code line). */
export function assignColors(order: SymbolId[], groups: SymbolId[][]): Record<SymbolId, string> {
  const meets = new Map<SymbolId, Set<SymbolId>>();
  for (const g of groups)
    for (const a of g)
      for (const b of g) {
        if (a === b) continue;
        if (!meets.has(a)) meets.set(a, new Set());
        meets.get(a)?.add(b);
      }
  const out: Record<SymbolId, number> = {};
  for (const s of order) {
    const used = new Set([...(meets.get(s) ?? [])].map((n) => out[n]).filter((c) => c !== undefined));
    let c = 0;
    while (used.has(c) && c < PALETTE.length) c++;
    out[s] =
      c < PALETTE.length
        ? c
        : ([...Array(PALETTE.length).keys()].sort(
            (a, b) =>
              [...(meets.get(s) ?? [])].filter((n) => out[n] === a).length -
              [...(meets.get(s) ?? [])].filter((n) => out[n] === b).length,
          )[0] ?? 0);
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, PALETTE[v] ?? GREY]));
}
