import { Collapsible } from "./ui";

const GLOSSARY: [string, string][] = [
  ["Crown fitting", "Placing a custom cap on a damaged tooth. The cap is made by an outside lab, so the visit can't happen until the lab delivers it."],
  ["Deep cleaning", "A longer cleaning below the gum line for gum disease. Some patients with heart conditions must take antibiotics beforehand."],
  ["Hygienist", "A licensed clinician who does cleanings; the dentist does fillings and crowns."],
  ["Insurance coverage that expires", "Most dental plans pay up to a fixed amount per year. Unused coverage disappears when the plan year resets (usually January 1)."],
  ["Patient pays", "What the patient owes after insurance."],
  ["Medical urgency", "A 1–5 rating from the clinic's records: how much a delay could harm the patient."],
  ["Overall value score", "Revenue + 25% of expiring coverage + 50 points per urgency level. Fixed rules, not AI."],
  ["Near-tie zone", "If two patients' scores are within 5%, the senior AI may pick either one, but only if it cites the argument that convinced it."],
];

export function Glossary() {
  return (
    <Collapsible title="Dental terms in 30 seconds" className="bg-surface-2">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {GLOSSARY.map(([term, def]) => (
          <div key={term} className="flex flex-col gap-0.5">
            <dt className="text-sm font-semibold">{term}</dt>
            <dd className="text-sm text-muted">{def}</dd>
          </div>
        ))}
      </dl>
    </Collapsible>
  );
}
