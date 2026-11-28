"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { NodeName } from "@/lib/schemas/slotguard";
import type { Entry } from "@/lib/ui/narration";
import { NODE_META } from "@/lib/ui/nodeMeta";
import { nodeStatus, rowById, type RunView } from "@/lib/ui/runView";
import { nodeTechDetails } from "./UnderTheHood";
import { Dot, PanelTitle } from "./ui";

/** Rows follow the real LangGraph topology; `null` keeps columns aligned with the row above. */
const LEVELS: (NodeName | null)[][] = [
  ["triage"],
  ["txMiner", "benefitsClock", "labGuardrail"],
  ["rankEligible"],
  ["productionAdvocateOpen", "benefitsAdvocateOpen", "frontDeskEscalate"],
  ["productionAdvocateRebut", "benefitsAdvocateRebut", null],
  ["superiorConductor"],
  ["outreachCopy"],
];

/** Edges between adjacent rows. The single/consensus shortcut (Ranking to Final Decision) shows as skipped debate rows instead. */
const EDGES: [NodeName, NodeName][] = [
  ["triage", "txMiner"],
  ["triage", "benefitsClock"],
  ["triage", "labGuardrail"],
  ["txMiner", "rankEligible"],
  ["benefitsClock", "rankEligible"],
  ["labGuardrail", "rankEligible"],
  ["rankEligible", "productionAdvocateOpen"],
  ["rankEligible", "benefitsAdvocateOpen"],
  ["rankEligible", "frontDeskEscalate"],
  ["productionAdvocateOpen", "productionAdvocateRebut"],
  ["productionAdvocateOpen", "benefitsAdvocateRebut"],
  ["benefitsAdvocateOpen", "productionAdvocateRebut"],
  ["benefitsAdvocateOpen", "benefitsAdvocateRebut"],
  ["productionAdvocateRebut", "superiorConductor"],
  ["benefitsAdvocateRebut", "superiorConductor"],
  ["superiorConductor", "outreachCopy"],
];

const ACTIVE_LABEL: Record<NodeName, string> = {
  triage: "Reading",
  txMiner: "Checking",
  benefitsClock: "Checking",
  labGuardrail: "Checking",
  rankEligible: "Scoring",
  productionAdvocateOpen: "Debating",
  benefitsAdvocateOpen: "Debating",
  productionAdvocateRebut: "Debating",
  benefitsAdvocateRebut: "Debating",
  superiorConductor: "Deciding",
  outreachCopy: "Drafting",
  frontDeskEscalate: "Handing off",
};

const POS = new Map<NodeName, { level: number; x: number }>();
LEVELS.forEach((row, level) => row.forEach((n, col) => n && POS.set(n, { level, x: ((col + 0.5) * 100) / row.length })));

const GRID_COLS: Record<number, string> = {
  1: "grid-cols-[minmax(0,220px)] justify-center",
  2: "grid-cols-[repeat(2,minmax(0,1fr))]",
  3: "grid-cols-[repeat(3,minmax(0,1fr))]",
};

type EdgeState = "skipped" | "waiting" | "active" | "complete";
const EDGE_ORDER: EdgeState[] = ["skipped", "waiting", "active", "complete"];

function edgeState(view: RunView, from: NodeName, to: NodeName): EdgeState {
  const a = nodeStatus(view, from);
  const b = nodeStatus(view, to);
  if (a === "skipped" || b === "skipped") return "skipped";
  if (a === "done" && b === "done") return "complete";
  if (a === "done" && b === "running") return "active";
  return "waiting";
}

function Connector({ view, level }: { view: RunView; level: number }) {
  const paths = EDGES.filter(([from, to]) => POS.get(from)!.level === level && POS.get(to)!.level === level + 1)
    .map(([from, to]) => {
      const x1 = POS.get(from)!.x.toFixed(2);
      const x2 = POS.get(to)!.x.toFixed(2);
      return { key: `${from}-${to}`, d: `M${x1} 0 V22 H${x2} V44`, state: edgeState(view, from, to) };
    })
    .sort((a, b) => EDGE_ORDER.indexOf(a.state) - EDGE_ORDER.indexOf(b.state));
  return (
    <svg viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden="true" className="block h-11 w-full">
      {paths.map((p) => (
        <path
          key={p.key}
          d={p.d}
          fill="none"
          strokeWidth={1.5}
          strokeDasharray="6 6"
          vectorEffect="non-scaling-stroke"
          stroke={p.state === "active" || p.state === "complete" ? "var(--accent)" : "var(--border-dashed)"}
          opacity={p.state === "skipped" ? 0.35 : 1}
          className={p.state === "skipped" ? undefined : `flow-${p.state}`}
        />
      ))}
    </svg>
  );
}

