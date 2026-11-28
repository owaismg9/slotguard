"use client";

import type { DebateTurn, Side } from "@/lib/schemas/slotguard";
import { firstNameOf, type RunView } from "@/lib/ui/runView";
import { PanelTitle, Pill } from "./ui";

const SIDES: { side: Side; title: string; mandate: string }[] = [
  { side: "production", title: "Revenue Advocate", mandate: "Fights for revenue and medical urgency" },
  { side: "benefits", title: "Patient Advocate", mandate: "Fights for the patient's wallet and expiring insurance" },
];

function TurnBlock({ turn, name, cited }: { turn: DebateTurn; name: string; cited: boolean }) {
  return (
    <div className={`in flex flex-col gap-2 rounded-[var(--r-md)] border-[1.5px] bg-surface-2 p-4 ${cited ? "border-accent" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-semibold">
          {turn.round === 1 ? "Opening argument" : "Response"} · backs {name}
        </span>
        {turn.concedes ? <Pill>Concedes</Pill> : null}
        {turn.fallback ? <Pill tone="warning">Template (AI unavailable)</Pill> : null}
        {!turn.valid ? <Pill tone="danger">Rejected by the rules</Pill> : null}
        {cited ? <span className="ml-auto text-sm text-accent-text">Swayed the final decision</span> : null}
      </div>
      <p className="text-sm">{turn.argument}</p>
      {turn.groundingFlags.length ? <p className="text-xs text-warn">Flagged amount not in the calculations: {turn.groundingFlags.join(", ")}</p> : null}
    </div>
  );
}

export function DebatePanel({ view }: { view: RunView }) {
  if (view.debate.length === 0) return null;
  const cited = view.status.superiorConductor?.status === "done" ? view.verdict?.citedTurn : null;
  return (
    <section id="debate" aria-label="The debate" className="flex scroll-mt-32 flex-col gap-5 rounded-[var(--r-xl)] border border-line bg-surface p-5 sm:p-7">
      <div className="flex flex-col gap-1">
        <PanelTitle>The debate</PanelTitle>
        <p className="text-sm text-muted">Two AI advocates each argue for a different patient. Then a senior AI weighs both sides.</p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        {SIDES.map(({ side, title, mandate }) => (
          <div key={side} className="flex flex-col gap-3">
            <div>
              <div className="font-semibold">{title}</div>
              <div className="text-xs text-subtle">{mandate}</div>
            </div>
            {view.debate
              .filter((t) => t.side === side)
              .sort((a, b) => a.round - b.round)
              .map((t) => (
                <TurnBlock key={`${t.side}-${t.round}`} turn={t} name={firstNameOf(view, t.candidateId)} cited={!!cited && cited.side === t.side && cited.round === t.round} />
              ))}
          </div>
        ))}
      </div>
    </section>
  );
}
