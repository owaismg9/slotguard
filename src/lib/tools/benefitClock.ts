import type { BenefitClock, CandidateProfile, TxValue } from "@/lib/schemas/slotguard";
import { INSURANCE_PLANS } from "@/lib/fixtures/syntheticClinic";
import { daysBetween } from "@/lib/fixtures/scenario";
import { roundCents } from "./money";
import { BENEFIT_WINDOW_DAYS } from "./scoring";

const PROPHY_CODES = new Set(["D1110"]);
const SRP_CODES = new Set(["D4341", "D4342"]);

function yearsBetween(fromIso: string, toIso: string): number {
  return daysBetween(fromIso, toIso) / 365.25;
}

/**
 * Per candidate: days to that plan's own reset, frequency eligibility per code, insurer share,
 * usable benefit = min(remaining annual max, insurer share), expiring usable benefit (inside the
 * BENEFIT_WINDOW_DAYS window), and patient copay = production − usable.
 */
export function evaluateBenefitClock(candidates: CandidateProfile[], tx: TxValue[], asOfDate: string): BenefitClock[] {
  return candidates.map((c) => {
    const t = tx.find((x) => x.candidateId === c.id);
    if (!t) throw new Error(`Missing tx value for ${c.id}`);
    const plan = c.planId ? INSURANCE_PLANS[c.planId] : null;

    if (!plan) {
      return {
        candidateId: c.id,
        planId: null,
        carrier: null,
        planYearResetDate: null,
        daysToReset: null,
        coveredLines: t.lines.map((l) => ({ code: l.code, feeUSD: l.feeUSD, coveragePct: 0, frequencyEligible: false, note: "self-pay" })),
        insurerShareUSD: 0,
        remainingAnnualMaxUSD: 0,
        usableBenefitUSD: 0,
        expiringUsableBenefitUSD: 0,
        patientCopayUSD: t.productionUSD,
      };
    }

    const hasSrp = t.lines.some((l) => SRP_CODES.has(l.code));
    const coveredLines = t.lines.map((l) => {
      let frequencyEligible = true;
      let note: string | undefined;
      if (l.code === "D0210" && c.lastFmxDate && yearsBetween(c.lastFmxDate, asOfDate) < plan.fmxFrequencyYears) {
        frequencyEligible = false;
        note = `FMX allowed once per ${plan.fmxFrequencyYears} years`;
      }
      if (PROPHY_CODES.has(l.code) && hasSrp) {
        frequencyEligible = false;
        note = "Cleaning not covered on the same visit as deep cleaning";
      }
      return { code: l.code, feeUSD: l.feeUSD, coveragePct: frequencyEligible ? plan.coverage[l.category] : 0, frequencyEligible, note };
    });

    const gross = coveredLines.reduce((s, l) => s + l.feeUSD * l.coveragePct, 0);
    const insurerShareUSD = roundCents(Math.max(0, gross - c.remainingDeductibleUSD));
    const usableBenefitUSD = roundCents(Math.min(c.remainingAnnualMaxUSD, insurerShareUSD));
    const daysToReset = daysBetween(asOfDate, plan.planYearResetDate);
    const expiringUsableBenefitUSD = daysToReset >= 0 && daysToReset <= BENEFIT_WINDOW_DAYS ? usableBenefitUSD : 0;

    return {
      candidateId: c.id,
      planId: plan.id,
      carrier: plan.carrier,
      planYearResetDate: plan.planYearResetDate,
      daysToReset,
      coveredLines,
      insurerShareUSD,
      remainingAnnualMaxUSD: c.remainingAnnualMaxUSD,
      usableBenefitUSD,
      expiringUsableBenefitUSD,
      patientCopayUSD: roundCents(t.productionUSD - usableBenefitUSD),
    };
  });
}
