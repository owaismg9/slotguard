import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/orchestrate/route";
import { getCachedRun } from "@/lib/fixtures/cachedRuns";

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

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/orchestrate", () => {
  it("streams a replay as typed data parts with stable ids", async () => {
    const res = await POST(req({ presetId: "A", mode: "replay", instant: true, messages: [{ role: "user", text: "ignored" }] }));
    expect(res.status).toBe(200);
    const chunks = await readChunks(res);
    expect(chunks[0]).toMatchObject({ type: "start" });
    expect(chunks.at(-1)).toMatchObject({ type: "finish" });
    const verdict = chunks.find((c) => c.type === "data-verdict") as { data: { winnerCandidateId: string } };
    expect(verdict.data.winnerCandidateId).toBe("P-209");
    const run = chunks.filter((c) => c.type === "data-run") as { id: string; data: { mode: string; synthetic: boolean; finished: boolean } }[];
    expect(run.map((r) => r.id)).toEqual(["run", "run"]);
    expect(run[1].data).toMatchObject({ mode: "replay", synthetic: true, finished: true });
    expect(chunks.filter((c) => c.type?.toString().startsWith("data-")).length).toBe(getCachedRun("A")!.parts.length + 2);
  });

  it("rejects bad bodies", async () => {
    expect((await POST(req("not json"))).status).toBe(400);
    expect((await POST(req({ presetId: "Z", mode: "replay" }))).status).toBe(400);
    const r = await POST(req({ presetId: "A", mode: "live", overrides: { note: "x".repeat(301) } }));
    expect(r.status).toBe(400);
  });

  it("forces live for changed facts and gates it", async () => {
    vi.stubEnv("LIVE_RUNS_ENABLED", "false");
    const res = await POST(req({ presetId: "A", mode: "replay", overrides: { asOfDate: "2026-11-15" } }));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ replayAvailable: false });
  });

  it("requires the passphrase when set, then fails closed on missing LLM config", async () => {
    vi.stubEnv("LIVE_RUNS_ENABLED", "true");
    vi.stubEnv("DEMO_PASSPHRASE", "harbor");
    vi.stubEnv("LLM_PROVIDER", "litellm");
    vi.stubEnv("LITELLM_API_KEY", "");
    const denied = await POST(req({ presetId: "B", mode: "live" }));
    expect(denied.status).toBe(403);
    expect(await denied.json()).toMatchObject({ replayAvailable: true });
    const noConfig = await POST(req({ presetId: "B", mode: "live" }, { "x-demo-passphrase": "harbor" }));
    expect(noConfig.status).toBe(503);
    const body = (await noConfig.json()) as { error: string };
    expect(body.error).toContain("LITELLM_API_KEY");
  });
});
