import type {
  BenefitClock,
  CandidateProfile,
  Champions,
  DebateSkippedReason,
  DebateTurn,
  FallbackReason,
  Outcome,
  Route,
  SafetyCheck,
  ScoredRow,
  Side,
  TxValue,
} from "@/lib/schemas/slotguard";
import { fmtUSD } from "./money";

export const BENEFIT_WINDOW_DAYS = 30;
export const BENEFIT_WEIGHT = 0.25;
export const URGENCY_WEIGHT = 50;
export const OVERRIDE_BAND = 0.05;

export function scoreOf(productionUSD: number, expiringUsableBenefitUSD: number, clinicalUrgency: number): number {
  return productionUSD + BENEFIT_WEIGHT * expiringUsableBenefitUSD + URGENCY_WEIGHT * clinicalUrgency;
}

function insurancePlain(b: BenefitClock): string {
  if (!b.carrier) return "No insurance (pays directly)";
  if (b.remainingAnnualMaxUSD === 0) return "Insurance already used up this year";
  if (b.expiringUsableBenefitUSD > 0) return `${fmtUSD(b.expiringUsableBenefitUSD)} of coverage expires in ${b.daysToReset} days`;
  return `${fmtUSD(b.usableBenefitUSD)} of coverage, no deadline soon (resets in ${b.daysToReset} days)`;
}

/** Joins tool outputs into one row per candidate (vetoed candidates included, flagged). */
export function buildRows(
  candidates: CandidateProfile[],
  tx: TxValue[],
  benefits: BenefitClock[],
  safety: SafetyCheck[],
  vetoedIds: ReadonlySet<string>,
): Omit<ScoredRow, "score">[] {
  return candidates.map((c) => {
    const t = tx.find((x) => x.candidateId === c.id)!;
    const b = benefits.find((x) => x.candidateId === c.id)!;
    const s = safety.find((x) => x.candidateId === c.id);
    const firstVeto = s?.vetoes[0] ?? null;
    return {
      candidateId: c.id,
      name: c.name,
      firstName: c.firstName,
      plainProcedure: c.plainProcedure,
      codes: summarizeCodes(c.procedureCodes),
      productionUSD: t.productionUSD,
      clinicalUrgency: t.clinicalUrgency,
      usableBenefitUSD: b.usableBenefitUSD,
      expiringUsableBenefitUSD: b.expiringUsableBenefitUSD,
      patientCopayUSD: b.patientCopayUSD,
      remainingAnnualMaxUSD: b.remainingAnnualMaxUSD,
      daysToReset: b.daysToReset,
      carrier: b.carrier,
      insurancePlain: insurancePlain(b),
      vetoed: vetoedIds.has(c.id),
      vetoPlain: vetoedIds.has(c.id) ? (firstVeto?.vetoPlain ?? null) : null,
      vetoReason: vetoedIds.has(c.id) ? (firstVeto?.reason ?? null) : null,
    };
  });
}

export function summarizeCodes(codes: string[]): string {
  const counts = new Map<string, number>();
  for (const c of codes) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts].map(([c, n]) => (n > 1 ? `${c} x${n}` : c)).join(", ");
}

const byScore = (a: ScoredRow, b: ScoredRow) => b.score - a.score || a.candidateId.localeCompare(b.candidateId);

/** score = productionUSD + 0.25 × expiringUsableBenefitUSD + 50 × clinicalUrgency, sorted desc. */
export function scoreCandidates(rows: Omit<ScoredRow, "score">[]): ScoredRow[] {
  return rows
    .map((r) => ({ ...r, score: scoreOf(r.productionUSD, r.expiringUsableBenefitUSD, r.clinicalUrgency) }))
    .sort(byScore);
}

/** Each advocate's starting candidate, chosen by code. */
export function pickChampions(eligible: ScoredRow[]): Champions | null {
  if (eligible.length === 0) return null;
  const production = [...eligible].sort(
    (a, b) =>
      b.productionUSD + URGENCY_WEIGHT * b.clinicalUrgency - (a.productionUSD + URGENCY_WEIGHT * a.clinicalUrgency) ||
      a.candidateId.localeCompare(b.candidateId),
  )[0];
  const benefits = [...eligible].sort(
    (a, b) =>
      b.expiringUsableBenefitUSD - a.expiringUsableBenefitUSD ||
      a.patientCopayUSD - b.patientCopayUSD ||
      a.candidateId.localeCompare(b.candidateId),
  )[0];
  return { production: production.candidateId, benefits: benefits.candidateId };
}

