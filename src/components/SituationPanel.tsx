"use client";

import { useMemo } from "react";
import type { Preset } from "@/lib/fixtures/presets";
import { buildScenario } from "@/lib/fixtures/scenario";
import type { ScenarioOverrides } from "@/lib/schemas/slotguard";
import { evaluateScenario } from "@/lib/tools/pipeline";
import { Glossary } from "./Glossary";
import { Label, PanelTitle } from "./ui";

/** The note, its plain-English translation, the slot, and the waiting list. */
export function SituationPanel({ preset, overrides, modified }: { preset: Preset; overrides: ScenarioOverrides; modified: boolean }) {
  const { scenario, ranking } = useMemo(() => {
    const scenario = buildScenario(preset, overrides);
    return { scenario, ranking: evaluateScenario(scenario).ranking };
  }, [preset, overrides]);
  const rows = [...ranking.rows].sort((a, b) => scenario.candidateIds.indexOf(a.candidateId) - scenario.candidateIds.indexOf(b.candidateId));
  const notice = modified ? "You changed the facts. Everything below reflects your edits." : preset.changeNotice;

  return (
    <section aria-labelledby="situation-title" className="flex min-w-0 flex-[1_1_480px] flex-col gap-6 rounded-[var(--r-xl)] border border-line bg-surface p-5 sm:p-7">
      <div id="situation-title">
        <PanelTitle>The situation</PanelTitle>
      </div>

      {notice ? (
        <p key={notice} className="pop rounded-[var(--r-sm)] bg-accent-bg px-4 py-3 text-sm text-accent-text">
          {notice}
        </p>
      ) : null}

      <div key={`${preset.id}-note`} className="in flex flex-col gap-2">
        <Label>What the front desk typed</Label>
        <p className="rounded-[var(--r-sm)] bg-surface-2 px-4 py-3 font-mono text-sm break-words">{scenario.note}</p>
        {!modified ? <p className="text-sm text-muted">In plain English: {preset.plainNote}</p> : null}
      </div>

      <div key={`${preset.id}-slot`} className="in d1 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-[var(--r-md)] border-[1.5px] border-dashed border-line-dashed px-5 py-4">
        <span className="text-[30px] leading-none font-semibold tabular-nums">{scenario.slot.startLabel}</span>
        <span className="text-sm font-semibold text-accent">Empty slot</span>
        <span className="text-sm text-muted">
          {scenario.slot.durationMins} min · {scenario.provider.plainName}
        </span>
      </div>

      <div className="flex flex-col">
        <Label>Patients waiting for an earlier appointment</Label>
        {rows.length ? (
          <ul className="mt-1">
            {rows.map((r) => (
              <li key={r.candidateId} className="reveal flex flex-col gap-2 border-b border-line py-4 last:border-b-0">
                <span className="font-semibold">{r.name}</span>
                <div className="flex flex-wrap gap-x-8 gap-y-2">
                  <div className="min-w-[160px] flex-1">
                    <Label>Needs</Label>
                    <div className="text-sm">{r.plainProcedure}</div>
                  </div>
                  <div className="min-w-[160px] flex-1">
                    <Label>Insurance</Label>
                    <div className="text-sm">{r.insurancePlain}</div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">Nobody on the waiting list fits this slot.</p>
        )}
      </div>

      <Glossary />
    </section>
  );
}
