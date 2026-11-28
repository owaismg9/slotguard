import { describe, expect, it } from "vitest";
import { PRESETS, getPreset } from "@/lib/fixtures/presets";
import { buildScenario, validateOverrides, type Scenario } from "@/lib/fixtures/scenario";
import { createScriptedGetModel, type ScriptedCall, type ScriptedOptions } from "@/lib/llm/scripted";
import type { AdvocateOutput, ScenarioOverrides, SlotGuardDataPart, SuperiorOutput } from "@/lib/schemas/slotguard";
import { streamGraphParts } from "@/lib/stream/graphParts";
import { AGENT_CALLS } from "@/lib/ui/nodeMeta";
import { RECURSION_LIMIT, getWorkflow } from "./workflow";
import type { GraphState } from "./state";

function scenarioFor(presetId: string, overrides: ScenarioOverrides = {}): Scenario {
  const preset = getPreset(presetId)!;
  const v = validateOverrides(preset, overrides);
  if (!v.ok) throw new Error(v.errors.join("; "));
  return buildScenario(preset, v.value);
}

async function run(scenario: Scenario, opts: ScriptedOptions = {}) {
  const calls: ScriptedCall[] = [];
  const getModel = createScriptedGetModel({ ...opts, calls });
  const state = (await getWorkflow().invoke(
    { presetId: scenario.presetId, scenario },
    { configurable: { getModel }, recursionLimit: RECURSION_LIMIT },
  )) as GraphState;
  return { state, calls };
}

const haiku = (calls: ScriptedCall[]) => calls.filter((c) => c.tier === "fast").length;
const sonnet = (calls: ScriptedCall[]) => calls.filter((c) => c.tier === "smart").length;

describe.each(PRESETS.map((p) => [p.id, p] as const))("preset %s end to end (scripted model)", (_id, preset) => {
  it.each([false, true])("matches the expected block (superior prefers override: %s)", async (preferOverride) => {
    const scenario = buildScenario(preset);
    const { state, calls } = await run(scenario, { superiorPrefersOverride: preferOverride });
    const ex = preset.expected;
    expect(state.nodeErrors).toEqual([]);
    expect([...state.vetoedIds].sort()).toEqual([...ex.vetoedIds].sort());
    expect(state.eligibleCandidates.map((r) => r.candidateId)).toEqual(ex.eligibleIds);
    expect(state.champions).toEqual(ex.champions);
    expect(state.ranking.route).toBe(ex.route);
    expect(haiku(calls)).toBe(AGENT_CALLS[ex.route].haiku);
    expect(sonnet(calls)).toBe(AGENT_CALLS[ex.route].sonnet);
    if (scenario.slot.providerAbsence) {
      expect(state.bookedNotice).toMatchObject({ patientName: scenario.slot.providerAbsence.bookedPatient.name, source: ex.route === "escalate" ? "template" : "llm" });
      expect(state.bookedNotice.smsMessage.endsWith("Reply STOP to opt out.")).toBe(true);
    } else {
      expect(state.bookedNotice).toBeUndefined();
    }

    if (ex.route === "escalate") {
      expect(state.escalation).toBeDefined();
      expect(state.verdict).toBeUndefined();
      return;
    }
    expect(ex.allowedWinners).toContain(state.verdict.winnerCandidateId);
    expect(state.verdictSource).toBe("llm");
    expect(state.outcome).toEqual(ex.outcomes[state.verdict.winnerCandidateId]);
    expect(state.backupCandidateId).toBe(ex.backupByWinner[state.verdict.winnerCandidateId]);
    expect(state.overruledCandidateId).toBe(ex.overruledByWinner[state.verdict.winnerCandidateId]);
    expect(state.outreach.source).toBe("llm");
    expect(state.outreach.smsMessage.endsWith("Reply STOP to opt out.")).toBe(true);
    if (ex.route !== "debate") {
      expect(state.debateTranscript).toEqual([]);
      return;
    }
    // Four turns written by parallel nodes via the concat reducer.
    expect(state.debateTranscript).toHaveLength(4);
    expect(state.debateTranscript.every((t) => t.valid && t.groundingFlags.length === 0 && t.plainLanguageFlags.length === 0)).toBe(true);
    const openings = state.debateTranscript.filter((t) => t.round === 1);
    expect(openings.find((t) => t.side === "production")!.candidateId).toBe(ex.champions!.production);
    expect(openings.find((t) => t.side === "benefits")!.candidateId).toBe(ex.champions!.benefits);
  });
});

