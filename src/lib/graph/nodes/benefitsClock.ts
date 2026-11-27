import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { invokeStructured } from "@/lib/llm/client";
import { RationaleOutputSchema } from "@/lib/schemas/slotguard";
import { priceTxPlans } from "@/lib/tools/txValue";
import { evaluateBenefitClock } from "@/lib/tools/benefitClock";
import { fmtUSD } from "@/lib/tools/money";
import { BENEFITS_SYSTEM, contextBlock } from "../prompts";
import { benefitRationalesTemplate, type BenefitRationaleCtx } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { emit, markRunning, resolveGetModel } from "./common";
import { withFallback } from "./withFallback";
import { alignRationales } from "./txMiner";

function insurancePlain(b: ReturnType<typeof evaluateBenefitClock>[number]): string {
  if (!b.carrier) return "no insurance, pays directly";
  if (b.remainingAnnualMaxUSD === 0) return "insurance already used up this year";
  if (b.expiringUsableBenefitUSD > 0) return `${fmtUSD(b.expiringUsableBenefitUSD)} of coverage usable on this visit expires in ${b.daysToReset} days`;
  return `${fmtUSD(b.usableBenefitUSD)} of coverage usable, resets in ${b.daysToReset} days`;
}

export async function benefitsClockNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "benefitsClock");
  const tx = priceTxPlans(state.candidates);
  const values = evaluateBenefitClock(state.candidates, tx, state.scenario.asOfDate);
  const ctx: BenefitRationaleCtx = {
    candidates: state.candidates.map((c) => {
      const b = values.find((x) => x.candidateId === c.id)!;
      return { candidateId: c.id, firstName: c.firstName, insurancePlain: insurancePlain(b), patientCopayUSD: b.patientCopayUSD, daysToReset: b.daysToReset, usableBenefitUSD: b.usableBenefitUSD, expiringUsableBenefitUSD: b.expiringUsableBenefitUSD };
    }),
  };
  const template = benefitRationalesTemplate(ctx).rationales;
  const getModel = resolveGetModel(config);
  const res = await withFallback(
    "benefitsClock",
    config,
    () =>
      invokeStructured({
        getModel,
        tier: "fast",
        options: { temperature: 0.1, maxTokens: 450 },
        schema: RationaleOutputSchema,
        name: "benefit_rationales",
        system: BENEFITS_SYSTEM,
        user: contextBlock("Write one insurance rationale per candidate.", ctx),
      }),
    () => ({ rationales: template }),
  );
  const rationales = alignRationales(res.value.rationales, template);
  const summary = `evaluateBenefitClock (as of ${state.scenario.asOfDate}): ${values
    .map((b) => `${b.candidateId} usable ${fmtUSD(b.usableBenefitUSD)}, expiring ${fmtUSD(b.expiringUsableBenefitUSD)}, copay ${fmtUSD(b.patientCopayUSD)}, reset ${b.daysToReset ?? "n/a"} d`)
    .join("; ")}`;
  emit(config, { type: "data-tool-result", id: "benefitsClock:evaluateBenefitClock", data: { node: "benefitsClock", tool: "evaluateBenefitClock", summary, values, rationales } });
  return {
    benefitsResult: { values, rationales },
    nodeErrors: res.nodeErrors,
    activityLog: [...res.activityLog, { node: "benefitsClock", text: summary }],
  };
}
