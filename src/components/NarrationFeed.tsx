"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { NodeName } from "@/lib/schemas/slotguard";
import type { Entry } from "@/lib/ui/narration";
import { NODE_META } from "@/lib/ui/nodeMeta";
import { Dot, H3 } from "./ui";

export function NarrationFeed({ entries, working }: { entries: Entry[]; working: NodeName[] }) {
  const workingLabels = Array.from(new Set(working.map((n) => NODE_META[n].label)));
  return (
    <div className="flex flex-col gap-2.5">
      <H3>What&apos;s happening</H3>
      <AnimatePresence initial={false}>
        {entries.map((e, i) => (
          <motion.div key={`${e.node}-${i}-${e.text.slice(0, 24)}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-2.5">
            <Dot tone={e.tone} />
            <div className="min-w-0">
              <div className="text-xs text-faint">{NODE_META[e.node]?.label ?? e.node}</div>
              <div className="text-sm">{e.text}</div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      {workingLabels.length ? <div className="text-sm italic text-faint">Working: {workingLabels.join(", ")}…</div> : null}
    </div>
  );
}
