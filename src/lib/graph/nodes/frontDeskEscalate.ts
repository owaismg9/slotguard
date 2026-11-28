import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import type { BookedNotice } from "@/lib/schemas/slotguard";
import { getRuledOut } from "@/lib/tools/asapPool";
import { escalationTemplate, noticeCtxFor, noticeTemplate } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { markRunning } from "./common";

/** Safe branch when nobody is eligible: template only, no LLM call. */
export async function frontDeskEscalateNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "frontDeskEscalate");
  const escalation = escalationTemplate(state.ranking.rows, state.slot, getRuledOut(state.scenario));
  const absence = state.slot.providerAbsence;
  let bookedNotice: BookedNotice | undefined;
  if (absence) {
    const n = noticeTemplate(noticeCtxFor(absence));
    bookedNotice = { patientName: absence.bookedPatient.name, smsMessage: n.noticeSms, frontDeskScript: n.noticeScript, source: "template", templateReason: null };
  }
  return {
    escalation,
    ...(bookedNotice ? { bookedNotice } : {}),
    activityLog: [{ node: "frontDeskEscalate", text: "frontDeskEscalate: template, 0 LLM calls" }],
  };
}
