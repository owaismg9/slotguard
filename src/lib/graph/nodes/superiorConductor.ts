import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { invokeStructured } from "@/lib/llm/client";
import type { FallbackReason, SuperiorOutput, Verdict } from "@/lib/schemas/slotguard";
import { SuperiorOutputSchema } from "@/lib/schemas/slotguard";
import { assertGroundedDollars } from "@/lib/tools/grounding";
import { checkPlainLanguage } from "@/lib/tools/plainLanguage";
import { computeLosingSide, computeOutcome, pickBackup, pickOverruled, validateVerdict } from "@/lib/tools/scoring";
import { SUPERIOR_SYSTEM, contextBlock } from "../prompts";
import { fallbackSummary, overrideSummary, rulesSummary, superiorTemplate, toCtxRow, type SuperiorCtx } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { allowedToolAmounts, markRunning, resolveGetModel } from "./common";
import { withFallback } from "./withFallback";

export async function superiorConductorNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "superiorConductor");
  const eligible = state.eligibleCandidates;
  const rank1 = eligible[0];
  const route = state.ranking.route === "escalate" ? "single" : state.ranking.route;
  const ctx: SuperiorCtx = {
    eligible: eligible.map(toCtxRow),
    rank1Id: rank1.candidateId,
    nearTieFloor: state.ranking.bandFloor,
    transcript: state.debateTranscript.map((t) => ({ side: t.side, round: t.round, candidateId: t.candidateId, argument: t.argument, concedes: t.concedes, valid: t.valid })),
    route,
  };

  const getModel = resolveGetModel(config);
  const res = await withFallback<SuperiorOutput>(
    "superiorConductor",
    config,
    () =>
      invokeStructured({
        getModel,
        tier: "smart",
        options: { temperature: 0.1, maxTokens: 500 },
        schema: SuperiorOutputSchema,
        name: "superior_verdict",
        system: SUPERIOR_SYSTEM,
        user: contextBlock(
          state.debateTranscript.length ? "Weigh the debate and decide." : `There was no debate (${state.debateSkippedReason ?? "skipped"}). Decide.`,
          { ...ctx, debateSkippedReason: state.debateSkippedReason },
        ),
      }),
    () => superiorTemplate(ctx),
  );

  const llm = res.value;
  const v = validateVerdict(
    { winnerCandidateId: llm.winnerCandidateId, citedTurn: llm.citedTurn },
    eligible,
    state.debateTranscript,
  );
  const winner = eligible.find((r) => r.candidateId === v.winnerCandidateId)!;
  const fallbackReason: FallbackReason | null = res.usedFallback ? "llm_error" : v.fallbackReason;
  const log: string[] = [];

  let verdictSummary = llm.verdictSummary;
  let rejectedLlmSummary: string | null = null;
  if (fallbackReason) {
    rejectedLlmSummary = res.usedFallback ? null : llm.verdictSummary;
    verdictSummary = fallbackSummary(fallbackReason, toCtxRow(rank1));
  } else {
    const plain = checkPlainLanguage(verdictSummary);
    if (!plain.ok) {
      log.push(`superiorConductor: plain-language flags ${plain.hits.join(", ")}; verdict summary replaced by template`);
      rejectedLlmSummary = verdictSummary;
      verdictSummary = v.isOverride && v.citedTurn ? overrideSummary(toCtxRow(winner), toCtxRow(rank1), v.citedTurn.side) : rulesSummary(ctx, toCtxRow(winner));
    }
  }
  const grounding = assertGroundedDollars(`${verdictSummary} ${llm.dissentExplanation}`, allowedToolAmounts(state));

  const verdict: Verdict = {
    winnerCandidateId: winner.candidateId,
    rank1Id: rank1.candidateId,
    citedTurn: v.citedTurn ? { side: v.citedTurn.side, round: v.citedTurn.round } : null,
    verdictSummary,
    dissentExplanation: llm.dissentExplanation,
    isOverride: v.isOverride,
    llmPick: res.usedFallback ? null : llm.winnerCandidateId,
    rejectedLlmSummary,
    groundingFlags: grounding.ungrounded,
  };

  log.unshift(
    `validateVerdict: ${fallbackReason ? `code_fallback (${fallbackReason})` : "accepted"}; LLM pick ${verdict.llmPick ?? "none"}; winner ${winner.candidateId}`,
  );
  if (!grounding.ok) log.push(`superiorConductor: grounding FLAGGED ${grounding.ungrounded.join(", ")}`);

  return {
    verdict,
    verdictSource: fallbackReason ? "code_fallback" : "llm",
    fallbackReason,
    outcome: computeOutcome(winner),
    backupCandidateId: pickBackup(eligible, winner.candidateId),
    overruledCandidateId: pickOverruled(state.ranking.rows, eligible, winner.candidateId, v.isOverride),
    losingSide: computeLosingSide(state.debateTranscript, winner.candidateId),
    nodeErrors: res.nodeErrors,
    activityLog: [...res.activityLog, ...log.map((text) => ({ node: "superiorConductor", text }))],
  };
}
