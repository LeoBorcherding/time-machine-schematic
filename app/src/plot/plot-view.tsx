import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Download, PanelLeft, PanelRight, Star } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  MenuItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { colorsFor } from "@/symbols/colors";
import type { SymbolId } from "@/symbols/contract";
import { useSymbolHover } from "@/symbols/hover";
import type { PlotSpec } from "./contract";
import { type AxisKey, defaultParams, type Extent, type Scales } from "./data";
import { downloadBlob, exportPlot } from "./export";
import { LIGHT, type Theme } from "./layout2d";
import { type PlotModel, plotModel } from "./model";
import { Outliner, Properties, ProvenanceBadge } from "./panels";
import { savePlot } from "./store";
import { appTheme } from "./theme";
import { type Nav, viewLabel } from "./three/nav";
import type { Backend } from "./three/scene";
import { View2D, type Window2D } from "./view2d";
import { View3D, type ViewportApi } from "./view3d";

const union = (a: Extent, b: Extent): Extent => ({
  x: [Math.min(a.x[0], b.x[0]), Math.max(a.x[1], b.x[1])],
  y: [Math.min(a.y[0], b.y[0]), Math.max(a.y[1], b.y[1])],
  z: [Math.min(a.z[0], b.z[0]), Math.max(a.z[1], b.z[1])],
});

/**
 * A navigable plot of any PlotSpec: 2D (pan, zoom, crosshair) or 3D (Blender navigation, gizmo),
 * with an outliner (T), a properties panel (N), live sliders from `spec.params`, export and save.
 */
