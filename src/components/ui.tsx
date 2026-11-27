"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="text-lg font-semibold tracking-tight">{children}</h2>;
}

export function H3({ children }: { children: ReactNode }) {
  return <h3 className="text-base font-semibold">{children}</h3>;
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "danger" | "success" | "warning" }) {
  const cls = {
    neutral: "border-line text-muted",
    accent: "border-accent text-accent",
    danger: "border-bad text-bad",
    success: "border-ok text-ok",
    warning: "border-warn text-warn",
  }[tone];
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${cls}`}>{children}</span>;
}

export function Card({ title, trailing, children, className = "" }: { title?: ReactNode; trailing?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-line-soft ${className}`}>
      {title ? (
        <div className="flex items-center gap-2 border-b border-line-soft px-4 py-2.5">
          <div className="text-sm font-semibold">{title}</div>
          <div className="ml-auto">{trailing}</div>
        </div>
      ) : null}
      <div className="p-4">{children}</div>
    </div>
  );
}

export function Collapsible({ title, trailing, children, defaultOpen = false }: { title: ReactNode; trailing?: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-line-soft">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left" aria-expanded={open}>
        <ChevronDown size={16} className={`text-subtle transition-transform ${open ? "" : "-rotate-90"}`} />
        <span className="text-sm font-semibold">{title}</span>
        <span className="ml-auto">{trailing}</span>
      </button>
      {open ? <div className="border-t border-line-soft p-4">{children}</div> : null}
    </div>
  );
}

export type CalloutTone = "danger" | "success" | "warning" | "info" | "neutral";

export function Callout({ tone, title, children }: { tone: CalloutTone; title?: ReactNode; children: ReactNode }) {
  const cls = {
    danger: "border-bad bg-bad-soft",
    warning: "border-warn bg-warn-soft",
    success: "border-ok",
    info: "border-accent bg-accent-soft",
    neutral: "border-line bg-panel-soft",
  }[tone];
  return (
    <div className={`rounded-md border-l-4 px-4 py-3 text-sm ${cls}`}>
      {title ? <div className="mb-1 font-semibold">{title}</div> : null}
      <div className="text-foreground/90">{children}</div>
    </div>
  );
}

export function Stat({ value, label, tone }: { value: ReactNode; label: ReactNode; tone?: "success" }) {
  return (
    <div className="min-w-0">
      <div className={`text-2xl font-semibold tabular-nums ${tone === "success" ? "text-ok" : ""}`}>{value}</div>
      <div className="text-xs text-subtle">{label}</div>
    </div>
  );
}

export function Dot({ tone }: { tone: "danger" | "success" | "warning" | "info" }) {
  const cls = { danger: "bg-bad", success: "bg-ok", warning: "bg-warn", info: "bg-faint" }[tone];
  return <span className={`mt-[7px] inline-block h-1.5 w-1.5 shrink-0 rounded-full ${cls}`} />;
}

export function Table({ headers, rows, align, rowClass }: { headers: ReactNode[]; rows: ReactNode[][]; align?: ("left" | "right")[]; rowClass?: (string | undefined)[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i} className={`border-b border-line px-2 py-1.5 text-xs font-semibold text-subtle ${align?.[i] === "right" ? "text-right" : "text-left"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className={rowClass?.[ri] ?? ""}>
              {r.map((c, ci) => (
                <td key={ci} className={`border-b border-line-soft px-2 py-1.5 align-top ${align?.[ci] === "right" ? "text-right tabular-nums" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
