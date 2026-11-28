import type { ReactNode } from "react";

export const btn = {
  primary:
    "lift inline-flex h-[52px] items-center justify-center rounded-[26px] bg-accent px-7 font-semibold text-on-accent disabled:cursor-not-allowed disabled:opacity-50",
  secondary:
    "lift inline-flex h-[52px] items-center justify-center rounded-[26px] border border-line-strong px-7 font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-50",
  light: "lift inline-flex h-11 items-center justify-center rounded-[22px] bg-foreground px-5 text-sm font-semibold text-background",
  text: "inline-flex min-h-11 items-center justify-center rounded-[22px] px-3 text-sm text-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50",
};

export const selectCls = "min-h-11 w-full rounded-[22px] border border-line-strong bg-surface px-4 text-sm text-foreground";

export function SectionTitle({ id, children, intro }: { id?: string; children: ReactNode; intro?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <h2 id={id} className="text-[clamp(30px,4vw,40px)] leading-tight font-semibold tracking-[-0.025em] text-balance">
        {children}
      </h2>
      {intro ? <p className="max-w-[740px] text-muted">{intro}</p> : null}
    </div>
  );
}

export function PanelTitle({ children, trailing }: { children: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h3 className="text-xl font-semibold">{children}</h3>
      {trailing ? <span className="ml-auto text-[13px] text-subtle">{trailing}</span> : null}
    </div>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="text-xs text-subtle">{children}</div>;
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "danger" | "warning" }) {
  const cls = {
    neutral: "border-line-strong text-muted",
    accent: "border-accent-border text-accent-text",
    danger: "border-bad-border text-bad",
    warning: "border-warn-border text-warn",
  }[tone];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs ${cls}`}>{children}</span>;
}

export function Card({ title, trailing, children, className = "" }: { title?: ReactNode; trailing?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-3 rounded-[var(--r-lg)] border border-line bg-surface p-5 ${className}`}>
      {title ? (
        <div className="flex flex-wrap items-center gap-2">
          <div className="text-sm font-semibold">{title}</div>
          <div className="ml-auto">{trailing}</div>
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Native disclosure: keyboard and screen-reader behaviour come from `<details>`. */
export function Collapsible({ title, trailing, children, defaultOpen = false, className = "" }: { title: ReactNode; trailing?: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  return (
    <details open={defaultOpen} className={`group rounded-[var(--r-md)] border border-line bg-surface ${className}`}>
      <summary className="flex min-h-11 items-center gap-3 rounded-[var(--r-md)] px-5 py-3">
        <span aria-hidden="true" className="text-subtle transition-transform group-open:rotate-90">
          ›
        </span>
        <span className="text-sm font-semibold">{title}</span>
        {trailing ? <span className="ml-auto">{trailing}</span> : null}
      </summary>
      <div className="border-t border-line px-5 py-4">{children}</div>
    </details>
  );
}

export type CalloutTone = "danger" | "success" | "warning" | "info" | "neutral";

export function Callout({ tone, title, children, className = "" }: { tone: CalloutTone; title?: ReactNode; children: ReactNode; className?: string }) {
  const cls = {
    danger: "border-bad-border bg-bad-bg",
    warning: "border-warn-border bg-warn-bg",
    success: "border-accent-border bg-accent-bg",
    info: "border-accent-border bg-accent-bg",
    neutral: "border-line-strong bg-surface-2",
  }[tone];
  const titleCls = { danger: "text-bad", warning: "text-warn", success: "text-accent-text", info: "text-accent-text", neutral: "text-foreground" }[tone];
  return (
    <div className={`rounded-[var(--r-sm)] border px-4 py-3 text-sm ${cls} ${className}`}>
      {title ? <div className={`mb-1 font-semibold ${titleCls}`}>{title}</div> : null}
      <div className="text-foreground/90">{children}</div>
    </div>
  );
}

export function Stat({ value, label, tone }: { value: ReactNode; label: ReactNode; tone?: "success" }) {
  return (
    <div className="min-w-0">
      <div className={`text-2xl font-semibold tabular-nums ${tone === "success" ? "text-accent" : ""}`}>{value}</div>
      <div className="text-xs text-subtle">{label}</div>
    </div>
  );
}

export function Dot({ tone }: { tone: "danger" | "success" | "warning" | "info" }) {
  const cls = { danger: "bg-bad", success: "bg-accent", warning: "bg-warn", info: "bg-line-dashed" }[tone];
  return <span aria-hidden="true" className={`mt-[8px] inline-block h-1.5 w-1.5 shrink-0 rounded-full ${cls}`} />;
}

export function Table({ headers, rows, align, rowClass }: { headers: ReactNode[]; rows: ReactNode[][]; align?: ("left" | "right")[]; rowClass?: (string | undefined)[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i} scope="col" className={`border-b border-line-strong px-2 py-2 text-xs font-semibold text-subtle ${align?.[i] === "right" ? "text-right" : "text-left"}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className={rowClass?.[ri] ?? ""}>
              {r.map((c, ci) => (
                <td key={ci} className={`border-b border-line px-2 py-2 align-top ${align?.[ci] === "right" ? "text-right tabular-nums" : ""}`}>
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
