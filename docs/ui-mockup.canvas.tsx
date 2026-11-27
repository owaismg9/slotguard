import {
  Button,
  Callout,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Divider,
  Grid,
  H1,
  H2,
  H3,
  Pill,
  Row,
  Select,
  Spacer,
  Stack,
  Stat,
  Table,
  Text,
  TextArea,
  useCanvasState,
  useEffect,
  useHostTheme,
  useMemo,
  useState,
} from "cursor/canvas";

// ---------------------------------------------------------------------------
// Synthetic clinic data (mirrors the plan's §4 fixtures, plus plain-language fields)
// ---------------------------------------------------------------------------

type LabStatus = "AT_LAB" | "IN_TRANSIT" | "DELIVERED_VERIFIED";

type Candidate = {
  id: string;
  name: string;
  plainProcedure: string;
  codes: string;
  production: number;
  urgency: number;
  carrier: string | null;
  coverage: number;
  remainingMax: number;
  resetDate: string | null;
  labCase?: string;
  needsPremed?: boolean;
};

const CANDIDATES: Record<string, Candidate> = {
  "P-104": { id: "P-104", name: "Rosa Kim", plainProcedure: "crown fitting (crown made by an outside lab)", codes: "D2740", production: 1150, urgency: 4, carrier: "Bayside Mutual Dental", coverage: 0.5, remainingMax: 0, resetDate: "2027-01-01", labCase: "LAB-884" },
  "P-209": { id: "P-209", name: "Daniel Okafor", plainProcedure: "deep cleaning plus one filling", codes: "D4341 x2, D2392", production: 980, urgency: 2, carrier: "Bayside Mutual Dental", coverage: 0.8, remainingMax: 640, resetDate: "2027-01-01" },
  "P-317": { id: "P-317", name: "Priya Shah", plainProcedure: "three fillings", codes: "D2392 x3", production: 1050, urgency: 1, carrier: "Northshore Dental Benefits", coverage: 0.8, remainingMax: 900, resetDate: "2027-07-01" },
  "P-455": { id: "P-455", name: "Marcus Lee", plainProcedure: "deep cleaning", codes: "D4341 x2", production: 520, urgency: 3, carrier: "Bayside Mutual Dental", coverage: 0.8, remainingMax: 0, resetDate: "2027-01-01", needsPremed: true },
  "P-412": { id: "P-412", name: "Helen Brooks", plainProcedure: "gum-disease follow-up with antibiotic treatment", codes: "D4910, D4381", production: 420, urgency: 4, carrier: null, coverage: 0, remainingMax: 0, resetDate: null },
  "P-388": { id: "P-388", name: "Grace Chen", plainProcedure: "routine cleaning, X-rays and checkup", codes: "D1110, D0210, D0120", production: 395, urgency: 2, carrier: "Bayside Mutual Dental", coverage: 1, remainingMax: 560, resetDate: "2027-01-01" },
};

type Slot = { label: string; start: string; startHour: number; mins: number; provider: string; providerPlain: string; providerKey: string };

type Preset = {
  id: string;
  title: string;
  watch: string;
  note: string;
  plainNote: string;
  slot: Slot;
  candidateIds: string[];
  lab: LabStatus | null;
  premedConfirmed: boolean | null;
  expectedWinners: string[];
};

const SLOT_AM: Slot = { label: "8:00–9:30 AM", start: "8:00 AM", startHour: 8, mins: 90, provider: "Dr. Patel", providerPlain: "Dr. Patel (dentist)", providerKey: "patel" };
const SLOT_PM: Slot = { label: "2:00–3:00 PM", start: "2:00 PM", startHour: 14, mins: 60, provider: "Jen Ruiz", providerPlain: "Jen Ruiz (hygienist)", providerKey: "rdh" };

const PRESETS: Preset[] = [
  {
    id: "A",
    title: "A crown appointment cancels at 7 AM",
    watch: "The most valuable patient can't be seen: their crown isn't back from the lab. Who gets the slot?",
    note: "Mrs. Alvarez cxl'd her 8am crown prep w/ Dr. Patel, op 2, 90 min — has a fever",
    plainNote: "Mrs. Alvarez cancelled her 8:00 AM, 90-minute appointment with Dr. Patel because she has a fever.",
    slot: SLOT_AM,
    candidateIds: ["P-104", "P-209", "P-317"],
    lab: "AT_LAB",
    premedConfirmed: null,
    expectedWinners: ["P-209"],
  },
  {
    id: "B",
    title: "Same morning, but the crown arrived early",
    watch: "One fact changes. Watch the decision change with it.",
    note: "Mrs. Alvarez cxl'd her 8am crown prep w/ Dr. Patel, op 2, 90 min — has a fever",
    plainNote: "Mrs. Alvarez cancelled her 8:00 AM, 90-minute appointment with Dr. Patel because she has a fever.",
    slot: SLOT_AM,
    candidateIds: ["P-104", "P-209", "P-317"],
    lab: "DELIVERED_VERIFIED",
    premedConfirmed: null,
    expectedWinners: ["P-104"],
  },
  {
    id: "C",
    title: "An afternoon cleaning slot opens up",
    watch: "Two good options, almost tied. Watch two AI advocates argue it out.",
    note: "Mr. Ortiz cxl'd his 2pm cleaning w/ Jen (RDH), 60 min — car trouble",
    plainNote: "Mr. Ortiz cancelled his 2:00 PM, 60-minute cleaning with Jen, the hygienist, because of car trouble.",
    slot: SLOT_PM,
    candidateIds: ["P-455", "P-412", "P-388"],
    lab: null,
    premedConfirmed: false,
    expectedWinners: ["P-412", "P-388"],
  },
];

type Overrides = { lab: LabStatus | null; premedConfirmed: boolean | null; asOf: string; note: string; pool: string[] };

const DEFAULT_AS_OF = "2026-12-14";

function defaultsFor(p: Preset): Overrides {
  return { lab: p.lab, premedConfirmed: p.premedConfirmed, asOf: DEFAULT_AS_OF, note: p.note, pool: [...p.candidateIds] };
}

// ---------------------------------------------------------------------------
// Deterministic engine (the plan's tools, scoring, routing, validateVerdict)
// ---------------------------------------------------------------------------

const OVERRIDE_BAND = 0.05;
const BENEFIT_WINDOW_DAYS = 30;

type CandRow = Candidate & {
  first: string;
  days: number | null;
  usable: number;
  expiring: number;
  copay: number;
  score: number;
  veto: string | null;
  vetoPlain: string | null;
  insurancePlain: string;
};
type Side = "production" | "benefits";
type Turn = { key: string; node: string; side: Side; round: 1 | 2; candidateId: string; text: string; concedes?: boolean };
type RouteKind = "debate" | "consensus" | "single" | "escalate";

type Engine = {
  rows: CandRow[];
  eligible: CandRow[];
  rank1: CandRow | null;
  bandFloor: number;
  prodChamp: CandRow | null;
  benChamp: CandRow | null;
  route: RouteKind;
  turns: Turn[];
  mismatches: { tech: string; plain: string }[];
  parsed: { mins: number | null; hour: number | null; providerKey: string | null };
  allowed: Set<number>;
  naive: CandRow | null;
};

