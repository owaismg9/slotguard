import { btn } from "./ui";

const COLUMNS = [
  {
    title: "The problem",
    text: "A cancelled hour is lost revenue. Today's auto-fill tools text whoever fits the time slot, without checking whether that patient can actually be treated.",
  },
  {
    title: "What SlotGuard does",
    text: "Before anyone is contacted, specialist AI agents check revenue, insurance deadlines, and safety. Two advocates debate, and a senior AI decides.",
  },
];

export type HeroSlot = { startLabel: string; durationMins: number; patients: { id: string; name: string; plainProcedure: string }[] };

function SlotCard({ slot }: { slot: HeroSlot }) {
  const rows = slot.patients.slice(0, 3);
  return (
    <div className="in d4 w-full max-w-[480px] justify-self-center rounded-[var(--r-xl)] border border-line bg-surface p-6 text-left">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[26px] font-semibold tabular-nums">{slot.startLabel}</span>
        <span className="text-[13px] text-accent">Empty slot · {slot.durationMins} min</span>
      </div>
      <div className="relative mt-5 flex flex-col gap-2">
        {/* Decorative scan: assumes exactly three 52px rows with 8px gaps; it never marks a choice. */}
        {rows.length === 3 ? <div aria-hidden="true" className="scan absolute inset-x-0 top-0 h-[52px] rounded-[14px] border border-accent-border bg-accent-bg" /> : null}
        {rows.map((p) => (
          <div key={p.id} className="relative flex h-[52px] items-center justify-between gap-3 px-4">
            <span className="shrink-0 text-sm font-medium">{p.name}</span>
            <span className="truncate text-[13px] text-muted">{p.plainProcedure}</span>
          </div>
        ))}
      </div>
      <p className="mt-5 text-[13px] text-subtle">Checked for revenue, insurance deadlines and safety</p>
    </div>
  );
}

export function Hero({ slot }: { slot: HeroSlot }) {
  return (
    <header
      id="top"
      className="mx-auto grid w-full max-w-[1400px] items-center gap-12 px-4 pt-[104px] pb-[88px] lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]"
    >
      <div className="flex flex-col items-center gap-7 text-center lg:items-start lg:text-left">
        <span className="in rounded-[20px] border border-accent-border px-3.5 py-1.5 text-[13px] text-accent-text">Dental cancellation decision desk</span>
        <h1 className="in d1 max-w-[880px] text-[clamp(40px,5.5vw,64px)] leading-[1.04] font-semibold tracking-[-0.035em] text-balance">
          Fill the empty chair <span className="text-accent">with the right patient.</span>
        </h1>
        <p className="in d2 max-w-[640px] text-lg text-muted">
          When a dental patient cancels at the last minute, SlotGuard&apos;s team of AI agents picks the best patient to fill the empty chair in seconds: safely, profitably, and before their insurance runs out.
        </p>
        <div className="in d3 flex flex-wrap justify-center gap-3 lg:justify-start">
          <a href="#desk" className={btn.primary}>
            Try a situation
          </a>
          <a href="#how" className={btn.secondary}>
            See how it works
          </a>
        </div>
      </div>
      <SlotCard slot={slot} />
    </header>
  );
}

export function InfoCards() {
  return (
    <section id="how" aria-label="How it works" className="grid scroll-mt-32 grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
      {COLUMNS.map((c, i) => {
        const accent = i === 1;
        return (
          <div key={c.title} className={`reveal flex flex-col gap-3 rounded-[var(--r-xl)] border p-7 ${accent ? "border-accent-border bg-accent-bg" : "border-line bg-surface"}`}>
            <h3 className="text-[22px] font-semibold">{c.title}</h3>
            <p className={accent ? "text-accent-bg-text" : "text-muted"}>{c.text}</p>
          </div>
        );
      })}
    </section>
  );
}
