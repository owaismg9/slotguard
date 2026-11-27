import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { invokeStructured } from "@/lib/llm/client";
import type { AdvocateOutput, DebateTurn, NodeName, Side } from "@/lib/schemas/slotguard";
import { AdvocateOutputSchema } from "@/lib/schemas/slotguard";
import { assertGroundedDollars } from "@/lib/tools/grounding";
import { checkPlainLanguage } from "@/lib/tools/plainLanguage";
import { advocateSystem, contextBlock } from "../prompts";
import { advocateTemplate, toCtxRow, type AdvocateCtx } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { allowedToolAmounts, markRunning, resolveGetModel } from "./common";
import { withFallback } from "./withFallback";

export const ADVOCATE_NODE: Record<Side, Record<1 | 2, NodeName>> = {
  production: { 1: "productionAdvocateOpen", 2: "productionAdvocateRebut" },
  benefits: { 1: "benefitsAdvocateOpen", 2: "benefitsAdvocateRebut" },
};

const MAX_WORDS = 60;

/** Builds one of the four debate nodes. Code checks eligibility, champion match, and grounding. */
export function makeAdvocateNode(side: Side, round: 1 | 2) {
  const node = ADVOCATE_NODE[side][round];
  return async function advocateNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
    markRunning(config, node);
    const eligible = state.eligibleCandidates;
    const champions = state.champions!;
    const championId = champions[side];
    const ctx: AdvocateCtx = {
      side,
      round,
      slotMins: state.slot.durationMins,
      yourChampion: championId,
      rank1: eligible[0].candidateId,
      nearTieFloor: state.ranking.bandFloor,
      eligible: eligible.map(toCtxRow),
      openings:
        round === 2
          ? state.debateTranscript.filter((t) => t.round === 1).map((t) => ({ side: t.side, candidateId: t.candidateId, argument: t.argument }))
          : [],
      specialistNotes: { revenue: state.txResult.rationales, insurance: state.benefitsResult.rationales },
    };

    const getModel = resolveGetModel(config);
    const res = await withFallback<AdvocateOutput>(
      node,
      config,
      () =>
        invokeStructured({
          getModel,
          tier: "fast",
          options: { temperature: 0.2, maxTokens: 300 },
          schema: AdvocateOutputSchema,
          name: "advocate_turn",
          system: advocateSystem(side, round),
          user: contextBlock(round === 1 ? "Write your opening argument." : "Write your rebuttal.", ctx),
        }),
      () => advocateTemplate(ctx),
    );

    const out = res.value;
    let valid = true;
    let invalidReason: string | null = null;
    if (!eligible.some((r) => r.candidateId === out.candidateId)) {
      valid = false;
      invalidReason = "candidate is not eligible";
    } else if (round === 1 && out.candidateId !== championId) {
      valid = false;
      invalidReason = "opening does not argue for this side's champion";
    }
    const grounding = assertGroundedDollars(out.argument, allowedToolAmounts(state));
    const plain = checkPlainLanguage(out.argument);
    const words = out.argument.trim().split(/\s+/).length;

    const turn: DebateTurn = {
      side,
      round,
      candidateId: out.candidateId,
      argument: out.argument,
      citedFacts: out.citedFacts,
      concedes: round === 2 ? Boolean(out.concedes) : false,
      valid,
      invalidReason,
      groundingFlags: grounding.ungrounded,
      plainLanguageFlags: plain.hits,
      fallback: res.usedFallback,
    };

    const log = [
      `${node}: { candidateId: ${turn.candidateId}, round: ${round}${round === 2 ? `, concedes: ${turn.concedes}` : ""} }; valid ${valid}${invalidReason ? ` (${invalidReason})` : ""}; grounding ${grounding.ok ? "pass" : `FLAGGED ${grounding.ungrounded.join(", ")}`}`,
    ];
    if (!plain.ok) log.push(`${node}: plain-language flags ${plain.hits.join(", ")}`);
    if (words > MAX_WORDS) log.push(`${node}: argument is ${words} words (limit ${MAX_WORDS})`);

    return {
      debateTranscript: [turn],
      nodeErrors: res.nodeErrors,
      activityLog: [...res.activityLog, ...log.map((text) => ({ node, text }))],
    };
  };
}
