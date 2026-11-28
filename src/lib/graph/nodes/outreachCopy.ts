import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import type { z } from "zod";
import { invokeStructured } from "@/lib/llm/client";
import { CLINIC_NAME } from "@/lib/fixtures/syntheticClinic";
import type { BookedNotice, Outreach, OutreachOutput, OutreachWithNoticeOutput } from "@/lib/schemas/slotguard";
import { OutreachOutputSchema, OutreachWithNoticeOutputSchema } from "@/lib/schemas/slotguard";
import { assertGroundedDollars } from "@/lib/tools/grounding";
import { checkPlainLanguage } from "@/lib/tools/plainLanguage";
import { OUTREACH_SYSTEM, OUTREACH_WITH_NOTICE_SYSTEM, contextBlock } from "../prompts";
import { STOP_LINE, noticeCtxFor, noticeTemplate, outreachTemplate, type OutreachCtx } from "../templates";
import type { GraphState, GraphUpdate } from "../state";
import { markRunning, resolveGetModel } from "./common";
import { withFallback } from "./withFallback";

type OutreachDraft = OutreachOutput & Partial<Pick<OutreachWithNoticeOutput, "noticeSms" | "noticeScript">>;

function withStopLine(sms: string): string {
  const s = sms.trim();
  return s.endsWith(STOP_LINE) ? s : `${s.replace(/\s*reply stop to opt out\.?$/i, "")}\n${STOP_LINE}`;
}

/** Receives only the validated winner's data; code appends the backup line and the opt-out line. */
export async function outreachCopyNode(state: GraphState, config: LangGraphRunnableConfig): Promise<GraphUpdate> {
  markRunning(config, "outreachCopy");
  const winner = state.eligibleCandidates.find((r) => r.candidateId === state.verdict.winnerCandidateId)!;
  const backup = state.eligibleCandidates.find((r) => r.candidateId === state.backupCandidateId) ?? null;
  const absence = state.slot.providerAbsence;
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
    ...(absence ? { booked: noticeCtxFor(absence) } : {}),
  };

  const getModel = resolveGetModel(config);
  const res = await withFallback<OutreachDraft>(
    "outreachCopy",
    config,
    () =>
      invokeStructured({
        getModel,
        tier: "fast",
        options: { temperature: 0.3, maxTokens: ctx.booked ? 700 : 400 },
        schema: (ctx.booked ? OutreachWithNoticeOutputSchema : OutreachOutputSchema) as z.ZodType<OutreachDraft>,
        name: "outreach_copy",
        system: ctx.booked ? OUTREACH_WITH_NOTICE_SYSTEM : OUTREACH_SYSTEM,
        user: contextBlock(ctx.booked ? "Draft the SMS and call script for the open slot, and the apology for the booked patient." : "Draft the SMS and the front-desk call script.", ctx),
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
  const sms = withStopLine(base.smsMessage);
  const script = `${base.frontDeskScript.trim()}${backup ? ` If they decline, call ${backup.name}.` : ""}`;

  const outreach: Outreach = {
    winnerCandidateId: winner.candidateId,
    backupCandidateId: backup?.candidateId ?? null,
    smsMessage: sms,
    frontDeskScript: script,
    source: templateReason ? "template" : "llm",
    templateReason,
  };

  let bookedNotice: BookedNotice | undefined;
  const activityLog = [
    ...res.activityLog,
    {
      node: "outreachCopy",
      text: templateReason
        ? `outreachCopy: template used (${templateReason})`
        : `outreachCopy: assertGroundedDollars([${allowed.join(", ")}]) pass; plain language pass`,
    },
  ];
  if (ctx.booked) {
    const draft = res.usedFallback || !res.value.noticeSms || !res.value.noticeScript ? null : { noticeSms: res.value.noticeSms, noticeScript: res.value.noticeScript };
    const noticeText = draft ? `${draft.noticeSms}\n${draft.noticeScript}` : "";
    const noticeGrounding = assertGroundedDollars(noticeText, []);
    const noticePlain = checkPlainLanguage(noticeText);
    let noticeReason: string | null = draft ? null : "llm_error";
    if (!noticeReason && !noticeGrounding.ok) noticeReason = `mentions amounts: ${noticeGrounding.ungrounded.join(", ")}`;
    if (!noticeReason && !noticePlain.ok) noticeReason = `jargon: ${noticePlain.hits.join(", ")}`;
    if (!noticeReason && noticeText.includes(winner.firstName)) noticeReason = "names the patient taking the chair";
    const notice = noticeReason || !draft ? noticeTemplate(ctx.booked) : draft;
    bookedNotice = {
      patientName: ctx.booked.bookedName,
      smsMessage: withStopLine(notice.noticeSms),
      frontDeskScript: notice.noticeScript.trim(),
      source: noticeReason ? "template" : "llm",
      templateReason: noticeReason,
    };
    activityLog.push({
      node: "outreachCopy",
      text: noticeReason ? `outreachCopy: booked-patient notice template used (${noticeReason})` : "outreachCopy: booked-patient notice: no amounts, plain language pass",
    });
  }

  return {
    outreach,
    ...(bookedNotice ? { bookedNotice } : {}),
    nodeErrors: res.nodeErrors,
    activityLog,
  };
}