describe("provider late or out", () => {
  it("Preset D: the hygienist covers, the dentist's patients are ruled out, and the booked patient gets an apology", async () => {
    const { state } = await run(scenarioFor("D"));
    expect(state.candidates.map((c) => c.id)).toEqual(["P-455", "P-540", "P-388"]);
    expect(state.activityLog.some((a) => a.text === "getAsapPool ruled out P-209: Needs a dentist, and Dr. Patel is out today")).toBe(true);
    expect(state.verdict.winnerCandidateId).toBe("P-540");
    expect(state.outreach.smsMessage).toContain("Jen Ruiz");
    const n = state.bookedNotice;
    expect(n.smsMessage).toContain("Hi Thomas");
    expect(n.smsMessage).toContain("We'll call you today to find a new time");
    expect(n.smsMessage).not.toContain("Aisha");
    expect(n.smsMessage).not.toMatch(/\$/);
  });

  it("Preset E: nothing fits the gap, so the chair is held and the booked patient is asked to come later", async () => {
    const { state } = await run(scenarioFor("E"));
    expect(state.candidates).toEqual([]);
    expect(state.escalation.headline).toBe("Hold the chair for Thomas");
    expect(state.escalation.message).toContain("45-minute gap before Dr. Patel arrives at 8:45 AM");
    expect(state.escalation.reasons).toContain("Aisha: needs 90 minutes; the slot is only 45.");
    expect(state.bookedNotice.smsMessage).toContain("come in at 8:45 AM instead of 8:00 AM");
    expect(state.bookedNotice.frontDeskScript).toContain("Call Thomas Grant before 8:00 AM");
  });

  it("an apology that mentions money or the new patient falls back to the template", async () => {
    const draft = (noticeSms: string) => () => ({
      smsMessage: "Hi Aisha, an 8:00 AM opening today. Reply YES to book.",
      frontDeskScript: "Call Aisha Rahman.",
      noticeSms,
      noticeScript: "Call Thomas Grant and apologize.",
    });
    const { state } = await run(scenarioFor("D"), { overrides: { outreach_copy: draft("Sorry Thomas, take $50 off next time!") } });
    expect(state.outreach.source).toBe("llm");
    expect(state.bookedNotice).toMatchObject({ source: "template", templateReason: "mentions amounts: $50" });
    expect(state.bookedNotice.smsMessage).not.toContain("$50");
    const { state: s2 } = await run(scenarioFor("D"), { overrides: { outreach_copy: draft("Sorry Thomas, Aisha is taking your chair.") } });
    expect(s2.bookedNotice).toMatchObject({ source: "template", templateReason: "names the patient taking the chair" });
  });

  it("an apology missing from the model's answer falls back to the template", async () => {
    const { state } = await run(scenarioFor("D"), { overrides: { outreach_copy: () => ({ smsMessage: "Hi Aisha.", frontDeskScript: "Call Aisha." }) } });
    expect(state.nodeErrors).toEqual([{ node: "outreachCopy", message: "The AI response did not match the expected format." }]);
    expect(state.bookedNotice.source).toBe("template");
  });
});

