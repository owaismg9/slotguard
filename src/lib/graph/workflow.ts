import { END, START, StateGraph } from "@langchain/langgraph";
import { SlotGuardState } from "./state";
import { triageNode } from "./nodes/triage";
import { txMinerNode } from "./nodes/txMiner";
import { benefitsClockNode } from "./nodes/benefitsClock";
import { labGuardrailNode } from "./nodes/labGuardrail";
import { rankEligibleNode, routeAfterRank } from "./nodes/rankEligible";
import { makeAdvocateNode } from "./nodes/advocate";
import { superiorConductorNode } from "./nodes/superiorConductor";
import { outreachCopyNode } from "./nodes/outreachCopy";
import { frontDeskEscalateNode } from "./nodes/frontDeskEscalate";

/** Longest path is 7 supersteps; the limit leaves headroom while forbidding loops. */
export const RECURSION_LIMIT = 10;

export function buildWorkflow() {
  return new StateGraph(SlotGuardState)
    .addNode("triage", triageNode)
    .addNode("txMiner", txMinerNode)
    .addNode("benefitsClock", benefitsClockNode)
    .addNode("labGuardrail", labGuardrailNode)
    .addNode("rankEligible", rankEligibleNode)
    .addNode("productionAdvocateOpen", makeAdvocateNode("production", 1))
    .addNode("benefitsAdvocateOpen", makeAdvocateNode("benefits", 1))
    .addNode("productionAdvocateRebut", makeAdvocateNode("production", 2))
    .addNode("benefitsAdvocateRebut", makeAdvocateNode("benefits", 2))
    .addNode("superiorConductor", superiorConductorNode)
    .addNode("outreachCopy", outreachCopyNode)
    .addNode("frontDeskEscalate", frontDeskEscalateNode)
    .addEdge(START, "triage")
    .addEdge("triage", "txMiner")
    .addEdge("triage", "benefitsClock")
    .addEdge("triage", "labGuardrail")
    .addEdge(["txMiner", "benefitsClock", "labGuardrail"], "rankEligible")
    .addConditionalEdges("rankEligible", routeAfterRank, [
      "productionAdvocateOpen",
      "benefitsAdvocateOpen",
      "superiorConductor",
      "frontDeskEscalate",
    ])
    .addEdge(["productionAdvocateOpen", "benefitsAdvocateOpen"], "productionAdvocateRebut")
    .addEdge(["productionAdvocateOpen", "benefitsAdvocateOpen"], "benefitsAdvocateRebut")
    .addEdge(["productionAdvocateRebut", "benefitsAdvocateRebut"], "superiorConductor")
    .addEdge("superiorConductor", "outreachCopy")
    .addEdge("outreachCopy", END)
    .addEdge("frontDeskEscalate", END)
    .compile();
}

let compiled: ReturnType<typeof buildWorkflow> | null = null;

export function getWorkflow() {
  compiled ??= buildWorkflow();
  return compiled;
}