function TypingDots() {
  return (
    <span aria-hidden="true" className="ml-1 inline-flex items-center gap-[3px] align-middle">
      {[0, 1, 2].map((i) => (
        <span key={i} className="typing-dot inline-block h-1 w-1 rounded-full bg-accent" />
      ))}
    </span>
  );
}

function AgentNode({ node, view, selected, onSelect }: { node: NodeName; view: RunView; selected: boolean; onSelect: (n: NodeName | null) => void }) {
  const status = nodeStatus(view, node);
  const vetoed = node === "labGuardrail" && status === "done" && view.safety.some((c) => c.vetoes.length > 0);
  const fallback = status === "done" && (view.status[node]?.usedFallback || view.errors.some((e) => e.node === node));

  let border = "border-line-strong";
  let bg = "bg-surface-node";
  let statusText = "Ready";
  let statusCls = "text-muted";
  if (status === "running") {
    border = "border-accent";
    statusText = ACTIVE_LABEL[node];
    statusCls = "text-accent-text";
  } else if (vetoed) {
    border = "border-warn";
    bg = "bg-warn-bg";
    statusText = "Vetoed";
    statusCls = "font-semibold text-warn";
  } else if (fallback) {
    border = "border-warn";
    bg = "bg-accent-bg";
    statusText = "Done · fallback used";
    statusCls = "text-warn";
  } else if (status === "done") {
    border = "border-accent";
    bg = "bg-accent-bg";
    statusText = "Done";
    statusCls = "text-accent-text";
  } else if (status === "skipped") {
    border = "border-dashed border-line-dashed";
    bg = "bg-transparent";
    statusText = "Skipped";
    statusCls = "text-subtle";
  }
  // A veto keeps its amber frame when selected so the warning is never hidden.
  if (selected && !vetoed) border = status === "skipped" ? "border-dashed border-accent" : "border-accent";

  return (
    <button
      type="button"
      onClick={() => onSelect(selected ? null : node)}
      aria-pressed={selected}
      className={`lift flex h-full min-h-[72px] w-full flex-col items-center justify-center rounded-[var(--r-md)] border-[1.5px] px-1.5 py-2 text-center ${border} ${bg} ${status === "running" ? "node-pulse" : ""} ${selected && vetoed ? "ring-2 ring-accent" : ""}`}
    >
      <span className="text-[13px] leading-tight font-semibold break-words sm:text-sm">{NODE_META[node].label}</span>
      <span className="mt-0.5 text-xs leading-tight text-subtle">{NODE_META[node].sub}</span>
      <span className={`mt-1 text-xs leading-tight ${statusCls}`}>
        {statusText}
        {status === "running" ? <TypingDots /> : null}
      </span>
    </button>
  );
}

