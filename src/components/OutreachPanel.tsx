"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { rowById, type RunView } from "@/lib/ui/runView";
import { Card, H2 } from "./ui";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-xs text-subtle hover:text-foreground"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function OutreachPanel({ view }: { view: RunView }) {
  const o = view.outreach;
  if (!o || view.status.outreachCopy?.status !== "done") return null;
  const winner = rowById(view, o.winnerCandidateId);
  return (
    <section className="flex flex-col gap-2.5">
      <H2>Ready to send</H2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card
          title="Text message"
          trailing={
            <span className="flex items-center gap-3 text-xs text-faint">
              to {winner?.name}
              <CopyButton text={o.smsMessage} />
            </span>
          }
        >
          <p className="whitespace-pre-line text-sm">{o.smsMessage}</p>
        </Card>
        <Card title="Front-desk call script" trailing={<CopyButton text={o.frontDeskScript} />}>
          <p className="text-sm">{o.frontDeskScript}</p>
        </Card>
      </div>
      {o.source === "template" ? <p className="text-xs text-faint">Standard template used ({o.templateReason}).</p> : null}
    </section>
  );
}
