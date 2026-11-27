import type { BaseMessageLike } from "@langchain/core/messages";
import type { GetModel, StructuredCapableModel, StructuredRunnable, Tier } from "./client";
import { readContext } from "@/lib/graph/prompts";
import {
  advocateTemplate,
  benefitRationalesTemplate,
  labReviewTemplate,
  outreachTemplate,
  parseNoteDeterministic,
  superiorTemplate,
  txRationalesTemplate,
  type AdvocateCtx,
  type BenefitRationaleCtx,
  type LabReviewCtx,
  type OutreachCtx,
  type SuperiorCtx,
  type TxRationaleCtx,
} from "@/lib/graph/templates";

/**
 * Scripted structured-output model for tests and synthetic replays: zero spend, deterministic.
 * Responses are keyed by the structured-output name; `overrides` lets a test replace or break one.
 */
export type ScriptedCall = { name: string; tier: Tier; user: string };
export type ScriptedOverride = (ctx: unknown, call: ScriptedCall) => unknown;

export type ScriptedOptions = {
  overrides?: Partial<Record<string, ScriptedOverride>>;
  delayMs?: number | ((name: string) => number);
  /** Superior prefers a valid in-band override when one exists (exercises the near-tie path). */
  superiorPrefersOverride?: boolean;
  calls?: ScriptedCall[];
};

function userText(input: BaseMessageLike[]): string {
  const last = input[input.length - 1] as { content?: unknown };
  return typeof last?.content === "string" ? last.content : "";
}

export function defaultScriptedResponse(name: string, user: string, preferOverride: boolean): unknown {
  switch (name) {
    case "triage_parse":
      return parseNoteDeterministic(readContext<{ note: string }>(user).note);
    case "tx_rationales":
      return txRationalesTemplate(readContext<TxRationaleCtx>(user));
    case "benefit_rationales":
      return benefitRationalesTemplate(readContext<BenefitRationaleCtx>(user));
    case "lab_review":
      return labReviewTemplate(readContext<LabReviewCtx>(user));
    case "advocate_turn":
      return advocateTemplate(readContext<AdvocateCtx>(user));
    case "superior_verdict":
      return superiorTemplate(readContext<SuperiorCtx>(user), preferOverride);
    case "outreach_copy":
      return outreachTemplate(readContext<OutreachCtx>(user));
    default:
      throw new Error(`scripted model has no response for ${name}`);
  }
}

export function createScriptedGetModel(opts: ScriptedOptions = {}): GetModel {
  return (tier): StructuredCapableModel => ({
    withStructuredOutput<T extends Record<string, unknown>>(_schema: unknown, config: { name: string }): StructuredRunnable<T> {
      return {
        async invoke(input) {
          const user = userText(input);
          const call = { name: config.name, tier, user };
          opts.calls?.push(call);
          const delay = typeof opts.delayMs === "function" ? opts.delayMs(config.name) : (opts.delayMs ?? 0);
          if (delay > 0) await new Promise((r) => setTimeout(r, delay));
          const override = opts.overrides?.[config.name];
          if (override) return override(readContext(user), call) as T;
          return defaultScriptedResponse(config.name, user, opts.superiorPrefersOverride ?? false) as T;
        },
      };
    },
  });
}
