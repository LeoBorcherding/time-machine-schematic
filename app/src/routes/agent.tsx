import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  type AgentEntity,
  type AgentRunFull,
  type AgentRunSummary,
  getRun,
  listEntities,
  listPlots,
  listRuns,
  type PlotRecord,
  stopRun,
} from "@/agent/api";
import { AgentPlotCard } from "@/agent/plot-preview";
import { RichText } from "@/agent/rich-text";
import { Page } from "@/components/app-shell";
import { RotateCw, Square } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { Tab, Tabs, TabsList, TabsPanel } from "@/components/ui/tabs";
import { useBackend } from "@/lib/backend";

export const Route = createFileRoute("/agent")({ component: AgentPage });

const TONE = { running: "warn", done: "good", failed: "bad", cancelled: "neutral" } as const;
const when = (t: number) => new Date(t * 1000).toLocaleString();

function EntityCard({ e }: { e: AgentEntity }) {
  return (
    <div className="flex flex-col gap-2 rounded-surface border border-dashed bg-surface-raised p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-sm">{e.title}</span>
        <Badge tone="warn">Agent · {e.kind}</Badge>
        <span className="text-xs text-ink-muted">{when(e.created)}</span>
      </div>
      {e.tex && <code className="font-serif text-accent italic">{e.tex}</code>}
      <div className="text-sm">
        <RichText text={e.derivation} />
      </div>
      <div className="text-xs text-ink-muted">
        Builds on Austin's{" "}
        {e.builds_on.map((b, i) => (
          <span key={`${b.file}${b.lines?.join("-") ?? ""}`} className="font-mono">
            {i > 0 && ", "}
            {b.file}
            {b.lines?.length ? `:${Math.min(...b.lines)}-${Math.max(...b.lines)}` : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function RunRow({ run, onStop }: { run: AgentRunSummary; onStop: () => void }) {
  const [full, setFull] = useState<AgentRunFull | null>(null);
  return (
    <details
      className="rounded-surface border px-4 py-3"
      onToggle={(e) => {
        if ((e.target as HTMLDetailsElement).open && !full) void getRun(run.id).then(setFull);
      }}
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
        <Badge tone={TONE[run.state]}>{run.state}</Badge>
        <span className="min-w-0 flex-1 truncate">{run.prompt}</span>
        <span className="text-xs text-ink-muted">
          {run.num_turns ?? "–"} turns · {run.cost_usd != null ? `$${run.cost_usd.toFixed(3)}` : "–"} ·{" "}
          {when(run.created)}
        </span>
        {run.state === "running" && (
          <Button size="sm" variant="danger" onClick={onStop}>
            <Square /> Stop
          </Button>
        )}
      </summary>
      {full && (
        <div className="mt-3 flex flex-col gap-2 text-xs">
          {full.events
            .filter((e) => e.event === "tool" && e.data.status === "running")
            .map((e) => (
              <div key={String(e.data.id)} className="font-mono text-ink-muted">
                → {String(e.data.name)} {JSON.stringify(e.data.args).slice(0, 160)}
              </div>
            ))}
          {full.text && (
            <div className="mt-2 text-sm">
              <RichText text={full.text} />
            </div>
          )}
          {full.error && <p className="text-bad">{full.error}</p>}
        </div>
      )}
    </details>
  );
}

/** Everything the math agent made: plots, formulas and runs. None of it is Austin's. */
function AgentPage() {
  const ready = useBackend((s) => s.status.state === "ready");
  const [plots, setPlots] = useState<PlotRecord[]>([]);
  const [entities, setEntities] = useState<AgentEntity[]>([]);
  const [runs, setRuns] = useState<AgentRunSummary[]>([]);
  const load = () => {
    void listPlots().then(setPlots);
    void listEntities().then(setEntities);
    void listRuns().then(setRuns);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once when the backend is up
  useEffect(() => {
    if (ready) load();
  }, [ready]);

  return (
    <Page
      title="Agent entities"
      description="Plots, formulas and runs made by the Claude math agent."
      actions={
        <div className="flex gap-2">
          <Button variant="secondary" onClick={load}>
            <RotateCw /> Refresh
          </Button>
          <Link to="/chat">
            <Button>Open chat</Button>
          </Link>
        </div>
      }
    >
      <Callout tone="warn" title="Not Austin's work">
        Everything on this page was produced by the agent. It's stored in the app's data folder, tagged origin
        “agent”, and never written into Austin's files or mixed into his formulas. Plots marked “computed from
        Austin's model” got their numbers by running his lab code unmodified.
      </Callout>
      <Tabs defaultValue="plots">
        <TabsList>
          <Tab value="plots">Plots ({plots.length})</Tab>
          <Tab value="entities">Formulas & entities ({entities.length})</Tab>
          <Tab value="runs">Run history ({runs.length})</Tab>
        </TabsList>
        <TabsPanel value="plots" className="flex flex-col gap-4 pt-4">
          {plots.length ? (
            plots.map((p) => <AgentPlotCard key={p.id} record={p} />)
          ) : (
            <EmptyState title="No agent plots yet" />
          )}
        </TabsPanel>
        <TabsPanel value="entities" className="flex flex-col gap-4 pt-4">
          {entities.length ? (
            entities.map((e) => <EntityCard key={e.id} e={e} />)
          ) : (
            <EmptyState
              title="No agent formulas yet"
              description="Ask the agent to derive something in the chat."
            />
          )}
        </TabsPanel>
        <TabsPanel value="runs" className="flex flex-col gap-2 pt-4">
          {runs.length ? (
            runs.map((r) => <RunRow key={r.id} run={r} onStop={() => void stopRun(r.id).then(load)} />)
          ) : (
            <EmptyState title="No runs yet" />
          )}
        </TabsPanel>
      </Tabs>
    </Page>
  );
}
