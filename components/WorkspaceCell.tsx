"use client";

import type { Agent } from "@/lib/types";
import { PixelAvatar } from "./PixelAvatar";
import { ThinkingBubble } from "./ThinkingBubble";

const MODULE_COLORS: Record<string, string> = {
  core: "#9b59b6",
  bmm: "#3498db",
  bmgd: "#e74c3c",
  bmb: "#f39c12",
};

interface WorkspaceCellProps {
  agent: Agent;
  selected?: boolean;
  thinking?: boolean;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

export function WorkspaceCell({
  agent,
  selected,
  thinking,
  onClick,
}: WorkspaceCellProps) {
  const hasProblem = agent.status === "offline";
  const borderColor = selected
    ? "var(--color-border)"
    : MODULE_COLORS[agent.module] ?? "var(--color-border-muted)";

  return (
    <div
      data-agent-id={agent.id}
      className={`workspace-cell ${selected ? "workspace-cell--selected" : ""} ${thinking ? "workspace-cell--thinking" : ""}`}
      style={{ borderColor }}
      onClick={onClick}
    >
      {hasProblem && <span className="workspace-cell__badge">✕</span>}
      {agent.status === "working" && (
        <span className="workspace-cell__indicator workspace-cell__indicator--active" />
      )}
      <span className={`workspace-cell__avatar ${thinking ? "workspace-cell__avatar--thinking" : ""}`}>
        {thinking && <ThinkingBubble />}
        <PixelAvatar agentId={agent.id} size={40} />
      </span>
      <span className="workspace-cell__name">{agent.displayName}</span>
      <span className="workspace-cell__role">{agent.module.toUpperCase()}</span>
    </div>
  );
}
