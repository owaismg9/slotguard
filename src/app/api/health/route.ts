import { NextResponse } from "next/server";
import { LlmConfigError, readLlmConfig } from "@/lib/llm/env";
import { listReplays } from "@/lib/fixtures/cachedRuns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Config check only: no LLM call, never returns key values. */
export async function GET() {
  const liveRunsEnabled = process.env.LIVE_RUNS_ENABLED === "true";
  const replays = listReplays();
  try {
    const cfg = readLlmConfig();
    return NextResponse.json({
      status: "ok",
      llm: { configured: true, provider: cfg.provider, models: cfg.models },
      liveRunsEnabled,
      replays,
    });
  } catch (err) {
    const message = err instanceof LlmConfigError ? err.message : "LLM config could not be read.";
    return NextResponse.json({
      status: "ok",
      llm: { configured: false, provider: (process.env.LLM_PROVIDER ?? "litellm").trim() || "litellm", error: message },
      liveRunsEnabled,
      replays,
    });
  }
}
