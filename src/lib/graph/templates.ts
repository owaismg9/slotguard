import type {
  AdvocateOutput,
  DebateTurn,
  Escalation,
  OutreachOutput,
  RationaleOutput,
  ScoredRow,
  Side,
  SuperiorOutput,
  TriageOutput,
} from "@/lib/schemas/slotguard";
import { fmtUSD, pct } from "@/lib/tools/money";

/**
 * Deterministic copy used as node fallbacks (and by the scripted test model). Wording follows the
 * approved mockup (docs/ui-mockup.canvas.tsx).
 */

export const shortProcedure = (plainProcedure: string) => plainProcedure.split(" (")[0];

// --- Triage -----------------------------------------------------------------

export function parseNoteDeterministic(note: string): TriageOutput {
  const mins = note.match(/(\d{2,3})\s*-?\s*min/i);
  const time = note.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  const dr = note.match(/\bdr\.?\s+([a-z]+)/i);
  const hyg = note.match(/\b([A-Z][a-z]+)\s*\((?:RDH|hygienist)\)/) ?? null;
  const allowedProviders: string[] = [];
  if (dr) allowedProviders.push(`Dr. ${dr[1]}`);
  if (hyg) allowedProviders.push(hyg[1]);
  else if (/\b(rdh|hygien)/i.test(note)) allowedProviders.push("hygienist");
  return {
    allowedProviders,
    maxDurationMins: mins ? parseInt(mins[1], 10) : null,
    windowLabel: time ? `${time[1]}${time[2] ? `:${time[2]}` : ""}${time[3].toLowerCase()}` : null,
    triageGoal: "Fill the open chair with a waiting-list patient who fits the slot and can safely be treated today.",
  };
}

// --- Specialists ------------------------------------------------------------

export type TxRationaleCtx = {
  candidates: { candidateId: string; firstName: string; plainProcedure: string; productionUSD: number; clinicalUrgency: number; urgencyReason: string }[];
};
export function txRationalesTemplate(ctx: TxRationaleCtx): RationaleOutput {
  return {
    rationales: ctx.candidates.map((c) => ({
      candidateId: c.candidateId,
      rationale: `${c.firstName}: ${shortProcedure(c.plainProcedure)} worth ${fmtUSD(c.productionUSD)}; urgency ${c.clinicalUrgency} of 5 because: ${c.urgencyReason.toLowerCase()}.`,
    })),
  };
}

export type BenefitRationaleCtx = {
  candidates: {
    candidateId: string;
    firstName: string;
    insurancePlain: string;
    patientCopayUSD: number;
    daysToReset: number | null;
    usableBenefitUSD: number;
    expiringUsableBenefitUSD: number;
  }[];
};
export function benefitRationalesTemplate(ctx: BenefitRationaleCtx): RationaleOutput {
  return {
    rationales: ctx.candidates.map((c) => ({
      candidateId: c.candidateId,
      rationale: `${c.firstName}: ${c.insurancePlain}; would pay ${fmtUSD(c.patientCopayUSD)}.`,
    })),
  };
}

export type LabReviewCtx = { candidates: { candidateId: string; firstName: string; clinicalNotes: string; toolStatus: "APPROVED" | "VETOED"; toolReasons: string[] }[] };
export function labReviewTemplate(ctx: LabReviewCtx) {
  return {
    assessments: ctx.candidates.map((c) => ({
      candidateId: c.candidateId,
      note: c.toolStatus === "VETOED" ? `Blocked by safety rules: ${c.toolReasons.join("; ")}` : `No safety blocker found for ${c.firstName}.`,
    })),
    addedVetoes: [] as { candidateId: string; category: "PREMED_REQUIRED"; quotedNote: string }[],
  };
}

// --- Advocates --------------------------------------------------------------

/** Candidate facts shown to advocates and the superior (all values from tools). */
export type CtxRow = Pick<
  ScoredRow,
  "candidateId" | "firstName" | "plainProcedure" | "productionUSD" | "clinicalUrgency" | "usableBenefitUSD" | "expiringUsableBenefitUSD" | "patientCopayUSD" | "daysToReset" | "score"
>;

export function toCtxRow(r: ScoredRow): CtxRow {
  return {
    candidateId: r.candidateId,
    firstName: r.firstName,
    plainProcedure: r.plainProcedure,
    productionUSD: r.productionUSD,
    clinicalUrgency: r.clinicalUrgency,
    usableBenefitUSD: r.usableBenefitUSD,
    expiringUsableBenefitUSD: r.expiringUsableBenefitUSD,
    patientCopayUSD: r.patientCopayUSD,
    daysToReset: r.daysToReset,
    score: r.score,
  };
}

export type AdvocateCtx = {
  side: Side;
  round: 1 | 2;
  slotMins: number;
  yourChampion: string;
  rank1: string;
  nearTieFloor: number;
  eligible: CtxRow[];
  openings: { side: Side; candidateId: string; argument: string }[];
  specialistNotes?: unknown;
};

