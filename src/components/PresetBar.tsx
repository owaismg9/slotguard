"use client";

import type { Preset } from "@/lib/fixtures/presets";
import { H2 } from "./ui";

export function PresetBar({ presets, selectedId, onSelect, disabled }: { presets: readonly Preset[]; selectedId: string; onSelect: (p: Preset) => void; disabled?: boolean }) {
  return (
    <section className="flex flex-col gap-2.5">
      <H2>Choose a situation</H2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {presets.map((p) => {
          const active = p.id === selectedId;
          return (
            <button
              key={p.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(p)}
              aria-pressed={active}
              className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                active ? "border-accent bg-accent-soft" : "border-line-soft hover:border-line"
              }`}
            >
              <span className="font-semibold">{p.title}</span>
              <span className="text-sm text-muted">{p.whatToWatch}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
