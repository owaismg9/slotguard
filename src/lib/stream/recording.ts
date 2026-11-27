import type { SlotGuardDataPart } from "@/lib/schemas/slotguard";

export type CachedRunMeta = {
  presetId: string;
  recordedAt: string;
  /** true = produced by the scripted fake model, not a real Claude run; must be re-recorded. */
  synthetic: boolean;
  provider: string;
  models: { fast: string; smart: string };
  llmCalls: number;
  elapsedMs: number;
  notice?: string;
};

export type CachedRun = {
  meta: CachedRunMeta;
  parts: { t: number; part: SlotGuardDataPart }[];
};

/** Collects timed parts during a run so it can be written as a replay. */
export class RunRecorder {
  private readonly start = Date.now();
  readonly parts: CachedRun["parts"] = [];

  push(part: SlotGuardDataPart): void {
    if (part.type === "data-run") return;
    this.parts.push({ t: Date.now() - this.start, part });
  }

  elapsed(): number {
    return Date.now() - this.start;
  }
}

/** Recording is refused on Vercel no matter what RECORD_RUNS says. */
export function recordingAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.RECORD_RUNS === "true" && !env.VERCEL;
}

export function cachedRunPath(presetId: string): string[] {
  return ["src", "lib", "fixtures", "cachedRuns", `${presetId}.json`];
}

export async function writeCachedRun(run: CachedRun, cwd: string = process.cwd()): Promise<string> {
  if (process.env.VERCEL) throw new Error("Recording is disabled on Vercel.");
  const { writeFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const file = path.join(/*turbopackIgnore: true*/ cwd, ...cachedRunPath(run.meta.presetId));
  await writeFile(file, JSON.stringify(run, null, 2) + "\n", "utf8");
  return file;
}