describe("routing", () => {
  it("Preset C override picks P-388 with a citation, overruling P-412", async () => {
    const { state } = await run(scenarioFor("C"), { superiorPrefersOverride: true });
    expect(state.verdict).toMatchObject({ winnerCandidateId: "P-388", isOverride: true, citedTurn: { side: "benefits", round: 2 } });
    expect(state.overruledCandidateId).toBe("P-412");
    expect(state.losingSide).toBe("production");
  });

  it("1 eligible: skips the debate (6 calls)", async () => {
    const { state, calls } = await run(scenarioFor("A", { candidateIds: ["P-104", "P-209"] }));
    expect(state.ranking.route).toBe("single");
    expect(state.debateSkippedReason).toBe("single_candidate");
    expect(state.debateTranscript).toEqual([]);
    expect(state.verdict.winnerCandidateId).toBe("P-209");
    expect(state.backupCandidateId).toBeNull();
    expect(state.overruledCandidateId).toBe("P-104");
    expect(haiku(calls)).toBe(5);
    expect(sonnet(calls)).toBe(1);
  });

  it("consensus: both champions agree, debate skipped (6 calls)", async () => {
    const { state, calls } = await run(scenarioFor("A", { candidateIds: ["P-233", "P-317"] }));
    expect(state.champions).toEqual({ production: "P-233", benefits: "P-233" });
    expect(state.ranking.route).toBe("consensus");
    expect(state.debateSkippedReason).toBe("consensus");
    expect(state.debateTranscript).toEqual([]);
    expect(state.verdict.winnerCandidateId).toBe("P-233");
    expect(calls).toHaveLength(6);
  });

  it("0 eligible: front-desk escalation, no superior or outcome (4 calls)", async () => {
    const { state, calls } = await run(scenarioFor("A", { candidateIds: ["P-104"] }));
    expect(state.ranking.route).toBe("escalate");
    expect(state.escalation.message).toContain("crown is still at the lab");
    expect(state.verdict).toBeUndefined();
    expect(state.outcome).toBeUndefined();
    expect(calls).toHaveLength(4);
    expect(sonnet(calls)).toBe(0);
  });

  it("Preset A date override (2026-11-15) flips rank 1 to P-317", async () => {
    const { state } = await run(scenarioFor("A", { asOfDate: "2026-11-15" }));
    expect(state.scenario.scenarioModified).toBe(true);
    const scores = Object.fromEntries(state.ranking.rows.map((r) => [r.candidateId, r.score]));
    expect(scores).toMatchObject({ "P-209": 1080, "P-317": 1100 });
    expect(state.ranking.rank1Id).toBe("P-317");
    expect(state.verdict.winnerCandidateId).toBe("P-317");
    expect(state.outcome).toEqual({ totalRevenueRescued: 1050, benefitsCaptured: 840, patientCopay: 210 });
  });

  it("lab delivered via What-if behaves like Preset B", async () => {
    const { state } = await run(scenarioFor("A", { labCaseStatuses: { "LAB-884": "DELIVERED_VERIFIED" } }));
    expect(state.vetoedIds).toEqual([]);
    expect(state.verdict.winnerCandidateId).toBe("P-104");
  });
});

