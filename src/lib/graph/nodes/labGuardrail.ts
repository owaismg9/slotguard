import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { invokeStructured } from "@/lib/llm/client";
import type { SafetyCheck } from "@/lib/schemas/slotguard";
import { LabGuardrailOutputSchema } from "@/lib/schemas/slotguard";
import { checkLabAndClinicalSafety, checkLlmVetoes } from "@/lib/tools/labSafety";
import { LAB_SYSTEM, contextBlock } from "../prompts";
import { labReviewTemplate, type LabReviewCtx } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { emit, markRunning, resolveGetModel } from "./common";
import { withFallback } from "./withFallback";

export async function labGuardrailNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "labGuardrail");
  const toolChecks = checkLabAndClinicalSafety(state.candidates, state.scenario);
  const ctx: LabReviewCtx = {
    candidates: state.candidates.map((c) => {
      const s = toolChecks.find((x) => x.candidateId === c.id)!;
      return { candidateId: c.id, firstName: c.firstName, clinicalNotes: c.clinicalNotes, toolStatus: s.status, toolReasons: s.vetoes.map((v) => v.reason) };
    }),
  };
  const getModel = resolveGetModel(config);
  const res = await withFallback(
    "labGuardrail",
    config,
    () =>
      invokeStructured({
        getModel,
        tier: "fast",
        options: { temperature: 0.1, maxTokens: 450 },
        schema: LabGuardrailOutputSchema,
        name: "lab_review",
        system: LAB_SYSTEM,
        user: contextBlock("Review each candidate for safety blockers.", ctx),
      }),
    () => labReviewTemplate(ctx),
  );

  const toolVetoed = new Set(toolChecks.filter((c) => c.status === "VETOED").map((c) => c.candidateId));
  const llm = checkLlmVetoes(
    res.value.addedVetoes.filter((v) => !toolVetoed.has(v.candidateId)),
    state.candidates,
  );

  // Merge: tool vetoes are authoritative; LLM can only add verified vetoes.
  const checks: SafetyCheck[] = toolChecks.map((c) => {
    const added = llm.accepted.filter((v) => v.candidateId === c.candidateId);
    const vetoes = [...c.vetoes, ...added];
    return { candidateId: c.candidateId, status: vetoes.length ? "VETOED" : "APPROVED", vetoes };
  });

  for (const c of checks) for (const v of c.vetoes) emit(config, { type: "data-veto", id: `veto-${v.candidateId}-${v.category}`, data: v });
  for (const f of llm.flags) emit(config, { type: "data-flag", id: `flag-${f.candidateId}-${f.category}`, data: f });

  const vetoLines = checks.flatMap((c) => c.vetoes.map((v) => `VETO ${v.candidateId} (${v.source}): ${v.reason}`));
  const summary = `checkLabAndClinicalSafety: ${vetoLines.length ? vetoLines.join("; ") : "all approved"}`;
  emit(config, { type: "data-tool-result", id: "labGuardrail:checkLabAndClinicalSafety", data: { node: "labGuardrail", tool: "checkLabAndClinicalSafety", summary, checks } });

  return {
    labResult: { checks, flags: llm.flags, assessments: res.value.assessments },
    nodeErrors: res.nodeErrors,
    activityLog: [
      ...res.activityLog,
      { node: "labGuardrail", text: summary },
      ...llm.flags.map((f) => ({ node: "labGuardrail", text: `Critic veto downgraded to flag (${f.category} keyword missing): "${f.quotedNote}"` })),
      ...llm.rejected.map((r) => ({ node: "labGuardrail", text: `Critic veto rejected for ${r.candidateId}: ${r.reason}` })),
    ],
  };
}
