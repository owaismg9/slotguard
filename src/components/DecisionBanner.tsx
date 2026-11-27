"use client";

import { motion } from "framer-motion";
import { fmtUSD } from "@/lib/tools/money";
import { naiveComparison } from "@/lib/ui/narration";
import { rowById, type RunView } from "@/lib/ui/runView";
import { Callout, H2, Stat } from "./ui";

export function DecisionBanner({ view, timeToDecideMs }: { view: RunView; timeToDecideMs: number | null }) {
  const v = view.verdict;
  const winner = rowById(view, v?.winnerCandidateId);
  if (!v || !winner || view.status.superiorConductor?.status !== "done") return null;
  const slotStart = view.situation?.slot.startLabel ?? "";
  const naive = naiveComparison(view);
  const seconds = timeToDecideMs !== null ? `${Math.max(1, Math.round(timeToDecideMs / 1000))} seconds` : "—";

  return (
    <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-3.5 rounded-lg border border-line bg-panel-soft p-5">
      <div className="flex flex-col gap-1">
        <div className="text-xs font-semibold tracking-wide text-faint">DECISION</div>
        <H2>
          Offer the {slotStart} slot to {winner.name}
        </H2>
        <p className="text-muted">{v.verdictSummary}</p>
        {v.verdictSource === "code_fallback" ? <p className="text-sm text-bad">Superior override rejected: the rules-based top choice was used.</p> : null}
        {v.groundingFlags.length ? <p className="text-sm text-warn">Flagged: the senior AI mentioned an amount not found in the calculations ({v.groundingFlags.join(", ")}).</p> : null}
      </div>
      <div className="flex flex-wrap gap-9">
        <Stat value={fmtUSD(v.outcome.totalRevenueRescued)} label="Revenue recovered" tone="success" />
        <Stat value={fmtUSD(v.outcome.benefitsCaptured)} label="Insurance coverage put to use" />
        <Stat value={fmtUSD(v.outcome.patientCopay)} label={`${winner.firstName} pays`} />
        <Stat value={seconds} label="Time to decide" />
      </div>
      {naive ? (
        <Callout tone={naive.tone} title="What a typical auto-fill tool would do">
          {naive.text}
        </Callout>
      ) : null}
    </motion.section>
  );
}

export function EscalationBanner({ view }: { view: RunView }) {
  if (!view.escalation || view.status.frontDeskEscalate?.status !== "done") return null;
  return (
    <Callout tone="warning" title="No safe match: handed back to the front desk">
      {view.escalation.message}
    </Callout>
  );
}
