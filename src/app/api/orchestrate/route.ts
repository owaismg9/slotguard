import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { getPreset } from "@/lib/fixtures/presets";
import { buildScenario, validateOverrides } from "@/lib/fixtures/scenario";
import { getCachedRun } from "@/lib/fixtures/cachedRuns";
import { LlmConfigError, readLlmConfig } from "@/lib/llm/env";
import { OrchestrateRequestSchema, type SlotGuardUIMessage } from "@/lib/schemas/slotguard";
import { countLlmCalls, streamGraphParts } from "@/lib/stream/graphParts";
import { checkLiveGate } from "@/lib/stream/liveGate";
import { RunRecorder, recordingAllowed, writeCachedRun } from "@/lib/stream/recording";
import type { SlotGuardDataPart } from "@/lib/schemas/slotguard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_REPLAY_GAP_MS = 2500;

function jsonError(status: number, error: string, extra: Record<string, unknown> = {}) {
  return Response.json({ error, ...extra }, { status });
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const onAbort = () => {
      clearTimeout(t);
      resolve();
    };
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/** Never leaks stack traces, payloads, or keys to the browser. */
function sanitizedStreamError(err: unknown): string {
  if (err instanceof LlmConfigError) return "The AI model is not configured on the server.";
  if (err instanceof Error && /recursion/i.test(err.name + err.message)) return "The agent workflow exceeded its step limit.";
  return "The run failed on the server. Try again or use the replay.";
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, "Request body must be JSON.");
  }
  const parsed = OrchestrateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "Invalid request.", { issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
  }
  const { presetId, overrides, instant } = parsed.data;
  const preset = getPreset(presetId)!;

  const checked = validateOverrides(preset, overrides ?? {});
  if (!checked.ok) return jsonError(400, "Invalid scenario changes.", { issues: checked.errors });
  const scenario = buildScenario(preset, checked.value);

  // Any change to the facts forces a live run: no recording exists for it.
  const mode = scenario.scenarioModified ? "live" : parsed.data.mode;

  if (mode === "live") {
    const gate = checkLiveGate(req.headers.get("x-demo-passphrase"));
    if (!gate.ok) return jsonError(gate.status, gate.error, { replayAvailable: !scenario.scenarioModified && Boolean(getCachedRun(presetId)) });
    try {
      readLlmConfig();
    } catch (err) {
      const msg = err instanceof LlmConfigError ? err.message : "LLM config could not be read.";
      return jsonError(503, msg, { replayAvailable: !scenario.scenarioModified && Boolean(getCachedRun(presetId)) });
    }
  }

  const cached = mode === "replay" ? getCachedRun(presetId) : null;
  if (mode === "replay" && !cached) return jsonError(404, "No recording exists for this situation yet.");

  const signal = req.signal;
  const stream = createUIMessageStream<SlotGuardUIMessage>({
    onError: sanitizedStreamError,
    execute: async ({ writer }) => {
      const write = (part: SlotGuardDataPart) => writer.write(part);
      writer.write({ type: "start" });

      if (mode === "replay" && cached) {
        const base = { mode: "replay" as const, presetId, scenarioModified: false, recordedAt: cached.meta.recordedAt, synthetic: cached.meta.synthetic, provider: cached.meta.provider };
        write({ type: "data-run", id: "run", data: { ...base, finished: false, llmCalls: cached.meta.llmCalls, elapsedMs: cached.meta.elapsedMs } });
        let prev = 0;
        for (const { t, part } of cached.parts) {
          if (signal.aborted) return;
          if (!instant) await sleep(Math.min(Math.max(0, t - prev), MAX_REPLAY_GAP_MS), signal);
          prev = t;
          write(part);
        }
        write({ type: "data-run", id: "run", data: { ...base, finished: true, llmCalls: cached.meta.llmCalls, elapsedMs: cached.meta.elapsedMs } });
        writer.write({ type: "finish" });
        return;
      }

      const cfg = readLlmConfig();
      const base = { mode: "live" as const, presetId, scenarioModified: scenario.scenarioModified, provider: cfg.provider };
      write({ type: "data-run", id: "run", data: { ...base, finished: false } });
      const recorder = new RunRecorder();
      const all: SlotGuardDataPart[] = [];
      for await (const part of streamGraphParts(scenario, { signal })) {
        write(part);
        recorder.push(part);
        all.push(part);
      }
      const llmCalls = countLlmCalls(all);
      write({ type: "data-run", id: "run", data: { ...base, finished: true, llmCalls, elapsedMs: recorder.elapsed() } });

      if (recordingAllowed() && !scenario.scenarioModified) {
        await writeCachedRun({
          meta: {
            presetId,
            recordedAt: new Date().toISOString().slice(0, 10),
            synthetic: false,
            provider: cfg.provider,
            models: cfg.models,
            llmCalls,
            elapsedMs: recorder.elapsed(),
          },
          parts: recorder.parts,
        });
      }
      writer.write({ type: "finish" });
    },
  });

  return createUIMessageStreamResponse({ stream });
}
