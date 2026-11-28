import type { Preset } from "./types";

export const presetE: Preset = {
  id: "E",
  order: 5,
  tag: "One fact changes",
  title: "Same morning, but the dentist is only running late",
  whatToWatch: "Dr. Patel will be in by 8:45. Watch SlotGuard hold the chair for the booked patient instead of filling it.",
  changeNotice: "One fact changes: Dr. Patel is 45 minutes late, not out for the day.",
  note: "Dr. Patel running 45 min late (traffic). Jen (RDH) can use op 2 from 8am till she's in. Pt Grant's 8am crown prep starts late",
  plainNote:
    "Dr. Patel is stuck in traffic and will be 45 minutes late, so Thomas Grant's 8:00 AM crown appointment will start late. Jen, the hygienist, can use the chair until Dr. Patel arrives.",
  slotId: "slot-am-op2-gap",
  candidateIds: ["P-209", "P-317", "P-233", "P-455", "P-540", "P-388"],
  labCaseOverrides: {},
  expected: {
    scores: {},
    eligibleIds: [],
    vetoedIds: [],
    rank1Id: null,
    champions: null,
    route: "escalate",
    allowedWinners: [],
    outcomes: {},
    backupByWinner: {},
    overruledByWinner: {},
    naiveBaselineId: null,
    ruledOutIds: ["P-455", "P-209", "P-540", "P-317", "P-388", "P-233"],
  },
};
