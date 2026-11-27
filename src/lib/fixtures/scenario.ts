import type { LabStatus, Provider, ScenarioOverrides, Slot } from "@/lib/schemas/slotguard";
import { NOTE_MAX_CHARS, ScenarioOverridesSchema } from "@/lib/schemas/slotguard";
import { CLINIC_AS_OF_DATE, LAB_CASES, MAX_CANDIDATES, PATIENTS, PROVIDERS, SLOTS } from "./syntheticClinic";
import type { Preset } from "./presets";

/** Fixture + validated overrides: the only input the graph reads. */
export type Scenario = {
  presetId: string;
  scenarioModified: boolean;
  asOfDate: string;
  note: string;
  slot: Slot;
  provider: Provider;
  candidateIds: string[];
  labStatuses: Record<string, LabStatus>;
  premedConfirmed: Record<string, boolean>;
};

export const MAX_DATE_OFFSET_DAYS = 365;

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

function isRealIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export type OverrideValidation = { ok: true; value: ScenarioOverrides } | { ok: false; errors: string[] };

/** Preset- and fixture-aware validation of What-if overrides. */
export function validateOverrides(preset: Preset, raw: unknown): OverrideValidation {
  const parsed = ScenarioOverridesSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) =>
        i.path[0] === "note" && i.code === "too_big"
          ? `note must be at most ${NOTE_MAX_CHARS} characters`
          : `${i.path.join(".") || "overrides"}: ${i.message}`,
      ),
    };
  }
  const o = parsed.data;
  const errors: string[] = [];

  let pool = preset.candidateIds;
  if (o.candidateIds !== undefined) {
    const ids = o.candidateIds;
    if (ids.length === 0) errors.push("candidateIds must not be empty");
    if (ids.length > MAX_CANDIDATES) errors.push(`candidateIds may list at most ${MAX_CANDIDATES} patients`);
    if (new Set(ids).size !== ids.length) errors.push("candidateIds must not repeat");
    for (const id of ids) if (!PATIENTS[id]) errors.push(`unknown patient ${id}`);
    pool = ids;
  }
  const poolSet = new Set([...preset.candidateIds, ...pool]);

  if (o.labCaseStatuses) {
    for (const labId of Object.keys(o.labCaseStatuses)) {
      const lab = LAB_CASES[labId];
      if (!lab) errors.push(`unknown lab case ${labId}`);
      else if (!poolSet.has(lab.patientId)) errors.push(`lab case ${labId} does not belong to this situation's patients`);
    }
  }
  if (o.premedConfirmations) {
    for (const pid of Object.keys(o.premedConfirmations)) {
      const p = PATIENTS[pid];
      if (!p || !poolSet.has(pid)) errors.push(`patient ${pid} is not in this situation`);
      else if (!p.requiresPremed) errors.push(`patient ${pid} has no antibiotic requirement to confirm`);
    }
  }
  if (o.asOfDate !== undefined) {
    if (!isRealIsoDate(o.asOfDate)) errors.push("asOfDate must be a real ISO date (YYYY-MM-DD)");
    else if (Math.abs(daysBetween(CLINIC_AS_OF_DATE, o.asOfDate)) > MAX_DATE_OFFSET_DAYS)
      errors.push(`asOfDate must be within one year of ${CLINIC_AS_OF_DATE}`);
  }
  if (o.note !== undefined && o.note.trim().length === 0) errors.push("note must not be empty");

  return errors.length ? { ok: false, errors } : { ok: true, value: o };
}

function presetLabStatuses(preset: Preset, candidateIds: string[]): Record<string, LabStatus> {
  const out: Record<string, LabStatus> = {};
  for (const id of candidateIds) {
    const labId = PATIENTS[id]?.labCaseId;
    if (labId) out[labId] = preset.labCaseOverrides[labId] ?? LAB_CASES[labId].status;
  }
  return out;
}

function presetPremed(candidateIds: string[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const id of candidateIds) {
    const p = PATIENTS[id];
    if (p?.requiresPremed) out[id] = p.premedConfirmed;
  }
  return out;
}

/** Builds the scenario from a preset and already-validated overrides. */
export function buildScenario(preset: Preset, overrides: ScenarioOverrides = {}): Scenario {
  const slot = SLOTS[preset.slotId];
  const baseAsOf = preset.asOfDate ?? CLINIC_AS_OF_DATE;
  const candidateIds = overrides.candidateIds ?? preset.candidateIds;
  const baseLab = presetLabStatuses(preset, candidateIds);
  const basePremed = presetPremed(candidateIds);
  const labStatuses = { ...baseLab, ...(overrides.labCaseStatuses ?? {}) };
  const premedConfirmed = { ...basePremed, ...(overrides.premedConfirmations ?? {}) };
  const asOfDate = overrides.asOfDate ?? baseAsOf;
  const note = overrides.note ?? preset.note;

  const scenarioModified =
    asOfDate !== baseAsOf ||
    note !== preset.note ||
    JSON.stringify(candidateIds) !== JSON.stringify(preset.candidateIds) ||
    Object.entries(labStatuses).some(([k, v]) => baseLab[k] !== v) ||
    Object.entries(premedConfirmed).some(([k, v]) => basePremed[k] !== v);

  return {
    presetId: preset.id,
    scenarioModified,
    asOfDate,
    note,
    slot: { ...slot, date: asOfDate },
    provider: PROVIDERS[slot.providerId],
    candidateIds,
    labStatuses,
    premedConfirmed,
  };
}