export function decideRoute(eligibleCount: number, champions: Champions | null): { route: Route; debateSkippedReason: DebateSkippedReason | null } {
  if (eligibleCount === 0) return { route: "escalate", debateSkippedReason: null };
  if (eligibleCount === 1) return { route: "single", debateSkippedReason: "single_candidate" };
  if (champions && champions.production === champions.benefits) return { route: "consensus", debateSkippedReason: "consensus" };
  return { route: "debate", debateSkippedReason: null };
}

export function bandFloor(rank1Score: number): number {
  return (1 - OVERRIDE_BAND) * rank1Score;
}

export type VerdictValidation = {
  accepted: boolean;
  winnerCandidateId: string;
  isOverride: boolean;
  fallbackReason: FallbackReason | null;
  citedTurn: DebateTurn | null;
};

/**
 * Accepts the superior's pick only if it is eligible and either rank 1, or inside the override band
 * and citing a valid transcript turn that argued for it. Otherwise the code's rank 1 wins.
 */
export function validateVerdict(
  pick: { winnerCandidateId: string; citedTurn: { side: Side; round: number } | null },
  eligibleRanked: ScoredRow[],
  transcript: DebateTurn[],
): VerdictValidation {
  const rank1 = eligibleRanked[0];
  if (!rank1) throw new Error("validateVerdict requires at least one eligible candidate");
  const reject = (fallbackReason: FallbackReason): VerdictValidation => ({
    accepted: false,
    winnerCandidateId: rank1.candidateId,
    isOverride: false,
    fallbackReason,
    citedTurn: null,
  });

  const findTurn = (c: { side: Side; round: number } | null) =>
    c ? (transcript.find((t) => t.side === c.side && t.round === c.round && t.valid) ?? null) : null;

  const winner = eligibleRanked.find((r) => r.candidateId === pick.winnerCandidateId && !r.vetoed);
  if (!winner) return reject("invalid_candidate");

  if (winner.candidateId === rank1.candidateId) {
    const t = findTurn(pick.citedTurn);
    return {
      accepted: true,
      winnerCandidateId: winner.candidateId,
      isOverride: false,
      fallbackReason: null,
      citedTurn: t && t.candidateId === winner.candidateId ? t : null,
    };
  }
  if (winner.score < bandFloor(rank1.score)) return reject("outside_override_band");
  const t = findTurn(pick.citedTurn);
  if (!t || t.candidateId !== winner.candidateId) return reject("uncited_override");
  return { accepted: true, winnerCandidateId: winner.candidateId, isOverride: true, fallbackReason: null, citedTurn: t };
}

export function computeOutcome(winner: ScoredRow): Outcome {
  return {
    totalRevenueRescued: winner.productionUSD,
    benefitsCaptured: winner.usableBenefitUSD,
    patientCopay: winner.patientCopayUSD,
  };
}

export function pickBackup(eligibleRanked: ScoredRow[], winnerId: string): string | null {
  return eligibleRanked.find((r) => r.candidateId !== winnerId)?.candidateId ?? null;
}

export function pickOverruled(allRanked: ScoredRow[], eligibleRanked: ScoredRow[], winnerId: string, isOverride: boolean): string | null {
  if (isOverride) return eligibleRanked[0]?.candidateId ?? null;
  const winner = allRanked.find((r) => r.candidateId === winnerId);
  if (!winner) return null;
  const higherVetoed = allRanked.filter((r) => r.vetoed && r.score > winner.score).sort(byScore);
  return higherVetoed[0]?.candidateId ?? null;
}

export function computeLosingSide(transcript: DebateTurn[], winnerId: string): Side | "both" | null {
  const rebut = (side: Side) => transcript.find((t) => t.side === side && t.round === 2);
  const p = rebut("production");
  const b = rebut("benefits");
  if (!p && !b) return null;
  const pDiff = p ? p.candidateId !== winnerId : false;
  const bDiff = b ? b.candidateId !== winnerId : false;
  if (pDiff && bDiff) return "both";
  if (pDiff) return "production";
  if (bDiff) return "benefits";
  return null;
}
