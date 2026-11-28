import type { Preset } from "./types";

export const presetA: Preset = {
  id: "A",
  order: 1,
  tag: "Morning",
  title: "A crown appointment cancels at 7 AM",
  whatToWatch: "The most valuable patient can't be seen: their crown isn't back from the lab. Who gets the slot?",
  note: "Mrs. Alvarez cxl'd her 8am crown prep w/ Dr. Patel, op 2, 90 min — has a fever",
  plainNote: "Mrs. Alvarez cancelled her 8:00 AM, 90-minute appointment with Dr. Patel because she has a fever.",
  slotId: "slot-am-patel",
  candidateIds: ["P-104", "P-209", "P-317"],
  labCaseOverrides: { "LAB-884": "AT_LAB" },
  expected: {
    scores: { "P-104": 1350, "P-209": 1240, "P-317": 1100 },
    eligibleIds: ["P-209", "P-317"],
    vetoedIds: ["P-104"],
    rank1Id: "P-209",
    champions: { production: "P-317", benefits: "P-209" },
    route: "debate",
    allowedWinners: ["P-209"],
    outcomes: { "P-209": { totalRevenueRescued: 980, benefitsCaptured: 640, patientCopay: 340 } },
    backupByWinner: { "P-209": "P-317" },
    overruledByWinner: { "P-209": "P-104" },
    naiveBaselineId: "P-104",
  },
};
