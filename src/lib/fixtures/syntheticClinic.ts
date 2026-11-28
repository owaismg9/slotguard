import type { CandidateProfile, CoverageCategory, LabStatus, Provider, ProviderType, Slot } from "@/lib/schemas/slotguard";

/** Fixed clinic clock: all date math uses this (or a validated override), never `new Date()`. */
export const CLINIC_AS_OF_DATE = "2026-12-14";

export const CLINIC_NAME = "Harbor Dental Studio";

export const PROVIDERS: Record<string, Provider> = {
  "dr-patel": {
    id: "dr-patel",
    name: "Dr. Anika Patel",
    lastName: "Patel",
    type: "dentist",
    plainName: "Dr. Patel (dentist)",
    shortName: "Dr. Patel",
  },
  "jen-ruiz": {
    id: "jen-ruiz",
    name: "Jen Ruiz, RDH",
    lastName: "Ruiz",
    type: "hygienist",
    plainName: "Jen Ruiz (hygienist)",
    shortName: "Jen Ruiz",
  },
};

export type ProcedureDef = { code: string; description: string; category: CoverageCategory; providerType: ProviderType };

/** Real public CDT codes with synthetic descriptions and categories. */
export const PROCEDURES: Record<string, ProcedureDef> = {
  D0120: { code: "D0120", description: "Periodic oral evaluation", category: "preventive", providerType: "dentist" },
  D0210: { code: "D0210", description: "Full-mouth X-ray series (FMX)", category: "preventive", providerType: "hygienist" },
  D1110: { code: "D1110", description: "Adult prophylaxis (cleaning)", category: "preventive", providerType: "hygienist" },
  D2392: { code: "D2392", description: "Posterior composite, two surfaces", category: "basic", providerType: "dentist" },
  D2740: { code: "D2740", description: "Crown, porcelain/ceramic (zirconia)", category: "major", providerType: "dentist" },
  D4341: { code: "D4341", description: "Scaling and root planing, per quadrant", category: "basic", providerType: "hygienist" },
  D4381: { code: "D4381", description: "Localized antimicrobial agent", category: "basic", providerType: "hygienist" },
  D4910: { code: "D4910", description: "Periodontal maintenance", category: "basic", providerType: "hygienist" },
};

/** Fee schedules: PPO contracted fees per carrier; UCR for self-pay patients. */
export const FEE_SCHEDULES: Record<string, { name: string; fees: Record<string, number> }> = {
  "bayside-ppo": {
    name: "Bayside Mutual PPO contracted fees",
    fees: { D0120: 80, D0210: 190, D1110: 125, D2392: 460, D2740: 1150, D4341: 260, D4381: 110, D4910: 210 },
  },
  "northshore-ppo": {
    name: "Northshore PPO contracted fees",
    fees: { D0120: 75, D0210: 170, D1110: 115, D2392: 350, D2740: 1100, D4341: 245, D4381: 105, D4910: 195 },
  },
  ucr: {
    name: "Usual, customary and reasonable (self-pay)",
    fees: { D0120: 95, D0210: 220, D1110: 150, D2392: 495, D2740: 1350, D4341: 300, D4381: 120, D4910: 300 },
  },
};

export type InsurancePlan = {
  id: string;
  carrier: string;
  feeScheduleId: string;
  planYearResetDate: string;
  coverage: Record<CoverageCategory, number>;
  /** Minimum years between covered FMX (D0210). */
  fmxFrequencyYears: number;
};

/** Fictional carriers. Deductibles are already met for every patient in the fixture. */
export const INSURANCE_PLANS: Record<string, InsurancePlan> = {
  "bayside-cy": {
    id: "bayside-cy",
    carrier: "Bayside Mutual Dental",
    feeScheduleId: "bayside-ppo",
    planYearResetDate: "2027-01-01",
    coverage: { preventive: 1, basic: 0.8, major: 0.5 },
    fmxFrequencyYears: 5,
  },
  "northshore-july": {
    id: "northshore-july",
    carrier: "Northshore Dental Benefits",
    feeScheduleId: "northshore-ppo",
    planYearResetDate: "2027-07-01",
    coverage: { preventive: 1, basic: 0.8, major: 0.5 },
    fmxFrequencyYears: 5,
  },
};

export type LabCase = {
  id: string;
  patientId: string;
  description: string;
  status: LabStatus;
  etaPlain: string;
};

export const LAB_CASES: Record<string, LabCase> = {
  "LAB-884": {
    id: "LAB-884",
    patientId: "P-104",
    description: "Tooth #19 Zirconia Crown",
    status: "AT_LAB",
    etaPlain: "tomorrow at 3 PM",
  },
};

