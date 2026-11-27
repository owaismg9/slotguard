import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { getModel as defaultGetModel, type GetModel } from "@/lib/llm/client";
import type { NodeName, SlotGuardDataPart } from "@/lib/schemas/slotguard";
import { LLM_NODES } from "@/lib/schemas/slotguard";
import type { GraphState } from "../state";

/** Nodes resolve the model factory from config so tests can inject a scripted fake. */
export function resolveGetModel(config: LangGraphRunnableConfig): GetModel {
  return (config.configurable?.getModel as GetModel | undefined) ?? defaultGetModel;
}

export function emit(config: LangGraphRunnableConfig, part: SlotGuardDataPart): void {
  config.writer?.(part);
}

export function markRunning(config: LangGraphRunnableConfig, node: NodeName): void {
  emit(config, { type: "data-agent-status", id: node, data: { node, status: "running", llm: LLM_NODES.has(node), at: Date.now() } });
}

/** Every money amount produced by the run's deterministic tools. */
export function allowedToolAmounts(state: Pick<GraphState, "txResult" | "benefitsResult">): number[] {
  const out = new Set<number>();
  for (const t of state.txResult?.values ?? []) {
    out.add(t.productionUSD);
    for (const l of t.lines) out.add(l.feeUSD);
  }
  for (const b of state.benefitsResult?.values ?? []) {
    [b.insurerShareUSD, b.remainingAnnualMaxUSD, b.usableBenefitUSD, b.expiringUsableBenefitUSD, b.patientCopayUSD].forEach((v) => out.add(v));
  }
  return [...out];
}
