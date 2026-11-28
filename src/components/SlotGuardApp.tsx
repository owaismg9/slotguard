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

function parseRequestError(err: Error): string {
  try {
    const j = JSON.parse(err.message) as { error?: string; issues?: string[] };
    const issues = j.issues?.length ? ` (${j.issues.join("; ")})` : "";
    return `${j.error ?? "The run failed."}${issues}`;
  } catch {
    return err.message || "The run failed.";
  }
}

export function SlotGuardApp() {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const preset = getPreset(presetId)!;
  const [draft, setDraft] = useState<WhatIfDraft>(() => draftFor(PRESETS[0]));
  const [selectedNode, setSelectedNode] = useState<NodeName | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [verdictAt, setVerdictAt] = useState<number | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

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
  const running = status === "submitted" || status === "streaming";
  const started = running || view.run !== null;
  const invalidDraft = draft.note.length > NOTE_MAX_CHARS || draft.note.trim() === "" || draft.candidateIds.length === 0;

  const steps = stepsFor(view.ranking?.route ?? null);
  const stepsDone = steps.filter((k) => STEP_NODES[k].every((n) => view.status[n]?.status === "done")).length;
  const working = (Object.values(view.status) ?? []).filter((s) => s?.status === "running").map((s) => s!.node);

  const timeToDecideMs = verdictAt !== null && startedAt !== null ? verdictAt - startedAt : null;

  async function run() {
    if (running) await stop();
    setRequestError(null);
    setSelectedNode(null);
    setVerdictAt(null);
    setStartedAt(Date.now());
    setMessages([]);
    await sendMessage({ text: preset.title }, { body: { presetId: preset.id, overrides: modified ? overrides : undefined } });
  }

  function selectPreset(p: Preset) {
    if (running) void stop();
    setPresetId(p.id);
    setDraft(draftFor(p));
    setMessages([]);
    setSelectedNode(null);
    setRequestError(null);
  }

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
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <RunModeBadge run={view.run} clientElapsedMs={timeToDecideMs} />
        </div>
      </div>

      {requestError ? (
        <Callout tone="danger" title="This run could not start">
          {requestError}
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