describe("fallbacks and code checks", () => {
  it("a node that throws uses its fallback and the run completes", async () => {
    const boom = () => {
      throw new Error("Request timed out after 20000ms");
    };
    const { state } = await run(scenarioFor("A"), { overrides: { tx_rationales: boom, advocate_turn: boom } });
    expect(state.nodeErrors.map((e) => e.node).sort()).toEqual(
      ["benefitsAdvocateOpen", "benefitsAdvocateRebut", "productionAdvocateOpen", "productionAdvocateRebut", "txMiner"].sort(),
    );
    expect(state.nodeErrors.every((e) => e.message === "The AI model timed out.")).toBe(true);
    expect(state.debateTranscript.every((t) => t.fallback)).toBe(true);
    expect(state.verdict.winnerCandidateId).toBe("P-209");
    expect(state.outreach).toBeDefined();
  });

  it("schema-invalid output falls back", async () => {
    const { state } = await run(scenarioFor("B"), { overrides: { outreach_copy: () => ({ smsMessage: 42 }) } });
    expect(state.nodeErrors).toEqual([{ node: "outreachCopy", message: "The AI response did not match the expected format." }]);
    expect(state.outreach.source).toBe("template");
  });

  it("superior error becomes a code_fallback with llm_error", async () => {
    const { state } = await run(scenarioFor("C"), {
      overrides: {
        superior_verdict: () => {
          throw new Error("provider exploded with sk-secret-123");
        },
      },
    });
    expect(state.verdictSource).toBe("code_fallback");
    expect(state.fallbackReason).toBe("llm_error");
    expect(state.verdict.winnerCandidateId).toBe("P-412");
    expect(JSON.stringify(state.nodeErrors)).not.toContain("sk-secret");
  });

  it("an LLM veto without a category keyword is downgraded to a flag", async () => {
    const { state } = await run(scenarioFor("A"), {
      overrides: {
        lab_review: () => ({
          assessments: [],
          addedVetoes: [{ candidateId: "P-209", category: "ACTIVE_INFECTION", quotedNote: "Pt anxious, prefers morning visits." }],
        }),
      },
    });
    expect(state.criticFlags).toHaveLength(1);
    expect(state.criticFlags[0].candidateId).toBe("P-209");
    expect(state.vetoedIds).toEqual(["P-104"]);
    expect(state.verdict.winnerCandidateId).toBe("P-209");
  });

  it("an LLM veto with a verbatim keyword quote removes the candidate", async () => {
    const { state } = await run(scenarioFor("C", { premedConfirmations: { "P-455": true } }), {
      overrides: {
        lab_review: () => ({
          assessments: [],
          addedVetoes: [{ candidateId: "P-412", category: "ACTIVE_INFECTION", quotedNote: "local antibiotic indicated" }],
        }),
      },
    });
    // "antibiotic" is not an ACTIVE_INFECTION keyword: flag only.
    expect(state.criticFlags).toHaveLength(1);
    const { state: s2 } = await run(scenarioFor("C", { premedConfirmations: { "P-455": true } }), {
      overrides: {
        lab_review: () => ({
          assessments: [],
          addedVetoes: [{ candidateId: "P-412", category: "PREMED_REQUIRED", quotedNote: "local antibiotic indicated" }],
        }),
      },
    });
    expect(s2.vetoedIds.sort()).toEqual(["P-412"]);
    expect(s2.labResult.checks.find((c) => c.candidateId === "P-412")!.vetoes[0].source).toBe("llm");
  });

  it("a triage mismatch keeps the fixture slot and candidates", async () => {
    const { state } = await run(scenarioFor("A"), {
      overrides: {
        triage_parse: () => ({ allowedProviders: ["Dr. Nguyen"], maxDurationMins: 45, windowLabel: "10am", triageGoal: "fill it" }),
      },
    });
    expect(state.triageMismatches.map((m) => m.field).sort()).toEqual(["durationMins", "provider", "startTime"]);
    expect(state.slot.durationMins).toBe(90);
    expect(state.candidates.map((c) => c.id)).toEqual(["P-104", "P-209", "P-317"]);
    expect(state.activityLog.some((a) => a.text.startsWith("Triage extracted durationMins = 45 min, fixture says 90 min"))).toBe(true);
  });

  it("an invalid superior pick falls back to the code ranking", async () => {
    const { state } = await run(scenarioFor("A"), {
      overrides: {
        superior_verdict: (): SuperiorOutput => ({
          winnerCandidateId: "P-317",
          citedTurn: { side: "production", round: 1 },
          verdictSummary: "Priya should get it.",
          dissentExplanation: "",
        }),
      },
    });
    expect(state.verdictSource).toBe("code_fallback");
    expect(state.fallbackReason).toBe("outside_override_band");
    expect(state.verdict.winnerCandidateId).toBe("P-209");
    expect(state.verdict.rejectedLlmSummary).toBe("Priya should get it.");
    expect(state.verdict.verdictSummary).toContain("rules-based top choice, Daniel");
  });

  it("an uncited near-tie override is rejected", async () => {
    const { state } = await run(scenarioFor("C"), {
      overrides: {
        superior_verdict: (): SuperiorOutput => ({ winnerCandidateId: "P-388", citedTurn: null, verdictSummary: "Grace.", dissentExplanation: "" }),
      },
    });
    expect(state.fallbackReason).toBe("uncited_override");
    expect(state.verdict.winnerCandidateId).toBe("P-412");
    expect(state.overruledCandidateId).toBe("P-455");
  });

  it("a jargon verdict summary is replaced by the template", async () => {
    const { state } = await run(scenarioFor("B"), {
      overrides: {
        superior_verdict: (): SuperiorOutput => ({ winnerCandidateId: "P-104", citedTurn: null, verdictSummary: "Seat the D2740 crown; copay is fine.", dissentExplanation: "" }),
      },
    });
    expect(state.verdictSource).toBe("llm");
    expect(state.verdict.verdictSummary).not.toContain("D2740");
    expect(state.verdict.rejectedLlmSummary).toContain("D2740");
  });

  it("advocate turns are checked: wrong champion is invalid, invented dollars are flagged", async () => {
    const { state } = await run(scenarioFor("A"), {
      overrides: {
        advocate_turn: (ctx): AdvocateOutput => {
          const c = ctx as { side: "production" | "benefits"; round: number };
          return {
            side: c.side,
            round: c.round,
            candidateId: c.side === "production" && c.round === 1 ? "P-209" : "P-209",
            argument: "Daniel is worth $5,000 to the practice.",
            citedFacts: [],
            concedes: false,
          };
        },
      },
    });
    const prodOpen = state.debateTranscript.find((t) => t.side === "production" && t.round === 1)!;
    expect(prodOpen.valid).toBe(false);
    expect(prodOpen.invalidReason).toMatch(/champion/);
    expect(state.debateTranscript.every((t) => t.groundingFlags.includes("$5,000"))).toBe(true);
    expect(state.verdict.winnerCandidateId).toBe("P-209");
  });

  it("outreach with an ungrounded amount falls back to the template", async () => {
    const { state } = await run(scenarioFor("A"), {
      overrides: { outreach_copy: () => ({ smsMessage: "Hi Daniel, it's only $99 today!", frontDeskScript: "Call Daniel." }) },
    });
    expect(state.outreach.source).toBe("template");
    expect(state.outreach.templateReason).toContain("$99");
    expect(state.outreach.smsMessage).toContain("$340");
    expect(state.outreach.frontDeskScript).toContain("If they decline, call Priya Shah.");
  });
});

