import type { Preset } from "./types";

export const presetD: Preset = {
  id: "D",
  order: 4,
  tag: "Doctor out",
  title: "The dentist calls in sick at 7 AM",
  whatToWatch: "The patient didn't cancel, the dentist did. Only the hygienist is in. Who can still use the chair?",
  note: "Dr. Patel out sick today. Jen (RDH) covering op 2 at 8am, 90 min. Pt Grant's crown prep needs rebooking",
  plainNote:
    "Dr. Patel is out sick, so Thomas Grant's 8:00 AM crown appointment can't happen. Jen, the hygienist, can use the chair for those 90 minutes instead.",
  slotId: "slot-am-op2-cover",
  candidateIds: ["P-209", "P-317", "P-233", "P-455", "P-540", "P-388"],
  labCaseOverrides: {},
  expected: {
    scores: { "P-455": 670, "P-540": 1398, "P-388": 593.75 },
    eligibleIds: ["P-540", "P-388"],
    vetoedIds: ["P-455"],
    rank1Id: "P-540",
    champions: { production: "P-540", benefits: "P-540" },
    route: "consensus",
    allowedWinners: ["P-540"],
    outcomes: { "P-540": { totalRevenueRescued: 1040, benefitsCaptured: 832, patientCopay: 208 } },
    backupByWinner: { "P-540": "P-388" },
    overruledByWinner: { "P-540": null },
    naiveBaselineId: "P-540",
    ruledOutIds: ["P-209", "P-317", "P-233"],
  },
};
