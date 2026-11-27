import type { ScoredRow } from "@/lib/schemas/slotguard";

/**
 * What a typical auto-fill tool would do: the highest-value patient who fits the slot,
 * ignoring safety checks and insurance deadlines.
 */
export function naiveBaseline(rows: ScoredRow[]): ScoredRow | null {
  return [...rows].sort((a, b) => b.productionUSD - a.productionUSD || a.candidateId.localeCompare(b.candidateId))[0] ?? null;
}