describe("stream parts", () => {
  it("emits running/done status, tool results, vetoes, debate, verdict and outreach with stable ids", async () => {
    const parts: SlotGuardDataPart[] = [];
    for await (const p of streamGraphParts(scenarioFor("A"), { getModel: createScriptedGetModel() })) parts.push(p);
    const status = parts.filter((p) => p.type === "data-agent-status");
    const nodes = ["triage", "txMiner", "benefitsClock", "labGuardrail", "rankEligible", "productionAdvocateOpen", "benefitsAdvocateOpen", "productionAdvocateRebut", "benefitsAdvocateRebut", "superiorConductor", "outreachCopy"];
    for (const n of nodes) {
      const s = status.filter((p) => p.id === n).map((p) => (p.type === "data-agent-status" ? p.data.status : ""));
      expect(s).toEqual(["running", "done"]);
    }
    expect(status.some((p) => p.id === "frontDeskEscalate")).toBe(false);
    expect(parts.filter((p) => p.type === "data-debate").map((p) => p.id).sort()).toEqual(["benefits-1", "benefits-2", "production-1", "production-2"]);
    expect(parts.filter((p) => p.type === "data-veto").map((p) => p.id)).toEqual(["veto-P-104-LAB_NOT_READY"]);
    expect(parts.filter((p) => p.type === "data-tool-result")).toHaveLength(5);
    expect(parts.some((p) => p.type === "data-verdict" && p.id === "verdict")).toBe(true);
    expect(parts.at(-1)).toMatchObject({ type: "data-agent-status", id: "outreachCopy" });
    expect(parts.some((p) => p.type === "data-notice")).toBe(false);
  });

  it("emits the booked-patient notice and the ruled-out list when the provider is out", async () => {
    const parts: SlotGuardDataPart[] = [];
    for await (const p of streamGraphParts(scenarioFor("D"), { getModel: createScriptedGetModel() })) parts.push(p);
    const situation = parts.find((p) => p.type === "data-tool-result" && p.data.node === "triage");
    expect(situation?.type === "data-tool-result" && situation.data.node === "triage" ? situation.data.situation.ruledOut.map((r) => r.id) : null).toEqual(["P-209", "P-317", "P-233"]);
    expect(parts.filter((p) => p.type === "data-notice").map((p) => p.id)).toEqual(["notice"]);
  });
});
