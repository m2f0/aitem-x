"use client";

import type { Agent } from "@/lib/types";
import type { AgentStats } from "./MainContent";
import { WorkspaceCell } from "./WorkspaceCell";

interface WorkspaceGridProps {
  agents: Agent[];
  selectedIds: Set<string>;
  thinkingIds: Set<string>;
  arrivingIds: Set<string>;
  agentStats: Map<string, AgentStats>;
  onAgentClick: (agent: Agent, element: HTMLElement, e: React.MouseEvent) => void;
}

export function WorkspaceGrid({
  agents,
  selectedIds,
  thinkingIds,
  arrivingIds,
  agentStats,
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
          arriving={arrivingIds.has(agent.id)}
          stats={agentStats.get(agent.id)}
          onClick={(e) => onAgentClick(agent, e.currentTarget, e)}
        />
      ))}
    </div>
  );
}
