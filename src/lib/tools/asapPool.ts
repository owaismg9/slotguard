import type { CandidateProfile } from "@/lib/schemas/slotguard";
import { MAX_CANDIDATES, PATIENTS } from "@/lib/fixtures/syntheticClinic";
import type { Scenario } from "@/lib/fixtures/scenario";

/**
 * Deterministic candidate matcher: scenario's waiting-list patients whose visit fits the
 * authoritative slot's length and provider type, ordered by ASAP priority, capped at MAX_CANDIDATES.
 */
export function getAsapPool(scenario: Scenario): CandidateProfile[] {
  return scenario.candidateIds
    .map((id) => PATIENTS[id])
    .filter((p): p is CandidateProfile => Boolean(p))
    .filter((p) => p.providerType === scenario.provider.type && p.durationMins <= scenario.slot.durationMins)
    .sort((a, b) => a.asapPriority - b.asapPriority || a.id.localeCompare(b.id))
    .slice(0, MAX_CANDIDATES)
    .map((p) => ({
      ...p,
      premedConfirmed: scenario.premedConfirmed[p.id] ?? p.premedConfirmed,
    }));
}
