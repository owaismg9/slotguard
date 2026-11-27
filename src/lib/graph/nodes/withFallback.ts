import type { LangGraphRunnableConfig } from "@langchain/langgraph";
import { ZodError } from "zod";
import { LlmConfigError } from "@/lib/llm/env";
import type { ActivityEntry, NodeErrorEntry, NodeName } from "@/lib/schemas/slotguard";
import { emit } from "./common";

export type FallbackResult<T> = {
  value: T;
  usedFallback: boolean;
  nodeErrors: NodeErrorEntry[];
  activityLog: ActivityEntry[];
};

/** Maps any failure to a short, safe message (no stack traces, payloads, or keys). */
export function sanitizeError(err: unknown): string {
  if (err instanceof LlmConfigError) return "The AI model is not configured.";
  if (err instanceof ZodError) return "The AI response did not match the expected format.";
  const name = err instanceof Error ? err.name : "";
  const msg = err instanceof Error ? err.message : "";
  if (/timeout|timed out|abort/i.test(name + msg)) return "The AI model timed out.";
  if (/rate.?limit|429/i.test(msg)) return "The AI provider is rate limiting requests.";
  if (/parse|json|tool/i.test(msg)) return "The AI response could not be parsed.";
  return "The AI provider returned an error.";
}

/**
 * Runs one LLM call; on timeout, schema failure, or provider error it emits a data-node-error part,
 * logs the event, and returns the deterministic fallback so the run always completes.
 */
export async function withFallback<T>(
  node: NodeName,
  config: LangGraphRunnableConfig,
  llmCall: () => Promise<T>,
  deterministicFallback: () => T,
): Promise<FallbackResult<T>> {
  try {
    const value = await llmCall();
    return { value, usedFallback: false, nodeErrors: [], activityLog: [] };
  } catch (err) {
    const message = sanitizeError(err);
    emit(config, { type: "data-node-error", id: `error-${node}`, data: { node, message } });
    return {
      value: deterministicFallback(),
      usedFallback: true,
      nodeErrors: [{ node, message }],
      activityLog: [{ node, text: `withFallback: ${message} Deterministic fallback used.` }],
    };
  }
}
