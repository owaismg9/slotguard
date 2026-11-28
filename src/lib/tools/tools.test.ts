import { describe, expect, it } from "vitest";
import { PRESETS, getPreset } from "@/lib/fixtures/presets";
import { buildScenario, validateOverrides } from "@/lib/fixtures/scenario";
import { PATIENTS } from "@/lib/fixtures/syntheticClinic";
import type { DebateTurn, ScoredRow, Side } from "@/lib/schemas/slotguard";
import { getAsapPool, getRuledOut } from "./asapPool";
import { priceTxPlans } from "./txValue";
import { evaluateBenefitClock } from "./benefitClock";
import { checkLlmVetoes } from "./labSafety";
import {
  OVERRIDE_BAND,
  computeLosingSide,
  computeOutcome,
  pickBackup,
  pickOverruled,
  validateVerdict,
} from "./scoring";
import { assertGroundedDollars, extractMoney } from "./grounding";
import { checkPlainLanguage } from "./plainLanguage";
import { evaluateScenario } from "./pipeline";

function turn(side: Side, round: 1 | 2, candidateId: string, extra: Partial<DebateTurn> = {}): DebateTurn {
  return {
    side,
    round,
    candidateId,
    argument: "",
    citedFacts: [],
    concedes: false,
    valid: true,
    invalidReason: null,
    groundingFlags: [],
    plainLanguageFlags: [],
    fallback: false,
    ...extra,
  };
}

const eligibleOf = (rows: ScoredRow[]) => rows.filter((r) => !r.vetoed);

describe.each(PRESETS.map((p) => [p.id, p] as const))("preset %s expected block", (_id, preset) => {
  const scenario = buildScenario(preset);
  const { ranking } = evaluateScenario(scenario);
  const ex = preset.expected;

  it("is not marked modified", () => expect(scenario.scenarioModified).toBe(false));

  it("scores every candidate exactly", () => {
    const scores = Object.fromEntries(ranking.rows.map((r) => [r.candidateId, r.score]));
    expect(scores).toEqual(ex.scores);
  });

  it("vetoes, eligibility, rank 1, champions and route match", () => {
    expect([...ranking.vetoedIds].sort()).toEqual([...ex.vetoedIds].sort());
    expect(ranking.eligibleIds).toEqual(ex.eligibleIds);
    expect(ranking.rank1Id).toBe(ex.rank1Id);
    expect(ranking.champions).toEqual(ex.champions);
    expect(ranking.route).toBe(ex.route);
    expect(ranking.naiveBaselineId).toBe(ex.naiveBaselineId);
    expect(getRuledOut(scenario).map((r) => r.id)).toEqual(ex.ruledOutIds ?? []);
  });

  it("outcome, backup and overruled match for every allowed winner", () => {
    const eligible = eligibleOf(ranking.rows);
    for (const winnerId of ex.allowedWinners) {
      const w = ranking.rows.find((r) => r.candidateId === winnerId)!;
      const isOverride = winnerId !== ex.rank1Id;
      expect(computeOutcome(w)).toEqual(ex.outcomes[winnerId]);
      expect(pickBackup(eligible, winnerId)).toBe(ex.backupByWinner[winnerId]);
      expect(pickOverruled(ranking.rows, eligible, winnerId, isOverride)).toBe(ex.overruledByWinner[winnerId]);
    }
  });

  it("validateVerdict accepts rank 1 and every allowed winner (with citation)", () => {
    const eligible = eligibleOf(ranking.rows);
    const transcript = ranking.champions
      ? [turn("production", 2, ranking.champions.production), turn("benefits", 2, ranking.champions.benefits)]
      : [];
    for (const winnerId of ex.allowedWinners) {
      const cite = transcript.find((t) => t.candidateId === winnerId);
      const v = validateVerdict({ winnerCandidateId: winnerId, citedTurn: cite ? { side: cite.side, round: 2 } : null }, eligible, transcript);
      expect(v.accepted).toBe(true);
      expect(v.winnerCandidateId).toBe(winnerId);
    }
  });
});

