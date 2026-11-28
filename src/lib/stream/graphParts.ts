import type { GetModel } from "@/lib/llm/client";
import type { Scenario } from "@/lib/fixtures/scenario";
import type { DebateTurn, NodeErrorEntry, NodeName, SlotGuardDataPart } from "@/lib/schemas/slotguard";
import { LLM_NODES } from "@/lib/schemas/slotguard";
import type { GraphUpdate } from "@/lib/graph/state";
import { RECURSION_LIMIT, getWorkflow } from "@/lib/graph/workflow";

/** Converts one node's "updates" chunk into data parts (content first, then the done status). */
export function mapNodeUpdate(node: string, update: GraphUpdate): SlotGuardDataPart[] {
  const parts: SlotGuardDataPart[] = [];
  const name = node as NodeName;
  for (const turn of (update.debateTranscript ?? []) as DebateTurn[]) {
    parts.push({ type: "data-debate", id: `${turn.side}-${turn.round}`, data: turn });
  }
  if (update.verdict && update.outcome && update.verdictSource) {
    parts.push({
      type: "data-verdict",
      id: "verdict",
      data: {
        ...update.verdict,
        verdictSource: update.verdictSource,
        fallbackReason: update.fallbackReason ?? null,
        backupCandidateId: update.backupCandidateId ?? null,
        overruledCandidateId: update.overruledCandidateId ?? null,
        losingSide: update.losingSide ?? null,
        outcome: update.outcome,
      },
    });
  }
  if (update.outreach) parts.push({ type: "data-outreach", id: "outreach", data: update.outreach });
  if (update.bookedNotice) parts.push({ type: "data-notice", id: "notice", data: update.bookedNotice });
  if (update.escalation) parts.push({ type: "data-escalation", id: "escalation", data: update.escalation });
  parts.push({
    type: "data-agent-status",
    id: name,
    data: {
      node: name,
      status: "done",
      llm: LLM_NODES.has(name),
      usedFallback: ((update.nodeErrors ?? []) as NodeErrorEntry[]).some((e) => e.node === name),
      at: Date.now(),
    },
  });
  return parts;
}

/**
 * Runs the graph with streamMode ["updates", "custom"] and yields typed UI data parts.
 * "custom" chunks come from config.writer inside nodes (running status, tool results, vetoes, errors).
 */
export async function* streamGraphParts(scenario: Scenario, opts: { getModel?: GetModel; signal?: AbortSignal } = {}): AsyncGenerator<SlotGuardDataPart> {
  const graph = getWorkflow();
  const stream = await graph.stream(
    { presetId: scenario.presetId, scenario },
    {
      streamMode: ["updates", "custom"],
      recursionLimit: RECURSION_LIMIT,
      configurable: opts.getModel ? { getModel: opts.getModel } : {},
      signal: opts.signal,
    },
  );
  for await (const chunk of stream) {
    const [mode, payload] = chunk as unknown as [string, unknown];
    if (mode === "custom") {
      yield payload as SlotGuardDataPart;
    } else if (mode === "updates") {
      for (const [node, update] of Object.entries(payload as Record<string, GraphUpdate>)) {
        yield* mapNodeUpdate(node, update ?? {});
      }
    }
  }
}

/** Successful AI calls only: a node that fell back to its deterministic template is not counted. */
export function countLlmCalls(parts: SlotGuardDataPart[]): number {
  return parts.filter((p) => p.type === "data-agent-status" && p.data.status === "done" && p.data.llm && !p.data.usedFallback).length;
}
