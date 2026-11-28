import { z } from "zod";
import type { UIMessage } from "ai";
import { PRESET_IDS } from "@/lib/fixtures/presets";

// ---------------------------------------------------------------------------
// Domain enums
// ---------------------------------------------------------------------------

export const LabStatusSchema = z.enum(["AT_LAB", "IN_TRANSIT", "DELIVERED_VERIFIED"]);
export type LabStatus = z.infer<typeof LabStatusSchema>;

export const VetoCategorySchema = z.enum([
  "PREMED_REQUIRED",
  "ACTIVE_INFECTION",
  "MEDICAL_CLEARANCE_PENDING",
  "ANESTHESIA_CONTRAINDICATION",
  "LAB_NOT_READY",
]);
export type VetoCategory = z.infer<typeof VetoCategorySchema>;

export const SideSchema = z.enum(["production", "benefits"]);
export type Side = z.infer<typeof SideSchema>;

export type ProviderType = "dentist" | "hygienist";
export type CoverageCategory = "preventive" | "basic" | "major";
export type Route = "debate" | "consensus" | "single" | "escalate";
export type DebateSkippedReason = "single_candidate" | "consensus";
export type FallbackReason = "invalid_candidate" | "outside_override_band" | "uncited_override" | "llm_error";
export type VerdictSource = "llm" | "code_fallback";

// ---------------------------------------------------------------------------
// Slot + candidates (resolved from the fixture)
// ---------------------------------------------------------------------------

/** The chair opened because its provider is late or out, not because the patient cancelled. */
export type ProviderAbsence = {
  kind: "late" | "out";
  absentProviderId: string;
  reasonPlain: string; // patient-facing, e.g. "is unexpectedly out today"
  backAtLabel: string | null; // "8:45 AM" when late
  bookedPatient: { name: string; firstName: string; plainProcedure: string; startLabel: string };
};

export type Slot = {
  id: string;
  date: string;
  startTime: string; // "08:00"
  startLabel: string; // "8:00 AM"
  windowLabel: string; // "8:00–9:30 AM"
  durationMins: number;
  providerId: string;
  operatory: string;
  assistantAvailable: boolean;
  providerAbsence?: ProviderAbsence;
};

export type Provider = {
  id: string;
  name: string;
  lastName: string;
  type: ProviderType;
  plainName: string; // "Dr. Patel (dentist)"
  shortName: string; // "Dr. Patel"
};

export type CandidateProfile = {
  id: string;
  name: string;
  firstName: string;
  plainProcedure: string;
  procedureCodes: string[];
  providerType: ProviderType;
  durationMins: number;
  planId: string | null;
  remainingAnnualMaxUSD: number;
  remainingDeductibleUSD: number;
  clinicalUrgency: number;
  urgencyReason: string;
  clinicalNotes: string;
  asapPriority: number;
  labCaseId: string | null;
  requiresPremed: boolean;
  premedConfirmed: boolean;
  medicalClearance: "NOT_REQUIRED" | "PENDING" | "CONFIRMED";
  requiresAssistant: boolean;
  lastFmxDate: string | null;
};

// ---------------------------------------------------------------------------
// Tool outputs
// ---------------------------------------------------------------------------

export type FeeLine = { code: string; description: string; feeUSD: number; category: CoverageCategory };

export type TxValue = {
  candidateId: string;
  feeSchedule: string;
  lines: FeeLine[];
  productionUSD: number;
  clinicalUrgency: number;
};

export type BenefitClock = {
  candidateId: string;
  planId: string | null;
  carrier: string | null;
  planYearResetDate: string | null;
  daysToReset: number | null;
  coveredLines: { code: string; feeUSD: number; coveragePct: number; frequencyEligible: boolean; note?: string }[];
  insurerShareUSD: number;
  remainingAnnualMaxUSD: number;
  usableBenefitUSD: number;
  expiringUsableBenefitUSD: number;
  patientCopayUSD: number;
};

export type Veto = {
  candidateId: string;
  category: VetoCategory;
  reason: string; // technical, e.g. "VETO: Lab case #LAB-884 ... is still AT_LAB"
  vetoPlain: string; // "Rosa's crown is still at the lab, due tomorrow at 3 PM"
  source: "tool" | "llm";
  quotedNote?: string;
};

export type CriticFlag = {
  candidateId: string;
  category: VetoCategory;
  quotedNote: string;
  message: string;
};

export type SafetyCheck = {
  candidateId: string;
  status: "APPROVED" | "VETOED";
  vetoes: Veto[];
};

