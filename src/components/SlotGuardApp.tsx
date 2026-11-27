"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useMemo, useState } from "react";
import { PRESETS, getPreset, type Preset } from "@/lib/fixtures/presets";
import { NOTE_MAX_CHARS, type NodeName, type SlotGuardUIMessage } from "@/lib/schemas/slotguard";
import { buildNarration } from "@/lib/ui/narration";
import { NODE_META, STEP_NODES, stepsFor } from "@/lib/ui/nodeMeta";
import { deriveRunView } from "@/lib/ui/runView";
import { draftFor, isModified, toOverrides, type WhatIfDraft } from "@/lib/ui/whatIf";
import { AgentGraphCanvas } from "./AgentGraphCanvas";
import { DebatePanel } from "./DebatePanel";
import { DecisionBanner, EscalationBanner } from "./DecisionBanner";
import { Glossary } from "./Glossary";
import { NarrationFeed } from "./NarrationFeed";
import { OutreachPanel } from "./OutreachPanel";
import { PitchHeader } from "./PitchHeader";
import { PresetBar } from "./PresetBar";
import { RunModeBadge } from "./RunModeBadge";
import { SituationPanel } from "./SituationPanel";
import { UnderTheHood, nodeTechDetails } from "./UnderTheHood";
import { WhatIfPanel } from "./WhatIfPanel";
import { WhySlotGuard } from "./WhySlotGuard";
import { Callout, Card, Dot } from "./ui";

const transport = new DefaultChatTransport<SlotGuardUIMessage>({ api: "/api/orchestrate" });

type Mode = "live" | "replay";
type RequestError = { message: string; replayAvailable: boolean };

function parseRequestError(err: Error): RequestError {
  try {
    const j = JSON.parse(err.message) as { error?: string; issues?: string[]; replayAvailable?: boolean };
    const issues = j.issues?.length ? ` (${j.issues.join("; ")})` : "";
    return { message: `${j.error ?? "The run failed."}${issues}`, replayAvailable: Boolean(j.replayAvailable) };
  } catch {
    return { message: err.message || "The run failed.", replayAvailable: false };
  }
}