export function advocateTemplate(ctx: AdvocateCtx): AdvocateOutput {
  const { side, round } = ctx;
  const me = ctx.eligible.find((r) => r.candidateId === ctx.yourChampion)!;
  const rank1 = ctx.eligible.find((r) => r.candidateId === ctx.rank1)!;
  if (round === 1) {
    const argument =
      side === "production"
        ? `${me.firstName}'s ${shortProcedure(me.plainProcedure)} brings in ${fmtUSD(me.productionUSD)} and has medical urgency ${me.clinicalUrgency} of 5. That's the best use of this ${ctx.slotMins}-minute slot.`
        : me.expiringUsableBenefitUSD > 0
          ? `${me.firstName} has ${fmtUSD(me.expiringUsableBenefitUSD)} of insurance coverage that disappears in ${me.daysToReset} days. Booking now puts it to use, and ${me.firstName} pays only ${fmtUSD(me.patientCopayUSD)}.`
          : `${me.firstName} would pay the least (${fmtUSD(me.patientCopayUSD)}), so they're the most likely to say yes today.`;
    const citedFacts =
      side === "production"
        ? [`${me.candidateId}.productionUSD`, `${me.candidateId}.clinicalUrgency`]
        : [`${me.candidateId}.expiringUsableBenefitUSD`, `${me.candidateId}.patientCopayUSD`];
    return { side, round, candidateId: me.candidateId, argument, citedFacts, concedes: false };
  }

  const other = ctx.openings.find((t) => t.side !== side);
  const otherRow = ctx.eligible.find((r) => r.candidateId === other?.candidateId) ?? rank1;
  if (me.score < ctx.nearTieFloor) {
    return {
      side,
      round,
      candidateId: rank1.candidateId,
      argument: `I concede. ${me.firstName} reaches only ${pct(me.score, rank1.score)} of ${rank1.firstName}'s overall value score, which is too far behind. I now support ${rank1.firstName}.`,
      citedFacts: [`${me.candidateId}.score`, `${rank1.candidateId}.score`],
      concedes: true,
    };
  }
  const isRank1 = me.candidateId === rank1.candidateId;
  let argument: string;
  if (side === "production") {
    argument = isRank1
      ? `${otherRow.firstName}'s insurance deadline matters, but ${me.firstName} brings more value overall and is more medically urgent (${me.clinicalUrgency} of 5).`
      : `It's nearly a tie (${pct(me.score, rank1.score)}), and ${me.firstName} is more medically urgent (${me.clinicalUrgency} vs ${rank1.clinicalUrgency} of 5). Urgency should break the tie.`;
  } else if (isRank1) {
    argument =
      me.expiringUsableBenefitUSD > 0
        ? `${me.firstName} is already the top pick, and booking them keeps ${fmtUSD(me.expiringUsableBenefitUSD)} of insurance coverage from going to waste.`
        : `${me.firstName} is already the top pick and pays only ${fmtUSD(me.patientCopayUSD)}.`;
  } else {
    argument =
      me.expiringUsableBenefitUSD > 0
        ? `It's nearly a tie (${pct(me.score, rank1.score)}). ${me.firstName}'s ${fmtUSD(me.expiringUsableBenefitUSD)} of coverage expires in ${me.daysToReset} days. Choosing ${me.firstName} means they pay ${fmtUSD(me.patientCopayUSD)} instead of losing that money.`
        : `It's nearly a tie, and ${me.firstName} would pay ${fmtUSD(me.patientCopayUSD)} vs ${fmtUSD(rank1.patientCopayUSD)}.`;
  }
  return {
    side,
    round,
    candidateId: me.candidateId,
    argument,
    citedFacts: [`${me.candidateId}.score`, side === "production" ? `${me.candidateId}.clinicalUrgency` : `${me.candidateId}.expiringUsableBenefitUSD`],
    concedes: false,
  };
}

// --- Superior ---------------------------------------------------------------

export type SuperiorCtx = {
  eligible: CtxRow[];
  rank1Id: string;
  nearTieFloor: number;
  transcript: Pick<DebateTurn, "side" | "round" | "candidateId" | "argument" | "concedes" | "valid">[];
  route: "debate" | "consensus" | "single";
};

/** Code-ranking verdict; the scripted model also uses `preferOverride` to exercise the near-tie path. */
export function superiorTemplate(ctx: SuperiorCtx, preferOverride = false): SuperiorOutput {
  const rank1 = ctx.eligible.find((r) => r.candidateId === ctx.rank1Id)!;
  if (preferOverride) {
    const candidate = ctx.transcript.find(
      (t) => t.round === 2 && t.valid && !t.concedes && t.candidateId !== rank1.candidateId,
    );
    const row = candidate && ctx.eligible.find((r) => r.candidateId === candidate.candidateId);
    if (candidate && row && row.score >= ctx.nearTieFloor && row.expiringUsableBenefitUSD > 0) {
      return {
        winnerCandidateId: row.candidateId,
        citedTurn: { side: candidate.side, round: 2 },
        verdictSummary: overrideSummary(row, rank1, candidate.side),
        dissentExplanation: `${rank1.firstName} has the higher score, but the gap is inside the near-tie zone, and ${row.firstName}'s coverage would otherwise be lost.`,
      };
    }
  }
  const cited = ctx.transcript.find((t) => t.round === 2 && t.valid && t.candidateId === rank1.candidateId) ?? null;
  return {
    winnerCandidateId: rank1.candidateId,
    citedTurn: cited ? { side: cited.side, round: 2 } : null,
    verdictSummary: rulesSummary(ctx, rank1),
    dissentExplanation: dissentFor(ctx, rank1),
  };
}

