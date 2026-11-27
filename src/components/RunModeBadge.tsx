"use client";

import type { RunData } from "@/lib/schemas/slotguard";

function secs(ms: number): string {
  return `${Math.max(1, Math.round(ms / 1000))} seconds`;
}

function liveLabel(provider: string | undefined): string {
  return provider === "openai" ? "Live run on OpenAI (testing models)" : "Live run on Claude";
}

/** Always states whether a run is live or a replay; replays are never presented as live. */
export function RunModeBadge({ run, mode, running, clientElapsedMs }: { run: RunData | null; mode: "live" | "replay"; running: boolean; clientElapsedMs: number | null }) {
  let text: string;
  if (!run) {
    text = mode === "replay" ? "Replay of a recorded run" : "Live run";
  } else if (run.mode === "replay") {
    text = run.synthetic
      ? `Replay of a synthetic placeholder run (scripted, no AI), generated ${run.recordedAt}`
      : `Replay of a recorded live run (recorded on ${run.recordedAt})`;
  } else if (run.finished) {
    text = `${liveLabel(run.provider)} · ${run.llmCalls ?? 0} AI calls · ${secs(run.elapsedMs ?? clientElapsedMs ?? 0)}`;
  } else {
    text = `${liveLabel(run.provider)} · working`;
  }
  const tone = run?.mode === "replay" && run.synthetic ? "text-warn" : "text-muted";
  return (
    <span className={`text-sm ${tone}`} aria-live="polite">
      {text}
      {running && run?.mode === "replay" ? " · playing" : ""}
    </span>
  );
}
