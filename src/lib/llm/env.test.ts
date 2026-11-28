import { describe, expect, it } from "vitest";
import { LlmConfigError, describeProvider, readLlmConfig } from "./env";

const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;

describe("readLlmConfig", () => {
  it("defaults to litellm and fails closed when values are empty", () => {
    expect(() => readLlmConfig(env({}))).toThrow(LlmConfigError);
    try {
      readLlmConfig(env({ LITELLM_API_KEY: "" }));
    } catch (e) {
      expect((e as Error).message).toContain("LITELLM_API_KEY");
      expect((e as Error).message).toContain("Add your LiteLLM key");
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

describe("describeProvider", () => {
  it("labels the provider with model ids only", () => {
    expect(describeProvider({ provider: "openai", models: { fast: "gpt-4.1-mini", smart: "gpt-4.1" } })).toBe("OpenAI (gpt-4.1-mini / gpt-4.1)");
    expect(describeProvider({ provider: "litellm", models: { fast: "haiku", smart: "sonnet" } })).toBe("Claude via LiteLLM (haiku / sonnet)");
  });
});
