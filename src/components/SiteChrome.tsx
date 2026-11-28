import { btn } from "./ui";

const LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#desk", label: "Decision desk" },
  { href: "#why", label: "Why SlotGuard" },
];

export function SiteNav() {
  return (
    <div className="pointer-events-none sticky top-0 z-20 px-4 pt-4 sm:px-6">
      <nav
        aria-label="Main"
        className="pointer-events-auto mx-auto flex max-w-[1120px] flex-wrap items-center gap-x-5 gap-y-1 rounded-[28px] border border-line bg-surface py-2 pr-3 pl-[22px]"
      >
        <a href="#top" className="flex min-h-11 items-center gap-2.5 text-[17px] font-semibold">
          <span aria-hidden="true" className="breathe inline-block h-2.5 w-2.5 rounded-full bg-accent" />
          SlotGuard
        </a>
        <ul className="flex flex-wrap items-center gap-x-5 text-sm">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="inline-flex min-h-11 items-center text-muted transition-colors hover:text-accent">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <a href="#desk" className={`${btn.light} ml-auto`}>
          Run a demo
        </a>
      </nav>
    </div>
  );
}

export function ClosingBanner() {
  return (
    <section className="reveal flex flex-col items-center gap-6 rounded-[var(--r-banner)] border border-accent-border bg-accent-bg px-6 py-16 text-center">
      <h2 className="text-[36px] leading-[1.15] font-semibold text-balance">See who gets the slot.</h2>
      <a href="#desk" className={btn.light}>
        Run SlotGuard
      </a>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-[1120px] px-6 py-8 text-[13px] text-subtle">SlotGuard: dental cancellation decision desk</div>
    </footer>
  );
}
