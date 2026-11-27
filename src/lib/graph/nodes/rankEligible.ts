import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { rankFromTools } from "@/lib/tools/pipeline";
import { fmtScore } from "@/lib/tools/money";
import type { GraphState, GraphUpdate } from "../state";
import { emit, markRunning } from "./common";

/** Deterministic gate (no LLM): veto merge, pre-filter, scoring, champions, route. */
export async function rankEligibleNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "rankEligible");
  const ranking = rankFromTools(state.candidates, state.txResult.values, state.benefitsResult.values, state.labResult.checks);
  const eligibleCandidates = ranking.rows.filter((r) => !r.vetoed);
  const rank1 = eligibleCandidates[0];
  const summary = rank1
    ? `rankEligible: rank 1 ${rank1.candidateId} (${fmtScore(rank1.score)}), band floor ${fmtScore(ranking.bandFloor)}, champions ${ranking.champions?.production}/${ranking.champions?.benefits}, route=${ranking.route}`
    : "rankEligible: 0 eligible, route=escalate";
  emit(config, { type: "data-tool-result", id: "rankEligible:scoreCandidates", data: { node: "rankEligible", tool: "scoreCandidates", summary, ranking } });
  return {
    vetoedIds: ranking.vetoedIds,
    criticFlags: state.labResult.flags,
    eligibleCandidates,
    ranking,
    champions: ranking.champions,
    debateSkippedReason: ranking.debateSkippedReason,
    activityLog: [{ node: "rankEligible", text: summary }],
  };
}

/** State-derived routing; never parsed from LLM text. */
export function routeAfterRank(state: GraphState): "frontDeskEscalate" | "superiorConductor" | ("productionAdvocateOpen" | "benefitsAdvocateOpen")[] {
  const n = state.eligibleCandidates.length;
  if (n === 0) return "frontDeskEscalate";
  if (n === 1 || !state.champions || state.champions.production === state.champions.benefits) return "superiorConductor";
  return ["productionAdvocateOpen", "benefitsAdvocateOpen"];
}