describe("tool details", () => {
  const scenarioA = buildScenario(getPreset("A")!);

  it("prices fee lines from each patient's fee schedule", () => {
    const tx = priceTxPlans(getAsapPool(scenarioA));
    const byId = Object.fromEntries(tx.map((t) => [t.candidateId, t]));
    expect(byId["P-104"].productionUSD).toBe(1150);
    expect(byId["P-209"].productionUSD).toBe(980);
    expect(byId["P-209"].lines.map((l) => l.feeUSD)).toEqual([260, 260, 460]);
    expect(byId["P-317"].productionUSD).toBe(1050);
    expect(byId["P-317"].feeSchedule).toMatch(/Northshore/);
    const c = priceTxPlans(getAsapPool(buildScenario(getPreset("C")!)));
    expect(c.find((t) => t.candidateId === "P-412")!.feeSchedule).toMatch(/self-pay/);
  });

  it("computes days to each plan's own reset", () => {
    const pool = getAsapPool(scenarioA);
    const b = evaluateBenefitClock(pool, priceTxPlans(pool), scenarioA.asOfDate);
    const byId = Object.fromEntries(b.map((x) => [x.candidateId, x]));
    expect(byId["P-209"].daysToReset).toBe(18);
    expect(byId["P-104"].daysToReset).toBe(18);
    expect(byId["P-317"].daysToReset).toBe(199);
    expect(byId["P-209"]).toMatchObject({ insurerShareUSD: 784, usableBenefitUSD: 640, expiringUsableBenefitUSD: 640, patientCopayUSD: 340 });
    expect(byId["P-317"]).toMatchObject({ usableBenefitUSD: 840, expiringUsableBenefitUSD: 0, patientCopayUSD: 210 });
    expect(byId["P-104"]).toMatchObject({ usableBenefitUSD: 0, patientCopayUSD: 1150 });
  });

  it("applies the FMX frequency rule and self-pay", () => {
    const c = buildScenario(getPreset("C")!);
    const pool = getAsapPool(c);
    const b = evaluateBenefitClock(pool, priceTxPlans(pool), c.asOfDate);
    const grace = b.find((x) => x.candidateId === "P-388")!;
    expect(grace.coveredLines.find((l) => l.code === "D0210")!.frequencyEligible).toBe(true);
    expect(grace).toMatchObject({ usableBenefitUSD: 395, expiringUsableBenefitUSD: 395, patientCopayUSD: 0 });
    const helen = b.find((x) => x.candidateId === "P-412")!;
    expect(helen).toMatchObject({ daysToReset: null, usableBenefitUSD: 0, patientCopayUSD: 420 });

    const recentFmx = { ...PATIENTS["P-388"], lastFmxDate: "2024-01-01" };
    const tx = priceTxPlans([recentFmx]);
    const recent = evaluateBenefitClock([recentFmx], tx, c.asOfDate)[0];
    expect(recent.coveredLines.find((l) => l.code === "D0210")!.coveragePct).toBe(0);
    expect(recent.usableBenefitUSD).toBe(205);
  });

  it("does not cover a cleaning on the same visit as a deep cleaning", () => {
    const p = { ...PATIENTS["P-455"], procedureCodes: ["D4341", "D1110"], remainingAnnualMaxUSD: 1000 };
    const b = evaluateBenefitClock([p], priceTxPlans([p]), "2026-12-14")[0];
    expect(b.coveredLines.find((l) => l.code === "D1110")!.coveragePct).toBe(0);
  });

  it("filters the ASAP pool by provider type and slot length", () => {
    const s = { ...scenarioA, candidateIds: ["P-104", "P-601", "P-388", "P-209"] };
    expect(getAsapPool(s).map((p) => p.id)).toEqual(["P-104", "P-209"]);
    expect(getRuledOut(s).map((r) => [r.id, r.cause, r.reasonPlain])).toEqual([
      ["P-388", "provider", "Needs a hygienist; this slot is with Dr. Patel (dentist)"],
      ["P-601", "duration", "Needs 150 minutes; the slot is only 90"],
    ]);
  });

  it("explains ruled-out patients in terms of the absent provider", () => {
    const d = getRuledOut(buildScenario(getPreset("D")!));
    expect(d.every((r) => r.reasonPlain === "Needs a dentist, and Dr. Patel is out today")).toBe(true);
    const e = Object.fromEntries(getRuledOut(buildScenario(getPreset("E")!)).map((r) => [r.id, r.reasonPlain]));
    expect(e["P-209"]).toBe("Needs a dentist, and Dr. Patel isn't in until 8:45 AM");
    expect(e["P-540"]).toBe("Needs 90 minutes; the slot is only 45");
  });

  it("vetoes lab cases unless delivered and verified, and missing pre-medication", () => {
    const a = evaluateScenario(scenarioA).safety.find((s) => s.candidateId === "P-104")!;
    expect(a.status).toBe("VETOED");
    expect(a.vetoes[0].reason).toContain("LAB-884");
    expect(a.vetoes[0].reason).toContain("AT_LAB");
    const transit = buildScenario(getPreset("A")!, { labCaseStatuses: { "LAB-884": "IN_TRANSIT" } });
    expect(evaluateScenario(transit).ranking.vetoedIds).toEqual(["P-104"]);
    const c = evaluateScenario(buildScenario(getPreset("C")!)).safety.find((s) => s.candidateId === "P-455")!;
    expect(c.vetoes[0].category).toBe("PREMED_REQUIRED");
    const confirmed = buildScenario(getPreset("C")!, { premedConfirmations: { "P-455": true } });
    expect(evaluateScenario(confirmed).ranking.vetoedIds).toEqual([]);
  });

  it("checks LLM-added vetoes: quote + category keyword, else flag or reject", () => {
    const pool = getAsapPool(scenarioA);
    const r = checkLlmVetoes(
      [
        { candidateId: "P-209", category: "ACTIVE_INFECTION", quotedNote: "Pt anxious, prefers morning visits." },
        { candidateId: "P-317", category: "PREMED_REQUIRED", quotedNote: "needs antibiotics" },
        { candidateId: "P-104", category: "LAB_NOT_READY", quotedNote: "Temp crown loose" },
      ],
      pool,
    );
    expect(r.accepted).toEqual([]);
    expect(r.flags.map((f) => f.candidateId)).toEqual(["P-209", "P-104"]);
    expect(r.rejected.map((x) => x.candidateId)).toEqual(["P-317"]);

    const c = checkLlmVetoes(
      [{ candidateId: "P-455", category: "PREMED_REQUIRED", quotedNote: "requires amoxicillin 2g premed 1 hr before SRP" }],
      getAsapPool(buildScenario(getPreset("C")!)),
    );
    expect(c.accepted).toHaveLength(1);
    expect(c.accepted[0].source).toBe("llm");
  });
});

