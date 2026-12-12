import { createFileRoute, Link } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { plotDefById } from "@/research/plots";
import { formulaById, groups, symbolColors, symbols, topicById } from "@/research/registry";
import { FormulaCard } from "@/research/ui/formula-card";
import { ResearchPlot } from "@/research/ui/research-plot";
import { SectionView } from "@/research/ui/section-view";
import { SourceLink } from "@/research/ui/source-link";
import { visualByGif } from "@/research/visuals";
import { SymbolKey } from "@/symbols";
import { tmPage } from "@/tm/runtime";

export const Route = createFileRoute("/research/$topic")({ component: TopicPage });

function TopicPage() {
  const { topic: id } = Route.useParams();
  const t = topicById.get(id);
  if (!t)
    return (
      <Page title="Topic not found">
        <Link to="/research" className="text-accent hover:underline">
          Back to the topic map
        </Link>
      </Page>
    );
  const story = t.sections.filter((s) => s.page === "index.html");
  const paper = t.sections.filter((s) => s.page !== "index.html");
  const fs = t.formulas.map((f) => formulaById.get(f)).filter((f) => !!f);
  const defs = t.plots.map((p) => plotDefById.get(p)).filter((d) => !!d);
  const used = new Set([
    ...fs.flatMap((f) => f.symbols),
    ...defs.flatMap((d) => [d.axes.x.sym, d.axes.y.sym, ...(d.params ?? []).map((p) => p.sym)]),
  ]);
  // Plots that stand in for one of this topic's GIFs are drawn inline, where his figure was.
  const inline = new Set(story.length ? t.gifs.flatMap((g) => visualByGif.get(g)?.plots ?? []) : []);
  const more = defs.filter((d) => !inline.has(d.id));
  const key = symbols.filter((s) => used.has(s.id));
  const group = groups.find((g) => g.id === t.group);

  return (
    <Page
      title={t.title}
      description={
        <span className="text-xs">
          <Link to="/research" className="text-accent hover:underline">
            Temporal research
          </Link>{" "}
          / {group?.title}
          {t.toolkit && (
            <>
              {" "}
              ·{" "}
              <a
                href={tmPage("time_machine.html")}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                live in his toolkit, level {t.toolkit.join(", ")}
              </a>
            </>
          )}
        </span>
      }
    >
      {story.length > 0 && (
        <Card className="space-y-8 p-6">
          {story.map((s) => (
            <SectionView key={s.id} refs={s} />
          ))}
        </Card>
      )}

      {more.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
            {inline.size ? "More live models" : "Live models"}
          </h2>
          {more.map((d) => (
            <ResearchPlot key={d.id} def={d} />
          ))}
        </section>
      )}

      {(paper.length > 0 || fs.length > 0) && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">The math</h2>
          <Link
            to="/research/catalog"
            search={{ topic: t.id }}
            className="text-xs text-accent hover:underline"
          >
            Formulas, functions and methods
          </Link>
          {paper.length > 0 && (
            <Card className="space-y-6 p-6">
              {paper.map((s) => (
                <SectionView key={s.id} refs={s} />
              ))}
            </Card>
          )}
          {fs.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
              <div className="space-y-3">
                {fs.map((f) => (
                  <FormulaCard key={f.id} formula={f} />
                ))}
              </div>
              {key.length > 0 && (
                <Card className="h-fit p-3 lg:sticky lg:top-4">
                  <div className="mb-1 text-xs font-semibold text-ink-muted">Symbol key</div>
                  <SymbolKey symbols={key} colors={symbolColors} compact />
                </Card>
              )}
            </div>
          )}
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 text-sm">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Sources</h2>
          <ul className="space-y-1">
            {t.sections.map((s) => (
              <li key={`${s.page}#${s.id}`}>
                <a
                  href={tmPage(s.page, s.page === "index.html" ? s.id : s.id.split(".")[0])}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-xs text-accent hover:underline"
                >
                  {s.page}#{s.id}
                </a>
              </li>
            ))}
            {t.gifs.map((g) => (
              <li key={g}>
                <SourceLink source={{ file: `assets/${g}` }} />
              </li>
            ))}
            {t.files.map((f) => (
              <li key={`${f.file}:${f.lines}`}>
                <SourceLink source={f} />
              </li>
            ))}
          </ul>
          {t.archive.length > 0 && (
            <>
              <h3 className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                In the archive
              </h3>
              <ul className="space-y-1">
                {t.archive.map((a) => (
                  <li key={a}>
                    <Link
                      to="/research/archive"
                      search={{ file: a }}
                      className="font-mono text-xs text-accent hover:underline"
                    >
                      {a.replace("research-archive/", "")}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <Card className="p-4 text-sm">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Related topics
          </h2>
          <ul className="space-y-1">
            {t.related.map((r) => (
              <li key={r}>
                <Link to="/research/$topic" params={{ topic: r }} className="text-accent hover:underline">
                  {topicById.get(r)?.title}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </Page>
  );
}
