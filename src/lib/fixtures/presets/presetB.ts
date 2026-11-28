import type { Preset } from "./types";

export const presetB: Preset = {
  id: "B",
  order: 2,
  tag: "One fact changes",
  title: "Same morning, but the crown arrived early",
  whatToWatch: "One fact changes. Watch the decision change with it.",
  changeNotice: "One fact changes: the crown arrived early.",
  note: "Mrs. Alvarez cxl'd her 8am crown prep w/ Dr. Patel, op 2, 90 min — has a fever",
  plainNote: "Mrs. Alvarez cancelled her 8:00 AM, 90-minute appointment with Dr. Patel because she has a fever.",
  slotId: "slot-am-patel",
  candidateIds: ["P-104", "P-209", "P-317"],
  labCaseOverrides: { "LAB-884": "DELIVERED_VERIFIED" },
  expected: {
    scores: { "P-104": 1350, "P-209": 1240, "P-317": 1100 },
    eligibleIds: ["P-104", "P-209", "P-317"],
    vetoedIds: [],
    rank1Id: "P-104",
    champions: { production: "P-104", benefits: "P-209" },
    route: "debate",
    allowedWinners: ["P-104"],
    outcomes: { "P-104": { totalRevenueRescued: 1150, benefitsCaptured: 0, patientCopay: 1150 } },
    backupByWinner: { "P-104": "P-209" },
    overruledByWinner: { "P-104": null },
    naiveBaselineId: "P-104",
  },
};
