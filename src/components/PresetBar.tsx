"use client";

import type { Preset } from "@/lib/fixtures/presets";

export function PresetBar({ presets, selectedId, onSelect, disabled }: { presets: readonly Preset[]; selectedId: string; onSelect: (p: Preset) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label="Situations" className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
      {presets.map((p) => {
        const active = p.id === selectedId;
        return (
          <button
            key={p.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(p)}
            aria-pressed={active}
            className={`lift flex flex-col gap-2 rounded-[var(--r-lg)] border p-6 text-left disabled:cursor-not-allowed disabled:opacity-60 ${
              active ? "border-accent bg-accent-bg" : "border-line bg-surface hover:border-line-strong"
            }`}
          >
            <span className="text-xs font-semibold text-accent">{p.tag}</span>
            <span className="text-lg leading-snug font-semibold">{p.title}</span>
            <span className={`text-sm ${active ? "text-accent-bg-text" : "text-muted"}`}>{p.whatToWatch}</span>
          </button>
        );
      })}
    </div>
  );
}