export const SLOTS: Record<string, Slot> = {
  "slot-am-patel": {
    id: "slot-am-patel",
    date: CLINIC_AS_OF_DATE,
    startTime: "08:00",
    startLabel: "8:00 AM",
    windowLabel: "8:00–9:30 AM",
    durationMins: 90,
    providerId: "dr-patel",
    operatory: "Op 2",
    assistantAvailable: true,
  },
  "slot-pm-ruiz": {
    id: "slot-pm-ruiz",
    date: CLINIC_AS_OF_DATE,
    startTime: "14:00",
    startLabel: "2:00 PM",
    windowLabel: "2:00–3:00 PM",
    durationMins: 60,
    providerId: "jen-ruiz",
    operatory: "Hyg 1",
    assistantAvailable: false,
  },
  "slot-am-op2-cover": {
    id: "slot-am-op2-cover",
    date: CLINIC_AS_OF_DATE,
    startTime: "08:00",
    startLabel: "8:00 AM",
    windowLabel: "8:00–9:30 AM",
    durationMins: 90,
    providerId: "jen-ruiz",
    operatory: "Op 2",
    assistantAvailable: true,
    providerAbsence: {
      kind: "out",
      absentProviderId: "dr-patel",
      reasonPlain: "is unexpectedly out today",
      backAtLabel: null,
      bookedPatient: { name: "Thomas Grant", firstName: "Thomas", plainProcedure: "crown preparation", startLabel: "8:00 AM" },
    },
  },
  "slot-am-op2-gap": {
    id: "slot-am-op2-gap",
    date: CLINIC_AS_OF_DATE,
    startTime: "08:00",
    startLabel: "8:00 AM",
    windowLabel: "8:00–8:45 AM",
    durationMins: 45,
    providerId: "jen-ruiz",
    operatory: "Op 2",
    assistantAvailable: true,
    providerAbsence: {
      kind: "late",
      absentProviderId: "dr-patel",
      reasonPlain: "is running 45 minutes late",
      backAtLabel: "8:45 AM",
      bookedPatient: { name: "Thomas Grant", firstName: "Thomas", plainProcedure: "crown preparation", startLabel: "8:00 AM" },
    },
  },
};

