"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { PRESETS, getPreset, type Preset } from "@/lib/fixtures/presets";
import { buildScenario } from "@/lib/fixtures/scenario";
import { PATIENTS } from "@/lib/fixtures/syntheticClinic";
import { NOTE_MAX_CHARS, type NodeName, type SlotGuardUIMessage } from "@/lib/schemas/slotguard";
import { buildNarration } from "@/lib/ui/narration";
import { STEP_NODES, stepsFor } from "@/lib/ui/nodeMeta";
import { deriveRunView } from "@/lib/ui/runView";
import { draftFor, isModified, toOverrides, type WhatIfDraft } from "@/lib/ui/whatIf";
import { AgentFlowchart } from "./AgentFlowchart";
import { DebatePanel } from "./DebatePanel";
import { DecisionBanner } from "./DecisionBanner";
import { OutreachPanel } from "./OutreachPanel";
import { Hero, InfoCards, type HeroSlot } from "./PitchHeader";
import { PresetBar } from "./PresetBar";
import { RunModeBadge } from "./RunModeBadge";
import { ClosingBanner, SiteFooter, SiteNav } from "./SiteChrome";
import { SituationPanel } from "./SituationPanel";
import { UnderTheHood } from "./UnderTheHood";
import { WhatIfPanel } from "./WhatIfPanel";
import { WhySlotGuard } from "./WhySlotGuard";
import { btn, Callout, SectionTitle } from "./ui";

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

function scrollToSection(id: string, focus = false) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  if (focus) el.focus({ preventScroll: true });
}

export function SlotGuardApp() {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [situationOpen, setSituationOpen] = useState(false);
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

  // "armed" when Run is clicked, "running" once that run is streaming; stopping the previous run
  // in between must not trigger the jump.
  const decisionJump = useRef<"armed" | "running" | null>(null);
  useEffect(() => {
    if (running && decisionJump.current === "armed") decisionJump.current = "running";
    else if (!running && decisionJump.current === "running") {
      decisionJump.current = null;
      scrollToSection("decision", true);
    }
  }, [running]);

  const heroSlot: HeroSlot = useMemo(() => {
    const s = buildScenario(preset);
    return {
      startLabel: s.slot.startLabel,
      durationMins: s.slot.durationMins,
      patients: s.candidateIds.map((id) => ({ id, name: PATIENTS[id].name, plainProcedure: PATIENTS[id].plainProcedure })),
    };
  }, [preset]);

  async function run() {
    if (running) await stop();
    setRequestError(null);
    setSelectedNode(null);
    setVerdictAt(null);
    setStartedAt(Date.now());
    setMessages([]);
    decisionJump.current = "armed";
    requestAnimationFrame(() => scrollToSection("team"));
    await sendMessage({ text: preset.title }, { body: { presetId: preset.id, overrides: modified ? overrides : undefined } });
  }

  function selectPreset(p: Preset) {
    if (p.id === presetId) {
      setSituationOpen((o) => !o);
      return;
    }
    setSituationOpen(true);
    if (running) void stop();
    setPresetId(p.id);
    setDraft(draftFor(p));
    setMessages([]);
    setSelectedNode(null);
    setRequestError(null);
  }

  return (
    <>
      <SiteNav />
      <Hero slot={heroSlot} />
      <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-24 px-4 pb-24">
        <InfoCards />

        <section id="desk" aria-labelledby="desk-title" className="flex scroll-mt-32 flex-col gap-8">
          <SectionTitle id="desk-title">Choose a situation</SectionTitle>
          <PresetBar
            presets={PRESETS}
            selectedId={presetId}
            expanded={situationOpen}
            details={<SituationPanel preset={preset} overrides={overrides} modified={modified} />}
            onSelect={selectPreset}
          />

          <WhatIfPanel preset={preset} draft={draft} modified={modified} onChange={setDraft} onRestore={() => setDraft(draftFor(preset))} />

          {draft.note.length > NOTE_MAX_CHARS ? (
            <Callout tone="danger" title="Note too long">
              The front-desk note must be {NOTE_MAX_CHARS} characters or fewer.
            </Callout>
          ) : null}

          <div className="flex flex-col items-center gap-3">
            <button type="button" onClick={() => void run()} disabled={invalidDraft || running} className={btn.primary}>
              {running ? "Running…" : started ? "Run again" : "Run SlotGuard"}
            </button>
            <RunModeBadge run={view.run} clientElapsedMs={timeToDecideMs} />
          </div>

          {requestError ? (
            <Callout tone="danger" title="This run could not start">
              {requestError}
            </Callout>
          ) : null}

          <DecisionBanner view={view} timeToDecideMs={timeToDecideMs} />

          <AgentFlowchart
            view={view}
            selected={selectedNode}
            onSelect={setSelectedNode}
            started={started}
            running={running}
            narration={narration}
            working={working}
            stepsDone={stepsDone}
            stepsTotal={steps.length}
          />

          <DebatePanel view={view} />
          <OutreachPanel view={view} />
          <UnderTheHood view={view} preset={preset} modified={view.run?.scenarioModified ?? false} />
        </section>

        <WhySlotGuard />
        <ClosingBanner />
      </main>
      <SiteFooter />
    </>
  );
}
