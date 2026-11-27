import { createHash, timingSafeEqual } from "node:crypto";

export type GateResult = { ok: true } | { ok: false; status: 403; error: string };

function digest(s: string): Buffer {
  return createHash("sha256").update(s, "utf8").digest();
}

/**
 * Live runs require LIVE_RUNS_ENABLED=true and, when DEMO_PASSPHRASE is set, a matching
 * x-demo-passphrase header. On Vercel a passphrase is mandatory.
 */
export function checkLiveGate(headerValue: string | null, env: NodeJS.ProcessEnv = process.env): GateResult {
  if (env.LIVE_RUNS_ENABLED !== "true") {
    return { ok: false, status: 403, error: "Live runs are turned off on this deployment. Use the replay instead." };
  }
  const expected = (env.DEMO_PASSPHRASE ?? "").trim();
  if (!expected) {
    if (env.VERCEL) return { ok: false, status: 403, error: "Live runs need a demo passphrase on this deployment. Use the replay instead." };
    return { ok: true };
  }
  const given = (headerValue ?? "").trim();
  if (!given || !timingSafeEqual(digest(given), digest(expected))) {
    return { ok: false, status: 403, error: "Live runs need the demo passphrase. Enter it in settings, or use the replay." };
  }
  return { ok: true };
}
