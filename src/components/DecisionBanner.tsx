"use client";

import { fmtUSD } from "@/lib/tools/money";
import { naiveComparison } from "@/lib/ui/narration";
import { rowById, type RunView } from "@/lib/ui/runView";
import { Callout, PanelTitle, Stat } from "./ui";

/** Numbers behind the decision; the headline decision card lives in the AI team panel. */
export function DecisionBanner({ view, timeToDecideMs }: { view: RunView; timeToDecideMs: number | null }) {
  const v = view.verdict;
  const winner = rowById(view, v?.winnerCandidateId);
  if (!v || !winner || view.status.superiorConductor?.status !== "done") return null;
  const slotStart = view.situation?.slot.startLabel ?? "";
  const naive = naiveComparison(view);
  const seconds = timeToDecideMs !== null ? `${Math.max(1, Math.round(timeToDecideMs / 1000))} seconds` : "—";

  const showDebate = view.debate.length > 0;
  const showOutreach = !!view.outreach && view.status.outreachCopy?.status === "done";

  return (
    <section
      id="decision"
      tabIndex={-1}
      aria-label="Decision details"
      className="pop-slow flex scroll-mt-32 flex-col gap-5 rounded-[var(--r-xl)] border border-accent-border bg-surface p-5 outline-none sm:p-7"
    >
      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-semibold tracking-wide text-accent uppercase">Decision</div>
        <PanelTitle>
          Offer the {slotStart} slot to {winner.name}
        </PanelTitle>
        <p className="text-muted">{v.verdictSummary}</p>
        {v.verdictSource === "code_fallback" ? <p className="text-sm text-bad">Superior override rejected: the rules-based top choice was used.</p> : null}
        {v.groundingFlags.length ? <p className="text-sm text-warn">Flagged: the senior AI mentioned an amount not found in the calculations ({v.groundingFlags.join(", ")}).</p> : null}
      </div>
      <div className="flex flex-wrap gap-x-10 gap-y-4">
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
      {showDebate || showOutreach ? (
        <div className="flex flex-wrap gap-3 border-t border-line pt-5">
          {showDebate ? (
            <a href="#debate" className="lift inline-flex h-11 items-center justify-center rounded-[22px] bg-accent px-5 text-sm font-semibold text-on-accent">
              Read the debate
            </a>
          ) : null}
          {showOutreach ? (
            <a href="#outreach" className="lift inline-flex h-11 items-center justify-center rounded-[22px] border border-line-strong px-5 text-sm font-medium text-foreground">
              See the outreach drafts
            </a>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