export function SlotGuardApp() {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const preset = getPreset(presetId)!;
  const [draft, setDraft] = useState<WhatIfDraft>(() => draftFor(PRESETS[0]));
  const [mode, setMode] = useState<Mode>("replay");
  const [passphrase, setPassphrase] = useState("");
  const [selectedNode, setSelectedNode] = useState<NodeName | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [verdictAt, setVerdictAt] = useState<number | null>(null);
  const [requestError, setRequestError] = useState<RequestError | null>(null);

  const { messages, sendMessage, setMessages, status, stop } = useChat<SlotGuardUIMessage>({
    transport,
    onData: (part) => {
      if (part.type === "data-verdict") setVerdictAt(Date.now());
    },
    onError: (err) => setRequestError(parseRequestError(err)),
  });

  const view = useMemo(() => deriveRunView(messages), [messages]);
  const narration = useMemo(() => buildNarration(view), [view]);
  const modified = isModified(preset, draft);
  const overrides = useMemo(() => toOverrides(preset, draft), [preset, draft]);
  const effectiveMode: Mode = modified ? "live" : mode;
  const running = status === "submitted" || status === "streaming";
  const started = running || view.run !== null;
  const invalidDraft = draft.note.length > NOTE_MAX_CHARS || draft.note.trim() === "" || draft.candidateIds.length === 0;

  const steps = stepsFor(view.ranking?.route ?? null);
  const stepsDone = steps.filter((k) => STEP_NODES[k].every((n) => view.status[n]?.status === "done")).length;
  const working = (Object.values(view.status) ?? []).filter((s) => s?.status === "running").map((s) => s!.node);

  const timeToDecideMs =
    view.run?.mode === "replay" ? (view.run.elapsedMs ?? null) : verdictAt !== null && startedAt !== null ? verdictAt - startedAt : null;

  async function run(opts: { mode?: Mode; instant?: boolean } = {}) {
    if (running) await stop();
    setRequestError(null);
    setSelectedNode(null);
    setVerdictAt(null);
    setStartedAt(Date.now());
    setMessages([]);
    const runMode = modified ? "live" : (opts.mode ?? effectiveMode);
    if (opts.mode) setMode(opts.mode);
    await sendMessage(
      { text: preset.title },
      {
        body: { presetId: preset.id, mode: runMode, overrides: modified ? overrides : undefined, instant: opts.instant ?? false },
        headers: runMode === "live" && passphrase ? { "x-demo-passphrase": passphrase } : undefined,
      },
    );
  }

  function selectPreset(p: Preset) {
    if (running) void stop();
    setPresetId(p.id);
    setDraft(draftFor(p));
    setMessages([]);
    setSelectedNode(null);
    setRequestError(null);
  }

  const canSkip = effectiveMode === "replay" && !(view.run?.finished ?? false);
  const pillCls = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${active ? "border-accent bg-accent-soft text-accent" : "border-line text-muted"} disabled:cursor-not-allowed disabled:opacity-50`;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8">
      <PitchHeader />
      <WhySlotGuard />
      <PresetBar presets={PRESETS} selectedId={presetId} onSelect={selectPreset} />
      <WhatIfPanel preset={preset} draft={draft} modified={modified} onChange={setDraft} onRestore={() => setDraft(draftFor(preset))} />

      {draft.note.length > NOTE_MAX_CHARS ? (
        <Callout tone="danger" title="Note too long">
          The front-desk note must be {NOTE_MAX_CHARS} characters or fewer.
        </Callout>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void run()}
          disabled={invalidDraft || running}
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:text-black"
        >
          {started ? "Run again" : "Run SlotGuard"}
        </button>
        <button
          type="button"
          onClick={() => void run({ mode: "replay", instant: true })}
          disabled={invalidDraft || !canSkip}
          title={effectiveMode === "live" ? "Live runs can't be skipped; switch to Replay" : undefined}
          className="rounded-md border border-line px-4 py-2 text-sm disabled:opacity-50"
        >
          Skip to decision
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button type="button" className={pillCls(effectiveMode === "live")} onClick={() => setMode("live")} disabled={running}>
            Live
          </button>
          <button
            type="button"
            className={pillCls(effectiveMode === "replay")}
            onClick={() => setMode("replay")}
            disabled={modified || running}
            title={modified ? "Changed situations have no recording, so they always run live" : undefined}
          >
            Replay
          </button>
          {effectiveMode === "live" ? (
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Demo passphrase"
              aria-label="Demo passphrase for live runs"
              className="w-40 rounded-md border border-line bg-background px-2 py-1 text-sm"
            />
          ) : null}
          <RunModeBadge run={view.run} mode={effectiveMode} running={running} clientElapsedMs={timeToDecideMs} />
        </div>
      </div>

      {requestError ? (
        <Callout tone="danger" title="This run could not start">
          <div className="flex flex-wrap items-center gap-3">
            <span>{requestError.message}</span>
            {requestError.replayAvailable ? (
              <button type="button" className="rounded-md border border-line px-3 py-1 text-sm" onClick={() => void run({ mode: "replay" })}>
                Watch the replay instead
              </button>
            ) : null}
          </div>
        </Callout>
      ) : null}

      <DecisionBanner view={view} timeToDecideMs={timeToDecideMs} />
      <EscalationBanner view={view} />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="flex flex-col gap-3">
          <Card title="The AI team" trailing={<span className="text-xs text-faint">{started ? `step ${Math.min(stepsDone + (running ? 1 : 0), steps.length)} of ${steps.length}` : "click any agent"}</span>}>
            <AgentGraphCanvas view={view} selected={selectedNode} onSelect={setSelectedNode} />
          </Card>
          {selectedNode ? (
            <Card title={NODE_META[selectedNode].label} trailing={<span className="text-xs text-faint">{NODE_META[selectedNode].sub}</span>}>
              <div className="flex flex-col gap-2">
                <p className="text-sm text-muted">{NODE_META[selectedNode].role}</p>
                {narration
                  .filter((e) => e.node === selectedNode)
                  .map((e, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <Dot tone={e.tone} />
                      <span className="text-sm">{e.text}</span>
                    </div>
                  ))}
                {nodeTechDetails(view, selectedNode).map((t, i) => (
                  <p key={`t-${i}`} className="font-mono text-xs text-subtle">
                    {t}
                  </p>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
        {started ? <NarrationFeed entries={narration} working={working} /> : <SituationPanel preset={preset} overrides={overrides} modified={modified} />}
      </div>

      <DebatePanel view={view} />
      <OutreachPanel view={view} />

      <hr className="border-line-soft" />
      <Glossary />
      <UnderTheHood view={view} preset={preset} modified={view.run?.scenarioModified ?? false} />
    </main>
  );
}
