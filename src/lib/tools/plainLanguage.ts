/** Jargon that must not appear in executive-facing LLM text. */
export const JARGON_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "procedure code", re: /\bD\d{4}\b/g },
  { label: "SRP", re: /\bSRP\b/gi },
  { label: "prophy", re: /\bprophy(?:laxis)?\b/gi },
  { label: "FMX", re: /\bFMX\b/gi },
  { label: "perio", re: /\bperio(?:dontal|dontics)?\b/gi },
  { label: "RDH", re: /\bRDH\b/g },
  { label: "DDS", re: /\bDDS\b/g },
  { label: "UCR", re: /\bUCR\b/g },
  { label: "annual max", re: /\bannual max(?:imum)?\b/gi },
  { label: "copay", re: /\bco-?pays?\b/gi },
];

export type PlainLanguageResult = { ok: boolean; hits: string[] };

export function checkPlainLanguage(text: string): PlainLanguageResult {
  const hits: string[] = [];
  for (const { re } of JARGON_PATTERNS) {
    re.lastIndex = 0;
    const m = text.match(re);
    if (m) hits.push(...m);
  }
  return { ok: hits.length === 0, hits };
}
