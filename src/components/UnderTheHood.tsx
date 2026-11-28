"use client";

import { useState } from "react";
import type { Preset } from "@/lib/fixtures/presets";
import type { NodeName } from "@/lib/schemas/slotguard";
import { BENEFIT_WEIGHT, URGENCY_WEIGHT, validateVerdict } from "@/lib/tools/scoring";
import { fmtScore, fmtUSD, pct } from "@/lib/tools/money";
import { NODE_META } from "@/lib/ui/nodeMeta";
import { rowById, type RunView } from "@/lib/ui/runView";
import { Callout, Collapsible, Dot, Table, selectCls } from "./ui";

type LogLine = { tone: "danger" | "success" | "warning" | "info"; text: string };

export function technicalLog(view: RunView): LogLine[] {
  const out: LogLine[] = [];
  const s = view.situation;
  if (s) {
    const p = s.triageParse;
    out.push({ tone: "info", text: `triage: parsed ${p ? `${p.maxDurationMins ?? "?"} min, ${p.windowLabel ?? "?"}, providers [${p.allowedProviders.join(", ")}]` : "(fallback parse)"}; ${view.tools.getAsapPool?.summary ?? ""}` });
    for (const m of s.triageMismatches) out.push({ tone: "warning", text: `Triage extracted ${m.field} = ${m.extracted}, fixture says ${m.fixture}; fixture slot used.` });
  }
  for (const t of ["priceTxPlans", "evaluateBenefitClock", "checkLabAndClinicalSafety"] as const) {
    const r = view.tools[t];
    if (r) out.push({ tone: t === "checkLabAndClinicalSafety" && view.vetoes.length ? "danger" : "info", text: r.summary });
  }
  for (const f of view.flags) out.push({ tone: "warning", text: `critic flag ${f.candidateId} (${f.category}): "${f.quotedNote}"` });
  if (view.tools.scoreCandidates) out.push({ tone: "info", text: view.tools.scoreCandidates.summary });
  for (const t of [...view.debate].sort((a, b) => a.round - b.round)) {
    out.push({
      tone: t.valid ? "info" : "danger",
      text: `${t.side}-${t.round}: { candidateId: ${t.candidateId}${t.round === 2 ? `, concedes: ${t.concedes}` : ""} } valid ${t.valid}${t.invalidReason ? ` (${t.invalidReason})` : ""}; grounding ${t.groundingFlags.length ? `FLAGGED ${t.groundingFlags.join(", ")}` : "pass"}${t.plainLanguageFlags.length ? `; jargon ${t.plainLanguageFlags.join(", ")}` : ""}${t.fallback ? "; fallback template" : ""}`,
    });
  }
  const v = view.verdict;
  if (v) {
    out.push({
      tone: v.verdictSource === "llm" ? "success" : "danger",
      text: `validateVerdict: ${v.verdictSource === "llm" ? "accepted" : `code_fallback (${v.fallbackReason})`}; LLM pick ${v.llmPick ?? "none"}; winner ${v.winnerCandidateId}; backup ${v.backupCandidateId ?? "null"}; overruled ${v.overruledCandidateId ?? "null"}; losingSide ${v.losingSide ?? "null"}`,
    });
    if (v.rejectedLlmSummary) out.push({ tone: "warning", text: `Rejected senior-AI summary: "${v.rejectedLlmSummary}"` });
  }
  if (view.outreach) out.push({ tone: view.outreach.source === "llm" ? "success" : "warning", text: `outreachCopy: ${view.outreach.source === "llm" ? "grounded + plain-language checks pass" : `template (${view.outreach.templateReason})`}` });
  if (view.notice) out.push({ tone: view.notice.source === "llm" ? "success" : "warning", text: `bookedNotice (${view.notice.patientName}): ${view.notice.source === "llm" ? "no amounts + plain-language checks pass" : `template${view.notice.templateReason ? ` (${view.notice.templateReason})` : ""}`}` });
  if (view.escalation) out.push({ tone: "warning", text: "frontDeskEscalate: template, 0 LLM calls" });
  for (const e of view.errors) out.push({ tone: "danger", text: `${e.node}: ${e.message} (withFallback)` });
  return out;
}

