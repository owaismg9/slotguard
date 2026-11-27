"use client";

import "@xyflow/react/dist/style.css";
import { Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { NodeName } from "@/lib/schemas/slotguard";
import { NODE_META } from "@/lib/ui/nodeMeta";
import { nodeStatus, type NodeStatus, type RunView } from "@/lib/ui/runView";

const NW = 132;
const NH = 40;
const GRAPH_HEIGHT = 470;

/** Vertical layout from the approved mockup (center coordinates). */
const POS: Record<NodeName, { x: number; y: number }> = {
  triage: { x: 315, y: 30 },
  txMiner: { x: 150, y: 110 },
  benefitsClock: { x: 315, y: 110 },
  labGuardrail: { x: 480, y: 110 },
  rankEligible: { x: 315, y: 190 },
  frontDeskEscalate: { x: 74, y: 270 },
  productionAdvocateOpen: { x: 230, y: 270 },
  benefitsAdvocateOpen: { x: 400, y: 270 },
  productionAdvocateRebut: { x: 230, y: 350 },
  benefitsAdvocateRebut: { x: 400, y: 350 },
  superiorConductor: { x: 315, y: 430 },
  outreachCopy: { x: 315, y: 510 },
};

const EDGES: [NodeName, NodeName][] = [
  ["triage", "txMiner"],
  ["triage", "benefitsClock"],
  ["triage", "labGuardrail"],
  ["txMiner", "rankEligible"],
  ["benefitsClock", "rankEligible"],
  ["labGuardrail", "rankEligible"],
  ["rankEligible", "frontDeskEscalate"],
  ["rankEligible", "productionAdvocateOpen"],
  ["rankEligible", "benefitsAdvocateOpen"],
  ["rankEligible", "superiorConductor"],
  ["productionAdvocateOpen", "productionAdvocateRebut"],
  ["productionAdvocateOpen", "benefitsAdvocateRebut"],
  ["benefitsAdvocateOpen", "productionAdvocateRebut"],
  ["benefitsAdvocateOpen", "benefitsAdvocateRebut"],
  ["productionAdvocateRebut", "superiorConductor"],
  ["benefitsAdvocateRebut", "superiorConductor"],
  ["superiorConductor", "outreachCopy"],
];

type AgentData = { label: string; sub: string; status: NodeStatus; veto: boolean; selected: boolean };
type AgentNode = Node<AgentData, "agent">;

const hidden = { opacity: 0, width: 1, height: 1, minWidth: 0, minHeight: 0, border: 0 };

const AgentNodeView = memo(function AgentNodeView({ data }: NodeProps<AgentNode>) {
  const { status, veto, selected } = data;
  let cls = "border-line bg-panel-soft";
  if (status === "running") cls = "border-accent bg-panel sg-pulse";
  if (status === "done") cls = veto ? "border-bad bg-panel" : "border-ok bg-panel";
  if (status === "skipped") cls = "border-line border-dashed bg-panel-soft opacity-35";
  return (
    <div
      style={{ width: NW, height: NH }}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-md ${status === "running" || selected ? "border-2" : "border"} ${cls}`}
    >
      <Handle type="target" position={Position.Top} style={hidden} isConnectable={false} />
      <Handle type="target" id="r" position={Position.Right} style={hidden} isConnectable={false} />
      <div className={`text-xs leading-tight text-foreground ${selected ? "font-semibold" : "font-medium"}`}>{data.label}</div>
      <div className={`text-[10px] leading-tight ${veto && status === "done" ? "text-bad" : "text-faint"}`}>{veto && status === "done" ? "blocked a patient" : data.sub}</div>
      <Handle type="source" position={Position.Bottom} style={hidden} isConnectable={false} />
      <Handle type="source" id="r" position={Position.Right} style={hidden} isConnectable={false} />
    </div>
  );
});

const nodeTypes = { agent: AgentNodeView };

export function AgentGraphCanvas({ view, selected, onSelect }: { view: RunView; selected: NodeName | null; onSelect: (n: NodeName) => void }) {
  const hasVeto = view.safety.some((c) => c.vetoes.length > 0);

  const nodes: AgentNode[] = useMemo(
    () =>
      (Object.keys(POS) as NodeName[]).map((id) => ({
        id,
        type: "agent",
        position: { x: POS[id].x - NW / 2, y: POS[id].y - NH / 2 },
        data: {
          label: NODE_META[id].label,
          sub: NODE_META[id].sub,
          status: nodeStatus(view, id),
          veto: id === "labGuardrail" && hasVeto,
          selected: selected === id,
        },
        draggable: false,
        connectable: false,
      })),
    [view, hasVeto, selected],
  );

  const edges: Edge[] = useMemo(
    () =>
      EDGES.map(([from, to]) => {
        const sf = nodeStatus(view, from);
        const st = nodeStatus(view, to);
        const curveRight = from === "rankEligible" && to === "superiorConductor";
        const branchNotTaken = curveRight && view.ranking?.route === "debate";
        const vetoEdge = from === "labGuardrail" && hasVeto && sf === "done";
        const used = !branchNotTaken && sf === "done" && (st === "done" || st === "running");
        const skipped = branchNotTaken || sf === "skipped" || st === "skipped";
        const flowing = used && st === "running";
        const stroke = vetoEdge ? "var(--sg-red)" : used ? "var(--sg-accent)" : "var(--sg-stroke)";
        return {
          id: `${from}-${to}`,
          source: from,
          target: to,
          sourceHandle: curveRight ? "r" : undefined,
          targetHandle: curveRight ? "r" : undefined,
          type: "default",
          animated: flowing,
          selectable: false,
          focusable: false,
          style: {
            stroke,
            strokeWidth: vetoEdge || used ? 2 : 1.2,
            strokeDasharray: skipped && !flowing ? "3 4" : undefined,
            opacity: skipped ? 0.35 : 1,
          },
        } satisfies Edge;
      }),
    [view, hasVeto],
  );

  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);
      setBox((prev) => (width > 0 && height > 0 ? (prev?.width === width && prev?.height === height ? prev : { width, height }) : null));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={wrapperRef} style={{ height: GRAPH_HEIGHT, width: "100%" }}>
      {/* React Flow only mounts once its container has a measured, non-zero size (error#004). */}
      {box ? (
        <ReactFlow
          width={box.width}
          height={box.height}
          style={{ width: box.width, height: box.height }}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodeClick={(_, n) => onSelect(n.id as NodeName)}
          fitView
          fitViewOptions={{ padding: 0.06 }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
        />
      ) : null}
    </div>
  );
}
