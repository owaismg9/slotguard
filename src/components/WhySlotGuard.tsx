import { H2, Table } from "./ui";

/** Category comparison only (public-claims rule): no vendor names, "Not typically" instead of "No". */
const ROWS: string[][] = [
  ["How the patient is picked", "First to reply", "Most likely to say yes", "Fits the slot, highest procedure value", "Revenue, medical urgency, and expiring insurance, argued by AI advocates"],
  ["Checks the lab delivered the crown", "Not typically", "Not typically", "Not typically", "Yes, and can veto"],
  ["Checks medical clearance (e.g., antibiotics first)", "Not typically", "Not typically", "Not typically", "Yes, and can veto"],
  ["Uses insurance coverage before it expires", "Not typically", "Not typically", "Not typically", "Yes, weighed against revenue"],
  ["Explains the decision", "No", "A score", "Rarely", "Full debate and a one-line reason"],
  ["Contacts the patient", "Text blast", "Text or email links", "Two-way chat and voice calls", "Drafts the text and call script; can hand off to those tools"],
];

export function WhySlotGuard() {
  return (
    <section className="flex flex-col gap-2.5">
      <H2>Why SlotGuard</H2>
      <p className="text-muted">
        Auto-filling cancelled dental appointments already exists. Older tools text the waiting list and the first reply wins; newer AI tools can even phone patients. But they all assume that if a patient fits the time slot, they should be booked. SlotGuard is the decision step before outreach: it checks whether the patient can actually be treated, and which choice is worth the most to the clinic and the patient.
        Auto-filling cancelled dental appointments already exists. Older tools text the waiting list and the first reply wins; newer AI tools can even phone patients. But they all assume that if a patient fits the time slot, they should be booked. SlotGuard is the decision step before outreach: it checks whether the patient can actually be treated, and which choice is worth the most to the clinic and the patient.
        Auto-filling cancelled dental appointments already exists. Older tools text the waiting list and the first reply wins; newer AI tools can even phone patients. But they all assume that if a patient fits the time slot, they should be booked. SlotGuard is the decision step before outreach: it checks whether the patient can actually be treated, and which choice is worth the most to the clinic and the patient.
      </p>
      <Table
        headers={["", "Waiting-list text tools", "Predictive scoring tools", "AI messaging and voice agents", "SlotGuard"]}
        rows={ROWS.map((r) =>
          r.map((c, i) => (
            <span key={i} className={i === 0 || i === 4 ? "font-medium" : "text-muted"}>
              {c}
            </span>
          )),
        )}
      />
      <p className="text-xs text-faint">Categories reflect how these tools publicly describe their cancellation-fill features; they are not claims about any single vendor.</p>
    </section>
  );
}
