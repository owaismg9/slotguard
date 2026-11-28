export type LlmProvider = "openai" | "litellm";

export type LlmConfig = {
  provider: LlmProvider;
  apiKey: string;
  baseURL?: string;
  models: { fast: string; smart: string };
};

export class LlmConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LlmConfigError";
  }
}

const PLACEHOLDER_MARKERS = ["paste_", "your-", "sk-your-", "-alias-from-proxy"];

export function looksLikePlaceholder(value: string): boolean {
  const v = value.toLowerCase();
  return PLACEHOLDER_MARKERS.some((m) => v.includes(m));
}

const REQUIRED: Record<LlmProvider, string[]> = {
  openai: ["OPENAI_API_KEY", "OPENAI_MODEL_FAST", "OPENAI_MODEL_SMART"],
  litellm: ["LITELLM_API_KEY", "LITELLM_BASE_URL", "LITELLM_MODEL_FAST", "LITELLM_MODEL_SMART"],
};

const SETUP_HINT: Record<LlmProvider, string> = {
  openai: "Add your OpenAI key to .env.local",
  litellm: "Add your LiteLLM key, proxy base URL and Claude model aliases to .env.local",
};

/** Browser-safe description of the active provider: names and model ids only, never keys or base URLs. */
export function describeProvider(cfg: Pick<LlmConfig, "provider" | "models">): string {
  const models = `${cfg.models.fast} / ${cfg.models.smart}`;
  return cfg.provider === "openai" ? `OpenAI (${models})` : `Claude via LiteLLM (${models})`;
}

/**
 * Lazy, fail-closed config read. Called inside getModel() and /api/health, never at module load,
 * so `next build` works without secrets. Error messages name variables, never values.
 */
export function readLlmConfig(env: NodeJS.ProcessEnv = process.env): LlmConfig {
  const rawProvider = (env.LLM_PROVIDER ?? "litellm").trim().toLowerCase();
  if (rawProvider !== "openai" && rawProvider !== "litellm") {
    throw new LlmConfigError(`LLM_PROVIDER must be "openai" or "litellm" (got an unsupported value).`);
  }
  const provider: LlmProvider = rawProvider;
  const get = (k: string) => (env[k] ?? "").trim();

  const missing = REQUIRED[provider].filter((k) => get(k) === "");
  const placeholders = REQUIRED[provider].filter((k) => get(k) !== "" && looksLikePlaceholder(get(k)));
  if (missing.length || placeholders.length) {
    const parts: string[] = [];
    if (missing.length) parts.push(`missing: ${missing.join(", ")}`);
    if (placeholders.length) parts.push(`placeholder values: ${placeholders.join(", ")}`);
    throw new LlmConfigError(`${SETUP_HINT[provider]} (${parts.join("; ")}). On Vercel, set them in the project's environment variables.`);
  }

  if (provider === "openai") {
    return { provider, apiKey: get("OPENAI_API_KEY"), models: { fast: get("OPENAI_MODEL_FAST"), smart: get("OPENAI_MODEL_SMART") } };
  }
  const baseURL = get("LITELLM_BASE_URL");
  try {
    const u = new URL(baseURL);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("protocol");
  } catch {
    throw new LlmConfigError("LITELLM_BASE_URL is not a valid http(s) URL.");
  }
  return {
    provider,
    apiKey: get("LITELLM_API_KEY"),
    baseURL,
    models: { fast: get("LITELLM_MODEL_FAST"), smart: get("LITELLM_MODEL_SMART") },
  };
}
