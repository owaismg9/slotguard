"use client";

import { Fragment, type ReactNode } from "react";
import type { Preset } from "@/lib/fixtures/presets";

const DETAILS_ID = "situation-details";

/**
 * `grid-flow-dense` lets the full-width details slot sit directly below the selected card's row
 * while the cards after it back-fill that row. The track minimum caps the column count at the
 * number of presets: a full-width item stops `auto-fit` from collapsing empty tracks, which would
 * otherwise shrink the cards whenever the details are open.
 */
export function PresetBar({
  presets,
  selectedId,
  expanded,
  details,
  onSelect,
  disabled,
}: {
  presets: readonly Preset[];
  selectedId: string;
  expanded: boolean;
  details: ReactNode;
  onSelect: (p: Preset) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Situations"
      className="grid grid-flow-dense gap-x-4 gap-y-5"
      style={{ gridTemplateColumns: `repeat(auto-fit, minmax(max(260px, calc((100% - ${presets.length - 1}rem) / ${presets.length} - 1px)), 1fr))` }}
    >
      {presets.map((p) => {
        const active = p.id === selectedId;
        const open = active && expanded;
        return (
          <Fragment key={p.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelect(p)}
              aria-pressed={active}
              aria-expanded={active ? open : undefined}
              aria-controls={open ? DETAILS_ID : undefined}
              className={`relative flex flex-col gap-2 rounded-[var(--r-lg)] border p-6 text-left disabled:cursor-not-allowed disabled:opacity-60 ${
                active ? "border-accent bg-accent-bg" : "border-line bg-surface hover:border-line-strong"
              } ${open ? "after:absolute after:top-full after:left-1/2 after:h-[calc(1.25rem+2px)] after:w-0.5 after:-translate-x-1/2 after:bg-accent" : "lift"}`}
            >
              <span className="text-xs font-semibold text-accent">{p.tag}</span>
              <span className="text-lg leading-snug font-semibold">{p.title}</span>
              <span className={`text-sm ${active ? "text-accent-bg-text" : "text-muted"}`}>{p.whatToWatch}</span>
              {active ? <span className="text-xs text-accent-text">{open ? "Hide details" : "Show details"}</span> : null}
            </button>
            {open ? (
              <div id={DETAILS_ID} className="in col-span-full">
                {details}
              </div>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}