export function overrideSummary(winner: CtxRow, rank1: CtxRow, side: Side): string {
  return `It was nearly a tie with ${rank1.firstName} (${pct(winner.score, rank1.score)} of the top score), and the ${side === "benefits" ? "Patient" : "Revenue"} Advocate's argument tipped the balance toward ${winner.firstName}.`;
}

function dissentFor(ctx: SuperiorCtx, rank1: CtxRow): string {
  const others = ctx.eligible.filter((r) => r.candidateId !== rank1.candidateId);
  if (others.length === 0) return "No other patient could safely take the slot.";
  const o = others[0];
  return `${o.firstName} was the other option but reached ${pct(o.score, rank1.score)} of ${rank1.firstName}'s score.`;
}

export function rulesSummary(ctx: Pick<SuperiorCtx, "eligible" | "route" | "transcript">, winner: CtxRow): string {
  if (ctx.route === "single") return `${winner.firstName} is the only patient who can safely take this slot.`;
  if (ctx.route === "consensus") return `Both AI advocates would pick ${winner.firstName}, so no debate was needed.`;
  const loser = ctx.eligible.find((r) => r.candidateId !== winner.candidateId);
  const bothAgree = ctx.transcript.filter((t) => t.round === 2).every((t) => t.candidateId === winner.candidateId);
  if (!loser || bothAgree) return `${winner.firstName} has the highest overall value, and both AI advocates ended up agreeing.`;
  return `${winner.firstName} has the highest overall value. ${loser.firstName} was the other option but reached ${pct(loser.score, winner.score)} of ${winner.firstName}'s score.`;
}

export const REASON_PLAIN: Record<string, string> = {
  invalid_candidate: "that patient was blocked for safety",
  outside_override_band: "that patient was too far behind on overall value",
  uncited_override: "it didn't point to an argument supporting that patient",
  llm_error: "the senior AI did not answer in time",
};

export function fallbackSummary(reason: string, rank1: CtxRow): string {
  return `The senior AI's pick broke a rule (${REASON_PLAIN[reason] ?? reason}), so SlotGuard used the rules-based top choice, ${rank1.firstName}.`;
}

// --- Outreach ---------------------------------------------------------------

export type OutreachCtx = {
  clinicName: string;
  winnerFirstName: string;
  winnerName: string;
  plainProcedure: string;
  slotStart: string;
  slotWindow: string;
  providerShort: string;
  providerPlain: string;
  patientCopay: number;
  benefitsCaptured: number;
  expiringBenefit: number;
  daysToReset: number | null;
};

export const STOP_LINE = "Reply STOP to opt out.";

export function outreachTemplate(ctx: OutreachCtx): OutreachOutput {
  const proc = shortProcedure(ctx.plainProcedure);
  const cover = ctx.benefitsCaptured > 0 ? `Your insurance covers ${fmtUSD(ctx.benefitsCaptured)}, so your` : "Your";
  return {
    smsMessage: `Hi ${ctx.winnerFirstName}, ${ctx.clinicName} has an opening today at ${ctx.slotStart} with ${ctx.providerShort} for your ${proc}. ${cover} estimated cost is ${fmtUSD(ctx.patientCopay)}. Reply YES to book.\n${STOP_LINE}`,
    frontDeskScript: `Call ${ctx.winnerName}. Offer ${ctx.slotWindow} today with ${ctx.providerPlain} for their ${proc}. Estimated cost: ${fmtUSD(ctx.patientCopay)}.${
      ctx.expiringBenefit > 0 ? ` Mention that ${fmtUSD(ctx.expiringBenefit)} of their insurance coverage expires in ${ctx.daysToReset} days.` : ""
    }`,
  };
}

// --- Escalation -------------------------------------------------------------

export function escalationTemplate(rows: ScoredRow[], slotStart: string): Escalation {
  if (rows.length === 0) {
    return { message: "Nobody on the waiting list fits this slot. The front desk should offer it to emergency patients instead.", reasons: [] };
  }
  const reasons = rows.map((r) => `${r.vetoPlain ?? `${r.firstName} can't be treated safely today`}.`);
  return {
    message: `Nobody on the waiting list can safely take the ${slotStart} slot. ${reasons.join(" ")} The front desk should offer it to emergency patients instead.`,
    reasons,
  };
}