export type ScoredRow = {
  candidateId: string;
  name: string;
  firstName: string;
  plainProcedure: string;
  codes: string;
  productionUSD: number;
  clinicalUrgency: number;
  usableBenefitUSD: number;
  expiringUsableBenefitUSD: number;
  patientCopayUSD: number;
  remainingAnnualMaxUSD: number;
  daysToReset: number | null;
  carrier: string | null;
  insurancePlain: string;
  score: number;
  vetoed: boolean;
  vetoPlain: string | null;
  vetoReason: string | null;
};

export type Champions = { production: string; benefits: string };

export type Outcome = { totalRevenueRescued: number; benefitsCaptured: number; patientCopay: number };

// ---------------------------------------------------------------------------
// LLM output schemas (top level is always an object: Claude tool inputs must be objects)
// ---------------------------------------------------------------------------

export const TriageOutputSchema = z.object({
  allowedProviders: z.array(z.string()).describe("Provider names or roles the note says the slot is with"),
  maxDurationMins: z.number().int().nullable().describe("Slot length in minutes, or null if not stated"),
  windowLabel: z.string().nullable().describe("Start time as written, e.g. '8am', or null"),
  triageGoal: z.string().describe("One short sentence: what kind of patient should fill this slot"),
});
export type TriageOutput = z.infer<typeof TriageOutputSchema>;

export const RationaleOutputSchema = z.object({
  rationales: z.array(z.object({ candidateId: z.string(), rationale: z.string() })),
});
export type RationaleOutput = z.infer<typeof RationaleOutputSchema>;

export const LabGuardrailOutputSchema = z.object({
  assessments: z.array(z.object({ candidateId: z.string(), note: z.string() })),
  addedVetoes: z.array(
    z.object({ candidateId: z.string(), category: VetoCategorySchema, quotedNote: z.string() }),
  ),
});
export type LabGuardrailOutput = z.infer<typeof LabGuardrailOutputSchema>;

export const AdvocateOutputSchema = z.object({
  side: SideSchema,
  round: z.number().int(),
  candidateId: z.string(),
  argument: z.string().describe("At most 60 words"),
  citedFacts: z.array(z.string()).describe("Tool fields relied on, e.g. 'P-209.expiringUsableBenefitUSD'"),
  concedes: z.boolean().optional().describe("Round 2 only"),
});
export type AdvocateOutput = z.infer<typeof AdvocateOutputSchema>;

export const SuperiorOutputSchema = z.object({
  winnerCandidateId: z.string(),
  citedTurn: z.object({ side: SideSchema, round: z.number().int() }).nullable(),
  verdictSummary: z.string(),
  dissentExplanation: z.string(),
});
export type SuperiorOutput = z.infer<typeof SuperiorOutputSchema>;

export const OutreachOutputSchema = z.object({
  smsMessage: z.string(),
  frontDeskScript: z.string(),
});
export type OutreachOutput = z.infer<typeof OutreachOutputSchema>;

/** Used instead of OutreachOutputSchema when the slot opened because the provider is late or out. */
export const OutreachWithNoticeOutputSchema = OutreachOutputSchema.extend({
  noticeSms: z.string().describe("Apology SMS to the patient who was booked with the absent provider"),
  noticeScript: z.string().describe("Front-desk call script for that booked patient"),
});
export type OutreachWithNoticeOutput = z.infer<typeof OutreachWithNoticeOutputSchema>;

// ---------------------------------------------------------------------------
// Graph values
// ---------------------------------------------------------------------------

export type DebateTurn = {
  side: Side;
  round: 1 | 2;
  candidateId: string;
  argument: string;
  citedFacts: string[];
  concedes: boolean;
  valid: boolean;
  invalidReason: string | null;
  groundingFlags: string[];
  plainLanguageFlags: string[];
  fallback: boolean;
};

export type Verdict = {
  winnerCandidateId: string;
  rank1Id: string;
  citedTurn: { side: Side; round: 1 | 2 } | null;
  verdictSummary: string;
  dissentExplanation: string;
  isOverride: boolean;
  llmPick: string | null;
  rejectedLlmSummary: string | null;
  groundingFlags: string[];
};

export type Outreach = {
  winnerCandidateId: string;
  backupCandidateId: string | null;
  smsMessage: string;
  frontDeskScript: string;
  source: "llm" | "template";
  templateReason: string | null;
};

/** Apology to the patient whose provider is late or out. */
export type BookedNotice = {
  patientName: string;
  smsMessage: string;
  frontDeskScript: string;
  source: "llm" | "template";
  templateReason: string | null;
};

export type Escalation = { headline: string; message: string; reasons: string[] };

/** A waiting-list patient that `getAsapPool` left out, with the plain reason. */
export type RuledOut = { id: string; name: string; firstName: string; plainProcedure: string; cause: "provider" | "duration"; reasonPlain: string };

export type NodeErrorEntry = { node: string; message: string };
export type ActivityEntry = { node: string; text: string };

export type TriageMismatch = { field: string; extracted: string; fixture: string; plain: string };