function fmt(n: number): string {
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
function fmtScore(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
function pct(a: number, b: number): string {
  return Math.round((a / b) * 1000) / 10 + "%";
}
function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}
function hourLabel(h: number): string {
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
}

function parseNote(note: string) {
  const mins = note.match(/(\d{2,3})\s*-?\s*min/i);
  const time = note.match(/\b(\d{1,2})(?::\d{2})?\s*(am|pm)\b/i);
  const dr = note.match(/\bdr\.?\s+([a-z]+)/i);
  const rdh = /\b(rdh|hygien)/i.test(note);
  let hour: number | null = null;
  if (time) hour = (parseInt(time[1], 10) % 12) + (time[2].toLowerCase() === "pm" ? 12 : 0);
  return { mins: mins ? parseInt(mins[1], 10) : null, hour, providerKey: dr ? dr[1].toLowerCase() : rdh ? "rdh" : null };
}

function runEngine(preset: Preset, ov: Overrides): Engine {
  const rows: CandRow[] = ov.pool.map((id) => {
    const c = CANDIDATES[id];
    const first = c.name.split(" ")[0];
    const days = c.resetDate ? daysBetween(ov.asOf, c.resetDate) : null;
    const usable = Math.min(c.remainingMax, c.production * c.coverage);
    const expiring = days !== null && days <= BENEFIT_WINDOW_DAYS ? usable : 0;
    const copay = c.production - usable;
    let veto: string | null = null;
    let vetoPlain: string | null = null;
    if (c.labCase && ov.lab && ov.lab !== "DELIVERED_VERIFIED") {
      veto = `Lab case ${c.labCase} is ${ov.lab}`;
      vetoPlain = ov.lab === "AT_LAB" ? `${first}'s crown is still at the lab (due tomorrow at 3 PM)` : `${first}'s crown is on its way from the lab but hasn't been checked yet`;
    }
    if (c.needsPremed && ov.premedConfirmed === false) {
      veto = "Antibiotic pre-medication not confirmed";
      vetoPlain = `${first} must take antibiotics before treatment (heart condition), and that isn't confirmed`;
    }
    let insurancePlain: string;
    if (!c.carrier) insurancePlain = "No insurance (pays directly)";
    else if (c.remainingMax === 0) insurancePlain = "Insurance already used up this year";
    else if (expiring > 0) insurancePlain = `${fmt(expiring)} of coverage expires in ${days} days`;
    else insurancePlain = `${fmt(usable)} of coverage, no deadline soon (resets in ${days} days)`;
    return { ...c, first, days, usable, expiring, copay, veto, vetoPlain, insurancePlain, score: c.production + 0.25 * expiring + 50 * c.urgency };
  });

  const byScore = (a: CandRow, b: CandRow) => b.score - a.score || a.id.localeCompare(b.id);
  const eligible = rows.filter((r) => !r.veto).sort(byScore);
  const rank1 = eligible[0] ?? null;
  const bandFloor = rank1 ? (1 - OVERRIDE_BAND) * rank1.score : 0;

  const prodChamp = [...eligible].sort((a, b) => b.production + 50 * b.urgency - (a.production + 50 * a.urgency) || a.id.localeCompare(b.id))[0] ?? null;
  const benChamp = [...eligible].sort((a, b) => b.expiring - a.expiring || a.copay - b.copay || a.id.localeCompare(b.id))[0] ?? null;
  const naive = [...rows].sort((a, b) => b.production - a.production || a.id.localeCompare(b.id))[0] ?? null;

  let route: RouteKind;
  if (eligible.length === 0) route = "escalate";
  else if (eligible.length === 1) route = "single";
  else if (prodChamp && benChamp && prodChamp.id === benChamp.id) route = "consensus";
  else route = "debate";

  const turns: Turn[] = [];
  if (route === "debate" && rank1 && prodChamp && benChamp) {
    const p = prodChamp;
    const b = benChamp;
    turns.push({
      key: "production-1", node: "prodOpen", side: "production", round: 1, candidateId: p.id,
      text: `${p.first}'s ${p.plainProcedure} brings in ${fmt(p.production)} and has medical urgency ${p.urgency} of 5. That's the best use of this ${preset.slot.mins}-minute slot.`,
    });
    turns.push({
      key: "benefits-1", node: "benOpen", side: "benefits", round: 1, candidateId: b.id,
      text: b.expiring > 0
        ? `${b.first} has ${fmt(b.expiring)} of insurance coverage that disappears in ${b.days} days. Booking now puts it to use, and ${b.first} pays only ${fmt(b.copay)}.`
        : `${b.first} would pay the least (${fmt(b.copay)}), so they're the most likely to say yes today.`,
    });
    const rebut = (side: Side, me: CandRow, other: CandRow): Turn => {
      const node = side === "production" ? "prodRebut" : "benRebut";
      if (me.score < bandFloor) {
        return {
          key: `${side}-2`, node, side, round: 2, candidateId: rank1.id, concedes: true,
          text: `I concede. ${me.first} reaches only ${pct(me.score, rank1.score)} of ${rank1.first}'s overall value score, which is too far behind. I now support ${rank1.first}.`,
        };
      }
      const isRank1 = me.id === rank1.id;
      let text: string;
      if (side === "production") {
        text = isRank1
          ? `${other.first}'s insurance deadline matters, but ${me.first} brings more value overall and is more medically urgent (${me.urgency} of 5).`
          : `It's nearly a tie (${pct(me.score, rank1.score)}), and ${me.first} is more medically urgent (${me.urgency} vs ${rank1.urgency} of 5). Urgency should break the tie.`;
      } else if (isRank1) {
        text = me.expiring > 0
          ? `${me.first} is already the top pick, and booking them keeps ${fmt(me.expiring)} of insurance coverage from going to waste.`
          : `${me.first} is already the top pick and pays only ${fmt(me.copay)}.`;
      } else {
        text = me.expiring > 0
          ? `It's nearly a tie (${pct(me.score, rank1.score)}). ${me.first}'s ${fmt(me.expiring)} of coverage expires in ${me.days} days. Choosing ${me.first} means they pay ${fmt(me.copay)} instead of losing that money.`
          : `It's nearly a tie, and ${me.first} would pay ${fmt(me.copay)} vs ${fmt(rank1.copay)}.`;
      }
      return { key: `${side}-2`, node, side, round: 2, candidateId: me.id, concedes: false, text };
    };
    turns.push(rebut("production", p, b));
    turns.push(rebut("benefits", b, p));
  }

  const parsed = parseNote(ov.note);
  const mismatches: { tech: string; plain: string }[] = [];
  const slot = preset.slot;
  if (parsed.mins === null) mismatches.push({ tech: `duration not found; fixture ${slot.mins} min`, plain: `The note doesn't say how long the slot is; the schedule says ${slot.mins} minutes.` });
  else if (parsed.mins !== slot.mins) mismatches.push({ tech: `note ${parsed.mins} min vs fixture ${slot.mins} min`, plain: `The note says ${parsed.mins} minutes, but the schedule says ${slot.mins}.` });
  if (parsed.hour === null) mismatches.push({ tech: `start time not found; fixture ${slot.start}`, plain: `The note doesn't give a time; the schedule says ${slot.start}.` });
  else if (parsed.hour !== slot.startHour) mismatches.push({ tech: `note ${hourLabel(parsed.hour)} vs fixture ${slot.start}`, plain: `The note says ${hourLabel(parsed.hour)}, but the schedule says ${slot.start}.` });
  if (parsed.providerKey === null) mismatches.push({ tech: `provider not found; fixture ${slot.provider}`, plain: `The note doesn't name who the slot is with; the schedule says ${slot.providerPlain}.` });
  else if (parsed.providerKey !== slot.providerKey) mismatches.push({ tech: `note "${parsed.providerKey}" vs fixture ${slot.provider}`, plain: `The note names "${parsed.providerKey}", but the schedule says ${slot.providerPlain}.` });

  const allowed = new Set<number>();
  for (const r of rows) [r.production, r.usable, r.expiring, r.copay, r.remainingMax].forEach((v) => allowed.add(v));

  return { rows, eligible, rank1, bandFloor, prodChamp, benChamp, route, turns, mismatches, parsed, allowed, naive };
}

type Choice = { pick: string; cites: boolean };

type Verdict = {
  winner: CandRow;
  accepted: boolean;
  isOverride: boolean;
  reason: string | null;
  cited: Turn | null;
  backup: CandRow | null;
  overruled: CandRow | null;
  losingSide: string | null;
  summary: string;
};

const REASON_PLAIN: Record<string, string> = {
  invalid_candidate: "that patient was blocked for safety",
  outside_override_band: "that patient was too far behind on overall value",
  uncited_override: "it didn't point to an argument supporting that patient",
};

function decide(e: Engine, choice: Choice): Verdict | null {
  const rank1 = e.rank1;
  if (!rank1) return null;
  const picked = e.rows.find((x) => x.id === choice.pick);
  let reason: string | null = null;
  let cited: Turn | null = null;
  const turnFor = (id: string) => [...e.turns].reverse().find((t) => t.candidateId === id) ?? null;
  if (!picked || picked.veto) reason = "invalid_candidate";
  else if (picked.id !== rank1.id) {
    if (picked.score < e.bandFloor) reason = "outside_override_band";
    else {
      const t = turnFor(picked.id);
      if (!choice.cites || !t) reason = "uncited_override";
      else cited = t;
    }
  } else if (choice.cites) cited = turnFor(picked.id);

  const winner = reason || !picked ? rank1 : picked;
  const isOverride = !reason && winner.id !== rank1.id;
  const backup = e.eligible.find((x) => x.id !== winner.id) ?? null;
  const overruled = isOverride
    ? rank1
    : e.rows.filter((x) => x.veto && x.score > winner.score).sort((a, b) => b.score - a.score)[0] ?? null;

  let losingSide: string | null = null;
  if (e.route === "debate") {
    const pr = e.turns.find((t) => t.key === "production-2");
    const br = e.turns.find((t) => t.key === "benefits-2");
    const pDiff = pr ? pr.candidateId !== winner.id : false;
    const bDiff = br ? br.candidateId !== winner.id : false;
    losingSide = pDiff && bDiff ? "both" : pDiff ? "production" : bDiff ? "benefits" : null;
  }

  let summary: string;
  if (reason) {
    summary = `The senior AI's pick broke a rule (${REASON_PLAIN[reason]}), so SlotGuard used the rules-based top choice, ${rank1.first}.`;
  } else if (isOverride) {
    summary = `It was nearly a tie with ${rank1.first} (${pct(winner.score, rank1.score)} of the top score), and the ${cited?.side === "benefits" ? "Patient" : "Revenue"} Advocate's argument tipped the balance toward ${winner.first}.`;
  } else if (e.route === "debate") {
    const loser = losingSide === "production" ? e.prodChamp : losingSide === "benefits" ? e.benChamp : null;
    summary = loser && loser.id !== winner.id
      ? `${winner.first} has the highest overall value. ${loser.first} was the other option but reached ${pct(loser.score, rank1.score)} of ${winner.first}'s score.`
      : `${winner.first} has the highest overall value, and both AI advocates ended up agreeing.`;
  } else if (e.route === "consensus") {
    summary = `Both AI advocates would pick ${winner.first}, so no debate was needed.`;
  } else {
    summary = `${winner.first} is the only patient who can safely take this slot.`;
  }

  return { winner, accepted: !reason, isOverride, reason, cited, backup, overruled, losingSide, summary };
}

function ungrounded(text: string, allowed: Set<number>): string[] {
  const out: string[] = [];
  const re = /\$\s?([\d,]+(?:\.\d{1,2})?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const v = parseFloat(m[1].replace(/,/g, ""));
    if (!allowed.has(v)) out.push(m[0]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Run steps, narration (plain) and technical log
// ---------------------------------------------------------------------------

type Step = { key: string; nodes: string[]; ms: number };

function buildSteps(route: RouteKind): Step[] {
  const head: Step[] = [
    { key: "triage", nodes: ["triage"], ms: 1100 },
    { key: "specialists", nodes: ["txMiner", "benefitsClock", "labGuardrail"], ms: 1700 },
    { key: "rank", nodes: ["rankEligible"], ms: 900 },
  ];
  if (route === "escalate") return [...head, { key: "escalate", nodes: ["escalate"], ms: 700 }];
  const debate: Step[] = route === "debate"
    ? [
        { key: "openings", nodes: ["prodOpen", "benOpen"], ms: 1700 },
        { key: "rebuttals", nodes: ["prodRebut", "benRebut"], ms: 1700 },
      ]
    : [];
  return [...head, ...debate, { key: "superior", nodes: ["superior"], ms: 1900 }, { key: "outreach", nodes: ["outreach"], ms: 1000 }];
}

const CALLS: Record<RouteKind, { haiku: number; sonnet: number; elapsed: string }> = {
  debate: { haiku: 9, sonnet: 1, elapsed: "14 seconds" },
  consensus: { haiku: 5, sonnet: 1, elapsed: "9 seconds" },
  single: { haiku: 5, sonnet: 1, elapsed: "9 seconds" },
  escalate: { haiku: 4, sonnet: 0, elapsed: "4 seconds" },
};

type Tone = "danger" | "success" | "warning" | "info";
type Entry = { step: string; node: string; text: string; tone: Tone };

function buildNarration(preset: Preset, e: Engine, v: Verdict | null): Entry[] {
  const out: Entry[] = [];
  const s = preset.slot;
  out.push({ step: "triage", node: "triage", tone: "info", text: `Read the front desk's note: a ${s.mins}-minute slot at ${s.start} with ${s.providerPlain} just opened. ${e.rows.length} patients on the waiting list could fit.` });
  for (const m of e.mismatches) out.push({ step: "triage", node: "triage", tone: "warning", text: `${m.plain} SlotGuard trusts the schedule.` });

  out.push({ step: "specialists", node: "txMiner", tone: "info", text: `Priced each patient's treatment: ${e.rows.map((r) => `${r.first} ${fmt(r.production)}`).join(", ")}.` });
  const exp = e.rows.filter((r) => r.expiring > 0);
  out.push({
    step: "specialists", node: "benefitsClock", tone: "info",
    text: exp.length > 0
      ? `Checked insurance deadlines: ${exp.map((r) => `${r.first} has ${fmt(r.expiring)} of coverage expiring in ${r.days} days`).join("; ")}.`
      : "Checked insurance deadlines: no one has coverage about to expire.",
  });
  const vetoed = e.rows.filter((r) => r.veto);
  if (vetoed.length === 0) out.push({ step: "specialists", node: "labGuardrail", tone: "success", text: "Safety check passed for every patient." });
  for (const r of vetoed) out.push({ step: "specialists", node: "labGuardrail", tone: "danger", text: `Blocked ${r.first}: ${r.vetoPlain}.` });

  if (e.rank1) out.push({ step: "rank", node: "rankEligible", tone: "info", text: `${e.eligible.length} of ${e.rows.length} patients can safely take the slot. By the rules, ${e.rank1.first} is the best fit.` });
  const routeText: Record<RouteKind, string> = {
    debate: `The two advocates back different patients (${e.prodChamp?.first} vs ${e.benChamp?.first}), so they debate.`,
    consensus: `Both advocates would back ${e.prodChamp?.first}, so no debate is needed.`,
    single: `Only ${e.rank1?.first} can safely take it, so no debate is needed.`,
    escalate: "No one on the waiting list can safely take the slot.",
  };
  out.push({ step: "rank", node: "rankEligible", tone: e.route === "escalate" ? "warning" : "info", text: routeText[e.route] });

  const name = (id: string) => e.rows.find((r) => r.id === id)?.first ?? id;
  for (const t of e.turns) {
    const who = t.side === "production" ? "Revenue Advocate" : "Patient Advocate";
    const verb = t.round === 1 ? "argued for" : t.concedes ? "conceded and switched to" : "pushed back, still backing";
    out.push({ step: t.round === 1 ? "openings" : "rebuttals", node: t.node, tone: t.concedes ? "warning" : "info", text: `${who} ${verb} ${name(t.candidateId)}.` });
  }

  if (v) {
    out.push({
      step: "superior", node: "superior", tone: v.accepted ? "success" : "danger",
      text: v.accepted
        ? `Decided: offer the slot to ${v.winner.first}.${v.isOverride ? " (A near-tie, decided by the debate.)" : ""}`
        : `The senior AI's pick broke a rule, so the rules-based choice stands: ${v.winner.first}.`,
    });
    out.push({ step: "outreach", node: "outreach", tone: "success", text: `Drafted a ready-to-send text message to ${v.winner.first} and a call script for the front desk.` });
  }
  if (e.route === "escalate") out.push({ step: "escalate", node: "escalate", tone: "warning", text: "Handed the slot back to the front desk with the reasons." });
  return out;
}

function buildTechLog(e: Engine, ov: Overrides, v: Verdict | null): Entry[] {
  const out: Entry[] = [];
  const p = e.parsed;
  out.push({ step: "triage", node: "triage", tone: "info", text: `Parsed: ${p.mins ?? "?"} min, ${p.hour !== null ? hourLabel(p.hour) : "?"}, provider "${p.providerKey ?? "?"}". getAsapPool -> ${e.rows.map((r) => r.id).join(", ") || "none"}.` });
  for (const m of e.mismatches) out.push({ step: "triage", node: "triage", tone: "warning", text: `Mismatch: ${m.tech}; fixture slot used.` });
  out.push({ step: "specialists", node: "txMiner", tone: "info", text: `priceTxPlans: ${e.rows.map((r) => `${r.id} ${r.codes} = ${fmt(r.production)}, urgency ${r.urgency}`).join("; ")}.` });
  out.push({ step: "specialists", node: "benefitsClock", tone: "info", text: `evaluateBenefitClock (as of ${ov.asOf}): ${e.rows.map((r) => `${r.id} usable ${fmt(r.usable)}, expiring ${fmt(r.expiring)}, copay ${fmt(r.copay)}`).join("; ")}.` });
  for (const r of e.rows.filter((x) => x.veto)) out.push({ step: "specialists", node: "labGuardrail", tone: "danger", text: `checkLabAndClinicalSafety: VETO ${r.id} (${r.veto}).` });
  if (e.rank1) out.push({ step: "rank", node: "rankEligible", tone: "info", text: `rankEligible: rank 1 ${e.rank1.id} (${fmtScore(e.rank1.score)}), band floor ${fmtScore(e.bandFloor)}, champions ${e.prodChamp?.id}/${e.benChamp?.id}, route=${e.route}.` });
  for (const t of e.turns) out.push({ step: t.round === 1 ? "openings" : "rebuttals", node: t.node, tone: "info", text: `${t.node}: { candidateId: ${t.candidateId}, round: ${t.round}${t.round === 2 ? `, concedes: ${!!t.concedes}` : ""} }; grounding ${ungrounded(t.text, e.allowed).length === 0 ? "pass" : "FLAGGED"}.` });
  if (v) out.push({ step: "superior", node: "superior", tone: v.accepted ? "success" : "danger", text: `validateVerdict: ${v.accepted ? "accepted" : `code_fallback (${v.reason})`}; winner ${v.winner.id}; backup ${v.backup?.id ?? "null"}; overruled ${v.overruled?.id ?? "null"}; losingSide ${v.losingSide ?? "null"}.` });
  if (v) out.push({ step: "outreach", node: "outreach", tone: "success", text: `outreachCopy: assertGroundedDollars([${fmt(v.winner.copay)}, ${fmt(v.winner.usable)}]) pass.` });
  if (e.route === "escalate") out.push({ step: "escalate", node: "escalate", tone: "warning", text: "frontDeskEscalate: template, 0 LLM calls." });
  return out;
}

const NODE_META: Record<string, { label: string; sub: string; role: string }> = {
  triage: { label: "Intake", sub: "reads the note", role: "Reads the front desk's message and finds waiting-list patients who fit the slot. If the note disagrees with the schedule, the schedule wins." },
  txMiner: { label: "Revenue Analyst", sub: "prices treatment", role: "Looks up what each patient's treatment is worth and how medically urgent it is. Prices come from the clinic's fee list, never from the AI." },
  benefitsClock: { label: "Insurance Analyst", sub: "checks deadlines", role: "Works out how much insurance coverage each patient can still use, when it expires, and what the patient would pay." },
  labGuardrail: { label: "Safety Reviewer", sub: "can veto", role: "Blocks any patient who can't safely be treated today, such as a crown not back from the lab or required antibiotics not confirmed. Its vetoes cannot be overruled." },
  rankEligible: { label: "Ranking", sub: "fixed rules, no AI", role: "Removes blocked patients, scores the rest with a fixed formula, and decides whether a debate is needed." },
  prodOpen: { label: "Revenue Advocate", sub: "opening", role: "Argues for the patient who brings the most revenue and medical urgency." },
  benOpen: { label: "Patient Advocate", sub: "opening", role: "Argues for the patient with expiring insurance coverage or the lowest cost to them." },
  prodRebut: { label: "Revenue Advocate", sub: "rebuttal", role: "Responds to the other side. May concede if its patient is clearly behind." },
  benRebut: { label: "Patient Advocate", sub: "rebuttal", role: "Responds to the other side. May concede if its patient is clearly behind." },
  superior: { label: "Final Decision", sub: "senior AI", role: "A stronger AI weighs the debate. It may only pick a different patient than the rules if the two are within 5% and it cites a supporting argument." },
  outreach: { label: "Patient Message", sub: "drafts the text", role: "Writes the text message and the front desk's call script. Every dollar figure must match the calculated numbers." },
  escalate: { label: "Front Desk", sub: "no AI", role: "If nobody can safely take the slot, hands it back to the front desk with the reasons." },
};

const POS: Record<string, { x: number; y: number }> = {
  triage: { x: 315, y: 30 },
  txMiner: { x: 150, y: 110 },
  benefitsClock: { x: 315, y: 110 },
  labGuardrail: { x: 480, y: 110 },
  rankEligible: { x: 315, y: 190 },
  escalate: { x: 74, y: 270 },
  prodOpen: { x: 230, y: 270 },
  benOpen: { x: 400, y: 270 },
  prodRebut: { x: 230, y: 350 },
  benRebut: { x: 400, y: 350 },
  superior: { x: 315, y: 430 },
  outreach: { x: 315, y: 510 },
};
const NW = 132;
const NH = 40;

const EDGES: Array<[string, string]> = [
  ["triage", "txMiner"], ["triage", "benefitsClock"], ["triage", "labGuardrail"],
  ["txMiner", "rankEligible"], ["benefitsClock", "rankEligible"], ["labGuardrail", "rankEligible"],
  ["rankEligible", "escalate"], ["rankEligible", "prodOpen"], ["rankEligible", "benOpen"], ["rankEligible", "superior"],
  ["prodOpen", "prodRebut"], ["prodOpen", "benRebut"], ["benOpen", "prodRebut"], ["benOpen", "benRebut"],
  ["prodRebut", "superior"], ["benRebut", "superior"], ["superior", "outreach"],
];

function edgePath(from: string, to: string): string {
  const a = POS[from];
  const b = POS[to];
  if (from === "rankEligible" && to === "superior") {
    return `M ${a.x + NW / 2} ${a.y} C 600 ${a.y}, 600 ${b.y}, ${b.x + NW / 2} ${b.y}`;
  }
  const sy = a.y + NH / 2;
  const ty = b.y - NH / 2;
  const my = (sy + ty) / 2;
  return `M ${a.x} ${sy} C ${a.x} ${my}, ${b.x} ${my}, ${b.x} ${ty}`;
}

type NodeStatus = "idle" | "running" | "done" | "skipped";

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

function AgentGraph(props: { steps: Step[]; step: number; playing: boolean; hasVeto: boolean; selected: string | null; onSelect: (id: string) => void }) {
  const t = useHostTheme();
  const { steps, step, playing, hasVeto, selected, onSelect } = props;
  const rankDone = step > 2;

  const statusOf = (id: string): NodeStatus => {
    const i = steps.findIndex((s) => s.nodes.includes(id));
    if (i < 0) return rankDone ? "skipped" : "idle";
    if (step > i) return "done";
    if (step === i && playing) return "running";
    return "idle";
  };

  return (
    <svg viewBox="0 0 640 550" width="100%" style={{ display: "block" }}>
      {EDGES.map(([from, to]) => {
        const sf = statusOf(from);
        const st = statusOf(to);
        const isVetoEdge = from === "labGuardrail" && hasVeto && sf === "done";
        let color = t.stroke.secondary;
        let dash: string | undefined;
        let opacity = 1;
        if (isVetoEdge) color = t.category.red;
        else if (sf === "done" && (st === "done" || st === "running")) color = t.accent.primary;
        if (st === "skipped" || sf === "skipped") {
          dash = "3 4";
          opacity = 0.35;
        }
        const flowing = sf === "done" && st === "running";
        return (
          <path key={`${from}-${to}`} d={edgePath(from, to)} fill="none" stroke={color} strokeWidth={isVetoEdge || color === t.accent.primary ? 2 : 1.2} strokeDasharray={flowing ? "5 5" : dash} opacity={opacity}>
            {flowing ? <animate attributeName="stroke-dashoffset" from="20" to="0" dur="0.6s" repeatCount="indefinite" /> : null}
          </path>
        );
      })}
      {Object.keys(POS).map((id) => {
        const s = statusOf(id);
        const { x, y } = POS[id];
        const meta = NODE_META[id];
        const vetoNode = id === "labGuardrail" && hasVeto && s === "done";
        let stroke = t.stroke.secondary;
        if (s === "running") stroke = t.accent.primary;
        if (s === "done") stroke = vetoNode ? t.category.red : t.category.green;
        const isSel = selected === id;
        return (
          <g key={id} onClick={() => onSelect(id)} style={{ cursor: "pointer" }} opacity={s === "skipped" ? 0.35 : 1}>
            <rect x={x - NW / 2} y={y - NH / 2} width={NW} height={NH} rx={6} fill={s === "idle" || s === "skipped" ? t.fill.quaternary : t.fill.secondary} stroke={stroke} strokeWidth={s === "running" || isSel ? 2 : 1.2} strokeDasharray={s === "skipped" ? "3 3" : undefined}>
              {s === "running" ? <animate attributeName="stroke-opacity" values="1;0.25;1" dur="1s" repeatCount="indefinite" /> : null}
            </rect>
            <text x={x} y={y - 3} textAnchor="middle" fontSize={12} fill={t.text.primary} fontWeight={isSel ? 600 : 500}>{meta.label}</text>
            <text x={x} y={y + 12} textAnchor="middle" fontSize={10} fill={vetoNode ? t.category.red : t.text.tertiary}>{vetoNode ? "blocked a patient" : meta.sub}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Dot({ color }: { color: string }) {
  return <span style={{ width: 6, height: 6, borderRadius: 3, background: color, display: "inline-block", flexShrink: 0, marginTop: 7 }} />;
}

function TurnBlock(props: { turn: Turn; name: string; cited: boolean }) {
  const t = useHostTheme();
  const { turn, name, cited } = props;
  return (
    <div style={{ padding: 12, borderRadius: 6, background: t.fill.quaternary, border: `1px solid ${cited ? t.accent.primary : t.stroke.tertiary}` }}>
      <Stack gap={6}>
        <Row gap={6} align="center">
          <Text size="small" weight="semibold">{turn.round === 1 ? "Opening argument" : "Response"} · backs {name}</Text>
          {turn.concedes ? <Pill size="sm">Concedes</Pill> : null}
          <Spacer />
          {cited ? <Text size="small" style={{ color: t.accent.primary }}>Swayed the final decision</Text> : null}
        </Row>
        <Text>{turn.text}</Text>
      </Stack>
    </div>
  );
}

const GLOSSARY: Array<[string, string]> = [
  ["Crown fitting", "Placing a custom cap on a damaged tooth. The cap is made by an outside lab, so the visit can't happen until the lab delivers it."],
  ["Deep cleaning", "A longer cleaning below the gum line for gum disease. Some patients with heart conditions must take antibiotics beforehand."],
  ["Hygienist", "A licensed clinician who does cleanings; the dentist does fillings and crowns."],
  ["Insurance coverage that expires", "Most dental plans pay up to a fixed amount per year. Unused coverage disappears when the plan year resets (usually January 1)."],
  ["Patient pays", "What the patient owes after insurance."],
  ["Medical urgency", "A 1–5 rating from the clinic's records: how much a delay could harm the patient."],
  ["Overall value score", "Revenue + 25% of expiring coverage + 50 points per urgency level. Fixed rules, not AI."],
  ["Near-tie zone", "If two patients' scores are within 5%, the senior AI may pick either one, but only if it cites the argument that convinced it."],
];

export default function SlotGuardDemo() {
  const t = useHostTheme();
  const [presetId, setPresetId] = useCanvasState<string>("presetId", "A");
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];
  const [ov, setOv] = useCanvasState<Overrides>("overrides", defaultsFor(PRESETS[0]));
  const [mode, setMode] = useCanvasState<"live" | "replay">("mode", "live");
  const [step, setStep] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);

  const engine = useMemo(() => runEngine(preset, ov), [preset, ov]);
  const steps = useMemo(() => buildSteps(engine.route), [engine.route]);
  const [choice, setChoice] = useState<Choice>({ pick: engine.rank1?.id ?? "", cites: true });
  const verdict = useMemo(() => decide(engine, choice), [engine, choice]);
  const narration = useMemo(() => buildNarration(preset, engine, verdict), [preset, engine, verdict]);
  const techLog = useMemo(() => buildTechLog(engine, ov, verdict), [engine, ov, verdict]);

  const scenarioKey = JSON.stringify([presetId, ov]);
  useEffect(() => {
    setStep(-1);
    setPlaying(false);
    setChoice({ pick: engine.rank1?.id ?? "", cites: true });
  }, [scenarioKey]);

  useEffect(() => {
    if (!playing) return;
    if (step >= steps.length) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep((s) => s + 1), steps[step].ms);
    return () => clearTimeout(timer);
  }, [playing, step, steps]);

  const defaults = defaultsFor(preset);
  const modified = JSON.stringify(ov) !== JSON.stringify(defaults);
  const effectiveMode = modified ? "live" : mode;
  const noteTooLong = ov.note.length > 300;
  const finished = step >= steps.length;
  const started = step >= 0;
  const stepDone = (key: string) => {
    const i = steps.findIndex((s) => s.key === key);
    return i >= 0 && step > i;
  };
  const doneStepKeys = new Set(steps.filter((_, i) => step > i).map((s) => s.key));
  const visibleNarration = narration.filter((a) => doneStepKeys.has(a.step));
  const visibleTech = techLog.filter((a) => doneStepKeys.has(a.step));
  const runningStep = playing && step >= 0 && step < steps.length ? steps[step] : null;
  const calls = CALLS[engine.route];
  const hasVeto = engine.rows.some((r) => r.veto);
  const nameOf = (id: string) => engine.rows.find((r) => r.id === id)?.first ?? id;

  const selectPreset = (p: Preset) => {
    setPresetId(p.id);
    setOv(defaultsFor(p));
    setSelectedNode(null);
  };
  const toneColor = (tone: Tone) =>
    tone === "danger" ? t.category.red : tone === "success" ? t.category.green : tone === "warning" ? t.category.yellow : t.text.quaternary;

  let badge: string;
  if (effectiveMode === "replay") badge = "Replay of a recorded live run";
  else if (finished) badge = `Live run on Claude · ${calls.haiku + calls.sonnet} AI calls · ${calls.elapsed}`;
  else if (started) badge = "Live run on Claude · working";
  else badge = "Live run on Claude";

  const naive = engine.naive;
  let naiveText: string | null = null;
  let naiveTone: "warning" | "neutral" | "info" = "neutral";
  if (verdict && naive) {
    if (naive.veto) {
      naiveText = `It would offer the slot to the highest-value patient who fits: ${naive.first} (${fmt(naive.production)}). But ${naive.vetoPlain}, so ${naive.first} would arrive and couldn't be treated: a wasted hour and an unhappy patient. SlotGuard caught this before anyone was contacted and chose ${verdict.winner.first}.`;
      naiveTone = "warning";
    } else if (naive.id === verdict.winner.id) {
      naiveText = `It would also pick ${naive.first}, the highest-value patient who fits. The difference is that SlotGuard first confirmed ${naive.first} can safely be treated today.`;
    } else {
      naiveText = `It would offer the slot to ${naive.first}, the highest-value patient who fits. SlotGuard chose ${verdict.winner.first} because it also weighs medical urgency and insurance coverage that's about to expire, not just price.`;
      naiveTone = "info";
    }
  }

  const turnsOf = (side: Side) => engine.turns.filter((x) => x.side === side && stepDone(x.round === 1 ? "openings" : "rebuttals"));
  const sorted = [...engine.rows].sort((a, b) => b.score - a.score);

  return (
    <Stack gap={24} style={{ padding: 20 }}>
      <Stack gap={10}>
        <H1>SlotGuard</H1>
        <Text tone="secondary">When a dental patient cancels at the last minute, SlotGuard's team of AI agents picks the best patient to fill the empty chair in seconds: safely, profitably, and before their insurance runs out.</Text>
        <Grid columns={3} gap={16}>
          <Stack gap={2}>
            <Text size="small" weight="semibold">The problem</Text>
            <Text size="small" tone="secondary">A cancelled hour is lost revenue. Today's auto-fill tools text whoever fits the time slot, without checking whether that patient can actually be treated.</Text>
          </Stack>
          <Stack gap={2}>
            <Text size="small" weight="semibold">What SlotGuard does</Text>
            <Text size="small" tone="secondary">Before anyone is contacted, specialist AI agents check revenue, insurance deadlines, and safety. Two advocates debate, and a senior AI decides.</Text>
          </Stack>
          <Stack gap={2}>
            <Text size="small" weight="semibold">Why you can trust it</Text>
            <Text size="small" tone="secondary">All money math and safety rules are fixed code. The AI argues and explains but can't override a safety block or invent a price.</Text>
          </Stack>
        </Grid>
      </Stack>

      <Stack gap={10}>
        <Stack gap={4}>
          <H2>Why SlotGuard</H2>
          <Text tone="secondary">
            Auto-filling cancelled dental appointments already exists. Older tools text the waiting list and the first reply wins; newer AI tools can even phone patients. But they all assume that if a patient fits the time slot, they should be booked. SlotGuard is the decision step before outreach: it checks whether the patient can actually be treated, and which choice is worth the most to the clinic and the patient.
          </Text>
        </Stack>
        <Table
          headers={["", "Waiting-list text tools", "Predictive scoring tools", "AI messaging and voice agents", "SlotGuard"]}
          rows={[
            ["How the patient is picked", "First to reply", "Most likely to say yes", "Fits the slot, highest procedure value", "Revenue, medical urgency, and expiring insurance, argued by AI advocates"],
            ["Checks the lab delivered the crown", "Not typically", "Not typically", "Not typically", "Yes, and can veto"],
            ["Checks medical clearance (e.g., antibiotics first)", "Not typically", "Not typically", "Not typically", "Yes, and can veto"],
            ["Uses insurance coverage before it expires", "Not typically", "Not typically", "Not typically", "Yes, weighed against revenue"],
            ["Explains the decision", "No", "A score", "Rarely", "Full debate and a one-line reason"],
            ["Contacts the patient", "Text blast", "Text or email links", "Two-way chat and voice calls", "Drafts the text and call script; can hand off to those tools"],
          ]}
        />
        <Text size="small" tone="tertiary">Categories reflect how these tools publicly describe their cancellation-fill features; they are not claims about any single vendor.</Text>
      </Stack>

      <Stack gap={10}>
        <H2>Choose a situation</H2>
        <Grid columns={3} gap={12}>
          {PRESETS.map((p) => {
            const active = p.id === presetId;
            return (
              <div key={p.id} onClick={() => selectPreset(p)} style={{ padding: 12, borderRadius: 8, cursor: "pointer", border: `1px solid ${active ? t.accent.primary : t.stroke.tertiary}`, background: active ? t.fill.tertiary : "transparent" }}>
                <Stack gap={4}>
                  <Text weight="semibold">{p.title}</Text>
                  <Text size="small" tone="secondary">{p.watch}</Text>
                </Stack>
              </div>
            );
          })}
        </Grid>
      </Stack>

      <Card collapsible defaultOpen={false}>
        <CardHeader trailing={<Pill size="sm">{modified ? "Facts changed" : "Original facts"}</Pill>}>Change the facts and run again</CardHeader>
        <CardBody>
          <Stack gap={14}>
            <Grid columns={2} gap={20}>
              <Stack gap={12}>
                {ov.lab !== null ? (
                  <Stack gap={4}>
                    <Text size="small">Has the lab delivered Rosa's crown?</Text>
                    <Select
                      value={ov.lab}
                      onChange={(v) => setOv({ ...ov, lab: v as LabStatus })}
                      options={[
                        { value: "AT_LAB", label: "Not yet, still at the lab" },
                        { value: "IN_TRANSIT", label: "On its way, not checked yet" },
                        { value: "DELIVERED_VERIFIED", label: "Delivered and checked" },
                      ]}
                    />
                  </Stack>
                ) : null}
                {ov.premedConfirmed !== null ? (
                  <Checkbox checked={ov.premedConfirmed} onChange={(v) => setOv({ ...ov, premedConfirmed: v })} label="Marcus has confirmed he took his required antibiotics" />
                ) : null}
                <Stack gap={4}>
                  <Text size="small">Today's date (most insurance coverage resets January 1)</Text>
                  <Select
                    value={ov.asOf}
                    onChange={(v) => setOv({ ...ov, asOf: v })}
                    options={[
                      { value: "2026-12-14", label: "December 14: 18 days left" },
                      { value: "2026-12-28", label: "December 28: 4 days left" },
                      { value: "2026-11-15", label: "November 15: 47 days left, too far off to matter" },
                    ]}
                  />
                </Stack>
              </Stack>
              <Stack gap={8}>
                <Text size="small">Who's on the waiting list</Text>
                {preset.candidateIds.map((id) => {
                  const c = CANDIDATES[id];
                  return (
                    <Checkbox
                      key={id}
                      checked={ov.pool.includes(id)}
                      onChange={(v) => setOv({ ...ov, pool: preset.candidateIds.filter((x) => (x === id ? v : ov.pool.includes(x))) })}
                      label={`${c.name}: ${c.plainProcedure}`}
                    />
                  );
                })}
              </Stack>
            </Grid>
            <Stack gap={4}>
              <Row>
                <Text size="small">What the front desk typed (the AI reads this)</Text>
                <Spacer />
                <Text size="small" tone="tertiary" style={noteTooLong ? { color: t.category.red } : undefined}>{ov.note.length}/300</Text>
              </Row>
              <TextArea value={ov.note} onChange={(v) => setOv({ ...ov, note: v })} rows={2} />
            </Stack>
            {modified ? (
              <Row gap={8} align="center">
                <Text size="small" tone="secondary">Changed situations always run live with the real AI.</Text>
                <Spacer />
                <Button variant="ghost" onClick={() => setOv(defaults)}>Restore original facts</Button>
              </Row>
            ) : null}
          </Stack>
        </CardBody>
      </Card>

      {noteTooLong ? (
        <Callout tone="danger" title="Note too long">The front-desk note must be 300 characters or fewer.</Callout>
      ) : null}

      <Row gap={10} align="center" wrap>
        <Button variant="primary" onClick={() => { setStep(0); setPlaying(true); }} disabled={noteTooLong || playing}>
          {started ? "Run again" : "Run SlotGuard"}
        </Button>
        <Button variant="secondary" onClick={() => { setPlaying(false); setStep(steps.length); }} disabled={noteTooLong || finished}>
          Skip to decision
        </Button>
        <Spacer />
        <Pill active={effectiveMode === "live"} onClick={() => setMode("live")}>Live</Pill>
        <Pill active={effectiveMode === "replay"} disabled={modified} title={modified ? "Changed situations have no recording, so they always run live" : undefined} onClick={() => setMode("replay")}>Replay</Pill>
        <Text size="small" tone="secondary">{badge}</Text>
      </Row>

      {verdict && stepDone("superior") ? (
        <div style={{ padding: 18, borderRadius: 8, border: `1px solid ${t.stroke.secondary}`, background: t.fill.quaternary }}>
          <Stack gap={14}>
            <Stack gap={4}>
              <Text size="small" tone="tertiary" weight="semibold">DECISION</Text>
              <H2>Offer the {preset.slot.start} slot to {verdict.winner.name}</H2>
              <Text tone="secondary">{verdict.summary}</Text>
            </Stack>
            <Row gap={36} wrap>
              <Stat value={fmt(verdict.winner.production)} label="Revenue recovered" tone="success" />
              <Stat value={fmt(verdict.winner.usable)} label="Insurance coverage put to use" />
              <Stat value={fmt(verdict.winner.copay)} label={`${verdict.winner.first} pays`} />
              <Stat value={calls.elapsed} label="Time to decide" />
            </Row>
            {naiveText ? (
              <Callout tone={naiveTone} title="What a typical auto-fill tool would do">{naiveText}</Callout>
            ) : null}
          </Stack>
        </div>
      ) : null}

      {engine.route === "escalate" && stepDone("escalate") ? (
        <Callout tone="warning" title="No safe match: handed back to the front desk">
          {engine.rows.length === 0
            ? "Nobody on the waiting list fits this slot."
            : `Nobody on the waiting list can safely take the ${preset.slot.start} slot. ${engine.rows.map((r) => `${r.vetoPlain}.`).join(" ")} The front desk should offer it to emergency patients instead.`}
        </Callout>
      ) : null}

      <Grid columns="minmax(0, 5fr) minmax(0, 6fr)" gap={20} align="start">
        <Stack gap={12}>
          <Card>
            <CardHeader trailing={<Text size="small" tone="tertiary">{started ? `step ${Math.min(step + 1, steps.length)} of ${steps.length}` : "click any agent"}</Text>}>The AI team</CardHeader>
            <CardBody style={{ padding: 8 }}>
              <AgentGraph steps={steps} step={step} playing={playing} hasVeto={hasVeto} selected={selectedNode} onSelect={setSelectedNode} />
            </CardBody>
          </Card>
          {selectedNode ? (
            <Card>
              <CardHeader trailing={<Text size="small" tone="tertiary">{NODE_META[selectedNode].sub}</Text>}>{NODE_META[selectedNode].label}</CardHeader>
              <CardBody>
                <Stack gap={8}>
                  <Text size="small" tone="secondary">{NODE_META[selectedNode].role}</Text>
                  {visibleNarration.filter((a) => a.node === selectedNode).map((a, i) => (
                    <Row key={i} gap={8} align="start">
                      <Dot color={toneColor(a.tone)} />
                      <Text size="small">{a.text}</Text>
                    </Row>
                  ))}
                </Stack>
              </CardBody>
            </Card>
          ) : null}
        </Stack>

        {started ? (
          <Stack gap={10}>
            <H3>What's happening</H3>
            {visibleNarration.map((a, i) => (
              <Row key={i} gap={10} align="start">
                <Dot color={toneColor(a.tone)} />
                <Stack gap={0} style={{ minWidth: 0 }}>
                  <Text size="small" tone="tertiary">{NODE_META[a.node].label}</Text>
                  <Text size="small">{a.text}</Text>
                </Stack>
              </Row>
            ))}
            {runningStep ? (
              <Text size="small" italic tone="tertiary">Working: {Array.from(new Set(runningStep.nodes.map((n) => NODE_META[n].label))).join(", ")}…</Text>
            ) : null}
          </Stack>
        ) : (
          <Stack gap={12}>
            <H3>The situation</H3>
            <Stack gap={4}>
              <Text size="small" tone="tertiary">What the front desk typed</Text>
              <Text italic>"{ov.note}"</Text>
              {!modified ? <Text size="small" tone="secondary">In plain English: {preset.plainNote}</Text> : null}
            </Stack>
            <Row gap={24}>
              <Stat value={preset.slot.start} label="Empty slot" />
              <Stat value={`${preset.slot.mins} min`} label={preset.slot.providerPlain} />
            </Row>
            {engine.rows.length > 0 ? (
              <>
                <Text size="small" tone="tertiary">Patients waiting for an earlier appointment</Text>
                <Table headers={["Patient", "Needs", "Insurance"]} rows={engine.rows.map((r) => [r.name, r.plainProcedure, r.insurancePlain])} />
              </>
            ) : null}
          </Stack>
        )}
      </Grid>

      {stepDone("openings") ? (
        <Stack gap={10}>
          <Stack gap={2}>
            <H2>The debate</H2>
            <Text size="small" tone="secondary">Two AI advocates each argue for a different patient. Then a senior AI weighs both sides.</Text>
          </Stack>
          <Grid columns={2} gap={16}>
            {(["production", "benefits"] as Side[]).map((side) => (
              <Stack key={side} gap={8}>
                <Stack gap={0}>
                  <Text weight="semibold">{side === "production" ? "Revenue Advocate" : "Patient Advocate"}</Text>
                  <Text size="small" tone="tertiary">{side === "production" ? "Fights for revenue and medical urgency" : "Fights for the patient's wallet and expiring insurance"}</Text>
                </Stack>
                {turnsOf(side).map((x) => (
                  <TurnBlock key={x.key} turn={x} name={nameOf(x.candidateId)} cited={!!verdict?.cited && stepDone("superior") && verdict.cited.key === x.key} />
                ))}
              </Stack>
            ))}
          </Grid>
        </Stack>
      ) : null}

      {verdict && stepDone("outreach") ? (
        <Stack gap={10}>
          <H2>Ready to send</H2>
          <Grid columns={2} gap={16}>
            <Card>
              <CardHeader trailing={<Text size="small" tone="tertiary">to {verdict.winner.name}</Text>}>Text message</CardHeader>
              <CardBody>
                <Text>
                  {`Hi ${verdict.winner.first}, Harbor Dental Studio has an opening today at ${preset.slot.start} with ${preset.slot.provider} for your ${verdict.winner.plainProcedure.split(" (")[0]}. ${
                    verdict.winner.usable > 0 ? `Your insurance covers ${fmt(verdict.winner.usable)}, so your` : "Your"
                  } estimated cost is ${fmt(verdict.winner.copay)}. Reply YES to book or STOP to opt out.`}
                </Text>
              </CardBody>
            </Card>
            <Card>
              <CardHeader>Front-desk call script</CardHeader>
              <CardBody>
                <Text>
                  {`Call ${verdict.winner.name}. Offer ${preset.slot.label} today with ${preset.slot.providerPlain} for their ${verdict.winner.plainProcedure.split(" (")[0]}. Estimated cost: ${fmt(verdict.winner.copay)}.${
                    verdict.winner.expiring > 0 ? ` Mention that ${fmt(verdict.winner.expiring)} of their insurance coverage expires in ${verdict.winner.days} days.` : ""
                  }${verdict.backup ? ` If they decline, call ${verdict.backup.name}.` : ""}`}
                </Text>
              </CardBody>
            </Card>
          </Grid>
        </Stack>
      ) : null}

      <Divider />

      <Card collapsible defaultOpen={false}>
        <CardHeader>Dental terms in 30 seconds</CardHeader>
        <CardBody>
          <Grid columns={2} gap={14}>
            {GLOSSARY.map(([term, def]) => (
              <Stack key={term} gap={2}>
                <Text size="small" weight="semibold">{term}</Text>
                <Text size="small" tone="secondary">{def}</Text>
              </Stack>
            ))}
          </Grid>
        </CardBody>
      </Card>

      {stepDone("rank") ? (
        <Card collapsible defaultOpen={false}>
          <CardHeader trailing={<Text size="small" tone="tertiary">for technical reviewers</Text>}>Under the hood</CardHeader>
          <CardBody>
            <Stack gap={18}>
              <Text size="small" tone="secondary">
                {`LangGraph run: ${calls.haiku} Claude Haiku calls + ${calls.sonnet} Claude Sonnet 5.5 call${calls.sonnet === 1 ? "" : "s"}, route "${engine.route}". Patient IDs, procedure codes, and tool names are shown here only.`}
              </Text>

              {engine.rows.length > 0 ? (
                <Stack gap={6}>
                  <Text size="small" weight="semibold">Deterministic scoring</Text>
                  <Table
                    headers={["Patient", "Codes", "Production", "Expiring benefit x 0.25", "Urgency x 50", "Score", "Of rank 1", "Status"]}
                    columnAlign={["left", "left", "right", "right", "right", "right", "right", "left"]}
                    rows={sorted.map((r) => {
                      const isWinner = stepDone("superior") && verdict?.winner.id === r.id;
                      let status: string;
                      if (r.veto) status = `VETO: ${r.veto}`;
                      else if (isWinner) status = "Winner";
                      else if (r.id === engine.rank1?.id) status = "Rank 1";
                      else if (r.score >= engine.bandFloor) status = "Inside 5% band";
                      else status = "Outside band";
                      return [`${r.id} ${r.name}`, r.codes, fmt(r.production), fmtScore(0.25 * r.expiring), String(50 * r.urgency), fmtScore(r.score), r.veto || !engine.rank1 ? "—" : pct(r.score, engine.rank1.score), status];
                    })}
                    rowTone={sorted.map((r) => (r.veto ? "danger" : stepDone("superior") && verdict?.winner.id === r.id ? "success" : r.score >= engine.bandFloor ? "info" : undefined))}
                  />
                </Stack>
              ) : null}

              {verdict && stepDone("superior") ? (
                <Stack gap={8}>
                  <Text size="small" weight="semibold">Try the near-tie rule (simulates the senior AI's output)</Text>
                  <Row gap={12} align="center" wrap>
                    <Text size="small">Senior AI picks</Text>
                    <Select
                      value={choice.pick}
                      onChange={(v) => setChoice({ ...choice, pick: v })}
                      options={engine.rows.map((r) => ({ value: r.id, label: `${r.name}: ${r.veto ? "blocked" : r.id === engine.rank1?.id ? "rules' top pick" : `${pct(r.score, engine.rank1?.score ?? 1)} of top score`}` }))}
                      style={{ width: 260 }}
                    />
                    <Checkbox checked={choice.cites} onChange={(v) => setChoice({ ...choice, cites: v })} label="cites a supporting argument" />
                  </Row>
                  <Callout tone={verdict.accepted ? "success" : "warning"}>
                    {verdict.accepted
                      ? verdict.isOverride
                        ? `Accepted: inside the 5% near-tie zone (floor ${fmtScore(engine.bandFloor)}) with a matching citation. The decision banner above updates.`
                        : "Accepted: the senior AI agreed with the rules' top pick."
                      : `Rejected (${verdict.reason}): SlotGuard falls back to the rules' top pick, ${engine.rank1?.name}.`}
                  </Callout>
                  {!modified ? (
                    <Text size="small" tone="tertiary">
                      {preset.expectedWinners.includes(verdict.winner.id) ? `Matches this preset's expected result (allowed: ${preset.expectedWinners.join(", ")}).` : "Does not match this preset's expected result."}
                    </Text>
                  ) : null}
                </Stack>
              ) : null}

              <Stack gap={6}>
                <Text size="small" weight="semibold">Technical log</Text>
                {visibleTech.map((a, i) => (
                  <Row key={i} gap={8} align="start">
                    <Dot color={toneColor(a.tone)} />
                    <Text size="small" tone="secondary">{a.text}</Text>
                  </Row>
                ))}
              </Stack>
            </Stack>
          </CardBody>
        </Card>
      ) : null}
    </Stack>
  );
}
