import type { CandidateProfile, CriticFlag, LabGuardrailOutput, SafetyCheck, Slot, Veto, VetoCategory } from "@/lib/schemas/slotguard";
import { LAB_CASES } from "@/lib/fixtures/syntheticClinic";
import type { Scenario } from "@/lib/fixtures/scenario";

/** Code-side keyword lists: an LLM-added veto must quote a note containing one of its category's keywords. */
export const VETO_CATEGORY_KEYWORDS: Record<VetoCategory, string[]> = {
  PREMED_REQUIRED: ["premed", "pre-med", "antibiotic", "amoxicillin", "clindamycin", "endocarditis", "prophylaxis"],
  ACTIVE_INFECTION: ["infection", "abscess", "swelling", "fever", "cellulitis", "pus"],
  MEDICAL_CLEARANCE_PENDING: ["clearance", "cardiologist", "physician", "oncologist", "pending approval"],
  ANESTHESIA_CONTRAINDICATION: ["anesthesia", "anesthetic", "epinephrine", "lidocaine", "articaine", "sedation"],
  LAB_NOT_READY: ["lab", "not delivered", "in transit", "at lab", "remake"],
};

export const VETO_CATEGORY_PLAIN: Record<VetoCategory, string> = {
  PREMED_REQUIRED: "must take antibiotics before treatment",
  ACTIVE_INFECTION: "may have an active infection",
  MEDICAL_CLEARANCE_PENDING: "is waiting on a doctor's clearance",
  ANESTHESIA_CONTRAINDICATION: "has a numbing or sedation concern",
  LAB_NOT_READY: "has lab work that isn't ready",
};

function labVeto(c: CandidateProfile, scenario: Scenario): Veto | null {
  if (!c.labCaseId) return null;
  const lab = LAB_CASES[c.labCaseId];
  const status = scenario.labStatuses[c.labCaseId] ?? lab.status;
  if (status === "DELIVERED_VERIFIED") return null;
  return {
    candidateId: c.id,
    category: "LAB_NOT_READY",
    reason:
      status === "AT_LAB"
        ? `VETO: Lab case #${lab.id} (${lab.description}) is still AT_LAB; ETA ${lab.etaPlain}`
        : `VETO: Lab case #${lab.id} (${lab.description}) is IN_TRANSIT; not yet received and verified`,
    vetoPlain:
      status === "AT_LAB"
        ? `${c.firstName}'s crown is still at the lab (due ${lab.etaPlain})`
        : `${c.firstName}'s crown is on its way from the lab but hasn't been checked yet`,
    source: "tool",
  };
}

/** Tool-flagged vetoes are authoritative and can never be cleared by an LLM. */
export function checkLabAndClinicalSafety(candidates: CandidateProfile[], scenario: Scenario): SafetyCheck[] {
  const slot: Slot = scenario.slot;
  return candidates.map((c) => {
    const vetoes: Veto[] = [];
    const lab = labVeto(c, scenario);
    if (lab) vetoes.push(lab);
    if (c.requiresPremed && !(scenario.premedConfirmed[c.id] ?? c.premedConfirmed)) {
      vetoes.push({
        candidateId: c.id,
        category: "PREMED_REQUIRED",
        reason: "VETO: Antibiotic pre-medication required (cardiac history) and confirmation is not on file",
        vetoPlain: `${c.firstName} must take antibiotics before treatment (heart condition), and that isn't confirmed`,
        source: "tool",
      });
    }
    if (c.medicalClearance === "PENDING") {
      vetoes.push({
        candidateId: c.id,
        category: "MEDICAL_CLEARANCE_PENDING",
        reason: "VETO: Medical clearance requested from physician and still pending",
        vetoPlain: `${c.firstName} is still waiting on a doctor's clearance`,
        source: "tool",
      });
    }
    if (c.requiresAssistant && !slot.assistantAvailable) {
      vetoes.push({
        candidateId: c.id,
        category: "ANESTHESIA_CONTRAINDICATION",
        reason: "VETO: Procedure requires a chairside assistant and none is scheduled for this slot",
        vetoPlain: `${c.firstName}'s treatment needs an assistant, and none is free at that time`,
        source: "tool",
      });
    }
    return { candidateId: c.id, status: vetoes.length ? "VETOED" : "APPROVED", vetoes };
  });
}

export type LlmVetoCheck = { accepted: Veto[]; flags: CriticFlag[]; rejected: { candidateId: string; reason: string }[] };

/**
 * An LLM may only add a veto with a verbatim quote from that candidate's clinicalNotes that also
 * contains a keyword of the claimed category. Quote-only matches are downgraded to advisory flags.
 */
export function checkLlmVetoes(added: LabGuardrailOutput["addedVetoes"], candidates: CandidateProfile[]): LlmVetoCheck {
  const out: LlmVetoCheck = { accepted: [], flags: [], rejected: [] };
  for (const v of added) {
    const c = candidates.find((x) => x.id === v.candidateId);
    if (!c) {
      out.rejected.push({ candidateId: v.candidateId, reason: "unknown candidate" });
      continue;
    }
    const quote = v.quotedNote.trim();
    if (!quote || !c.clinicalNotes.includes(quote)) {
      out.rejected.push({ candidateId: c.id, reason: "quote is not a verbatim excerpt of the clinical notes" });
      continue;
    }
    const lower = quote.toLowerCase();
    const keywordHit = VETO_CATEGORY_KEYWORDS[v.category].some((k) => lower.includes(k));
    if (keywordHit) {
      out.accepted.push({
        candidateId: c.id,
        category: v.category,
        reason: `VETO (critic, ${v.category}): "${quote}"`,
        vetoPlain: `${c.firstName} ${VETO_CATEGORY_PLAIN[v.category]} (from the chart: "${quote}")`,
        source: "llm",
        quotedNote: quote,
      });
    } else {
      out.flags.push({
        candidateId: c.id,
        category: v.category,
        quotedNote: quote,
        message: `Critic flag: front desk should review ${c.firstName}'s chart note "${quote}"`,
      });
    }
  }
  return out;
}
