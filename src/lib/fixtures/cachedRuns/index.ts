import type { CachedRun } from "@/lib/stream/recording";
import runA from "./A.json";
import runB from "./B.json";
import runC from "./C.json";

/** Recorded data-part streams for replay, keyed by preset id. */
const CACHED_RUNS: Record<string, CachedRun> = {
  A: runA as unknown as CachedRun,
  B: runB as unknown as CachedRun,
  C: runC as unknown as CachedRun,
};

export function getCachedRun(presetId: string): CachedRun | null {
  return CACHED_RUNS[presetId] ?? null;
}

export function listReplays(): { presetId: string; recordedAt: string; synthetic: boolean }[] {
  return Object.values(CACHED_RUNS).map((r) => ({ presetId: r.meta.presetId, recordedAt: r.meta.recordedAt, synthetic: r.meta.synthetic }));
}
