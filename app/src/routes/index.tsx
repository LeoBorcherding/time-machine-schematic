import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { appConfig } from "@/app.config";
import { Page } from "@/components/app-shell";
import { BackendBadge } from "@/components/backend-badge";
import {
  Bot,
  Brain,
  FileCode,
  Gauge,
  ImageIcon,
  type LucideIcon,
  MessageSquare,
  Pin,
} from "@/components/icons";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, useBackend } from "@/lib/backend";
import { formatBytes } from "@/lib/utils";
import { useSavedPlots } from "@/plot";
import { KindBadge, Thumb } from "@/plot/workspace/library-pane";
import { useRecentPlots } from "@/plot/workspace/recent";
import { formatPinned } from "@/plot/workspace/url";
import { useLibrary } from "@/plot/workspace/use-library";
import { formulas, groups, plotDefs, symbols, topics } from "@/research/registry";

export const Route = createFileRoute("/")({ component: Home });

interface SystemInfo {
  python: string;
  platform: string;
  machine: string;
  cpu_count: number;
  memory_total: number | null;
  version: string;
}

const tile =
  "flex items-center gap-3 rounded-card border border-line bg-surface-raised px-3 py-2.5 text-left hover:border-accent/60 hover:bg-surface-sunken [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-accent";

function Action({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <>
      <Icon />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{title}</span>
        <span className="truncate text-xs text-ink-muted">{hint}</span>
      </span>
    </>
  );
}

/** The dashboard: jump back into a plot, walk the topic tree, or start something. */
function Home() {
  const status = useBackend((s) => s.status);
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const { entries, agent } = useLibrary();
  const recent = useRecentPlots();
  const saved = useSavedPlots();

  useEffect(() => {
    if (status.state !== "ready") return;
    api<SystemInfo>("/api/system").then(setInfo, () => setInfo(null));
  }, [status]);

  const byKey = useMemo(() => new Map(entries.map((e) => [e.key, e])), [entries]);
  const recents = recent.map((k) => byKey.get(k)).filter((e) => !!e);
  // Nothing opened yet: one plot from each of the first topic groups, so there is somewhere to start.
  const starters = useMemo(() => {
    const seen = new Set<string>();
    return entries.filter(
      (e) => e.kind === "research" && !e.heavy && !seen.has(e.group) && seen.add(e.group),
    );
  }, [entries]);
  const shown = (recents.length ? recents : starters).slice(0, 8);
  const compare = formatPinned(shown.slice(0, 2).map((e) => e.key));

  return (
    <Page wide title={appConfig.name} description={appConfig.tagline} actions={<BackendBadge />}>
      {status.state === "failed" && <p className="text-sm text-bad">{status.message}</p>}

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline gap-3">
          <h2 className="text-sm font-semibold">{recents.length ? "Jump back in" : "Start with a plot"}</h2>
          <Link to="/plot" className="text-xs text-accent hover:underline">
            Open the Plot workspace
          </Link>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((e) => (
            <li key={e.key}>
              <Link
                to="/plot"
                search={{ id: e.key }}
                className="flex flex-col overflow-hidden rounded-card border border-line bg-surface-raised hover:border-accent/60"
              >
                <Thumb
                  entry={e}
                  agent={agent}
                  className="aspect-[16/10] w-full rounded-none border-0 border-b"
                />
                <span className="flex flex-col gap-0.5 px-3 py-2">
                  <span className="truncate text-sm font-medium">{e.title}</span>
                  <span className="flex items-center gap-2 text-[11px] text-ink-muted">
                    <KindBadge kind={e.kind} />
                    <span className="truncate">{e.topicTitle ?? `${e.dims}D`}</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">Quick actions</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Link to="/plot" className={tile}>
            <Action
              icon={Gauge}
              title="Plot workspace"
              hint={`${entries.length} plots, sliders, formulas, export`}
            />
          </Link>
          <Link to="/plot" search={{ cmp: compare, id: shown[0]?.key }} className={tile}>
            <Action icon={Pin} title="Compare plots" hint="2 to 4 side by side, or overlaid" />
          </Link>
          <Link to="/gallery" className={tile}>
            <Action
              icon={ImageIcon}
              title="Gallery"
              hint={`${saved?.length ?? 0} saved plots, and your exports`}
            />
          </Link>
          <Link to="/research" className={tile}>
            <Action icon={Brain} title="Temporal research" hint="Austin's text, GIFs and formulas by topic" />
          </Link>
          <Link to="/chat" className={tile}>
            <Action
              icon={MessageSquare}
              title="Ask the agent"
              hint="Chat about the research; it can make plots"
            />
          </Link>
          <Link to="/latex" className={tile}>
            <Action icon={FileCode} title="Write a LaTeX paper" hint="Insert saved plots as figures" />
          </Link>
          <Link to="/agent" className={tile}>
            <Action
              icon={Bot}
              title="Agent entities"
              hint={`${agent.length} agent plots, formulas it derived`}
            />
          </Link>
        </div>
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Topic tree</CardTitle>
            <CardDescription>
              Austin's research by topic. A topic opens his text and formulas; the plot count opens its live
              plots in the workspace.
            </CardDescription>
          </div>
          <Link to="/research" className="shrink-0 text-sm text-accent hover:underline">
            Topic map
          </Link>
        </CardHeader>
        <CardBody className="grid gap-x-8 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => {
            const ts = topics.filter((t) => t.group === g.id);
            const n = entries.filter((e) => e.group === g.id).length;
            return (
              <div key={g.id} className="flex min-w-0 flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <h3 className="min-w-0 flex-1 truncate text-sm font-medium" title={g.title}>
                    {g.title}
                  </h3>
                  {n > 0 && (
                    <Link
                      to="/plot"
                      search={{ g: g.id }}
                      className="shrink-0 text-xs text-accent hover:underline"
                    >
                      {n} plot{n > 1 ? "s" : ""}
                    </Link>
                  )}
                </div>
                <ul className="flex flex-col border-l border-line pl-3 text-sm">
                  {ts.map((t) => (
                    <li key={t.id} className="flex items-baseline gap-2">
                      <Link
                        to="/research/$topic"
                        params={{ topic: t.id }}
                        className="min-w-0 truncate text-ink-muted hover:text-accent"
                      >
                        {t.title}
                      </Link>
                      {t.plots.length > 0 && (
                        <span className="shrink-0 text-[11px] text-ink-muted/70 tabular-nums">
                          {t.plots.length}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </CardBody>
      </Card>

      <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-8">
        <Stat label="Topics" value={topics.length} />
        <Stat label="Formulas" value={formulas.length} />
        <Stat label="Live plots" value={plotDefs.length} />
        <Stat label="Symbols" value={symbols.length} />
        <Stat label="Python" value={info?.python} />
        <Stat label="Platform" value={info && `${info.platform} ${info.machine}`} />
        <Stat label="CPU cores" value={info?.cpu_count} />
        <Stat label="Memory" value={info?.memory_total ? formatBytes(info.memory_total) : info && "n/a"} />
      </div>
    </Page>
  );
}

function Stat({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <Card className="p-3">
      <div className="text-xs text-ink-muted">{label}</div>
      <div className="mt-0.5 truncate font-mono text-base">{value ?? "–"}</div>
    </Card>
  );
}
