"use client";

import type { Agent } from "@/lib/types";
import { WorkspaceCell } from "./WorkspaceCell";

interface WorkspaceGridProps {
  agents: Agent[];
  selectedIds: Set<string>;
  thinkingIds: Set<string>;
  onAgentClick: (agent: Agent, element: HTMLElement, e: React.MouseEvent) => void;
}

export function WorkspaceGrid({
  agents,
  selectedIds,
  thinkingIds,
  onAgentClick,
}: WorkspaceGridProps) {
  return (
    <div className="workspace-grid">
      {agents.map((agent) => (
        <WorkspaceCell
          key={agent.id}
          agent={agent}
          selected={selectedIds.has(agent.id)}
          thinking={thinkingIds.has(agent.id)}
          onClick={(e) => onAgentClick(agent, e.currentTarget, e)}
        />
      ))}
    </div>
  );
}
