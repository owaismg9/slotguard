import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { invokeStructured } from "@/lib/llm/client";
import type { RationaleOutput } from "@/lib/schemas/slotguard";
import { RationaleOutputSchema } from "@/lib/schemas/slotguard";
import { priceTxPlans } from "@/lib/tools/txValue";
import { fmtUSD } from "@/lib/tools/money";
import { TX_SYSTEM, contextBlock } from "../prompts";
import { txRationalesTemplate, type TxRationaleCtx } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { emit, markRunning, resolveGetModel } from "./common";
import { withFallback } from "./withFallback";

/** Keeps one rationale per known candidate; fills gaps from the template. */
export function alignRationales(got: RationaleOutput["rationales"], fallback: RationaleOutput["rationales"]): RationaleOutput["rationales"] {
  return fallback.map((f) => got.find((g) => g.candidateId === f.candidateId && g.rationale.trim()) ?? f);
}

export async function txMinerNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "txMiner");
  const values = priceTxPlans(state.candidates);
  const ctx: TxRationaleCtx = {
    candidates: state.candidates.map((c) => {
      const v = values.find((x) => x.candidateId === c.id)!;
      return { candidateId: c.id, firstName: c.firstName, plainProcedure: c.plainProcedure, productionUSD: v.productionUSD, clinicalUrgency: v.clinicalUrgency, urgencyReason: c.urgencyReason };
    }),
  };
  const template = txRationalesTemplate(ctx).rationales;
  const getModel = resolveGetModel(config);
  const res = await withFallback(
    "txMiner",
    config,
    () =>
      invokeStructured({
        getModel,
        tier: "fast",
        options: { temperature: 0.1, maxTokens: 450 },
        schema: RationaleOutputSchema,
        name: "tx_rationales",
        system: TX_SYSTEM,
        user: contextBlock("Write one urgency rationale per candidate.", ctx),
      }),
    () => ({ rationales: template }),
  );
  const rationales = alignRationales(res.value.rationales, template);
  const summary = `priceTxPlans: ${values.map((v) => `${v.candidateId} ${fmtUSD(v.productionUSD)}, urgency ${v.clinicalUrgency}`).join("; ")}`;
  emit(config, { type: "data-tool-result", id: "txMiner:priceTxPlans", data: { node: "txMiner", tool: "priceTxPlans", summary, values, rationales } });
  return {
    txResult: { values, rationales },
    nodeErrors: res.nodeErrors,
    activityLog: [...res.activityLog, { node: "txMiner", text: summary }],
  };
}
