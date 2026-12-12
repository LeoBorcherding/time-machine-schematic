import { useEffect, useMemo, useRef, useState } from "react";
import type { PlotRecord } from "@/agent/api";
import { ChevronDown, ChevronRight, Gauge, Pin, Search } from "@/components/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { groups } from "@/research/registry";
import {
  flatOrder,
  type LibraryEntry,
  type LibrarySection,
  libraryChips,
  librarySections,
  searchLibrary,
} from "./library";
import { useThumb } from "./use-library";

const KIND: Record<LibraryEntry["kind"], { label: string; color: string; title: string }> = {
  research: { label: "Austin", color: "#378ADD", title: "Computed from Austin's model" },
  agent: { label: "Agent", color: "#BA7517", title: "Made by the agent, not Austin's" },
  saved: { label: "Saved", color: "#7F77DD", title: "Saved to your plot library" },
  adhoc: { label: "Page", color: "#888780", title: "Opened from another page" },
};

/** Where a plot comes from, as a small dot + word. */
export function KindBadge({ kind, className }: { kind: LibraryEntry["kind"]; className?: string }) {
  const k = KIND[kind];
  return (
    <span
      title={k.title}
      className={cn("inline-flex shrink-0 items-center gap-1 text-[10px] font-medium", className)}
      style={{ color: k.color }}
    >
      <span className="size-1.5 rounded-full" style={{ background: k.color }} />
      {k.label}
    </span>
  );
}

function useVisible<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), {
      rootMargin: "200px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

export function Thumb({
  entry,
  agent,
  className,
}: {
  entry: LibraryEntry;
  agent: PlotRecord[];
  className?: string;
}) {
  const [ref, seen] = useVisible<HTMLSpanElement>();
  const url = useThumb(entry, agent, seen);
  return (
    <span
      ref={ref}
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-md border border-line bg-surface text-ink-muted/60 [&_svg]:size-4",
        className,
      )}
    >
      {url ? <img src={url} alt="" className="h-full w-full object-cover" draggable={false} /> : <Gauge />}
    </span>
  );
}

function Row({
  entry,
  agent,
  selected,
  cursor,
  pinned,
  onOpen,
  onPin,
}: {
  entry: LibraryEntry;
  agent: PlotRecord[];
  selected: boolean;
  cursor: boolean;
  pinned: boolean;
  onOpen: () => void;
  onPin: () => void;
}) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (cursor) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [cursor]);
  const facts = [
    `${entry.dims}D`,
    entry.params.length ? `${entry.params.length} slider${entry.params.length > 1 ? "s" : ""}` : null,
    entry.heavy ? "full solver" : null,
  ].filter(Boolean);
  return (
    <li
      ref={ref}
      data-key={entry.key}
      className={cn(
        "group relative flex items-center gap-2 rounded-item px-1.5 py-1",
        selected ? "bg-accent/12" : "hover:bg-ink/6",
        cursor && "ring-1 ring-accent/60 ring-inset",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected || undefined}
        className="flex min-w-0 flex-1 items-center gap-2 text-left outline-none"
      >
        <Thumb entry={entry} agent={agent} className="h-9 w-14" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn(
              "truncate text-[13px] leading-tight",
              selected ? "font-semibold text-ink" : "text-ink",
            )}
          >
            {entry.title}
          </span>
          <span className="flex items-center gap-1.5 text-[10px] text-ink-muted">
            <KindBadge kind={entry.kind} />
            <span className="truncate">{facts.join(" · ")}</span>
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onPin}
        title={pinned ? "Unpin from compare" : "Pin to compare"}
        aria-label={pinned ? `Unpin ${entry.title} from compare` : `Pin ${entry.title} to compare`}
        aria-pressed={pinned}
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-md hover:bg-ink/10 [&_svg]:size-3.5",
          pinned
            ? "text-accent"
            : "text-ink-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
        )}
      >
        <Pin />
      </button>
    </li>
  );
}

/**
 * The left pane: search, filter chips and the tree of everything plottable, grouped like the
 * research topic map, then the agent's plots, then saved ones.
 */
