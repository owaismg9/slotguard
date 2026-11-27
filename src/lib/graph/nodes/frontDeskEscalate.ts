import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { escalationTemplate } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { markRunning } from "./common";

/** Safe branch when nobody is eligible: template only, no LLM call. */
export async function frontDeskEscalateNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "frontDeskEscalate");
  const escalation = escalationTemplate(state.ranking.rows, state.slot.startLabel);
  return {
    escalation,
    activityLog: [{ node: "frontDeskEscalate", text: "frontDeskEscalate: template, 0 LLM calls" }],
  };
}