export function PlotView({
  spec,
  height = 460,
  className,
  colors,
  outliner: outlinerDefault,
  properties: propertiesDefault,
  forceWebGL,
}: {
  spec: PlotSpec;
  height?: number | string;
  className?: string;
  /** Symbol colors from the surrounding card, so the plot matches its key. Defaults to the spec's own. */
  colors?: Record<SymbolId, string>;
  outliner?: boolean;
  properties?: boolean;
  forceWebGL?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [params, setParams] = useState(() => defaultParams(spec.params));
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(!!spec.animate);
  const [speed, setSpeed] = useState(1);
  const [hiddenSet, setHidden] = useState<Set<number>>(() => new Set());
  const [solo, setSolo] = useState<number | null>(null);
  const [scales, setScales] = useState<Scales>({});
  const [hoverLocal, setHoverLocal] = useState<number | null>(null);
  const [showOutliner, setShowOutliner] = useState(outlinerDefault ?? true);
  const [showProps, setShowProps] = useState(propertiesDefault ?? !!(spec.params?.length || spec.animate));
  const [theme, setTheme] = useState<Theme>(LIGHT);
  const [backend, setBackend] = useState<Backend | "failed" | null>(null);
  const [navText, setNavText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [maximized, setMaximized] = useState(false);
  const [h, setH] = useState<number | string>(() => {
    const saved = Number(localStorage.getItem(`tm-plot-h:${spec.id}`));
    return saved > 0 ? saved : height;
  });
  const navRef = useRef<Nav | null>(null);
  const windowRef = useRef<Window2D | null>(null);
  const api = useRef<ViewportApi>(null);
  const symHover = useSymbolHover((s) => s.id);
  const setSym = useSymbolHover((s) => s.set);

  // Narrow plots open with the outliner tucked away unless asked for.
  useLayoutEffect(() => {
    if (outlinerDefault == null && (root.current?.clientWidth ?? 1000) < 720) setShowOutliner(false);
    if (propertiesDefault == null && (root.current?.clientWidth ?? 1000) < 560) setShowProps(false);
  }, [outlinerDefault, propertiesDefault]);

  // Theme follows the app (light/dark, style).
  useEffect(() => {
    const read = () => setTheme(appTheme(root.current));
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme", "data-style"],
    });
    return () => mo.disconnect();
  }, []);

  // Animation clock
  useEffect(() => {
    if (!spec.animate || !playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setT((v) => v + ((now - last) / 1000) * speed);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spec.animate, playing, speed]);

  const hidden = useMemo(() => {
    if (solo == null) return hiddenSet;
    return new Set(
      Array.from({ length: 256 }, (_, i) => i)
        .filter((i) => i !== solo)
        .concat([...hiddenSet]),
    );
  }, [hiddenSet, solo]);

  const symbolColors = useMemo(() => colors ?? colorsFor(spec), [colors, spec]);

  // While animating, the extent only grows, so axes don't jump every frame.
  const ext = useRef<{ key: string; extent: Extent } | null>(null);
  const model: PlotModel = useMemo(() => {
    const m = plotModel(spec, { params, t, scales, hidden, symbolColors });
    const key = JSON.stringify([spec.id, params, scales, [...hidden]]);
    if (spec.animate && ext.current?.key === key) m.extent = union(ext.current.extent, m.extent);
    ext.current = { key, extent: m.extent };
    return m;
  }, [spec, params, t, scales, hidden, symbolColors]);

  const symHovered = useMemo(() => {
    if (!symHover) return null;
    const i = model.series.findIndex((s) => "sym" in s && s.sym === symHover);
    return i >= 0 ? i : null;
  }, [symHover, model.series]);
  const hovered = hoverLocal ?? symHovered;

  const doExport = async (format: "png" | "svg" | "pdf") => {
    setBusy(format);
    try {
      const r = root.current?.querySelector("[role=application]")?.getBoundingClientRect();
      const w = Math.round(Math.max(480, r?.width ?? 800));
      const h = Math.round(Math.max(320, r?.height ?? 500));
      const blob = await exportPlot(spec, {
        width: w,
        height: h,
        format,
        params,
        t,
        scales,
        hidden,
        nav: navRef.current ?? undefined,
        window: windowRef.current ?? undefined,
        forceWebGL,
      });
      await downloadBlob(blob, `${spec.id}.${format}`);
    } catch (e) {
      console.error("export failed", e);
    } finally {
      setBusy(null);
    }
  };
  const doSave = async () => {
    setBusy("save");
    try {
      await savePlot(spec, { params, t });
    } finally {
      setBusy(null);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("input,select,textarea")) return;
    if ((e.ctrlKey || e.metaKey) && e.code === "Space") {
      e.preventDefault();
      setMaximized((v) => !v);
      return;
    }
    if (e.key === "Escape" && maximized) {
      e.preventDefault();
      setMaximized(false);
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "n" || e.key === "N") {
      e.preventDefault();
      setShowProps((v) => !v);
    } else if (e.key === "t" || e.key === "T") {
      e.preventDefault();
      setShowOutliner((v) => !v);
    } else if (e.code === "Space" && spec.animate) {
      e.preventDefault();
      setPlaying((v) => !v);
    }
  };

  const onNav = (n: Nav) => {
    const s = viewLabel(n);
    setNavText((p) => (p === s ? p : s));
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: panel shortcuts (N, T, space) for the plot
    <div
      ref={root}
      onKeyDown={onKeyDown}
      className={cn(
        "tm-plot @container relative flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-surface-raised",
        maximized && "fixed inset-0 z-50 rounded-none border-0",
        className,
      )}
      style={{ height: maximized ? "100vh" : h }}
    >
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-line px-1.5 text-xs">
        <HeaderButton active={showOutliner} title="Outliner (T)" onClick={() => setShowOutliner((v) => !v)}>
          <PanelLeft />
        </HeaderButton>
        <span className="min-w-0 truncate font-semibold text-ink">{spec.title}</span>
        {spec.provenance && <ProvenanceBadge p={spec.provenance} />}
        <span className="ml-auto" />
        {spec.dims === 3 && (
          <>
            <span className="hidden font-mono text-[10px] whitespace-nowrap text-ink-muted @xl:inline">
              {navText || "User Perspective"}
            </span>
            {backend && (
              <span
                className={cn(
                  "rounded px-1 py-px font-mono text-[9px]",
                  backend === "failed" ? "bg-bad/15 text-bad" : "bg-surface-sunken text-ink-muted",
                )}
                title="Renderer backend"
              >
                {backend === "failed" ? "no GPU" : backend}
              </span>
            )}
          </>
        )}
        <HeaderButton title="Frame all (. or Home)" onClick={() => api.current?.frameAll()}>
          <FrameIcon />
        </HeaderButton>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button type="button" title="Export" className={HB}>
                <Download />
              </button>
            }
          />
          <DropdownMenuContent align="end">
            {(["png", "svg", "pdf"] as const).map((f) => (
              <MenuItem key={f} onClick={() => void doExport(f)} disabled={busy != null}>
                Export {f.toUpperCase()}
                {spec.dims === 3 && f !== "png" ? (
                  <span className="ml-auto pl-4 text-[10px] opacity-60">vector labels</span>
                ) : null}
              </MenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <HeaderButton title="Save to plot library" onClick={() => void doSave()}>
          <Star />
        </HeaderButton>
        <HeaderButton
          active={maximized}
          title={maximized ? "Restore (Ctrl+Space or Esc)" : "Maximize (Ctrl+Space)"}
          onClick={() => setMaximized((v) => !v)}
        >
          {maximized ? <RestoreIcon /> : <MaximizeIcon />}
        </HeaderButton>
        <HeaderButton active={showProps} title="Properties (N)" onClick={() => setShowProps((v) => !v)}>
          <PanelRight />
        </HeaderButton>
      </div>
      <div className="relative flex min-h-0 flex-1">
        {showOutliner && (
          <Outliner
            model={model}
            hidden={hidden}
            solo={solo}
            hovered={hovered}
            onHover={setHoverLocal}
            onToggle={(i) =>
              setHidden((h) => {
                const n = new Set(h);
                if (n.has(i)) n.delete(i);
                else n.add(i);
                return n;
              })
            }
            onSolo={(i) => setSolo((s) => (s === i ? null : i))}
          />
        )}
        <div className="relative min-w-0 flex-1">
          {spec.dims === 3 ? (
            <View3D
              model={model}
              hidden={hidden}
              hovered={hovered}
              theme={theme}
              navRef={navRef}
              apiRef={api}
              onNav={onNav}
              onBackend={setBackend}
              forceWebGL={forceWebGL}
            />
          ) : (
            <View2D
              model={model}
              hidden={hidden}
              hovered={hovered}
              theme={theme}
              windowRef={windowRef}
              apiRef={api}
              onHoverSeries={(i) => {
                setHoverLocal(i);
                const s = i == null ? undefined : model.series[i];
                setSym(s && "sym" in s && s.sym ? s.sym : null);
              }}
            />
          )}
          {busy && (
            <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-surface-raised/90 px-2 py-0.5 text-[11px] text-ink-muted">
              {busy === "save" ? "Saving…" : `Exporting ${busy.toUpperCase()}…`}
            </div>
          )}
        </div>
        {showProps && (
          <Properties
            spec={spec}
            model={model}
            params={params}
            onParam={(id, v) => setParams((p) => ({ ...p, [id]: v }))}
            onResetParams={() => setParams(defaultParams(spec.params))}
            t={t}
            playing={playing}
            onPlay={() => setPlaying((v) => !v)}
            onResetTime={() => setT(0)}
            speed={speed}
            onSpeed={setSpeed}
            scales={scales}
            onScale={(k: AxisKey, s) => setScales((c) => ({ ...c, [k]: s }))}
          />
        )}
      </div>
      {!maximized && (
        <ResizeHandle
          onResize={(px) => setH(px)}
          onDone={(px) => localStorage.setItem(`tm-plot-h:${spec.id}`, String(px))}
          onReset={() => {
            localStorage.removeItem(`tm-plot-h:${spec.id}`);
            setH(height);
          }}
          root={root}
        />
      )}
    </div>
  );
}

const HB =
  "grid size-7 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-ink/8 hover:text-ink data-[active=true]:text-ink [&_svg]:size-4";
function HeaderButton({
  active,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      data-active={active}
      onClick={onClick}
      className={HB}
    >
      {children}
    </button>
  );
}
const FrameIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);

/** Drag the bottom edge to set the plot height; double-click resets it. */
function ResizeHandle({
  root,
  onResize,
  onDone,
  onReset,
}: {
  root: React.RefObject<HTMLDivElement | null>;
  onResize: (px: number) => void;
  onDone: (px: number) => void;
  onReset: () => void;
}) {
  const onPointerDown = (e: React.PointerEvent) => {
    const el = root.current;
    if (!el) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const top = el.getBoundingClientRect().top;
    let px = el.offsetHeight;
    const move = (ev: PointerEvent) => {
      px = Math.round(Math.min(Math.max(280, ev.clientY - top), window.innerHeight * 3));
      onResize(px);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      onDone(px);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: pointer-only resize grip, double-click resets
    <div
      title="Drag to resize, double-click to reset"
      onPointerDown={onPointerDown}
      onDoubleClick={onReset}
      className="group absolute inset-x-0 bottom-0 z-10 flex h-2.5 cursor-ns-resize items-end justify-center"
    >
      <span className="mb-0.5 h-1 w-10 rounded-full bg-ink/15 transition-colors group-hover:bg-ink/40" />
    </div>
  );
}

const MaximizeIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M9.5 2H14v4.5M6.5 14H2V9.5M14 2 9.5 6.5M2 14l4.5-4.5" />
  </svg>
);
const RestoreIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M14 6.5H9.5V2M2 9.5h4.5V14M9.5 6.5 14 2M6.5 9.5 2 14" />
  </svg>
);
