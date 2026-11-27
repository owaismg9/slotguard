"use client";

import { useMemo } from "react";
import type { Preset } from "@/lib/fixtures/presets";
import { buildScenario } from "@/lib/fixtures/scenario";
import type { ScenarioOverrides } from "@/lib/schemas/slotguard";
import { evaluateScenario } from "@/lib/tools/pipeline";
import { H3, Stat, Table } from "./ui";

/** Shown before a run: the note, its plain-English translation, the slot, and the waiting list. */
export function SituationPanel({ preset, overrides, modified }: { preset: Preset; overrides: ScenarioOverrides; modified: boolean }) {
  const { scenario, ranking } = useMemo(() => {
    const scenario = buildScenario(preset, overrides);
    return { scenario, ranking: evaluateScenario(scenario).ranking };
  }, [preset, overrides]);
  const rows = [...ranking.rows].sort((a, b) => scenario.candidateIds.indexOf(a.candidateId) - scenario.candidateIds.indexOf(b.candidateId));

  return (
    <div className="flex flex-col gap-3">
      <H3>The situation</H3>
      <div className="flex flex-col gap-1">
        <div className="text-xs text-faint">What the front desk typed</div>
        <p className="italic">&ldquo;{scenario.note}&rdquo;</p>
        {!modified ? <p className="text-sm text-muted">In plain English: {preset.plainNote}</p> : null}
      </div>
      <div className="flex gap-6">
        <Stat value={scenario.slot.startLabel} label="Empty slot" />
        <Stat value={`${scenario.slot.durationMins} min`} label={scenario.provider.plainName} />
      </div>
      {rows.length ? (
        <>
          <div className="text-xs text-faint">Patients waiting for an earlier appointment</div>
          <Table headers={["Patient", "Needs", "Insurance"]} rows={rows.map((r) => [r.name, r.plainProcedure, r.insurancePlain])} />
        </>
      ) : (
        <p className="text-sm text-muted">Nobody on the waiting list fits this slot.</p>
      )}
    </div>
  );
}
