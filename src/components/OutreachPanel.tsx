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

function MessagePair({ to, sms, script }: { to: string; sms: string; script: string }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
      <Card
        className="bg-surface-2"
        title="Text message"
        trailing={
          <span className="flex items-center gap-1 text-xs text-subtle">
            to {to}
            <CopyButton text={sms} />
          </span>
        }
      >
        <p className="text-sm whitespace-pre-line">{sms}</p>
      </Card>
      <Card className="bg-surface-2" title="Front-desk call script" trailing={<CopyButton text={script} />}>
        <p className="text-sm">{script}</p>
      </Card>
    </div>
  );
}

export function OutreachPanel({ view }: { view: RunView }) {
  const o = view.status.outreachCopy?.status === "done" ? view.outreach : null;
  const terminalDone = view.status.outreachCopy?.status === "done" || view.status.frontDeskEscalate?.status === "done";
  const notice = terminalDone ? view.notice : null;
  if (!o && !notice) return null;
  const winner = o ? rowById(view, o.winnerCandidateId) : null;
  const late = view.situation?.slot.providerAbsence?.kind === "late";
  return (
    <section id="outreach" aria-label="Ready to send" className="in flex scroll-mt-32 flex-col gap-5 rounded-[var(--r-xl)] border border-line bg-surface p-5 sm:p-7">
      <PanelTitle>Ready to send</PanelTitle>
      {o ? (
        <div className="flex flex-col gap-3">
          {notice ? <div className="text-sm font-semibold">Offer the chair to {winner?.name}</div> : null}
          <MessagePair to={winner?.name ?? ""} sms={o.smsMessage} script={o.frontDeskScript} />
          {o.source === "template" ? <p className="text-xs text-subtle">Standard template used ({o.templateReason}).</p> : null}
        </div>
      ) : null}
      {notice ? (
        <div className={`flex flex-col gap-3 ${o ? "border-t border-line pt-5" : ""}`}>
          <div className="text-sm font-semibold">
            {late ? `Ask ${notice.patientName} to come in later` : `Apologize to ${notice.patientName} and rebook`}
          </div>
          <MessagePair to={notice.patientName} sms={notice.smsMessage} script={notice.frontDeskScript} />
          {notice.source === "template" ? (
            <p className="text-xs text-subtle">Standard template used{notice.templateReason ? ` (${notice.templateReason})` : ""}.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
