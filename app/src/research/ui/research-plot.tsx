import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { PlotView } from "@/plot";
import type { PlotSpec } from "@/plot/contract";
import { makeSpec, type PlotDef } from "../plots";
import { symbolColors } from "../registry";
import { SourceLink } from "./source-link";
import { labGet, useResearch } from "./use-research";

/** One of his models, plotted live. Heavy ones (crystal solves) wait for a click. */
export function ResearchPlot({ def, height = 380 }: { def: PlotDef; height?: number }) {
  // Drawn only while near the viewport: a topic can hold many 3D plots, and each one is a GPU context.
  const card = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = card.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const { ready, error } = useResearch(def);
  const [go, setGo] = useState(!def.heavy);
  const [{ spec, failed }, setResult] = useState<{ spec: PlotSpec | null; failed: string | null }>({
    spec: null,
    failed: null,
  });
  useEffect(() => {
    if (!ready || !go) return;
    // Let the spinner paint before his heavier solves run on this thread.
    const id = setTimeout(() => {
      try {
        setResult({ spec: makeSpec(def, labGet), failed: null });
      } catch (e) {
        setResult({ spec: null, failed: (e as Error).message });
      }
    }, 16);
    return () => clearTimeout(id);
  }, [ready, go, def]);

  return (
    <Card ref={card} className="overflow-hidden p-0" data-plot={def.id}>
      <div className="px-4 pt-3 text-sm font-semibold text-ink">{def.title}</div>
      <div className="px-2 py-2">
        {error || failed ? (
          <p className="px-2 text-sm text-bad">{error ?? failed}</p>
        ) : spec && !near ? (
          <div style={{ height }} />
        ) : spec ? (
          <PlotView spec={spec} colors={symbolColors} height={height} outliner={spec.series.length > 1} />
        ) : !go ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 text-sm text-ink-muted">
            <p className="font-semibold text-ink">{def.title}</p>
            <p>This one runs his full solver several times (a few seconds).</p>
            <Button variant="secondary" onClick={() => setGo(true)}>
              Compute
            </Button>
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center">
            <Spinner />
          </div>
        )}
      </div>
      <div className="space-y-0.5 border-t border-line px-4 py-2 text-xs text-ink-muted">
        <p>
          <span className="font-mono">{def.calls}</span>
        </p>
        <p>
          Source: <SourceLink source={def.source} />
          {def.note ? <> · {def.note}</> : null}
        </p>
        <p>
          <a href={`/plot?id=${encodeURIComponent(def.id)}`} className="text-accent hover:underline">
            Open in Plot workspace
          </a>
        </p>
      </div>
    </Card>
  );
}
