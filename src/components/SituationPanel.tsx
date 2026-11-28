"use client";

import { useMemo } from "react";
import type { Preset } from "@/lib/fixtures/presets";
import { buildScenario } from "@/lib/fixtures/scenario";
import { PROVIDERS } from "@/lib/fixtures/syntheticClinic";
import type { ScenarioOverrides } from "@/lib/schemas/slotguard";
import { getRuledOut } from "@/lib/tools/asapPool";
import { evaluateScenario } from "@/lib/tools/pipeline";
import { Glossary } from "./Glossary";
import { Label, PanelTitle } from "./ui";

/** The note, its plain-English translation, the slot, and the waiting list. */
export function SituationPanel({ preset, overrides, modified }: { preset: Preset; overrides: ScenarioOverrides; modified: boolean }) {
  const { scenario, ranking, ruledOut } = useMemo(() => {
    const scenario = buildScenario(preset, overrides);
    return { scenario, ranking: evaluateScenario(scenario).ranking, ruledOut: getRuledOut(scenario) };
  }, [preset, overrides]);
  const rows = [...ranking.rows].sort((a, b) => scenario.candidateIds.indexOf(a.candidateId) - scenario.candidateIds.indexOf(b.candidateId));
  const notice = modified ? "You changed the facts. Everything below reflects your edits." : preset.changeNotice;
  const absence = scenario.slot.providerAbsence;
  const absent = absence ? PROVIDERS[absence.absentProviderId] : null;

  return (
    <section aria-labelledby="situation-title" className="flex min-w-0 flex-col gap-4 rounded-[var(--r-xl)] border border-accent bg-surface p-4 sm:p-5">
      <div id="situation-title">
        <PanelTitle>The situation</PanelTitle>
      </div>

      {notice ? (
        <p key={notice} className="pop rounded-[var(--r-sm)] bg-accent-bg px-3 py-2 text-sm text-accent-text">
          {notice}
        </p>
      ) : null}

      <div className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <div key={`${preset.id}-note`} className="in flex min-w-0 flex-col gap-1">
          <Label>What the front desk typed</Label>
          <p className="rounded-[var(--r-sm)] bg-surface-2 px-3 py-2 font-mono text-sm break-words">{scenario.note}</p>
          {!modified ? <p className="text-sm text-muted">In plain English: {preset.plainNote}</p> : null}
        </div>

        <div key={`${preset.id}-slot`} className="in d1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-[var(--r-md)] border-[1.5px] border-dashed border-line-dashed px-4 py-2.5 md:mt-5">
          <span className="text-2xl leading-none font-semibold tabular-nums">{scenario.slot.startLabel}</span>
          <span className="text-sm font-semibold text-accent">{absence ? "Empty chair" : "Empty slot"}</span>
          <span className="text-sm text-muted">
            {scenario.slot.durationMins} min · {scenario.provider.plainName}
            {absence ? " covering" : ""}
          </span>
          {absence && absent ? (
            <span className="basis-full text-xs text-subtle">
              {absent.shortName} {absence.reasonPlain}; {absence.bookedPatient.name} was booked here.
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col">
        <Label>Patients waiting for an earlier appointment</Label>
        {rows.length ? (
          <>
            <div aria-hidden="true" className="mt-2 hidden grid-cols-[minmax(140px,1fr)_2fr_2fr] gap-x-6 border-b border-line pb-1 text-xs text-subtle md:grid">
              <span>Patient</span>
              <span>Needs</span>
              <span>Insurance</span>
            </div>
            <ul>
              {rows.map((r) => (
                <li key={r.candidateId} className="reveal grid gap-x-6 gap-y-0.5 border-b border-line py-2 last:border-b-0 md:grid-cols-[minmax(140px,1fr)_2fr_2fr]">
                  <span className="text-sm font-semibold">{r.name}</span>
                  <div className="text-sm">
                    <span className="text-xs text-subtle md:sr-only">Needs: </span>
                    {r.plainProcedure}
                  </div>
                  <div className="text-sm">
                    <span className="text-xs text-subtle md:sr-only">Insurance: </span>
                    {r.insurancePlain}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-1 text-sm text-muted">Nobody on the waiting list fits this slot.</p>
        )}
      </div>

      {ruledOut.length ? (
        <div className="flex flex-col">
          <Label>Ruled out before scoring</Label>
          <ul>
            {ruledOut.map((r) => (
              <li key={r.id} className="grid gap-x-6 gap-y-0.5 border-b border-line py-2 text-muted last:border-b-0 md:grid-cols-[minmax(140px,1fr)_2fr_2fr]">
                <span className="text-sm font-semibold">{r.name}</span>
                <span className="text-sm">{r.plainProcedure}</span>
                <span className="text-sm text-warn">{r.reasonPlain}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Glossary />
    </section>
  );
}
