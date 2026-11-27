/**
 * Money-amount grounding for every LLM text that reaches the UI. Amounts are normalized to integer
 * cents; abbreviated forms such as "$1.1k" are always treated as ungrounded.
 */

export type MoneyMention = { raw: string; cents: number | null };

const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?`;
const SUFFIX = String.raw`(?:\s?(?:k|K|m|M|mm|MM|bn)\b|\s(?:thousand|million|grand)\b)?`;

const PATTERNS: RegExp[] = [
  new RegExp(String.raw`\$\s?(${NUM})(${SUFFIX})`, "g"),
  new RegExp(String.raw`\bUSD\s?(${NUM})(${SUFFIX})`, "gi"),
  new RegExp(String.raw`\b(${NUM})(${SUFFIX})\s?(?:dollars|bucks|USD)\b`, "gi"),
];

function toCents(num: string): number {
  return Math.round(parseFloat(num.replace(/,/g, "")) * 100);
}

export function extractMoney(text: string): MoneyMention[] {
  const found: { index: number; end: number; mention: MoneyMention }[] = [];
  for (const re of PATTERNS) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (found.some((f) => start < f.end && end > f.index)) continue;
      const abbreviated = Boolean(m[2] && m[2].trim());
      found.push({ index: start, end, mention: { raw: m[0].trim(), cents: abbreviated ? null : toCents(m[1]) } });
    }
  }
  return found.sort((a, b) => a.index - b.index).map((f) => f.mention);
}

export type GroundingResult = { ok: boolean; ungrounded: string[] };

export function assertGroundedDollars(text: string, allowedAmountsUSD: number[]): GroundingResult {
  const allowed = new Set(allowedAmountsUSD.map((a) => Math.round(a * 100)));
  const ungrounded = extractMoney(text)
    .filter((m) => m.cents === null || !allowed.has(m.cents))
    .map((m) => m.raw);
  return { ok: ungrounded.length === 0, ungrounded };
}
