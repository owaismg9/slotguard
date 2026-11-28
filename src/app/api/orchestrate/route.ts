import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { getPreset } from "@/lib/fixtures/presets";
import { buildScenario, validateOverrides } from "@/lib/fixtures/scenario";
import { LlmConfigError, describeProvider, readLlmConfig, type LlmConfig } from "@/lib/llm/env";
import { OrchestrateRequestSchema, type SlotGuardUIMessage } from "@/lib/schemas/slotguard";
import { countLlmCalls, streamGraphParts } from "@/lib/stream/graphParts";
import type { SlotGuardDataPart } from "@/lib/schemas/slotguard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function jsonError(status: number, error: string, extra: Record<string, unknown> = {}) {
  return Response.json({ error, ...extra }, { status });
}

/** Never leaks stack traces, payloads, or keys to the browser. LlmConfigError messages name variables only. */
function sanitizedStreamError(err: unknown): string {
  if (err instanceof LlmConfigError) return err.message;
  if (err instanceof Error && /recursion/i.test(err.name + err.message)) return "The agent workflow exceeded its step limit.";
  return "The run failed on the server. Try again.";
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
  const { presetId, overrides } = parsed.data;
  const preset = getPreset(presetId)!;

  const checked = validateOverrides(preset, overrides ?? {});
  if (!checked.ok) return jsonError(400, "Invalid scenario changes.", { issues: checked.errors });
  const scenario = buildScenario(preset, checked.value);

  let cfg: LlmConfig;
  try {
    cfg = readLlmConfig();
  } catch (err) {
    return jsonError(503, err instanceof LlmConfigError ? err.message : "LLM config could not be read.");
  }

  const signal = req.signal;
  const stream = createUIMessageStream<SlotGuardUIMessage>({
    onError: sanitizedStreamError,
    execute: async ({ writer }) => {
      const write = (part: SlotGuardDataPart) => writer.write(part);
      writer.write({ type: "start" });

      const startedAt = Date.now();
      const base = { presetId, scenarioModified: scenario.scenarioModified, provider: cfg.provider, providerLabel: describeProvider(cfg) };
      write({ type: "data-run", id: "run", data: { ...base, finished: false } });
      const all: SlotGuardDataPart[] = [];
      for await (const part of streamGraphParts(scenario, { signal })) {
        write(part);
        all.push(part);
      }
      write({ type: "data-run", id: "run", data: { ...base, finished: true, llmCalls: countLlmCalls(all), elapsedMs: Date.now() - startedAt } });
      writer.write({ type: "finish" });
    },
  });

  return createUIMessageStreamResponse({ stream });
}
