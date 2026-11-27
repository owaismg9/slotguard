import type { BenefitClock, CandidateProfile, RankingData, SafetyCheck, TxValue } from "@/lib/schemas/slotguard";
import type { Scenario } from "@/lib/fixtures/scenario";
import { getAsapPool } from "./asapPool";
import { priceTxPlans } from "./txValue";
import { evaluateBenefitClock } from "./benefitClock";
import { checkLabAndClinicalSafety } from "./labSafety";
import { bandFloor, buildRows, decideRoute, pickChampions, scoreCandidates } from "./scoring";
import { naiveBaseline } from "./baseline";

/** Deterministic ranking from tool outputs: veto merge, pre-filter, scoring, champions, route. */
export function rankFromTools(
  candidates: CandidateProfile[],
  tx: TxValue[],
  benefits: BenefitClock[],
  safety: SafetyCheck[],
): RankingData {
  const vetoedIds = new Set(safety.filter((s) => s.vetoes.length > 0).map((s) => s.candidateId));
  const rows = scoreCandidates(buildRows(candidates, tx, benefits, safety, vetoedIds));
  const eligible = rows.filter((r) => !vetoedIds.has(r.candidateId));
  const champions = pickChampions(eligible);
  const { route, debateSkippedReason } = decideRoute(eligible.length, champions);
  const rank1 = eligible[0] ?? null;
  return {
    rows,
    eligibleIds: eligible.map((r) => r.candidateId),
    vetoedIds: rows.filter((r) => r.vetoed).map((r) => r.candidateId),
    rank1Id: rank1?.candidateId ?? null,
    bandFloor: rank1 ? bandFloor(rank1.score) : 0,
    champions,
    route,
    debateSkippedReason,
    naiveBaselineId: naiveBaseline(rows)?.candidateId ?? null,
  };
}

/** Runs every deterministic tool for a scenario (used by tests and the pre-run situation view). */
export function evaluateScenario(scenario: Scenario) {
  const candidates = getAsapPool(scenario);
  const tx = priceTxPlans(candidates);
  const benefits = evaluateBenefitClock(candidates, tx, scenario.asOfDate);
  const safety = checkLabAndClinicalSafety(candidates, scenario);
  const ranking = rankFromTools(candidates, tx, benefits, safety);
  return { candidates, tx, benefits, safety, ranking };
}
