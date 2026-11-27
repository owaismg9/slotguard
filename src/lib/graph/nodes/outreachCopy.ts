import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { invokeStructured } from "@/lib/llm/client";
import { CLINIC_NAME } from "@/lib/fixtures/syntheticClinic";
import type { Outreach } from "@/lib/schemas/slotguard";
import { OutreachOutputSchema } from "@/lib/schemas/slotguard";
import { assertGroundedDollars } from "@/lib/tools/grounding";
import { checkPlainLanguage } from "@/lib/tools/plainLanguage";
import { OUTREACH_SYSTEM, contextBlock } from "../prompts";
import { STOP_LINE, outreachTemplate, type OutreachCtx } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { markRunning, resolveGetModel } from "./common";
import { withFallback } from "./withFallback";

/** Receives only the validated winner's data; code appends the backup line and the opt-out line. */
export async function outreachCopyNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "outreachCopy");
  const winner = state.eligibleCandidates.find((r) => r.candidateId === state.verdict.winnerCandidateId)!;
  const backup = state.eligibleCandidates.find((r) => r.candidateId === state.backupCandidateId) ?? null;
  const ctx: OutreachCtx = {
    clinicName: CLINIC_NAME,
    winnerFirstName: winner.firstName,
    winnerName: winner.name,
    plainProcedure: winner.plainProcedure,
    slotStart: state.slot.startLabel,
    slotWindow: state.slot.windowLabel,
    providerShort: state.scenario.provider.shortName,
    providerPlain: state.scenario.provider.plainName,
    patientCopay: state.outcome.patientCopay,
    benefitsCaptured: state.outcome.benefitsCaptured,
    expiringBenefit: winner.expiringUsableBenefitUSD,
    daysToReset: winner.daysToReset,
  };

  const getModel = resolveGetModel(config);
  const res = await withFallback(
    "outreachCopy",
    config,
    () =>
      invokeStructured({
        getModel,
        tier: "fast",
        options: { temperature: 0.3, maxTokens: 400 },
        schema: OutreachOutputSchema,
        name: "outreach_copy",
        system: OUTREACH_SYSTEM,
        user: contextBlock("Draft the SMS and the front-desk call script.", ctx),
      }),
    () => outreachTemplate(ctx),
  );

  const allowed = [state.outcome.patientCopay, state.outcome.benefitsCaptured];
  const text = `${res.value.smsMessage}\n${res.value.frontDeskScript}`;
  const grounding = assertGroundedDollars(text, allowed);
  const plain = checkPlainLanguage(text);
  let templateReason: string | null = res.usedFallback ? "llm_error" : null;
  if (!templateReason && !grounding.ok) templateReason = `ungrounded amounts: ${grounding.ungrounded.join(", ")}`;
  if (!templateReason && !plain.ok) templateReason = `jargon: ${plain.hits.join(", ")}`;

  const base = templateReason ? outreachTemplate(ctx) : res.value;
  let sms = base.smsMessage.trim();
  if (!sms.endsWith(STOP_LINE)) sms = `${sms.replace(/\s*reply stop to opt out\.?$/i, "")}\n${STOP_LINE}`;
  const script = `${base.frontDeskScript.trim()}${backup ? ` If they decline, call ${backup.name}.` : ""}`;

  const outreach: Outreach = {
    winnerCandidateId: winner.candidateId,
    backupCandidateId: backup?.candidateId ?? null,
    smsMessage: sms,
    frontDeskScript: script,
    source: templateReason ? "template" : "llm",
    templateReason,
  };
  return {
    outreach,
    nodeErrors: res.nodeErrors,
    activityLog: [
      ...res.activityLog,
      {
        node: "outreachCopy",
        text: templateReason
          ? `outreachCopy: template used (${templateReason})`
          : `outreachCopy: assertGroundedDollars([${allowed.join(", ")}]) pass; plain language pass`,
      },
    ],
  };
}
