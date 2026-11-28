"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { rowById, type RunView } from "@/lib/ui/runView";
import { Card, PanelTitle } from "./ui";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <button
      type="button"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-[22px] px-3 text-xs text-muted hover:text-foreground"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function OutreachPanel({ view }: { view: RunView }) {
  const o = view.outreach;
  if (!o || view.status.outreachCopy?.status !== "done") return null;
  const winner = rowById(view, o.winnerCandidateId);
  return (
    <section id="outreach" aria-label="Ready to send" className="in flex scroll-mt-32 flex-col gap-5 rounded-[var(--r-xl)] border border-line bg-surface p-5 sm:p-7">
      <PanelTitle>Ready to send</PanelTitle>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        <Card
          className="bg-surface-2"
          title="Text message"
          trailing={
            <span className="flex items-center gap-1 text-xs text-subtle">
              to {winner?.name}
              <CopyButton text={o.smsMessage} />
            </span>
          }
        >
          <p className="text-sm whitespace-pre-line">{o.smsMessage}</p>
        </Card>
        <Card className="bg-surface-2" title="Front-desk call script" trailing={<CopyButton text={o.frontDeskScript} />}>
          <p className="text-sm">{o.frontDeskScript}</p>
        </Card>
      </div>
      {o.source === "template" ? <p className="text-xs text-subtle">Standard template used ({o.templateReason}).</p> : null}
    </section>
  );
}