describe("validateVerdict cases from the plan", () => {
  const ranked = (id: string) => {
    const r = evaluateScenario(buildScenario(getPreset(id)!)).ranking;
    return { r, eligible: eligibleOf(r.rows) };
  };

  it("Preset A rejects a P-317 pick (outside band) and a vetoed P-104 pick", () => {
    const { eligible } = ranked("A");
    const t = [turn("production", 2, "P-317")];
    const v = validateVerdict({ winnerCandidateId: "P-317", citedTurn: { side: "production", round: 2 } }, eligible, t);
    expect(v).toMatchObject({ accepted: false, fallbackReason: "outside_override_band", winnerCandidateId: "P-209" });
    expect(validateVerdict({ winnerCandidateId: "P-104", citedTurn: null }, eligible, t).fallbackReason).toBe("invalid_candidate");
  });

  it("Preset B rejects a P-209 pick", () => {
    const { eligible } = ranked("B");
    const t = [turn("benefits", 2, "P-209")];
    const v = validateVerdict({ winnerCandidateId: "P-209", citedTurn: { side: "benefits", round: 2 } }, eligible, t);
    expect(v).toMatchObject({ accepted: false, fallbackReason: "outside_override_band", winnerCandidateId: "P-104" });
  });

  it("Preset C accepts P-388 with a matching citation, rejects it without, accepts P-412 either way", () => {
    const { r, eligible } = ranked("C");
    const t = [turn("production", 2, "P-412"), turn("benefits", 2, "P-388")];
    expect(validateVerdict({ winnerCandidateId: "P-388", citedTurn: { side: "benefits", round: 2 } }, eligible, t)).toMatchObject({
      accepted: true,
      isOverride: true,
      winnerCandidateId: "P-388",
    });
    expect(validateVerdict({ winnerCandidateId: "P-388", citedTurn: null }, eligible, t).fallbackReason).toBe("uncited_override");
    expect(validateVerdict({ winnerCandidateId: "P-388", citedTurn: { side: "production", round: 2 } }, eligible, t).fallbackReason).toBe(
      "uncited_override",
    );
    expect(validateVerdict({ winnerCandidateId: "P-412", citedTurn: null }, eligible, t).accepted).toBe(true);
    expect(validateVerdict({ winnerCandidateId: "P-412", citedTurn: { side: "production", round: 2 } }, eligible, t).accepted).toBe(true);
    expect(r.rows.find((x) => x.candidateId === "P-388")!.score / r.rows.find((x) => x.candidateId === "P-412")!.score).toBeGreaterThanOrEqual(
      1 - OVERRIDE_BAND,
    );
  });

  it("an invalid cited turn does not count", () => {
    const { eligible } = ranked("C");
    const t = [turn("benefits", 2, "P-388", { valid: false })];
    expect(validateVerdict({ winnerCandidateId: "P-388", citedTurn: { side: "benefits", round: 2 } }, eligible, t).fallbackReason).toBe(
      "uncited_override",
    );
  });

  it("losing side reflects rebuttal picks", () => {
    const t = [turn("production", 2, "P-412"), turn("benefits", 2, "P-388")];
    expect(computeLosingSide(t, "P-388")).toBe("production");
    expect(computeLosingSide(t, "P-412")).toBe("benefits");
    expect(computeLosingSide([], "P-412")).toBeNull();
    expect(computeLosingSide(t, "P-999")).toBe("both");
  });
});