function Feed({ entries }: { entries: Entry[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {entries.map((e, i) => (
        <li key={`${e.node}-${i}-${e.text.slice(0, 24)}`} className="in flex items-start gap-2.5">
          <Dot tone={e.tone} />
          <div className="min-w-0">
            <div className="text-xs text-subtle">{NODE_META[e.node]?.label ?? e.node}</div>
            <div className="text-sm">{e.text}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function DetailBox({ view, selected, started, running, narration, working }: { view: RunView; selected: NodeName | null; started: boolean; running: boolean; narration: Entry[]; working: NodeName[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    if (narration.length === 0) stickToBottom.current = true;
    const el = scrollRef.current;
    if (el && !selected && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [narration.length, selected]);

  let header: ReactNode = null;
  let body: ReactNode;
  if (selected) {
    const meta = NODE_META[selected];
    const tech = nodeTechDetails(view, selected);
    header = (
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{meta.label}</span>
        <span className="text-xs text-subtle">{meta.sub}</span>
      </div>
    );
    body = (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted">{meta.role}</p>
        <Feed entries={narration.filter((e) => e.node === selected)} />
        {tech.map((t, i) => (
          <p key={i} className="font-mono text-xs break-words text-subtle">
            {t}
          </p>
        ))}
      </div>
    );
  } else if (!started) {
    body = <p className="text-sm text-muted">How a run flows. Press Run SlotGuard to watch each stage.</p>;
  } else {
    const labels = Array.from(new Set(working.map((n) => NODE_META[n].label)));
    let stage: string;
    if (labels.length) stage = `Working: ${labels.join(", ")}…`;
    else if (running) stage = narration.length ? "Passing results to the next stage…" : "Starting the run…";
    else stage = "Run complete.";
    header = <div className="text-sm font-semibold text-accent-text">{stage}</div>;
    body = narration.length ? <Feed entries={narration} /> : null;
  }
  return (
    <div aria-live="polite" className="flex max-h-[420px] flex-col gap-3 rounded-[var(--r-sm)] bg-surface-2 p-4 lg:absolute lg:inset-0 lg:max-h-none">
      {header}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        {body}
      </div>
    </div>
  );
}

function Outcome({ view }: { view: RunView }) {
  const v = view.verdict;
  const winner = rowById(view, v?.winnerCandidateId);
  if (v && winner && view.status.superiorConductor?.status === "done") {
    return (
      <div role="status" className="pop-slow flex flex-col gap-2 rounded-[var(--r-md)] bg-accent p-5 text-on-accent">
        <div className="text-xs font-semibold tracking-wide uppercase">Decision</div>
        <div className="text-lg font-semibold">
          {view.situation ? `Offer the ${view.situation.slot.startLabel} slot to ${winner.name}` : winner.name}
        </div>
        <p className="text-sm">{v.verdictSummary}</p>
      </div>
    );
  }
  if (view.escalation && view.status.frontDeskEscalate?.status === "done") {
    const late = view.situation?.slot.providerAbsence?.kind === "late";
    return (
      <div role="status" className="pop-slow flex flex-col gap-1 rounded-[var(--r-md)] border-[1.5px] border-warn bg-warn-bg p-5">
        <div className="text-xs font-semibold tracking-wide text-warn uppercase">{late ? "Nothing fits the gap" : "No safe match"}</div>
        <div className="text-lg font-semibold">{view.escalation.headline}</div>
        <p className="text-sm text-muted">{view.escalation.message}</p>
        {view.notice ? (
          <a href="#outreach" className="mt-2 self-start text-sm font-medium text-accent-text underline-offset-4 hover:underline">
            See the message to {view.notice.patientName}
          </a>
        ) : null}
      </div>
    );
  }
  return null;
}

export function AgentFlowchart({
  view,
  selected,
  onSelect,
  started,
  running,
  narration,
  working,
  stepsDone,
  stepsTotal,
}: {
  view: RunView;
  selected: NodeName | null;
  onSelect: (n: NodeName | null) => void;
  started: boolean;
  running: boolean;
  narration: Entry[];
  working: NodeName[];
  stepsDone: number;
  stepsTotal: number;
}) {
  const currentStep = Math.min(stepsDone + (running ? 1 : 0), stepsTotal);
  return (
    <section id="team" aria-labelledby="team-title" className="flex min-w-0 scroll-mt-32 flex-col gap-5 rounded-[var(--r-xl)] border border-line bg-surface p-4 sm:p-6">
      <div id="team-title">
        <PanelTitle trailing="Click any agent">The AI team</PanelTitle>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="text-xs text-subtle">{started ? `Step ${currentStep} of ${stepsTotal}` : "Not started"}</div>
        <div
          role="progressbar"
          aria-label="Run progress"
          aria-valuemin={0}
          aria-valuemax={stepsTotal}
          aria-valuenow={stepsDone}
          className="h-1 overflow-hidden rounded-full bg-line"
        >
          <div className="h-full origin-left bg-accent transition-transform duration-[800ms] ease-[ease]" style={{ transform: `scaleX(${stepsTotal ? stepsDone / stepsTotal : 0})` }} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <div className="flex flex-col">
          {LEVELS.map((row, level) => (
            <div key={level}>
              {level > 0 ? <Connector view={view} level={level - 1} /> : null}
              <div className={`grid ${GRID_COLS[row.length]}`}>
                {row.map((n, col) => (
                  <div key={n ?? `empty-${col}`} className="px-[5px]">
                    {n ? <AgentNode node={n} view={view} selected={selected === n} onSelect={onSelect} /> : null}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="relative lg:min-h-[320px]">
          <DetailBox view={view} selected={selected} started={started} running={running} narration={narration} working={working} />
        </div>
      </div>

      <Outcome view={view} />
    </section>
  );
}
