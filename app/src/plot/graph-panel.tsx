// The "Graph" section every plot shows first: resolution, axis ranges and scales, playback,
// colormap and color range. Shared by PlotView's own panel and the workspace inspector.
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Play, RotateCcw, Square } from "@/components/icons";
import { cn } from "@/lib/utils";
import { COLORMAPS, cssColor, sampleColormap } from "./colormap";
import type { Param, PlotSpec } from "./contract";
import type { AxisKey, Extent, Scales } from "./data";
import { OptionPicker } from "./option-picker";
import { type Range, stepPlot, usePlaying, usePlotPrefs } from "./prefs";
import { formatNumber } from "./scale";
import { Section } from "./section";
import { isGrid } from "./style";

/** The reserved resolution param (`RESOLUTION` in research/plot-def.ts). */
export const DETAIL = "detail";
export const isDetail = (p: Param) => p.id === DETAIL;

const SPEED_MIN = 0.1;
const SPEED_MAX = 8;

/** Min and max as number inputs that commit on Enter or blur; empty both to follow the data. */
function RangeInputs({
  value,
  placeholder,
  label,
  onCommit,
}: {
  value?: Range;
  placeholder: [string, string];
  label: string;
  onCommit: (r: Range | undefined) => void;
}) {
  const [lo, setLo] = useState(value ? String(value[0]) : "");
  const [hi, setHi] = useState(value ? String(value[1]) : "");
  useEffect(() => {
    setLo(value ? String(value[0]) : "");
    setHi(value ? String(value[1]) : "");
  }, [value]);
  const commit = () => {
    if (lo.trim() === "" && hi.trim() === "") return onCommit(undefined);
    const a = lo.trim() === "" ? Number(placeholder[0]) : Number(lo);
    const b = hi.trim() === "" ? Number(placeholder[1]) : Number(hi);
    if (Number.isFinite(a) && Number.isFinite(b) && a !== b) onCommit([a, b]);
  };
  const cls =
    "h-6 min-w-0 flex-1 rounded-md border border-line bg-surface px-1.5 text-right font-mono text-[11px] text-ink tabular-nums placeholder:text-ink-muted/60 focus-visible:outline-2 focus-visible:outline-accent";
  const key = (e: React.KeyboardEvent<HTMLInputElement>) => e.key === "Enter" && e.currentTarget.blur();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <input
        aria-label={`${label} min`}
        inputMode="decimal"
        value={lo}
        placeholder={placeholder[0]}
        onChange={(e) => setLo(e.target.value)}
        onBlur={commit}
        onKeyDown={key}
        className={cls}
      />
      <span className="text-[10px] text-ink-muted">to</span>
      <input
        aria-label={`${label} max`}
        inputMode="decimal"
        value={hi}
        placeholder={placeholder[1]}
        onChange={(e) => setHi(e.target.value)}
        onBlur={commit}
        onKeyDown={key}
        className={cls}
      />
    </div>
  );
}

const small = (v: number) => formatNumber(Number(v.toPrecision(4)));

