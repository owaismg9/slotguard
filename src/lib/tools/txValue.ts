import type { CandidateProfile, TxValue } from "@/lib/schemas/slotguard";
import { FEE_SCHEDULES, INSURANCE_PLANS, PROCEDURES } from "@/lib/fixtures/syntheticClinic";
import { roundCents } from "./money";

export function feeScheduleIdFor(candidate: CandidateProfile): string {
  return candidate.planId ? INSURANCE_PLANS[candidate.planId].feeScheduleId : "ucr";
}

/** Fee-schedule lookup (PPO contracted fee in-network, UCR for self-pay) plus the fixture urgency tier. */
export function priceTxPlans(candidates: CandidateProfile[]): TxValue[] {
  return candidates.map((c) => {
    const scheduleId = feeScheduleIdFor(c);
    const schedule = FEE_SCHEDULES[scheduleId];
    const lines = c.procedureCodes.map((code) => {
      const proc = PROCEDURES[code];
      const fee = schedule.fees[code];
      if (!proc || fee === undefined) throw new Error(`No fee for ${code} in ${scheduleId}`);
      return { code, description: proc.description, feeUSD: fee, category: proc.category };
    });
    return {
      candidateId: c.id,
      feeSchedule: schedule.name,
      lines,
      productionUSD: roundCents(lines.reduce((s, l) => s + l.feeUSD, 0)),
      clinicalUrgency: c.clinicalUrgency,
    };
  });
}
