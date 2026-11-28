import type { NodeName, Route } from "@/lib/schemas/slotguard";

export const NODE_META: Record<NodeName, { label: string; sub: string; role: string }> = {
  triage: { label: "Intake", sub: "reads the note", role: "Reads the front desk's message and finds waiting-list patients who fit the slot. If the note disagrees with the schedule, the schedule wins." },
  txMiner: { label: "Revenue Analyst", sub: "prices treatment", role: "Looks up what each patient's treatment is worth and how medically urgent it is. Prices come from the clinic's fee list, never from the AI." },
  benefitsClock: { label: "Insurance Analyst", sub: "checks deadlines", role: "Works out how much insurance coverage each patient can still use, when it expires, and what the patient would pay." },
  labGuardrail: { label: "Safety Reviewer", sub: "can veto", role: "Blocks any patient who can't safely be treated today, such as a crown not back from the lab or required antibiotics not confirmed. Its vetoes cannot be overruled." },
  rankEligible: { label: "Ranking", sub: "fixed rules, no AI", role: "Removes blocked patients, scores the rest with a fixed formula, and decides whether a debate is needed." },
  productionAdvocateOpen: { label: "Revenue Advocate", sub: "opening", role: "Argues for the patient who brings the most revenue and medical urgency." },
  benefitsAdvocateOpen: { label: "Patient Advocate", sub: "opening", role: "Argues for the patient with expiring insurance coverage or the lowest cost to them." },
  productionAdvocateRebut: { label: "Revenue Advocate", sub: "rebuttal", role: "Responds to the other side. May concede if its patient is clearly behind." },
  benefitsAdvocateRebut: { label: "Patient Advocate", sub: "rebuttal", role: "Responds to the other side. May concede if its patient is clearly behind." },
  superiorConductor: { label: "Final Decision", sub: "senior AI", role: "A stronger AI weighs the debate. It may only pick a different patient than the rules if the two are within 5% and it cites a supporting argument." },
  outreachCopy: { label: "Patient Message", sub: "drafts the text", role: "Writes the text message and the front desk's call script. Every dollar figure must match the calculated numbers. If the dentist is late or out, it also writes an apology to the patient who was booked." },
  frontDeskEscalate: { label: "Front Desk", sub: "no AI", role: "If nobody can safely take the slot, hands it back to the front desk with the reasons, plus a message for the booked patient if the dentist is late or out." },
};

export const ALL_NODES = Object.keys(NODE_META) as NodeName[];

export type StepKey = "triage" | "specialists" | "rank" | "openings" | "rebuttals" | "superior" | "outreach" | "escalate";

export const STEP_NODES: Record<StepKey, NodeName[]> = {
  triage: ["triage"],
  specialists: ["txMiner", "benefitsClock", "labGuardrail"],
  rank: ["rankEligible"],
  openings: ["productionAdvocateOpen", "benefitsAdvocateOpen"],
  rebuttals: ["productionAdvocateRebut", "benefitsAdvocateRebut"],
  superior: ["superiorConductor"],
  outreach: ["outreachCopy"],
  escalate: ["frontDeskEscalate"],
};

export function stepOf(node: NodeName): StepKey {
  return (Object.keys(STEP_NODES) as StepKey[]).find((k) => STEP_NODES[k].includes(node))!;
}

/** Steps on the path for a route (before the route is known, the full debate path is assumed). */
export function stepsFor(route: Route | null): StepKey[] {
  const head: StepKey[] = ["triage", "specialists", "rank"];
  if (route === "escalate") return [...head, "escalate"];
  if (route === "single" || route === "consensus") return [...head, "superior", "outreach"];
  return [...head, "openings", "rebuttals", "superior", "outreach"];
}

export const AGENT_CALLS: Record<Route, { haiku: number; sonnet: number }> = {
  debate: { haiku: 9, sonnet: 1 },
  consensus: { haiku: 5, sonnet: 1 },
  single: { haiku: 5, sonnet: 1 },
  escalate: { haiku: 4, sonnet: 0 },
};