describe("scenario override: Preset A on 2026-11-15", () => {
  const preset = getPreset("A")!;
  const v = validateOverrides(preset, { asOfDate: "2026-11-15" });
  it("validates", () => expect(v.ok).toBe(true));
  const scenario = buildScenario(preset, v.ok ? v.value : {});
  const { ranking, benefits } = evaluateScenario(scenario);

  it("is 47 days to reset, outside the window, and flips rank 1 to P-317 inside the band", () => {
    expect(scenario.scenarioModified).toBe(true);
    expect(benefits.find((b) => b.candidateId === "P-209")!.daysToReset).toBe(47);
    const s = Object.fromEntries(ranking.rows.map((r) => [r.candidateId, r.score]));
    expect(s["P-209"]).toBe(1080);
    expect(s["P-317"]).toBe(1100);
    expect(ranking.rank1Id).toBe("P-317");
    expect(Math.round((s["P-209"] / s["P-317"]) * 1000) / 10).toBe(98.2);
    expect(s["P-209"]).toBeGreaterThanOrEqual(ranking.bandFloor);
  });
});

describe("validateOverrides", () => {
  const A = getPreset("A")!;
  const C = getPreset("C")!;
  it("rejects an unknown lab case or one not belonging to the preset", () => {
    expect(validateOverrides(A, { labCaseStatuses: { "LAB-999": "AT_LAB" } }).ok).toBe(false);
    expect(validateOverrides(C, { labCaseStatuses: { "LAB-884": "AT_LAB" } }).ok).toBe(false);
  });
  it("rejects an invalid lab status value", () => {
    expect(validateOverrides(A, { labCaseStatuses: { "LAB-884": "LOST" } }).ok).toBe(false);
  });
  it("rejects out-of-range or malformed dates", () => {
    expect(validateOverrides(A, { asOfDate: "2028-01-01" }).ok).toBe(false);
    expect(validateOverrides(A, { asOfDate: "2026-02-30" }).ok).toBe(false);
    expect(validateOverrides(A, { asOfDate: "Dec 14" }).ok).toBe(false);
    expect(validateOverrides(A, { asOfDate: "2026-12-28" }).ok).toBe(true);
  });
  it("rejects a note over 300 characters", () => {
    const r = validateOverrides(A, { note: "x".repeat(301) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/300/);
    expect(validateOverrides(A, { note: "x".repeat(300) }).ok).toBe(true);
  });
  it("rejects unknown keys, bad candidate lists and premed for patients without the requirement", () => {
    expect(validateOverrides(A, { slot: { durationMins: 30 } }).ok).toBe(false);
    expect(validateOverrides(A, { candidateIds: [] }).ok).toBe(false);
    expect(validateOverrides(A, { candidateIds: ["P-999"] }).ok).toBe(false);
    expect(validateOverrides(A, { premedConfirmations: { "P-209": true } }).ok).toBe(false);
    expect(validateOverrides(C, { premedConfirmations: { "P-455": true } }).ok).toBe(true);
  });
  it("an override equal to the preset does not mark the scenario modified", () => {
    expect(buildScenario(A, { labCaseStatuses: { "LAB-884": "AT_LAB" } }).scenarioModified).toBe(false);
    expect(buildScenario(A, { labCaseStatuses: { "LAB-884": "DELIVERED_VERIFIED" } }).scenarioModified).toBe(true);
  });
});

describe("assertGroundedDollars", () => {
  it("normalizes common money formats to cents", () => {
    const m = extractMoney("Pay $1,150 or $1150 or $1,150.00 or 1,150 dollars or USD 1,150 or $98.75.");
    expect(m.map((x) => x.cents)).toEqual([115000, 115000, 115000, 115000, 115000, 9875]);
  });
  it("passes grounded amounts and flags others", () => {
    expect(assertGroundedDollars("Daniel pays $340 and uses $640 of coverage.", [340, 640]).ok).toBe(true);
    const r = assertGroundedDollars("It's worth $1,200 to us and saves USD 50.", [340, 640]);
    expect(r.ok).toBe(false);
    expect(r.ungrounded).toEqual(["$1,200", "USD 50"]);
  });
  it("treats abbreviations as ungrounded", () => {
    expect(assertGroundedDollars("About $1.1k of value", [1100, 1150]).ungrounded).toEqual(["$1.1k"]);
    expect(assertGroundedDollars("About $2 thousand", [2000]).ok).toBe(false);
  });
  it("ignores plain numbers and percentages", () => {
    expect(assertGroundedDollars("Score 1,240 is 91.9% of 1,350 in 18 days.", []).ok).toBe(true);
  });
});

describe("checkPlainLanguage", () => {
  it("flags jargon", () => {
    const r = checkPlainLanguage("Book SRP D4341 x2 with the RDH; copay is low, annual max nearly used, prophy due, FMX, perio, UCR, DDS.");
    expect(r.ok).toBe(false);
    expect(r.hits).toEqual(expect.arrayContaining(["D4341", "SRP", "RDH", "copay", "annual max", "prophy", "FMX", "perio", "UCR", "DDS"]));
  });
  it("passes plain wording", () => {
    expect(checkPlainLanguage("Daniel needs a deep cleaning and one filling; he pays $340 and uses coverage that expires in 18 days.").ok).toBe(true);
  });
});
