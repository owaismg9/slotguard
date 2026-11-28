import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/orchestrate/route";

vi.mock("@/lib/llm/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm/client")>();
  const { createScriptedGetModel } = await import("@/lib/llm/scripted");
  return { ...actual, getModel: createScriptedGetModel() };
});

function req(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/orchestrate", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** Parses the SSE UI-message stream into its JSON chunks. */
async function readChunks(res: Response): Promise<Record<string, unknown>[]> {
  const text = await res.text();
  return text
    .split("\n")
    .filter((l) => l.startsWith("data: ") && l !== "data: [DONE]")
    .map((l) => JSON.parse(l.slice(6)));
}

const OPENAI_ENV = { LLM_PROVIDER: "openai", OPENAI_API_KEY: "test-key", OPENAI_MODEL_FAST: "gpt-4.1-mini", OPENAI_MODEL_SMART: "gpt-4.1" };
const LITELLM_ENV = { LLM_PROVIDER: "litellm", LITELLM_API_KEY: "test-key", LITELLM_BASE_URL: "https://proxy.example/v1", LITELLM_MODEL_FAST: "haiku", LITELLM_MODEL_SMART: "sonnet" };

function stubEnv(vars: Record<string, string>) {
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
}

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/orchestrate", () => {
  it.each([
    ["openai", OPENAI_ENV, "OpenAI (gpt-4.1-mini / gpt-4.1)"],
    ["litellm", LITELLM_ENV, "Claude via LiteLLM (haiku / sonnet)"],
  ])("runs live on %s with no passphrase header, streaming typed data parts", async (provider, vars, label) => {
    stubEnv(vars);
    const res = await POST(req({ presetId: "A", messages: [{ role: "user", text: "ignored" }] }));
    expect(res.status).toBe(200);
    const raw = await res.clone().text();
    expect(raw).not.toContain("test-key");
    expect(raw).not.toContain("proxy.example");
    const chunks = await readChunks(res);
    expect(chunks[0]).toMatchObject({ type: "start" });
    expect(chunks.at(-1)).toMatchObject({ type: "finish" });
    const verdict = chunks.find((c) => c.type === "data-verdict") as { data: { winnerCandidateId: string } };
    expect(verdict.data.winnerCandidateId).toBe("P-209");
    const run = chunks.filter((c) => c.type === "data-run") as { id: string; data: Record<string, unknown> }[];
    expect(run.map((r) => r.id)).toEqual(["run", "run"]);
    expect(run[0].data).toMatchObject({ provider, providerLabel: label, finished: false });
    expect(run[1].data).toMatchObject({ provider, providerLabel: label, finished: true, scenarioModified: false });
    expect(run[1].data.llmCalls).toBeGreaterThan(0);
    expect(typeof run[1].data.elapsedMs).toBe("number");
  });

  it("runs changed facts live and marks them modified", async () => {
    stubEnv(OPENAI_ENV);
    const res = await POST(req({ presetId: "A", overrides: { asOfDate: "2026-11-15" } }));
    expect(res.status).toBe(200);
    const run = (await readChunks(res)).filter((c) => c.type === "data-run") as { data: { scenarioModified: boolean } }[];
    expect(run.at(-1)!.data.scenarioModified).toBe(true);
  });

  it("rejects bad bodies", async () => {
    expect((await POST(req("not json"))).status).toBe(400);
    expect((await POST(req({ presetId: "Z" }))).status).toBe(400);
    const r = await POST(req({ presetId: "A", overrides: { note: "x".repeat(301) } }));
    expect(r.status).toBe(400);
  });

  it.each([
    ["openai", { LLM_PROVIDER: "openai", OPENAI_API_KEY: "" }, "Add your OpenAI key to .env.local", "OPENAI_API_KEY"],
    ["litellm", { LLM_PROVIDER: "litellm", LITELLM_API_KEY: "" }, "Add your LiteLLM key", "LITELLM_API_KEY"],
  ])("fails with a clear config message when %s keys are missing", async (_p, vars, hint, varName) => {
    stubEnv(vars);
    const res = await POST(req({ presetId: "B" }));
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain(hint);
    expect(body.error).toContain(varName);
  });
});
