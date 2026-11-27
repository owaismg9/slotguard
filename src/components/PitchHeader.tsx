const COLUMNS = [
  {
    title: "The problem",
    text: "A cancelled hour is lost revenue. Today's auto-fill tools text whoever fits the time slot, without checking whether that patient can actually be treated.",
  },
  {
    title: "What SlotGuard does",
    text: "Before anyone is contacted, specialist AI agents check revenue, insurance deadlines, and safety. Two advocates debate, and a senior AI decides.",
  },
  {
    title: "Why you can trust it",
    text: "All money math and safety rules are fixed code. The AI argues and explains but can't override a safety block or invent a price.",
  },
];

export function PitchHeader() {
  return (
    <header className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">SlotGuard</h1>
      <p className="text-muted">
        When a dental patient cancels at the last minute, SlotGuard&apos;s team of AI agents picks the best patient to fill the empty chair in seconds: safely, profitably, and before their insurance runs out.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {COLUMNS.map((c) => (
          <div key={c.title} className="flex flex-col gap-0.5">
            <div className="text-sm font-semibold">{c.title}</div>
            <div className="text-sm text-muted">{c.text}</div>
          </div>
        ))}
      </div>
    </header>
  );
}
