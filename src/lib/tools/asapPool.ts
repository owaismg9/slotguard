import type { CandidateProfile, RuledOut } from "@/lib/schemas/slotguard";
import { MAX_CANDIDATES, PATIENTS, PROVIDERS } from "@/lib/fixtures/syntheticClinic";
import type { Scenario } from "@/lib/fixtures/scenario";

const byAsapPriority = (a: CandidateProfile, b: CandidateProfile) => a.asapPriority - b.asapPriority || a.id.localeCompare(b.id);

function scenarioPatients(scenario: Scenario): CandidateProfile[] {
  return scenario.candidateIds.map((id) => PATIENTS[id]).filter((p): p is CandidateProfile => Boolean(p));
}

function fitsSlot(p: CandidateProfile, scenario: Scenario): boolean {
  return p.providerType === scenario.provider.type && p.durationMins <= scenario.slot.durationMins;
}

/**
 * Deterministic candidate matcher: scenario's waiting-list patients whose visit fits the
 * authoritative slot's length and provider type, ordered by ASAP priority, capped at MAX_CANDIDATES.
 */
export function getAsapPool(scenario: Scenario): CandidateProfile[] {
  return scenarioPatients(scenario)
    .filter((p) => fitsSlot(p, scenario))
    .sort(byAsapPriority)
    .slice(0, MAX_CANDIDATES)
    .map((p) => ({
      ...p,
      premedConfirmed: scenario.premedConfirmed[p.id] ?? p.premedConfirmed,
    }));
}

/** The scenario's patients that `getAsapPool` leaves out, in ASAP order, with why. */
export function getRuledOut(scenario: Scenario): RuledOut[] {
  const { slot, provider } = scenario;
  const absence = slot.providerAbsence;
  const absent = absence ? PROVIDERS[absence.absentProviderId] : null;
  return scenarioPatients(scenario)
    .filter((p) => !fitsSlot(p, scenario))
    .sort(byAsapPriority)
    .map((p): RuledOut => {
      const base = { id: p.id, name: p.name, firstName: p.firstName, plainProcedure: p.plainProcedure };
      if (p.providerType !== provider.type) {
        const reasonPlain =
          absence && absent && p.providerType === absent.type
            ? `Needs a ${p.providerType}, and ${absent.shortName} ${absence.kind === "out" ? "is out today" : `isn't in until ${absence.backAtLabel}`}`
            : `Needs a ${p.providerType}; this slot is with ${provider.plainName}`;
        return { ...base, cause: "provider", reasonPlain };
      }
      return { ...base, cause: "duration", reasonPlain: `Needs ${p.durationMins} minutes; the slot is only ${slot.durationMins}` };
    });
}
