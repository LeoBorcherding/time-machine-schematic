import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { type ChatMessage, useAgentChat } from "@/agent/chat-store";
import { AgentPlotCard } from "@/agent/plot-preview";
import { RichText } from "@/agent/rich-text";
import { Message } from "@/components/agent/message";
import { PromptInput } from "@/components/agent/prompt-input";
import { Suggestions } from "@/components/agent/suggestions";
import { Thread, ThreadWelcome } from "@/components/agent/thread";
import { ToolCall } from "@/components/agent/tool-call";
import { TurnError, TurnStopped, TypingIndicator } from "@/components/agent/turn-status";
import { Brain, FileText, Plus, X } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBackend } from "@/lib/backend";

export const Route = createFileRoute("/chat")({ component: Chat });

const IDEAS = [
  "Plot the clock rate vs radius for the default chamber using the model",
  "Which papers does Austin cite for gravitational time dilation, and what do they say?",
  "Summarise the temporal mechanics guide in five bullet points",
  "How does the magnetic contribution compare with gravity in his model?",
];

function Turn({ m }: { m: ChatMessage }) {
  if (m.role === "user")
    return (
      <Message from="user">
        {m.content}
        {!!m.context?.papers.length && (
          <div className="mt-1 text-xs opacity-70">with {m.context.papers.join(", ")}</div>
        )}
      </Message>
    );
  return (
    <Message from="assistant" name="Claude · math agent">
      <div className="flex flex-col gap-3">
        {m.parts.map((p, i) => {
          // biome-ignore lint/suspicious/noArrayIndexKey: text parts have no id; parts only ever append
          if (p.kind === "text") return <RichText key={`t${i}`} text={p.text} />;
          if (p.kind === "tool")
            return (
              <ToolCall
                key={p.tool.id}
                name={p.tool.name}
                status={p.tool.status}
                input={p.tool.args}
                output={p.tool.result}
              />
            );
          if (p.kind === "plot") return <AgentPlotCard key={p.plot.id} record={p.plot} />;
          return (
            <div key={p.id} className="text-xs">
              <Badge tone="warn">New agent entity</Badge>{" "}
              <Link to="/agent" className="text-accent hover:underline">
                {p.title}
              </Link>
            </div>
          );
        })}
        {m.state === "streaming" && <TypingIndicator />}
        {m.state === "error" && <TurnError>{m.error}</TurnError>}
        {m.state === "stopped" && <TurnStopped />}
        {m.costUsd != null && (
          <div className="text-xs text-ink-muted">
            {m.turns} turns · ${m.costUsd.toFixed(3)} · {((m.durationMs ?? 0) / 1000).toFixed(0)} s
          </div>
        )}
      </div>
    </Message>
  );
}

function Chat() {
  const ready = useBackend((s) => s.status.state === "ready");
  const { messages, papers, files, send, stop, reset, removePaper, removeFile } = useAgentChat();
  const [draft, setDraft] = useState("");
  const busy = messages.some((m) => m.state === "streaming");
  const submit = (text: string) => {
    if (!text.trim() || busy) return;
    setDraft("");
    void send(text.trim());
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b px-6 pt-(--titlebar-h) pb-3">
        <h1 className="font-semibold">Chat</h1>
        <span className="text-xs text-ink-muted">
          Claude with Austin's research, his model (via tm-eval) and the paper library as tools
        </span>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={reset} disabled={!messages.length}>
          <Plus /> New chat
        </Button>
      </div>
      <Thread>
        {messages.length === 0 ? (
          <ThreadWelcome
            icon={<Brain />}
            title="Ask about the time machine"
            description="Every number comes from Austin's model through tm-eval. Plots render inline; anything Claude derives is saved as an agent entity, never mixed into his work."
          >
            <Suggestions items={IDEAS.map((t) => ({ title: t }))} onSelect={submit} />
          </ThreadWelcome>
        ) : (
          messages.map((m) => <Turn key={m.id} m={m} />)
        )}
      </Thread>
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <PromptInput
          value={draft}
          onValueChange={setDraft}
          onSubmit={submit}
          onStop={stop}
          busy={busy}
          disabled={!ready}
          placeholder={ready ? "Ask Claude about the research…" : "Waiting for the backend…"}
          header={
            papers.length + files.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {papers.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
                  >
                    <FileText className="size-3" />
                    {p}
                    <button type="button" aria-label={`Remove ${p}`} onClick={() => removePaper(p)}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {files.map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-sunken px-2 py-0.5 text-xs"
                  >
                    {f}
                    <button type="button" aria-label={`Remove ${f}`} onClick={() => removeFile(f)}>
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : undefined
          }
        />
      </div>
    </div>
  );
}