/** ASAP / unscheduled-treatment list. All patients are fictional. */
export const PATIENTS: Record<string, CandidateProfile> = {
  "P-104": {
    id: "P-104",
    name: "Rosa Kim",
    firstName: "Rosa",
    plainProcedure: "crown fitting (crown made by an outside lab)",
    procedureCodes: ["D2740"],
    providerType: "dentist",
    durationMins: 60,
    planId: "bayside-cy",
    remainingAnnualMaxUSD: 0,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 4,
    urgencyReason: "Temporary crown on tooth #19 is loose; risk of fracture or decay under it",
    clinicalNotes: "Crown prep #19 done 2026-11-20 (used remaining annual max). Temp crown loose, pt careful chewing.",
    asapPriority: 1,
    labCaseId: "LAB-884",
    requiresPremed: false,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: true,
    lastFmxDate: "2024-02-10",
  },
  "P-209": {
    id: "P-209",
    name: "Daniel Okafor",
    firstName: "Daniel",
    plainProcedure: "deep cleaning plus one filling",
    procedureCodes: ["D4341", "D4341", "D2392"],
    providerType: "dentist",
    durationMins: 90,
    planId: "bayside-cy",
    remainingAnnualMaxUSD: 640,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 2,
    urgencyReason: "Moderate gum pockets and a small cavity; stable but should not wait months",
    clinicalNotes: "Generalized 5-6mm pockets UR/LR, BOP. Small recurrent decay #30 MO. Pt anxious, prefers morning visits.",
    asapPriority: 2,
    labCaseId: null,
    requiresPremed: false,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: true,
    lastFmxDate: "2023-05-02",
  },
  "P-317": {
    id: "P-317",
    name: "Priya Shah",
    firstName: "Priya",
    plainProcedure: "three fillings",
    procedureCodes: ["D2392", "D2392", "D2392"],
    providerType: "dentist",
    durationMins: 90,
    planId: "northshore-july",
    remainingAnnualMaxUSD: 900,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 1,
    urgencyReason: "Early cavities, no symptoms",
    clinicalNotes: "Incipient decay #3, #14, #30. Asymptomatic. No medical issues reported.",
    asapPriority: 3,
    labCaseId: null,
    requiresPremed: false,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: true,
    lastFmxDate: "2025-01-15",
  },
  "P-455": {
    id: "P-455",
    name: "Marcus Lee",
    firstName: "Marcus",
    plainProcedure: "deep cleaning",
    procedureCodes: ["D4341", "D4341"],
    providerType: "hygienist",
    durationMins: 60,
    planId: "bayside-cy",
    remainingAnnualMaxUSD: 0,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 3,
    urgencyReason: "Active gum disease with bleeding; worsening since last visit",
    clinicalNotes: "Hx infective endocarditis; requires amoxicillin 2g premed 1 hr before SRP. Premed confirmation not on file.",
    asapPriority: 1,
    labCaseId: null,
    requiresPremed: true,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: false,
    lastFmxDate: "2024-06-01",
  },
  "P-412": {
    id: "P-412",
    name: "Helen Brooks",
    firstName: "Helen",
    plainProcedure: "gum-disease follow-up with antibiotic treatment",
    procedureCodes: ["D4910", "D4381"],
    providerType: "hygienist",
    durationMins: 60,
    planId: null,
    remainingAnnualMaxUSD: 0,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 4,
    urgencyReason: "Deep pocket that is getting worse; overdue for maintenance",
    clinicalNotes: "Localized 6mm pocket #30 deepening; local antibiotic indicated. Overdue perio maintenance. Self-pay.",
    asapPriority: 2,
    labCaseId: null,
    requiresPremed: false,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: false,
    lastFmxDate: "2025-09-12",
  },
  "P-388": {
    id: "P-388",
    name: "Grace Chen",
    firstName: "Grace",
    plainProcedure: "routine cleaning, X-rays and checkup",
    procedureCodes: ["D1110", "D0210", "D0120"],
    providerType: "hygienist",
    durationMins: 60,
    planId: "bayside-cy",
    remainingAnnualMaxUSD: 560,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 2,
    urgencyReason: "Overdue for routine care; last full X-rays over five years ago",
    clinicalNotes: "Last FMX 2021-03-08. Healthy, no medical issues. Overdue recall.",
    asapPriority: 3,
    labCaseId: null,
    requiresPremed: false,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: false,
    lastFmxDate: "2021-03-08",
  },
  "P-233": {
    id: "P-233",
    name: "Leo Martins",
    firstName: "Leo",
    plainProcedure: "two fillings",
    procedureCodes: ["D2392", "D2392"],
    providerType: "dentist",
    durationMins: 60,
    planId: "bayside-cy",
    remainingAnnualMaxUSD: 900,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 4,
    urgencyReason: "Cavity close to the nerve, occasional sensitivity",
    clinicalNotes: "Deep decay #14 DO, #15 MO; sensitive to cold. No medical issues.",
    asapPriority: 5,
    labCaseId: null,
    requiresPremed: false,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: true,
    lastFmxDate: "2025-04-11",
  },
  "P-601": {
    id: "P-601",
    name: "Owen Park",
    firstName: "Owen",
    plainProcedure: "three-tooth bridge preparation",
    procedureCodes: ["D2740", "D2740", "D2740"],
    providerType: "dentist",
    durationMins: 150,
    planId: "bayside-cy",
    remainingAnnualMaxUSD: 1200,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 3,
    urgencyReason: "Missing tooth, neighbors drifting",
    clinicalNotes: "Bridge #18-20 planned. Needs a 2.5 hour block.",
    asapPriority: 4,
    labCaseId: null,
    requiresPremed: false,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: true,
    lastFmxDate: "2024-08-20",
  },
  "P-540": {
    id: "P-540",
    name: "Aisha Rahman",
    firstName: "Aisha",
    plainProcedure: "full-mouth deep cleaning",
    procedureCodes: ["D4341", "D4341", "D4341", "D4341"],
    providerType: "hygienist",
    durationMins: 90,
    planId: "bayside-cy",
    remainingAnnualMaxUSD: 1000,
    remainingDeductibleUSD: 0,
    clinicalUrgency: 3,
    urgencyReason: "Gum disease with bleeding in all four areas of the mouth",
    clinicalNotes: "Generalized 5-7mm pockets all quadrants, heavy calculus, BOP. Healthy, no medical issues.",
    asapPriority: 2,
    labCaseId: null,
    requiresPremed: false,
    premedConfirmed: false,
    medicalClearance: "NOT_REQUIRED",
    requiresAssistant: false,
    lastFmxDate: "2025-02-03",
  },
};

export const MAX_CANDIDATES = 6;
