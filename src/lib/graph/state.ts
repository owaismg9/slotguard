import { Annotation } from "@langchain/langgraph";
import type {
  ActivityEntry,
  BenefitClock,
  BookedNotice,
  CandidateProfile,
  Champions,
  CriticFlag,
  DebateSkippedReason,
  DebateTurn,
  Escalation,
  FallbackReason,
  NodeErrorEntry,
  Outcome,
  Outreach,
  RationaleOutput,
  RankingData,
  SafetyCheck,
  ScoredRow,
  Side,
  Slot,
  TriageMismatch,
  TriageOutput,
  TxValue,
  Verdict,
  VerdictSource,
} from "@/lib/schemas/slotguard";
import type { Scenario } from "@/lib/fixtures/scenario";

export type TxResult = { values: TxValue[]; rationales: RationaleOutput["rationales"] };
export type BenefitsResult = { values: BenefitClock[]; rationales: RationaleOutput["rationales"] };
export type LabResult = { checks: SafetyCheck[]; flags: CriticFlag[]; assessments: { candidateId: string; note: string }[] };

const concat = <T>() => Annotation<T[]>({ reducer: (a, b) => a.concat(b), default: () => [] });

/**
 * Single-writer keys use LastValue channels (no reducer), so two writers in one superstep would throw
 * InvalidUpdateError. Keys written by parallel nodes use a concat reducer.
 */
export const SlotGuardState = Annotation.Root({
  // graph input
  presetId: Annotation<string>,
  scenario: Annotation<Scenario>,

  // triage only
  slot: Annotation<Slot>,
  triageParse: Annotation<TriageOutput | null>,
  triageMismatches: Annotation<TriageMismatch[]>,
  candidates: Annotation<CandidateProfile[]>,

  // one specialist each
  txResult: Annotation<TxResult>,
  benefitsResult: Annotation<BenefitsResult>,
  labResult: Annotation<LabResult>,

  // rankEligible only
  vetoedIds: Annotation<string[]>,
  criticFlags: Annotation<CriticFlag[]>,
  eligibleCandidates: Annotation<ScoredRow[]>,
  ranking: Annotation<RankingData>,
  champions: Annotation<Champions | null>,
  debateSkippedReason: Annotation<DebateSkippedReason | null>,

  // all four advocate nodes
  debateTranscript: concat<DebateTurn>(),

  // superiorConductor only
  verdict: Annotation<Verdict>,
  verdictSource: Annotation<VerdictSource>,
  fallbackReason: Annotation<FallbackReason | null>,
  outcome: Annotation<Outcome>,
  backupCandidateId: Annotation<string | null>,
  overruledCandidateId: Annotation<string | null>,
  losingSide: Annotation<Side | "both" | null>,

  // terminal nodes (only one runs per graph run)
  outreach: Annotation<Outreach>,
  escalation: Annotation<Escalation>,
  bookedNotice: Annotation<BookedNotice>,

  // any node
  nodeErrors: concat<NodeErrorEntry>(),
  activityLog: concat<ActivityEntry>(),
});

export type GraphState = typeof SlotGuardState.State;
export type GraphUpdate = typeof SlotGuardState.Update;
