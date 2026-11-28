import { SectionTitle } from "./ui";

const HEADERS = ["Waiting-list text tools", "Predictive scoring tools", "AI messaging and voice agents", "SlotGuard"];

/** Category comparison only (public-claims rule): no vendor names, "Not typically" instead of "No". */
const ROWS: string[][] = [
  ["How the patient is picked", "First to reply", "Most likely to say yes", "Fits the slot, highest procedure value", "Revenue, medical urgency, and expiring insurance, argued by AI advocates"],
  ["Checks the lab delivered the crown", "Not typically", "Not typically", "Not typically", "Yes, and can veto"],
  ["Checks medical clearance (e.g., antibiotics first)", "Not typically", "Not typically", "Not typically", "Yes, and can veto"],
  ["Uses insurance coverage before it expires", "Not typically", "Not typically", "Not typically", "Yes, weighed against revenue"],
  ["Explains the decision", "No", "A score", "Rarely", "Full debate and a one-line reason"],
  ["Contacts the patient", "Text blast", "Text or email links", "Two-way chat and voice calls", "Drafts the text and call script; can hand off to those tools"],
];

const SG = HEADERS.length;

export function WhySlotGuard() {
  return (
    <section id="why" aria-labelledby="why-title" className="flex scroll-mt-32 flex-col gap-8">
      <SectionTitle
        id="why-title"
        intro="Auto-filling cancelled dental appointments already exists. Older tools text the waiting list and the first reply wins; newer AI tools can even phone patients. But they all assume that if a patient fits the time slot, they should be booked. SlotGuard is the decision step before outreach: it checks whether the patient can actually be treated, and which choice is worth the most to the clinic and the patient."
      >
        Why SlotGuard
      </SectionTitle>
      <div className="reveal flex flex-col gap-3">
        <div className="overflow-x-auto rounded-[var(--r-xl)] border border-line bg-surface">
          <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-sm">
            <thead>
              <tr>
                <td className="p-4" />
                {HEADERS.map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={`p-4 align-bottom font-semibold ${i + 1 === SG ? "rounded-t-[var(--r-md)] bg-accent-bg text-accent-text" : "text-muted"}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, ...cells]) => (
                <tr key={label}>
                  <th scope="row" className="border-t border-line p-4 align-top font-medium">
                    {label}
                  </th>
                  {cells.map((c, i) => (
                    <td key={i} className={`border-t border-line p-4 align-top ${i + 1 === SG ? "bg-accent-bg font-medium text-accent-bg-text" : "text-muted"}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-subtle">Categories reflect how these tools publicly describe their cancellation-fill features; they are not claims about any single vendor.</p>
      </div>
    </section>
  );
}
