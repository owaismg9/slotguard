import type { Champions, LabStatus, Outcome, Route } from "@/lib/schemas/slotguard";

/** Answer key for tests. Never sent to an agent. */
export type PresetExpected = {
  scores: Record<string, number>;
  eligibleIds: string[];
  vetoedIds: string[];
  /** Null (with no allowed winners) when nobody fits and the run escalates. */
  rank1Id: string | null;
  champions: Champions | null;
  route: Route;
  allowedWinners: string[];
  outcomes: Record<string, Outcome>;
  backupByWinner: Record<string, string | null>;
  overruledByWinner: Record<string, string | null>;
  naiveBaselineId: string | null;
  /** Waiting-list patients `getAsapPool` leaves out, in ASAP order. */
  ruledOutIds?: string[];
};

export type Preset = {
  id: string;
  order: number;
  tag: string;
  title: string;
  whatToWatch: string;
  /** Shown above the situation when the preset differs from another by one fact. */
  changeNotice?: string;
  note: string;
  plainNote: string;
  slotId: string;
  candidateIds: string[];
  labCaseOverrides: Record<string, LabStatus>;
  asOfDate?: string;
  expected: PresetExpected;
};
