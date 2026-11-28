import type {
  AgentStatusData,
  BookedNotice,
  CriticFlag,
  DebateTurn,
  Escalation,
  NodeErrorEntry,
  NodeName,
  Outreach,
  RankingData,
  RunData,
  SafetyCheck,
  ScoredRow,
  SituationData,
  SlotGuardUIMessage,
  ToolResultData,
  VerdictData,
  Veto,
} from "@/lib/schemas/slotguard";

export type NodeStatus = "idle" | "running" | "done" | "skipped";

export type RunView = {
  run: RunData | null;
  status: Partial<Record<NodeName, AgentStatusData>>;
  order: NodeName[]; // nodes in the order they finished
  situation: SituationData | null;
  tools: Partial<Record<ToolResultData["tool"], ToolResultData>>;
  safety: SafetyCheck[];
  ranking: RankingData | null;
  vetoes: Veto[];
  flags: CriticFlag[];
  debate: DebateTurn[];
  verdict: VerdictData | null;
  outreach: Outreach | null;
  notice: BookedNotice | null;
  escalation: Escalation | null;
  errors: NodeErrorEntry[];
};

export const EMPTY_VIEW: RunView = {
  run: null,
  status: {},
  order: [],
  situation: null,
  tools: {},
  safety: [],
  ranking: null,
  vetoes: [],
  flags: [],
  debate: [],
  verdict: null,
  outreach: null,
  notice: null,
  escalation: null,
  errors: [],
};

/** Folds the assistant message's data parts into one view (parts with stable ids are already deduped by the SDK). */
export function deriveRunView(messages: SlotGuardUIMessage[]): RunView {
  const msg = [...messages].reverse().find((m) => m.role === "assistant");
  if (!msg) return EMPTY_VIEW;
  const v: RunView = { ...EMPTY_VIEW, status: {}, order: [], tools: {}, safety: [], vetoes: [], flags: [], debate: [], errors: [] };
  for (const p of msg.parts) {
    switch (p.type) {
      case "data-run":
        v.run = p.data;
        break;
      case "data-agent-status":
        v.status[p.data.node] = p.data;
        if (p.data.status === "done" && !v.order.includes(p.data.node)) v.order.push(p.data.node);
        break;
      case "data-tool-result": {
        const d = p.data;
        v.tools[d.tool] = d;
        if (d.node === "triage") v.situation = d.situation;
        if (d.node === "labGuardrail") v.safety = d.checks;
        if (d.node === "rankEligible") v.ranking = d.ranking;
        break;
      }
      case "data-veto":
        v.vetoes.push(p.data);
        break;
      case "data-flag":
        v.flags.push(p.data);
        break;
      case "data-debate":
        v.debate.push(p.data);
        break;
      case "data-verdict":
        v.verdict = p.data;
        break;
      case "data-outreach":
        v.outreach = p.data;
        break;
      case "data-notice":
        v.notice = p.data;
        break;
      case "data-escalation":
        v.escalation = p.data;
        break;
      case "data-node-error":
        v.errors.push(p.data);
        break;
    }
  }
  return v;
}

const ROUTE_NODES: Record<string, NodeName[]> = {
  debate: ["productionAdvocateOpen", "benefitsAdvocateOpen", "productionAdvocateRebut", "benefitsAdvocateRebut", "superiorConductor", "outreachCopy"],
  consensus: ["superiorConductor", "outreachCopy"],
  single: ["superiorConductor", "outreachCopy"],
  escalate: ["frontDeskEscalate"],
};
const HEAD: NodeName[] = ["triage", "txMiner", "benefitsClock", "labGuardrail", "rankEligible"];

export function nodeStatus(view: RunView, node: NodeName): NodeStatus {
  const s = view.status[node];
  if (s?.status === "done") return "done";
  if (s?.status === "running") return "running";
  const route = view.ranking?.route;
  if (route && !HEAD.includes(node) && !ROUTE_NODES[route].includes(node)) return "skipped";
  return "idle";
}

export function rowById(view: RunView, id: string | null | undefined): ScoredRow | null {
  if (!id) return null;
  return view.ranking?.rows.find((r) => r.candidateId === id) ?? null;
}

export function firstNameOf(view: RunView, id: string | null | undefined): string {
  if (!id) return "";
  return rowById(view, id)?.firstName ?? view.situation?.candidates.find((c) => c.id === id)?.firstName ?? id;
}
