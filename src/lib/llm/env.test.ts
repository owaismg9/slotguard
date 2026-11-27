import { describe, expect, it } from "vitest";
import { LlmConfigError, readLlmConfig } from "./env";
import { checkLiveGate } from "@/lib/stream/liveGate";
import { recordingAllowed } from "@/lib/stream/recording";

const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;

describe("readLlmConfig", () => {
  it("defaults to litellm and fails closed when values are empty", () => {
    expect(() => readLlmConfig(env({}))).toThrow(LlmConfigError);
    try {
      readLlmConfig(env({ LITELLM_API_KEY: "" }));
    } catch (e) {
      expect((e as Error).message).toContain("LITELLM_API_KEY");
      expect((e as Error).message).toContain("litellm");
    }
  });

  it("detects placeholders without echoing values", () => {
    const vars = { LLM_PROVIDER: "openai", OPENAI_API_KEY: "sk-your-key-here", OPENAI_MODEL_FAST: "gpt-4.1-mini", OPENAI_MODEL_SMART: "gpt-4.1" };
    expect(() => readLlmConfig(env(vars))).toThrow(/placeholder values: OPENAI_API_KEY/);
    try {
      readLlmConfig(env(vars));
    } catch (e) {
      expect((e as Error).message).not.toContain("sk-your-key-here");
    }
    expect(() =>
      readLlmConfig(env({ LLM_PROVIDER: "litellm", LITELLM_API_KEY: "k", LITELLM_BASE_URL: "https://proxy/v1", LITELLM_MODEL_FAST: "haiku-alias-from-proxy", LITELLM_MODEL_SMART: "s" })),
    ).toThrow(/LITELLM_MODEL_FAST/);
  });

  it("rejects unknown providers and bad base URLs", () => {
    expect(() => readLlmConfig(env({ LLM_PROVIDER: "anthropic" }))).toThrow(/LLM_PROVIDER/);
    expect(() =>
      readLlmConfig(env({ LLM_PROVIDER: "litellm", LITELLM_API_KEY: "k", LITELLM_BASE_URL: "not a url", LITELLM_MODEL_FAST: "f", LITELLM_MODEL_SMART: "s" })),
    ).toThrow(/LITELLM_BASE_URL/);
  });

  it("returns tiered models for a complete config", () => {
    expect(readLlmConfig(env({ LLM_PROVIDER: "openai", OPENAI_API_KEY: "test-key", OPENAI_MODEL_FAST: "gpt-4.1-mini", OPENAI_MODEL_SMART: "gpt-4.1" }))).toEqual({
      provider: "openai",
      apiKey: "test-key",
      models: { fast: "gpt-4.1-mini", smart: "gpt-4.1" },
    });
    const l = readLlmConfig(env({ LLM_PROVIDER: "litellm", LITELLM_API_KEY: "k", LITELLM_BASE_URL: "https://proxy.example/v1", LITELLM_MODEL_FAST: "haiku", LITELLM_MODEL_SMART: "sonnet" }));
    expect(l).toMatchObject({ provider: "litellm", baseURL: "https://proxy.example/v1", models: { fast: "haiku", smart: "sonnet" } });
  });
});

describe("live gate and recorder guard", () => {
  it("requires LIVE_RUNS_ENABLED=true", () => {
    expect(checkLiveGate(null, env({})).ok).toBe(false);
    expect(checkLiveGate(null, env({ LIVE_RUNS_ENABLED: "true" })).ok).toBe(true);
  });
  it("requires a matching passphrase when one is set, and always on Vercel", () => {
    const e = env({ LIVE_RUNS_ENABLED: "true", DEMO_PASSPHRASE: "harbor" });
    expect(checkLiveGate(null, e).ok).toBe(false);
    expect(checkLiveGate("wrong", e).ok).toBe(false);
    expect(checkLiveGate("harbor", e).ok).toBe(true);
    expect(checkLiveGate(null, env({ LIVE_RUNS_ENABLED: "true", VERCEL: "1" })).ok).toBe(false);
  });
  it("refuses recording on Vercel", () => {
    expect(recordingAllowed(env({ RECORD_RUNS: "true" }))).toBe(true);
    expect(recordingAllowed(env({ RECORD_RUNS: "true", VERCEL: "1" }))).toBe(false);
    expect(recordingAllowed(env({}))).toBe(false);
  });
});
