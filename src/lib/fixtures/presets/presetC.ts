import type { Preset } from "./types";

export const presetC: Preset = {
  id: "C",
  order: 3,
  tag: "Afternoon",
  title: "An afternoon cleaning slot opens up",
  whatToWatch: "Two good options, almost tied. Watch two AI advocates argue it out.",
  note: "Mr. Ortiz cxl'd his 2pm cleaning w/ Jen (RDH), 60 min — car trouble",
  plainNote: "Mr. Ortiz cancelled his 2:00 PM, 60-minute cleaning with Jen, the hygienist, because of car trouble.",
  slotId: "slot-pm-ruiz",
  candidateIds: ["P-455", "P-412", "P-388"],
  labCaseOverrides: {},
  expected: {
    scores: { "P-455": 670, "P-412": 620, "P-388": 593.75 },
    eligibleIds: ["P-412", "P-388"],
    vetoedIds: ["P-455"],
    rank1Id: "P-412",
    champions: { production: "P-412", benefits: "P-388" },
    route: "debate",
    allowedWinners: ["P-412", "P-388"],
    outcomes: {
      "P-412": { totalRevenueRescued: 420, benefitsCaptured: 0, patientCopay: 420 },
      "P-388": { totalRevenueRescued: 395, benefitsCaptured: 395, patientCopay: 0 },
    },
    backupByWinner: { "P-412": "P-388", "P-388": "P-412" },
    overruledByWinner: { "P-412": "P-455", "P-388": "P-412" },
    naiveBaselineId: "P-455",
  },
};
