/** Rounds a dollar amount to whole cents. */
export function roundCents(usd: number): number {
  return Math.round(usd * 100) / 100;
}

export function fmtUSD(usd: number): string {
  return "$" + usd.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function fmtScore(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function pct(a: number, b: number): string {
  return `${Math.round((a / b) * 1000) / 10}%`;
}
