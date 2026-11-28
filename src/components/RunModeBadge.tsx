"use client";

import type { RunData } from "@/lib/schemas/slotguard";

function secs(ms: number): string {
  return `${Math.max(1, Math.round(ms / 1000))} seconds`;
}

/** Every run is live; the provider label and models come from the server. */
export function RunModeBadge({ run, clientElapsedMs }: { run: RunData | null; clientElapsedMs: number | null }) {
  let text: string;
  if (!run) {
    text = "Live run";
  } else if (run.finished) {
    text = `Live run on ${run.providerLabel} · ${run.llmCalls ?? 0} AI calls · ${secs(run.elapsedMs ?? clientElapsedMs ?? 0)}`;
  } else {
    text = `Live run on ${run.providerLabel} · working`;
  }
  return (
    <span className="text-center text-sm text-subtle" aria-live="polite">
      {text}
    </span>
  );
}
