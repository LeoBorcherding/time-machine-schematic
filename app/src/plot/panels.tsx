import { Eye, Play, RotateCcw, Square } from "@/components/icons";
import { cn } from "@/lib/utils";
import { GREY, type SymbolDef } from "@/symbols/contract";
import { useSymbolHover } from "@/symbols/hover";
import { Tex } from "@/symbols/tex";
import { cssColor, sampleColormap } from "./colormap";
import type { Param, PlotSpec, Series } from "./contract";
import type { AxisKey, Scales } from "./data";
import { LookSections } from "./look-panel";
import type { PlotModel } from "./model";
import { OptionPicker } from "./option-picker";
import { paramLabel, paramOptions } from "./options";
import { formatNumber } from "./scale";
import { Section } from "./section";
import { isGrid } from "./style";

const KIND: Record<Series["kind"], string> = {
  line: "line",
  points: "pts",
  surface: "surf",
  heatmap: "heat",
  vectors: "vec",
  mesh: "mesh",
  hline: "level",
};

export function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2.5 pt-2.5 pb-1 text-[10px] font-semibold tracking-wider text-ink-muted uppercase">
      {children}
    </div>
  );
}

function Chip({ s, color }: { s: Series; color: string }) {
  if (isGrid(s)) {
    const cm = "colormap" in s ? s.colormap : undefined;
    const g = [0, 0.33, 0.66, 1].map((t) => cssColor(sampleColormap(cm, t))).join(",");
    return (
      <span
        className="size-3 shrink-0 rounded-[3px]"
        style={{ background: `linear-gradient(135deg,${g})` }}
      />
    );
  }
  return <span className="size-3 shrink-0 rounded-[3px]" style={{ background: color }} />;
}

