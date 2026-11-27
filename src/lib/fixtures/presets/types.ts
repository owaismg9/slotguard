import type { Champions, LabStatus, Outcome, Route } from "@/lib/schemas/slotguard";

/** Answer key for tests. Never sent to an agent. */
export type PresetExpected = {
  scores: Record<string, number>;
  eligibleIds: string[];
  vetoedIds: string[];
  rank1Id: string;
  champions: Champions | null;
  route: Route;
  allowedWinners: string[];
  outcomes: Record<string, Outcome>;
  backupByWinner: Record<string, string | null>;
  overruledByWinner: Record<string, string | null>;
  naiveBaselineId: string;
};

export type Preset = {
  id: string;
  order: number;
  title: string;
  whatToWatch: string;
  note: string;
  plainNote: string;
  slotId: string;
  candidateIds: string[];
  labCaseOverrides: Record<string, LabStatus>;
  asOfDate?: string;
  expected: PresetExpected;
};