export function GraphSection({
  spec,
  panel,
  params,
  onParam,
  scales,
  onScale,
  extent,
  axisColor,
  colormap,
  onColormap,
  clock,
  onResetTime,
}: {
  spec: PlotSpec;
  panel?: boolean;
  params: Record<string, number>;
  onParam: (id: string, v: number) => void;
  scales: Scales;
  onScale: (k: AxisKey, s: "linear" | "log") => void;
  /** What is drawn now, in each axis' working space (log10 on log axes): the range placeholders. */
  extent?: Extent;
  axisColor?: Partial<Record<AxisKey, string>>;
  colormap?: string;
  onColormap: (c: string | undefined) => void;
  /** The time readout, when the panel can see the clock. */
  clock?: React.ReactNode;
  onResetTime?: () => void;
}) {
  const { prefs, patch } = usePlotPrefs(spec.id);
  const playing = usePlaying((s) => s.on[spec.id]) ?? !!spec.animate;
  const setPlaying = usePlaying((s) => s.set);
  const detail = spec.params?.find(isDetail);
  const grids = spec.series.some(isGrid) || !!spec.build;
  const colored = spec.series.some(
    (s) => isGrid(s) || ("c" in s && s.c) || (s.kind === "vectors" && s.colorBy),
  );
  const axes = (["x", "y", "z"] as AxisKey[]).filter((k) => spec.axes[k] && (k !== "z" || spec.dims === 3));
  const speed = prefs.speed ?? 1;
  const pad = panel ? "px-2.5" : "";
  const shown = (k: AxisKey, v: number) => ((scales[k] ?? spec.axes[k]?.scale) === "log" ? 10 ** v : v);
  const changed = !!(prefs.range && Object.keys(prefs.range).length) || !!prefs.cRange || !!prefs.smooth;

  return (
    <Section
      id="graph"
      title="Graph"
      panel={panel}
      onReset={
        changed || speed !== 1
          ? () => patch({ range: undefined, cRange: undefined, smooth: undefined, speed: undefined })
          : undefined
      }
    >
      <div className={cn("flex flex-col gap-2 text-xs", pad)} data-graph-section>
        {detail ? (
          <div className="flex flex-col gap-1">
            <span className="text-ink-muted">Resolution (samples of his function)</span>
            <OptionPicker
              p={detail}
              value={params[detail.id] ?? detail.value}
              onChange={(v) => onParam(detail.id, v)}
            />
          </div>
        ) : grids ? (
          <label
            className="flex cursor-pointer items-center gap-2"
            title="Display only: the samples are unchanged"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-ink">Smooth between samples</span>
              <span className="text-[10px] leading-tight text-ink-muted">
                Interpolates the drawn colors; no new values are computed.
              </span>
            </span>
            <input
              type="checkbox"
              checked={!!prefs.smooth}
              onChange={(e) => patch({ smooth: e.target.checked || undefined })}
              className="accent-[var(--accent)]"
            />
          </label>
        ) : null}

        <div className="flex flex-col gap-1.5">
          {axes.map((k) => {
            const a = spec.axes[k]!;
            const sc = scales[k] ?? a.scale ?? "linear";
            const e = extent?.[k];
            const ph: [string, string] = e ? [small(shown(k, e[0])), small(shown(k, e[1]))] : ["min", "max"];
            const r = prefs.range?.[k];
            return (
              <div key={k} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="w-3 font-mono text-ink-muted uppercase">{k}</span>
                  <span className="min-w-0 flex-1 break-words font-medium" style={{ color: axisColor?.[k] }}>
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
                <div className="flex items-center gap-1 pl-5">
                  <RangeInputs
                    label={`${k} range`}
                    value={r}
                    placeholder={ph}
                    onCommit={(v) => patch({ range: { ...prefs.range, [k]: v } })}
                  />
                  <button
                    type="button"
                    title={`Follow the data on ${k}`}
                    aria-label={`Reset ${k} range`}
                    disabled={!r}
                    onClick={() => patch({ range: { ...prefs.range, [k]: undefined } })}
                    className="grid size-6 shrink-0 place-items-center rounded text-ink-muted hover:bg-ink/10 hover:text-ink disabled:opacity-30 [&_svg]:size-3"
                  >
                    <RotateCcw />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {spec.animate && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                title={playing ? "Pause (space)" : "Play (space)"}
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => setPlaying(spec.id, !playing)}
                className="grid size-7 place-items-center rounded-md bg-surface-sunken text-ink hover:bg-ink/10 [&_svg]:size-3.5"
              >
                {playing ? <Square /> : <Play />}
              </button>
              <button
                type="button"
                title="One frame back"
                aria-label="Step back"
                onClick={() => stepPlot(spec.id, -1)}
                className="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-ink/10 [&_svg]:size-3.5"
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                title="One frame forward"
                aria-label="Step forward"
                onClick={() => stepPlot(spec.id, 1)}
                className="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-ink/10 [&_svg]:size-3.5"
              >
                <ChevronRight />
              </button>
              {onResetTime && (
                <button
                  type="button"
                  title="Back to t = 0"
                  aria-label="Back to t = 0"
                  onClick={onResetTime}
                  className="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-ink/10 [&_svg]:size-3.5"
                >
                  <RotateCcw />
                </button>
              )}
              <span className="ml-auto">{clock}</span>
            </div>
            <label className="flex flex-col gap-1">
              <span className="flex items-baseline">
                <span className="flex-1 text-ink">Speed</span>
                <span className="font-mono text-[11px] text-ink tabular-nums">{small(speed)}×</span>
              </span>
              <input
                type="range"
                aria-label="Speed"
                min={Math.log(SPEED_MIN)}
                max={Math.log(SPEED_MAX)}
                step={0.01}
                value={Math.log(speed)}
                onChange={(e) => {
                  const v = Math.exp(Number(e.target.value));
                  // Snap near 1× so the normal speed is easy to land on.
                  patch({ speed: Math.abs(v - 1) < 0.04 ? undefined : Number(v.toPrecision(2)) });
                }}
                className="h-1.5 w-full cursor-pointer"
                style={{ accentColor: "var(--accent)" }}
              />
            </label>
          </div>
        )}

        {colored && (
          <div className="flex flex-col gap-1">
            <span className="text-ink-muted">Colormap</span>
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                aria-pressed={!colormap}
                onClick={() => onColormap(undefined)}
                className="rounded-md border border-line bg-surface px-1 py-0.5 text-[11px] text-ink hover:bg-surface-sunken aria-pressed:border-accent aria-pressed:text-accent"
              >
                Plot's own
              </button>
              {Object.keys(COLORMAPS).map((name) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-label={`Colormap ${name}`}
                  aria-pressed={colormap === name}
                  onClick={() => onColormap(name)}
                  className={cn(
                    "h-6 rounded-md border",
                    colormap === name ? "border-accent ring-1 ring-accent" : "border-line",
                  )}
                  style={{
                    background: `linear-gradient(90deg,${[0, 0.25, 0.5, 0.75, 1]
                      .map((t) => cssColor(sampleColormap(name, t)))
                      .join(",")})`,
                  }}
                />
              ))}
            </div>
            <span className="text-ink-muted">Color range</span>
            <div className="flex items-center gap-1">
              <RangeInputs
                label="Color range"
                value={prefs.cRange}
                placeholder={["auto", "auto"]}
                onCommit={(v) => patch({ cRange: v })}
              />
              <button
                type="button"
                title="Color range from the data"
                aria-label="Reset color range"
                disabled={!prefs.cRange}
                onClick={() => patch({ cRange: undefined })}
                className="grid size-6 shrink-0 place-items-center rounded text-ink-muted hover:bg-ink/10 hover:text-ink disabled:opacity-30 [&_svg]:size-3"
              >
                <RotateCcw />
              </button>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