export function LibraryPane({
  entries,
  agent,
  q,
  group,
  onQuery,
  onGroup,
  selected,
  cursor,
  pinned,
  onOpen,
  onPin,
  onOrder,
  searchRef,
}: {
  entries: LibraryEntry[];
  agent: PlotRecord[];
  q: string;
  group: string | undefined;
  onQuery: (q: string) => void;
  onGroup: (g: string | undefined) => void;
  selected: string | undefined;
  cursor: string | undefined;
  pinned: string[];
  onOpen: (key: string) => void;
  onPin: (key: string) => void;
  /** Reports the order shown, which is what up/down and [ ] walk. */
  onOrder: (order: LibraryEntry[]) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const chips = useMemo(() => libraryChips(entries, groups), [entries]);
  const sections: LibrarySection[] = useMemo(
    () => librarySections(searchLibrary(entries, { q, group }), groups),
    [entries, q, group],
  );
  const searching = q.trim().length > 0;
  const order = useMemo(
    () => flatOrder(searching ? sections : sections.filter((s) => !closed.has(s.id))),
    [sections, closed, searching],
  );
  useEffect(() => onOrder(order), [order, onOrder]);
  const total = sections.reduce((n, s) => n + s.count, 0);

  return (
    <aside
      aria-label="Plot library"
      className="flex h-full w-72 shrink-0 flex-col border-r border-line bg-surface-sunken/40"
    >
      <div className="flex flex-col gap-2 p-2.5 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-muted" />
          <Input
            ref={searchRef}
            size="sm"
            data-shortcut="find"
            value={q}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search plots, topics, functions"
            aria-label="Search the plot library"
            className="pr-8 pl-8"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-line px-1 font-mono text-[10px] text-ink-muted">
            /
          </kbd>
        </div>
        <fieldset className="flex flex-wrap gap-1" aria-label="Filter by topic group">
          <Chip active={!group} onClick={() => onGroup(undefined)}>
            All <span className="opacity-60">{entries.length}</span>
          </Chip>
          {chips.map((c) => (
            <Chip
              key={c.id}
              active={group === c.id}
              onClick={() => onGroup(group === c.id ? undefined : c.id)}
            >
              {c.label} <span className="opacity-60">{c.count}</span>
            </Chip>
          ))}
        </fieldset>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3" data-library-list>
        {total === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-ink-muted">
            No plot matches{searching ? ` “${q.trim()}”` : ""}.
            {(searching || group) && (
              <button
                type="button"
                className="ml-1 text-accent hover:underline"
                onClick={() => {
                  onQuery("");
                  onGroup(undefined);
                }}
              >
                Clear filters
              </button>
            )}
          </p>
        ) : (
          sections.map((s) => {
            const open = searching || !closed.has(s.id);
            return (
              <section key={s.id} className="mt-1.5">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() =>
                    setClosed((c) => {
                      const n = new Set(c);
                      if (n.has(s.id)) n.delete(s.id);
                      else n.add(s.id);
                      return n;
                    })
                  }
                  className="flex w-full items-center gap-1 rounded-item px-1 py-1 text-left text-[11px] font-semibold text-ink-muted hover:text-ink [&_svg]:size-3.5 [&_svg]:shrink-0"
                >
                  {open ? <ChevronDown /> : <ChevronRight />}
                  <span className="min-w-0 flex-1 truncate" title={s.title}>
                    {s.title}
                  </span>
                  <span className="font-normal tabular-nums opacity-70">{s.count}</span>
                </button>
                {open &&
                  s.runs.map((r) => (
                    <div key={r.topic ?? "all"} className="ml-2 border-l border-line pl-1.5">
                      {r.title && (
                        <div className="truncate px-1.5 pt-1.5 pb-0.5 text-[10px] tracking-wide text-ink-muted uppercase">
                          {r.title}
                        </div>
                      )}
                      <ul className="flex flex-col gap-px">
                        {r.entries.map((e) => (
                          <Row
                            key={e.key}
                            entry={e}
                            agent={agent}
                            selected={e.key === selected}
                            cursor={e.key === cursor}
                            pinned={pinned.includes(e.key)}
                            onOpen={() => onOpen(e.key)}
                            onPin={() => onPin(e.key)}
                          />
                        ))}
                      </ul>
                    </div>
                  ))}
              </section>
            );
          })
        )}
      </div>
    </aside>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-2 py-0.5 text-[11px] tabular-nums",
        active
          ? "border-accent bg-accent text-accent-ink"
          : "border-line bg-surface text-ink-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
