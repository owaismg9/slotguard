import { ChatOpenAI } from "@langchain/openai";
import type { BaseMessageLike } from "@langchain/core/messages";
import type { z } from "zod";
import { readLlmConfig } from "./env";

export type Tier = "fast" | "smart";
export type ModelOptions = { temperature: number; maxTokens: number };

/** Minimal surface the graph needs; a fake implements the same shape in tests. */
export type StructuredRunnable<T> = { invoke(input: BaseMessageLike[]): Promise<T> };
export type StructuredCapableModel = {
  withStructuredOutput<T extends Record<string, unknown>>(
    schema: z.ZodType<T>,
    config: { name: string; method: "functionCalling" },
  ): StructuredRunnable<T>;
};
export type GetModel = (tier: Tier, opts: ModelOptions) => StructuredCapableModel;

export const MODEL_TIMEOUT_MS = 20_000;
export const MODEL_MAX_RETRIES = 1;

/**
 * Nodes never name a model: they ask for a tier. The active provider (LLM_PROVIDER) maps the tier to
 * OpenAI (testing) or LiteLLM → Claude (production). Only temperature and max_tokens are set; no
 * top_p / penalties are sent.
 */
export const getModel: GetModel = (tier, opts) => {
  const cfg = readLlmConfig();
  const model = new ChatOpenAI({
    model: cfg.models[tier],
    apiKey: cfg.apiKey,
    temperature: opts.temperature,
    maxTokens: opts.maxTokens,
    maxRetries: MODEL_MAX_RETRIES,
    timeout: MODEL_TIMEOUT_MS,
    streaming: false,
    ...(cfg.baseURL ? { configuration: { baseURL: cfg.baseURL } } : {}),
  });
  return model as unknown as StructuredCapableModel;
};

/** One structured-output call through the tier factory, using tool calling (Claude-safe). */
export async function invokeStructured<T extends Record<string, unknown>>(args: {
  getModel: GetModel;
  tier: Tier;
  options: ModelOptions;
  schema: z.ZodType<T>;
  name: string;
  system: string;
  user: string;
}): Promise<T> {
  const model = args.getModel(args.tier, args.options);
  const runnable = model.withStructuredOutput(args.schema, { name: args.name, method: "functionCalling" });
  const raw = await runnable.invoke([
    { role: "system", content: args.system },
    { role: "user", content: args.user },
  ]);
  return args.schema.parse(raw);
}
