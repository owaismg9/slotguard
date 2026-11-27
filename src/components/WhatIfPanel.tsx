"use client";

import type { Preset } from "@/lib/fixtures/presets";
import { LAB_CASES, PATIENTS } from "@/lib/fixtures/syntheticClinic";
import { NOTE_MAX_CHARS, type LabStatus } from "@/lib/schemas/slotguard";
import { DATE_OPTIONS, LAB_OPTIONS, type WhatIfDraft } from "@/lib/ui/whatIf";
import { Collapsible, Pill } from "./ui";

const selectCls = "w-full rounded-md border border-line bg-background px-2 py-1.5 text-sm";

export function WhatIfPanel({
  preset,
  draft,
  modified,
  onChange,
  onRestore,
}: {
  preset: Preset;
  draft: WhatIfDraft;
  modified: boolean;
  onChange: (d: WhatIfDraft) => void;
  onRestore: () => void;
}) {
  const tooLong = draft.note.length > NOTE_MAX_CHARS;
  const dateOptions = DATE_OPTIONS.some((o) => o.value === draft.asOfDate) ? DATE_OPTIONS : [...DATE_OPTIONS, { value: draft.asOfDate, label: draft.asOfDate }];

  return (
    <Collapsible title="Change the facts and run again" trailing={<Pill tone={modified ? "accent" : "neutral"}>{modified ? "Facts changed" : "Original facts"}</Pill>}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-3">
            {Object.entries(draft.labCaseStatuses).map(([labId, status]) => {
              const patient = PATIENTS[LAB_CASES[labId].patientId];
              return (
                <label key={labId} className="flex flex-col gap-1">
                  <span className="text-sm">Has the lab delivered {patient.firstName}&apos;s crown?</span>
                  <select
                    className={selectCls}
                    value={status}
                    onChange={(e) => onChange({ ...draft, labCaseStatuses: { ...draft.labCaseStatuses, [labId]: e.target.value as LabStatus } })}
                  >
                    {LAB_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
            {Object.entries(draft.premedConfirmations).map(([pid, confirmed]) => (
              <label key={pid} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => onChange({ ...draft, premedConfirmations: { ...draft.premedConfirmations, [pid]: e.target.checked } })}
                />
                {PATIENTS[pid].firstName} has confirmed taking the required antibiotics
              </label>
            ))}
            <label className="flex flex-col gap-1">
              <span className="text-sm">Today&apos;s date (most insurance coverage resets January 1)</span>
              <select className={selectCls} value={draft.asOfDate} onChange={(e) => onChange({ ...draft, asOfDate: e.target.value })}>
                {dateOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm">Who&apos;s on the waiting list</span>
            {preset.candidateIds.map((id) => {
              const p = PATIENTS[id];
              const checked = draft.candidateIds.includes(id);
              return (
                <label key={id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      onChange({ ...draft, candidateIds: preset.candidateIds.filter((x) => (x === id ? e.target.checked : draft.candidateIds.includes(x))) })
                    }
                  />
                  {p.name}: {p.plainProcedure}
                </label>
              );
            })}
            {draft.candidateIds.length === 0 ? <span className="text-xs text-bad">Keep at least one patient on the list.</span> : null}
          </div>
        </div>
        <label className="flex flex-col gap-1">
          <span className="flex text-sm">
            What the front desk typed (the AI reads this)
            <span className={`ml-auto text-xs ${tooLong ? "text-bad" : "text-faint"}`}>
              {draft.note.length}/{NOTE_MAX_CHARS}
            </span>
          </span>
          <textarea rows={2} className={selectCls} value={draft.note} onChange={(e) => onChange({ ...draft, note: e.target.value })} />
        </label>
        {modified ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">Changed situations always run live with the real AI, so this preset&apos;s expected result no longer applies.</span>
            <button type="button" onClick={onRestore} className="ml-auto rounded-md px-3 py-1.5 text-sm text-accent hover:bg-accent-soft">
              Restore original facts
            </button>
          </div>
        ) : null}
      </div>
    </Collapsible>
  );
}