// ---------------------------------------------------------------------------
// Request body + scenario overrides
// ---------------------------------------------------------------------------

export const NOTE_MAX_CHARS = 300;

/** Shape-only schema; preset/fixture-aware checks live in `validateOverrides`. */
export const ScenarioOverridesSchema = z
  .object({
    labCaseStatuses: z.record(z.string(), LabStatusSchema).optional(),
    premedConfirmations: z.record(z.string(), z.boolean()).optional(),
    asOfDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    note: z.string().max(NOTE_MAX_CHARS).optional(),
    candidateIds: z.array(z.string()).optional(),
  })
  .strict();
export type ScenarioOverrides = z.infer<typeof ScenarioOverridesSchema>;

/** /api/orchestrate body. Chat text and history are ignored. */
export const OrchestrateRequestSchema = z.object({
  presetId: z.enum(PRESET_IDS),
  overrides: ScenarioOverridesSchema.optional(),
});
export type OrchestrateRequest = z.infer<typeof OrchestrateRequestSchema>;

// ---------------------------------------------------------------------------
// UI data parts streamed by /api/orchestrate
// ---------------------------------------------------------------------------

export type NodeName =
  | "triage"
  | "txMiner"
  | "benefitsClock"
  | "labGuardrail"
  | "rankEligible"
  | "productionAdvocateOpen"
  | "benefitsAdvocateOpen"
  | "productionAdvocateRebut"
  | "benefitsAdvocateRebut"
  | "superiorConductor"
  | "outreachCopy"
  | "frontDeskEscalate";

export const LLM_NODES: ReadonlySet<NodeName> = new Set<NodeName>([
  "triage",
  "txMiner",
  "benefitsClock",
  "labGuardrail",
  "productionAdvocateOpen",
  "benefitsAdvocateOpen",
  "productionAdvocateRebut",
  "benefitsAdvocateRebut",
  "superiorConductor",
  "outreachCopy",
]);

export type AgentStatusData = {
  node: NodeName;
  status: "running" | "done";
  llm: boolean;
  usedFallback?: boolean;
  at: number;
};

export type SituationData = {
  presetId: string;
  scenarioModified: boolean;
  asOfDate: string;
  note: string;
  slot: Slot;
  provider: Provider;
  triageParse: TriageOutput | null;
  triageMismatches: TriageMismatch[];
  candidates: { id: string; name: string; firstName: string; plainProcedure: string; codes: string }[];
  ruledOut: RuledOut[];
};

export type RankingData = {
  rows: ScoredRow[]; // all candidates, sorted by score desc
  eligibleIds: string[];
  vetoedIds: string[];
  rank1Id: string | null;
  bandFloor: number;
  champions: Champions | null;
  route: Route;
  debateSkippedReason: DebateSkippedReason | null;
  naiveBaselineId: string | null;
};

export type ToolResultData =
  | { node: "triage"; tool: "getAsapPool"; summary: string; situation: SituationData }
  | { node: "txMiner"; tool: "priceTxPlans"; summary: string; values: TxValue[]; rationales: RationaleOutput["rationales"] }
  | { node: "benefitsClock"; tool: "evaluateBenefitClock"; summary: string; values: BenefitClock[]; rationales: RationaleOutput["rationales"] }
  | { node: "labGuardrail"; tool: "checkLabAndClinicalSafety"; summary: string; checks: SafetyCheck[] }
  | { node: "rankEligible"; tool: "scoreCandidates"; summary: string; ranking: RankingData };

export type VerdictData = Verdict & {
  verdictSource: VerdictSource;
  fallbackReason: FallbackReason | null;
  backupCandidateId: string | null;
  overruledCandidateId: string | null;
  losingSide: Side | "both" | null;
  outcome: Outcome;
};

/** Every run is live; provider fields come from `describeProvider` and never carry keys or URLs. */
export type RunData = {
  presetId: string;
  scenarioModified: boolean;
  provider: "openai" | "litellm";
  providerLabel: string;
  finished: boolean;
  llmCalls?: number;
  elapsedMs?: number;
};

export type SlotGuardDataParts = {
  run: RunData;
  "agent-status": AgentStatusData;
  "tool-result": ToolResultData;
  veto: Veto;
  flag: CriticFlag;
  debate: DebateTurn;
  verdict: VerdictData;
  outreach: Outreach;
  notice: BookedNotice;
  escalation: Escalation;
  "node-error": NodeErrorEntry;
};

export type SlotGuardUIMessage = UIMessage<never, SlotGuardDataParts>;

export type SlotGuardDataPart = {
  [K in keyof SlotGuardDataParts]: { type: `data-${K}`; id?: string; data: SlotGuardDataParts[K] };
}[keyof SlotGuardDataParts];