/** Blender-style outliner: one row per series with its color chip, visibility and solo. */
export function Outliner({
  model,
  hidden,
  solo,
  hovered,
  onToggle,
  onSolo,
  onHover,
}: {
  model: PlotModel;
  hidden: Set<number>;
  solo: number | null;
  hovered: number | null;
  onToggle: (i: number) => void;
  onSolo: (i: number) => void;
  onHover: (i: number | null) => void;
}) {
  const setSym = useSymbolHover((s) => s.set);
  return (
    <div className="flex h-full w-48 shrink-0 flex-col overflow-y-auto border-r border-line bg-surface/60 text-xs">
      <PanelTitle>Outliner</PanelTitle>
      <ul className="flex flex-col pb-2">
        {model.series.map((s, i) => {
          const off = hidden.has(i);
          const sym = "sym" in s ? s.sym : undefined;
          return (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: series are positional
              key={i}
              onMouseEnter={() => {
                onHover(i);
                if (sym) setSym(sym);
              }}
              onMouseLeave={() => {
                onHover(null);
                setSym(null);
              }}
              className={cn(
                "group flex h-7 items-center gap-2 px-2.5",
                hovered === i && "bg-surface-sunken",
                solo === i && "bg-accent/10",
              )}
            >
              <Chip s={s} color={model.seriesColor[i] ?? GREY} />
              <span
                className={cn("min-w-0 flex-1 truncate", off ? "text-ink-muted line-through" : "text-ink")}
                title={s.label}
              >
                {s.label}
              </span>
              <span className="font-mono text-[9px] text-ink-muted opacity-0 group-hover:opacity-100">
                {KIND[s.kind]}
              </span>
              <button
                type="button"
                title={solo === i ? "Unsolo" : "Solo"}
                onClick={() => onSolo(i)}
                className={cn(
                  "grid size-5 place-items-center rounded text-[10px] font-bold",
                  solo === i
                    ? "bg-accent text-accent-ink"
                    : "text-ink-muted opacity-0 group-hover:opacity-100 hover:bg-ink/10",
                )}
              >
                S
              </button>
              <button
                type="button"
                title={off ? "Show" : "Hide"}
                onClick={() => onToggle(i)}
                className={cn(
                  "grid size-5 place-items-center rounded hover:bg-ink/10 [&_svg]:size-3.5",
                  off ? "text-ink-muted/50" : "text-ink-muted",
                )}
              >
                <Eye />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ParamRow({
  p,
  value,
  color,
  sym,
  colors,
  onChange,
}: {
  p: Param;
  value: number;
  color?: string;
  sym?: SymbolDef;
  colors: Record<string, string>;
  onChange: (v: number) => void;
}) {
  const setSym = useSymbolHover((s) => s.set);
  const step = p.step ?? (p.max - p.min) / 200;
  if (paramOptions(p))
    return (
      <div className="flex flex-col gap-1 px-2.5 py-1.5">
        <span className="text-xs break-words text-ink-muted">{paramLabel(p)}</span>
        <OptionPicker p={p} value={value} onChange={onChange} />
      </div>
    );
  return (
    <label
      className="flex flex-col gap-1 px-2.5 py-1.5"
      onMouseEnter={() => p.sym && setSym(p.sym)}
      onMouseLeave={() => p.sym && setSym(null)}
    >
      <span className="flex items-baseline gap-1.5 text-xs">
        {sym ? <Tex tex={`\\sym{${sym.id}}{${sym.tex}}`} colors={colors} /> : null}
        <span className={cn("min-w-0 flex-1 break-words", sym ? "text-ink-muted" : "text-ink")}>
          {p.label}
        </span>
        <span className="font-mono text-[11px] text-ink tabular-nums">{formatNumber(value, step)}</span>
      </span>
      <input
        type="range"
        min={p.min}
        max={p.max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer"
        style={{ accentColor: color ?? "var(--accent)" }}
      />
    </label>
  );
}

/** The N panel: sliders from `spec.params`, play/pause when animated, axis scales, provenance. */
export function Properties({
  spec,
  model,
  params,
  onParam,
  onResetParams,
  clock,
  playing,
  onPlay,
  onResetTime,
  speed,
  onSpeed,
  scales,
  onScale,
}: {
  spec: PlotSpec;
  model: PlotModel;
  params: Record<string, number>;
  onParam: (id: string, v: number) => void;
  onResetParams: () => void;
  /** The time readout; it ticks on its own so the panel doesn't re-render every frame. */
  clock?: React.ReactNode;
  playing: boolean;
  onPlay: () => void;
  onResetTime: () => void;
  speed: number;
  onSpeed: (s: number) => void;
  scales: Scales;
  onScale: (k: AxisKey, s: "linear" | "log") => void;
}) {
  const symById = new Map((spec.symbols ?? []).map((s) => [s.id, s]));
  const axes = (["x", "y", "z"] as AxisKey[]).filter((k) => spec.axes[k] && (k !== "z" || spec.dims === 3));
  return (
    <div className="flex h-full w-60 shrink-0 flex-col overflow-y-auto border-l border-line bg-surface/60">
      {spec.params?.length ? (
        <Section id="parameters" title="Parameters" always panel onReset={onResetParams}>
          {spec.params.map((p) => (
            <ParamRow
              key={p.id}
              p={p}
              value={params[p.id] ?? p.value}
              color={p.sym ? model.symbolColors[p.sym] : undefined}
              sym={p.sym ? symById.get(p.sym) : undefined}
              colors={model.symbolColors}
              onChange={(v) => onParam(p.id, v)}
            />
          ))}
        </Section>
      ) : null}
      {spec.animate && (
        <Section id="animation" title="Animation" panel>
          <div className="flex items-center gap-1.5 px-2.5 pb-1.5">
            <button
              type="button"
              onClick={onPlay}
              title={playing ? "Pause (space)" : "Play (space)"}
              className="grid size-7 place-items-center rounded-md bg-surface-sunken text-ink hover:bg-ink/10 [&_svg]:size-3.5"
            >
              {playing ? <Square /> : <Play />}
            </button>
            <button
              type="button"
              onClick={onResetTime}
              title="Back to t = 0"
              className="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-ink/10 [&_svg]:size-3.5"
            >
              <RotateCcw />
            </button>
            {clock}
            <select
              value={speed}
              aria-label="Speed"
              onChange={(e) => onSpeed(Number(e.target.value))}
              className="ml-auto rounded bg-surface-sunken px-1 py-0.5 text-[11px] text-ink"
            >
              {[0.25, 0.5, 1, 2, 4].map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
          </div>
        </Section>
      )}
      <Section id="view" title="View" panel>
        <div className="flex flex-col gap-1 px-2.5">
          {axes.map((k) => {
            const a = spec.axes[k]!;
            const sc = scales[k] ?? a.scale ?? "linear";
            return (
              <div key={k} className="flex items-center gap-2 text-xs">
                <span className="w-3 font-mono text-ink-muted uppercase">{k}</span>
                <span
                  className="min-w-0 flex-1 break-words font-medium"
                  style={{ color: model.axisColor[k] }}
                >
                  {a.label}
                </span>
                <div className="flex rounded-md bg-surface-sunken p-0.5 text-[10px]">
                  {(["linear", "log"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-label={`${k} axis ${s}`}
                      aria-pressed={sc === s}
                      onClick={() => onScale(k, s)}
                      className={cn(
                        "rounded px-1.5 py-0.5",
                        sc === s ? "bg-surface-raised text-ink shadow-sm" : "text-ink-muted hover:text-ink",
                      )}
                    >
                      {s === "linear" ? "lin" : "log"}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Section>
      <LookSections spec={spec} panel />
      {(spec.provenance || spec.byUser || spec.source || spec.note) && (
        <Section id="source" title="Source" panel>
          <div className="flex flex-col gap-1 px-2.5 pb-1 text-[11px] text-ink-muted">
            {(spec.provenance || spec.byUser) && <ProvenanceBadge p={spec.provenance ?? "user"} />}
            {spec.source && (
              <span className="font-mono break-all">
                {spec.source.file}
                {spec.source.lines ? `:${spec.source.lines[0]}-${spec.source.lines[1]}` : ""}
              </span>
            )}
            {spec.note && <span>{spec.note}</span>}
          </div>
        </Section>
      )}
    </div>
  );
}

const PROV: Record<NonNullable<PlotSpec["provenance"]>, [string, string]> = {
  "computed-from-austins-model": ["computed from Austin's model", "#378ADD"],
  measured: ["measured", "#1D9E75"],
  "agent-generated": ["agent-generated", "#BA7517"],
};
const USER: [string, string] = ["your formula, not Austin's", "#C2477A"];

export function ProvenanceBadge({ p }: { p: NonNullable<PlotSpec["provenance"]> | "user" }) {
  const [label, c] = p === "user" ? USER : PROV[p];
  return (
    <span
      className="inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-medium whitespace-nowrap"
      style={{ color: c, background: `${c}1a` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: c }} />
      {label}
    </span>
  );
}