function NearTieSandbox({ view }: { view: RunView }) {
  const r = view.ranking!;
  const [pick, setPick] = useState(view.verdict?.winnerCandidateId ?? r.rank1Id ?? "");
  const [cites, setCites] = useState(true);
  const eligible = r.rows.filter((x) => !x.vetoed);
  const rank1 = rowById(view, r.rank1Id);
  if (!rank1) return null;
  const turnFor = [...view.debate].reverse().find((t) => t.candidateId === pick && t.valid);
  const result = validateVerdict(
    { winnerCandidateId: pick, citedTurn: cites && turnFor ? { side: turnFor.side, round: turnFor.round } : null },
    eligible,
    view.debate,
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm font-semibold">Try the near-tie rule (simulates the senior AI&apos;s output)</div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>Senior AI picks</span>
        <select className={`${selectCls} w-auto max-w-full`} value={pick} onChange={(e) => setPick(e.target.value)}>
          {r.rows.map((x) => (
            <option key={x.candidateId} value={x.candidateId}>
              {x.name}: {x.vetoed ? "blocked" : x.candidateId === r.rank1Id ? "rules' top pick" : `${pct(x.score, rank1.score)} of top score`}
            </option>
          ))}
        </select>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-[var(--accent)]" checked={cites} onChange={(e) => setCites(e.target.checked)} /> cites a supporting argument
        </label>
      </div>
      <Callout tone={result.accepted ? "success" : "warning"}>
        {result.accepted
          ? result.isOverride
            ? `Accepted: inside the 5% near-tie zone (floor ${fmtScore(r.bandFloor)}) with a matching citation.`
            : "Accepted: the senior AI agreed with the rules' top pick."
          : `Rejected (${result.fallbackReason}): SlotGuard falls back to the rules' top pick, ${rank1.name}.`}
      </Callout>
    </div>
  );
}

export function UnderTheHood({ view, preset, modified }: { view: RunView; preset: Preset; modified: boolean }) {
  const r = view.ranking;
  if (!r) return null;
  const llmDone = (Object.values(view.status) ?? []).filter((s) => s?.status === "done" && s.llm && !s.usedFallback);
  const smart = llmDone.filter((s) => s?.node === "superiorConductor").length;
  const winnerId = view.status.superiorConductor?.status === "done" ? view.verdict?.winnerCandidateId : undefined;
  const rank1 = rowById(view, r.rank1Id);
  const log = technicalLog(view);
  const providerNote = view.run ? `, on ${view.run.providerLabel}` : "";

  return (
    <Collapsible title="Under the hood" trailing={<span className="text-xs text-subtle">for technical reviewers</span>}>
      <div className="flex flex-col gap-5">
        <p className="text-sm text-muted">
          {`LangGraph run: ${llmDone.length - smart} fast-tier calls (Claude Haiku in production) + ${smart} senior-tier call${smart === 1 ? "" : "s"} (Claude Sonnet 5.5), route "${r.route}"${providerNote}. Patient IDs, procedure codes, and tool names are shown here only.`}
        </p>

        <div className="flex flex-col gap-1.5">
          <div className="text-sm font-semibold">Deterministic scoring</div>
          <Table
            headers={["Patient", "Codes", "Production", `Expiring benefit x ${BENEFIT_WEIGHT}`, `Urgency x ${URGENCY_WEIGHT}`, "Score", "Of rank 1", "Status"]}
            align={["left", "left", "right", "right", "right", "right", "right", "left"]}
            rows={r.rows.map((x) => {
              let status: string;
              if (x.vetoed) status = `VETO: ${x.vetoReason ?? ""}`;
              else if (x.candidateId === winnerId) status = "Winner";
              else if (x.candidateId === r.rank1Id) status = "Rank 1";
              else if (x.score >= r.bandFloor) status = "Inside 5% band";
              else status = "Outside band";
              return [
                `${x.candidateId} ${x.name}`,
                x.codes,
                fmtUSD(x.productionUSD),
                fmtScore(BENEFIT_WEIGHT * x.expiringUsableBenefitUSD),
                String(URGENCY_WEIGHT * x.clinicalUrgency),
                fmtScore(x.score),
                x.vetoed || !rank1 ? "—" : pct(x.score, rank1.score),
                status,
              ];
            })}
            rowClass={r.rows.map((x) => (x.vetoed ? "text-bad" : x.candidateId === winnerId ? "text-accent" : undefined))}
          />
        </div>

        {view.verdict && winnerId ? <NearTieSandbox key={view.verdict.winnerCandidateId} view={view} /> : null}

        {winnerId && !modified ? (
          <p className="text-xs text-subtle">
            {preset.expected.allowedWinners.includes(winnerId)
              ? `Matches this preset's expected result (allowed: ${preset.expected.allowedWinners.join(", ")}).`
              : "Does not match this preset's expected result."}
          </p>
        ) : null}
        {modified ? <p className="text-xs text-subtle">Facts were changed, so this preset&apos;s expected result does not apply.</p> : null}

        <div className="flex flex-col gap-1.5">
          <div className="text-sm font-semibold">Technical log</div>
          {log.map((l, i) => (
            <div key={i} className="flex items-start gap-2">
              <Dot tone={l.tone} />
              <span className="font-mono text-xs text-muted">{l.text}</span>
            </div>
          ))}
        </div>
      </div>
    </Collapsible>
  );
}

export function nodeTechDetails(view: RunView, node: NodeName): string[] {
  const out: string[] = [];
  if (node === "triage" && view.situation) for (const m of view.situation.triageMismatches) out.push(`Triage extracted ${m.extracted}, fixture says ${m.fixture}.`);
  if (node === "superiorConductor" && view.verdict?.rejectedLlmSummary) out.push(`Rejected senior-AI text: "${view.verdict.rejectedLlmSummary}"`);
  for (const e of view.errors) if (e.node === node) out.push(`${NODE_META[node].label}: ${e.message} Fallback used.`);
  return out;
}
