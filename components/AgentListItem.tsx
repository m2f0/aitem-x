"use client";

import type { Agent } from "@/lib/types";
import { PixelAvatar } from "./PixelAvatar";

const MODULE_COLORS: Record<string, string> = {
  core: "#9b59b6",
  bmm: "#3498db",
  bmgd: "#e74c3c",
  bmb: "#f39c12",
};

interface AgentListItemProps {
  agent: Agent;
  selected?: boolean;
  onClick?: () => void;
}

export function AgentListItem({ agent, selected, onClick }: AgentListItemProps) {
  const hasProblem = agent.status === "offline";
  const moduleColor = MODULE_COLORS[agent.module] ?? "#888";

  return (
    <div
      className={`agent-item ${selected ? "agent-item--selected" : ""}`}
      onClick={onClick}
      style={{ cursor: onClick ? "pointer" : undefined }}
    >
      {hasProblem && <span className="agent-item__badge">✕</span>}
      <span className="agent-item__avatar">
        <PixelAvatar agentId={agent.id} sizeVar="list" />
      </span>
      <div className="agent-item__info">
        <div className="agent-item__header">
          <span className="agent-item__name">{agent.displayName}</span>
          <span
            className="agent-item__module"
            style={{ color: moduleColor, borderColor: moduleColor }}
          >
            {agent.module.toUpperCase()}
          </span>
        </div>
        {agent.status === "working" && agent.progress !== undefined && (
          <div className="agent-item__progress">
            <div
              className="agent-item__progress-bar"
              style={{ width: `${agent.progress}%` }}
            />
            <span className="agent-item__progress-text">{agent.progress}%</span>
          </div>
        )}
        {(agent.status === "idle" || agent.status === "offline" || agent.status === "in-meeting") && (
          <span
            className={`agent-item__status agent-item__status--${agent.status}`}
          />
        )}
      </div>
    </div>
  );
}
