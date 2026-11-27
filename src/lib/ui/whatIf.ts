import type { Preset } from "@/lib/fixtures/presets";
import { buildScenario } from "@/lib/fixtures/scenario";
import type { LabStatus, ScenarioOverrides } from "@/lib/schemas/slotguard";

export type WhatIfDraft = {
  labCaseStatuses: Record<string, LabStatus>;
  premedConfirmations: Record<string, boolean>;
  asOfDate: string;
  note: string;
  candidateIds: string[];
};

export function draftFor(preset: Preset): WhatIfDraft {
  const s = buildScenario(preset);
  return {
    labCaseStatuses: { ...s.labStatuses },
    premedConfirmations: { ...s.premedConfirmed },
    asOfDate: s.asOfDate,
    note: s.note,
    candidateIds: [...s.candidateIds],
  };
}

/** Only the fields that differ from the preset are sent to the server. */
export function toOverrides(preset: Preset, draft: WhatIfDraft): ScenarioOverrides {
  const base = draftFor(preset);
  const o: ScenarioOverrides = {};
  const lab = Object.fromEntries(Object.entries(draft.labCaseStatuses).filter(([k, v]) => base.labCaseStatuses[k] !== v));
  if (Object.keys(lab).length) o.labCaseStatuses = lab;
  const premed = Object.fromEntries(Object.entries(draft.premedConfirmations).filter(([k, v]) => base.premedConfirmations[k] !== v));
  if (Object.keys(premed).length) o.premedConfirmations = premed;
  if (draft.asOfDate !== base.asOfDate) o.asOfDate = draft.asOfDate;
  if (draft.note !== base.note) o.note = draft.note;
  if (JSON.stringify(draft.candidateIds) !== JSON.stringify(base.candidateIds)) o.candidateIds = draft.candidateIds;
  return o;
}

export function isModified(preset: Preset, draft: WhatIfDraft): boolean {
  return Object.keys(toOverrides(preset, draft)).length > 0;
}

export const DATE_OPTIONS = [
  { value: "2026-12-14", label: "December 14: 18 days left" },
  { value: "2026-12-28", label: "December 28: 4 days left" },
  { value: "2026-11-15", label: "November 15: 47 days left, too far off to matter" },
];

export const LAB_OPTIONS: { value: LabStatus; label: string }[] = [
  { value: "AT_LAB", label: "Not yet, still at the lab" },
  { value: "IN_TRANSIT", label: "On its way, not checked yet" },
  { value: "DELIVERED_VERIFIED", label: "Delivered and checked" },
];
